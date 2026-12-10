import { afterEach, describe, expect, it, vi } from "vitest";

import { appelsEnVol, printfulGet, PrintfulApiError } from "../index";

/**
 * Le nombre d'appels Printful qui partent en même temps.
 *
 * ⚠️ UNE PAGE DE CATALOGUE EN LANÇAIT VINGT-QUATRE D'UN COUP. Chaque vignette a
 * besoin du prix de son produit, et le prix demande le produit entier :
 * `Promise.all` sur une page froide partait en rafale. Le plafond Printful
 * mesuré est de **120 requêtes par minute, partagé** entre le catalogue, les
 * prix, les guides de tailles et les mockups (checkpoint muzimerch `K-02`,
 * écosystème `K-03`) — cinq visiteurs sur cinq pages froides au même instant
 * suffisaient à l'atteindre, et la saturation ne se voit pas : la vignette
 * affiche « Personnalisable », la fiche se vide.
 *
 * ⚠️ UN PLAFOND QU'ON NE MESURE PAS N'EST PAS UN PLAFOND. Ce test compte le
 * **pic réel** d'appels simultanés, parce qu'un sémaphore mal écrit se contente
 * de ralentir : il laisse passer la rafale et personne ne le remarque.
 */

const PLAFOND_ATTENDU = 6;

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Un `fetch` qui prend un peu de temps et compte le pic de simultanéité.
 *
 * ⚠️ PAS DE LIBÉRATION MANUELLE. Ma première version retenait chaque appel sur
 * un signal, pour « mesurer à l'arrêt » : le sémaphore étant un état de module,
 * un test qui échoue avant de libérer gardait six places pour toujours et
 * faisait expirer le suivant — un faux échec, sur un sujet sans rapport. Un
 * délai court suffit à mesurer le pic, et rien ne peut rester coincé.
 */
function fetchMesure(repondre: () => Response | never) {
  let pic = 0;
  let enCours = 0;
  const faux = vi.fn(async () => {
    enCours += 1;
    pic = Math.max(pic, enCours);
    await new Promise((r) => setTimeout(r, 15));
    enCours -= 1;
    return repondre();
  });
  vi.stubGlobal("fetch", faux);
  return {
    get pic() {
      return pic;
    },
    get appels() {
      return faux.mock.calls.length;
    },
  };
}

const reponseOk = () =>
  ({
    status: 200,
    ok: true,
    statusText: "OK",
    json: async () => ({ code: 200, result: { id: 1 } }),
  }) as unknown as Response;

describe("le plafond d'appels simultanés", () => {
  it("ne laisse jamais plus de six appels en vol, même sur une rafale de vingt-quatre", async () => {
    const mesure = fetchMesure(reponseOk);

    await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        printfulGet(`/products/${i}`, { apiKey: "test" }).catch(() => null),
      ),
    );

    expect(mesure.appels, "tous les appels doivent finir par partir").toBe(24);
    expect(mesure.pic, "des appels sont partis en rafale malgré le plafond").toBe(PLAFOND_ATTENDU);
    expect(appelsEnVol(), "des places n'ont pas été rendues").toBe(0);
  });

  /**
   * ⚠️ SANS `finally`, UN SEUL 429 BLOQUERAIT TOUT LE CATALOGUE. Chaque appel
   * qui jette sans rendre sa place en retire une définitivement : au sixième,
   * plus aucune lecture ne part et le site n'affiche plus de prix du tout. Un
   * garde-fou qui se transforme en panne est pire que pas de garde-fou.
   */
  it("rend sa place même quand l'appel échoue", async () => {
    fetchMesure(() => {
      throw new Error("coupure réseau");
    });
    for (let i = 0; i < PLAFOND_ATTENDU + 3; i += 1) {
      await expect(printfulGet("/products/71", { apiKey: "test" })).rejects.toThrow();
    }
    expect(appelsEnVol(), "une place a été perdue par un appel en échec").toBe(0);

    // Et le 429, le cas qui se produira pour de vrai.
    vi.unstubAllGlobals();
    fetchMesure(
      () =>
        ({
          status: 429,
          ok: false,
          statusText: "Too Many Requests",
          json: async () => ({ code: 429, error: { reason: "rate limit" } }),
        }) as unknown as Response,
    );
    for (let i = 0; i < PLAFOND_ATTENDU + 3; i += 1) {
      await expect(printfulGet("/products/71", { apiKey: "test" })).rejects.toBeInstanceOf(
        PrintfulApiError,
      );
    }
    expect(appelsEnVol()).toBe(0);
  });

  /**
   * ⚠️ LE PLAFOND NE DOIT PAS DEVENIR UNE FILE D'ATTENTE INFINIE. Vingt-quatre
   * appels de 15 ms passent en quatre vagues : si la mise en file sérialisait
   * tout, une page de catalogue froide prendrait vingt-quatre fois la durée
   * d'un appel au lieu de quatre.
   */
  it("laisse les appels passer par vagues, pas un par un", async () => {
    const mesure = fetchMesure(reponseOk);
    const debut = Date.now();
    await Promise.all(
      Array.from({ length: 24 }, (_, i) => printfulGet(`/products/${i}`, { apiKey: "test" })),
    );
    const duree = Date.now() - debut;

    expect(mesure.appels).toBe(24);
    // Quatre vagues de 15 ms ≈ 60 ms ; on laisse large pour la charge de la CI,
    // mais très en dessous des 360 ms d'une sérialisation complète.
    expect(duree, `24 appels en ${duree} ms — la file sérialise au lieu de plafonner`).toBeLessThan(
      250,
    );
  });
});
