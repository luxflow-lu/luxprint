/**
 * POST /api/demande — reçoit les formulaires du site (@luxflow/contacts), écrit la demande en base,
 * puis envoie deux e-mails (@luxflow/email) : la notification à DEMANDES_DESTINATAIRE, et l'accusé
 * (ou la confirmation d'inscription) à la personne qui a écrit. Même chaîne que luxflow.lu.
 *
 * Origines : `contact` (/contact), `devis` (bloc « Une commande en volume ? » du catalogue),
 * `equipe` (commande d'équipe de /equipe, partie en demande de devis tant que le paiement n'existe pas),
 * `nouveautes` (inscription du pied de page : l'adresse seule, le message n'est pas demandé).
 *
 * Variables d'environnement (serveur seulement, voir .env.example) :
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   la base — sans elles, la route répond 503
 *   RESEND_API_KEY, EMAIL_EXPEDITEUR           l'envoi — sans elles, la demande est écrite, pas notifiée
 *   DEMANDES_DESTINATAIRE                      qui reçoit les notifications
 */
import { creerDepot, creerRouteDemande, type Demande, type ValeurDetail } from "@luxflow/contacts";
import { composerCourriel, creerEnvoi } from "@luxflow/email";
import { contact, courriels, remplir, site } from "@/lib/contenu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const n = courriels.notification;
const texte = (v: ValeurDetail | undefined) => (Array.isArray(v) ? v.join(", ") : v === undefined ? "" : String(v));
const libelleOrigine = (o: string) => (courriels.origines as Record<string, string>)[o] ?? o;
const libelleSujet = (s: string) => contact.sujets.find((x) => x.value === s)?.label ?? s;
const hote = new URL(site.url).host;
const HOTES = [hote, `www.${hote}`, ...(process.env.DEMANDES_HOTES_EN_PLUS?.split(",").map((h) => h.trim()).filter(Boolean) ?? [])];
const marque = { nom: site.nom, site: site.url };

/** Le récapitulatif d'une demande, ligne par ligne : le même dans les deux e-mails. */
function recapitulatif(d: Demande): [string, string][] {
  const l: [string, string][] = [[n.champs.origine, libelleOrigine(d.origine)], [n.champs.nom, d.nom], [n.champs.email, d.email]];
  if (d.entreprise) l.push([n.champs.entreprise, d.entreprise]);
  if (d.details.sujet) l.push([n.champs.sujet, libelleSujet(texte(d.details.sujet))]);
  if (d.details.produit) l.push([n.champs.produit, texte(d.details.produit)]);
  if (d.details.pieces) l.push([n.champs.pieces, texte(d.details.pieces)]);
  if (d.details.livraison) l.push([n.champs.livraison, texte(d.details.livraison)]);
  return l;
}

const envoyer = creerEnvoi({
  cleApi: process.env.RESEND_API_KEY,
  expediteur: { nom: site.nom, adresse: process.env.EMAIL_EXPEDITEUR ?? "" },
});

export const POST = creerRouteDemande({
  origines: { contact: { messageObligatoire: true }, devis: { messageObligatoire: true }, equipe: { messageObligatoire: true }, nouveautes: {} },
  depot: creerDepot({ url: process.env.SUPABASE_URL, cleService: process.env.SUPABASE_SERVICE_ROLE_KEY }),
  hotes: HOTES,
  async notifier(d, enregistree) {
    const destinataire = process.env.DEMANDES_DESTINATAIRE;
    const lignes = recapitulatif(d);
    const origine = libelleOrigine(d.origine);
    const bloc = d.message ? { bloc: { libelle: n.message, texte: d.message } } : {};

    const interne = composerCourriel(
      {
        apercu: remplir(n.apercu, { origine, nom: d.nom }),
        titre: remplir(n.titre, { origine, qui: d.entreprise ?? d.nom }),
        paragraphes: enregistree.contactConnu ? [n.contactConnu] : [],
        lignes,
        ...bloc,
      },
      marque,
      courriels.theme,
    );

    const inscription = d.origine === "nouveautes";
    const a = courriels.accuse;
    const i = courriels.inscription;
    const reponse = inscription
      ? composerCourriel({ apercu: i.texte, titre: i.titre, paragraphes: [i.texte], pied: [i.pied] }, marque, courriels.theme)
      : composerCourriel(
          { apercu: a.texte, titre: a.titre, paragraphes: [remplir(a.bonjour, { nom: d.nom }), a.texte, a.recap], lignes, ...bloc, pied: [a.pied] },
          marque,
          courriels.theme,
        );

    const [r1, r2] = await Promise.all([
      destinataire
        ? envoyer({ a: destinataire, sujet: remplir(n.titre, { origine, qui: d.entreprise ?? d.nom }), ...interne, repondreA: d.email, etiquettes: { origine: d.origine } })
        : Promise.resolve({ ok: false as const, raison: "destinataire_invalide" as const }),
      envoyer({ a: d.email, sujet: inscription ? i.sujet : a.sujet, ...reponse, ...(destinataire ? { repondreA: destinataire } : {}), etiquettes: { origine: d.origine, type: "accuse" } }),
    ]);
    if (!r1.ok) console.error(`[demande] notification interne non partie : ${r1.raison}`);
    if (!r2.ok) console.error(`[demande] accusé non parti : ${r2.raison}`);
    return r1.ok && r2.ok;
  },
});
