"use client";
/**
 * La commande d'équipe (maquette : écran Equipe), niveau 1 : le responsable saisit tout.
 *
 * Trois cartes (le produit, les tailles, la livraison), les coordonnées, et le récapitulatif sombre.
 * Le domaine (validation, import, répartition) vient de `lib/commerce/equipe.ts`, testé à part.
 *
 * ⚠️ Écarts assumés à la maquette, tant que le panier et le paiement n'existent pas (lot 2.3) :
 *   • la commande part en DEMANDE DE DEVIS (origine `equipe`), pas dans un panier ;
 *   • le produit se choisit dans le catalogue (la maquette montre « vos créations », qui exigent un
 *     compte) ; aucun prix de port ni palier n'est inventé : « chiffré dans le devis », « [à confirmer] » ;
 *   • l'estimation multiplie le prix catalogue « dès » : elle se dit estimation.
 */
import { useMemo, useState, type FormEvent } from "react";
import { Badge, Button, Card, Checkbox, Field, FileUpload, Heading, Input, QuantitySelector, Radio, Select, Stack, Textarea, ToggleButton } from "@luxflow/ui";
import { ChampPiege, emailValide, useEnvoiDemande } from "@luxflow/contacts/client";
import { equipe as e, euros, produits, remplir, ui, type Produit } from "@/lib/contenu";
import { erreursLigne, importerListe, nombreDePieces, QUANTITE_MAX_LIGNE, repartitionParTaille, type LignePersonne, type Saisie } from "@/lib/commerce/equipe";
import { messageDevisEquipe } from "@/lib/commerce/devis-equipe";
import { DemandeEnErreur, DemandeRecue } from "./EtatDemande";
import { VisuelProduit } from "./VisuelProduit";

/** Les types qu'on porte : ils ont des tailles. Les autres sont en taille unique. */
const TEXTILE = new Set(["T-shirts", "Manches longues", "Hoodies", "Sweatshirts"]);
/** Tailles par défaut d'un textile dont la fiche n'en déclare pas : les vraies viendront de Printful (lot 2.1). */
const TAILLES_TEXTILE = ["S", "M", "L", "XL", "2XL", "3XL"];
/** Ce qui se commande pour une équipe (pas les posters, stickers ni coques). */
const POUR_EQUIPE = new Set([...TEXTILE, "Bonnets", "Tote bags", "Mugs"]);

export const produitsEquipe = produits.filter((p) => POUR_EQUIPE.has(p.type));

function taillesDe(p: Produit): string[] {
  if (p.tailles?.length) return p.tailles.filter((t) => TAILLES_TEXTILE.includes(t));
  return TEXTILE.has(p.type) ? TAILLES_TEXTILE : [e.tailles.uniqueLibelle];
}

interface Ligne extends LignePersonne { id: number }
const ligneVide = (id: number, tailles: string[]): Ligne => ({ id, nom: "", taille: tailles.length === 1 ? tailles[0]! : "", quantite: 1 });
const COORD_VIDE = { entreprise: "", nom: "", email: "", message: "" };

export function CommandeEquipe({ produitInitial }: { produitInitial?: string }) {
  const depart = produitsEquipe.find((p) => p.slug === produitInitial) ?? produitsEquipe.find((p) => p.type === "Hoodies") ?? produitsEquipe[0]!;
  const [slug, setSlug] = useState(depart.slug);
  const p = produitsEquipe.find((x) => x.slug === slug) ?? depart;
  const tailles = useMemo(() => taillesDe(p), [p]);
  const unique = tailles.length === 1;

  const [saisie, setSaisie] = useState<Saisie>("personne");
  const [seq, setSeq] = useState(4);
  const [lignes, setLignes] = useState<Ligne[]>(() => [1, 2, 3].map((id) => ligneVide(id, taillesDe(depart))));
  const [grille, setGrille] = useState<Record<string, number>>({});
  const [nominatif, setNominatif] = useState(false);
  const [livraison, setLivraison] = useState<"groupee" | "individuelle">("groupee");
  const [coord, setCoord] = useState(COORD_VIDE);
  const [essaye, setEssaye] = useState(false);
  const [import_, setImport] = useState<{ ok: boolean; texte: string } | null>(null);
  const { etat, envoyer, recommencer, piege, setPiege } = useEnvoiDemande();

  // La liste effective : en saisie par taille, une ligne anonyme par taille.
  const effectives: LignePersonne[] = saisie === "personne"
    ? lignes.map(({ nom, taille, quantite, texteNominatif }) => ({ nom, taille, quantite, ...(nominatif && texteNominatif ? { texteNominatif } : {}) }))
    : tailles.map((t) => ({ nom: "", taille: t, quantite: grille[t] ?? 0 })).filter((l) => l.quantite > 0);
  const pieces = nombreDePieces(effectives);
  const repartition = repartitionParTaille(effectives, tailles);
  const erreursParLigne = new Map(lignes.map((l) => [l.id, saisie === "personne" ? erreursLigne(l, tailles, "personne") : []]));
  const lignesFausses = [...erreursParLigne.values()].some((x) => x.length > 0);
  const erreursCoord = {
    nom: coord.nom.trim() ? undefined : e.coordonnees.erreurs.nom,
    email: emailValide(coord.email) ? undefined : e.coordonnees.erreurs.email,
  };

  function changerProduit(nouveau: string) {
    const q = produitsEquipe.find((x) => x.slug === nouveau);
    if (!q) return;
    const t = taillesDe(q);
    setSlug(nouveau);
    // Une taille qui n'existe pas pour le nouveau produit est vidée, pas gardée en silence.
    setLignes((ls) => ls.map((l) => ({ ...l, taille: t.includes(l.taille) ? l.taille : t.length === 1 ? t[0]! : "" })));
    setGrille({});
  }
  const majLigne = (id: number, patch: Partial<Ligne>) => setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const ajouter = () => { setLignes((ls) => [...ls, ligneVide(seq, tailles)]); setSeq(seq + 1); };

  async function importer(fichiers: File[]) {
    const fichier = fichiers[0];
    if (!fichier) return;
    const r = importerListe(await fichier.text(), tailles);
    if (r.lignes.length === 0) { setImport({ ok: false, texte: e.tailles.rien }); return; }
    const debut = seq;
    // Les lignes vides de départ sont remplacées, pas gardées sous la liste importée.
    setLignes((ls) => [...ls.filter((l) => l.nom.trim() || l.taille && !unique), ...r.lignes.map((l, i) => ({ ...l, id: debut + i }))]);
    setSeq(debut + r.lignes.length);
    if (r.lignes.some((l) => l.texteNominatif)) setNominatif(true);
    const msg = remplir(e.tailles.importees, { n: r.lignes.length });
    setImport({
      ok: r.ignorees.length === 0,
      texte: r.ignorees.length ? `${msg} ${remplir(e.tailles.ignorees, { n: r.ignorees.length, lignes: r.ignorees.map((x) => x.numero).join(", ") })}` : msg,
    });
  }

  function soumettre(ev: FormEvent) {
    ev.preventDefault();
    if (lignesFausses || pieces === 0 || erreursCoord.nom || erreursCoord.email) { setEssaye(true); return; }
    const libSaisie = saisie === "personne" ? e.tailles.saisie.personne : e.tailles.saisie.taille;
    const libLivraison = livraison === "groupee" ? e.livraison.groupee.titre : e.livraison.individuelle.titre;
    void envoyer({
      origine: "equipe",
      nom: coord.nom,
      email: coord.email,
      entreprise: coord.entreprise,
      message: messageDevisEquipe({
        textes: e.message,
        produit: { nom: p.nom, ref: p.ref },
        saisie: libSaisie.toLowerCase(),
        livraison: libLivraison.toLowerCase(),
        tailles,
        lignes: effectives,
        nominative: saisie === "personne",
        precisions: coord.message,
      }),
      details: { produit: `${p.nom} (${p.ref})`, pieces, saisie: libSaisie, livraison: libLivraison },
    });
  }

  if (etat === "recue") {
    return (
      <Card padding="lg" className="lfx-equipe-fin">
        <DemandeRecue textes={{ titre: e.recap.recue.titre, texte: remplir(e.recap.recue.texte, { email: coord.email }) }}>
          <Button variant="outline" onClick={() => { recommencer(); setCoord(COORD_VIDE); setEssaye(false); }}>{e.recap.encore}</Button>
        </DemandeRecue>
      </Card>
    );
  }

  const nomErreur = (l: Ligne, k: "nom" | "taille" | "texte") => essaye && erreursParLigne.get(l.id)?.includes(k);

  return (
    <form className="lfx-equipe-page" onSubmit={soumettre} noValidate>
      <div className="lfx-equipe-etapes">
        <Card padding="lg" className="lfx-equipe-carte" aria-labelledby="eq-1">
          <div className="lfx-equipe-tete-carte"><span className="lfx-etape-num" aria-hidden="true">1</span><Heading level={2} id="eq-1" className="lfx-equipe-h2">{e.produit.titre}</Heading></div>
          <div className="lfx-equipe-produit">
            <span className="lfx-equipe-vignette"><VisuelProduit forme={p.forme} teinte={p.teinte} /></span>
            <Field label={e.produit.aria}>
              <Select control value={slug} onChange={(ev) => changerProduit(ev.target.value)}>
                {produitsEquipe.map((x) => <option key={x.slug} value={x.slug}>{x.nom} · {remplir(e.produit.aPartirDe, { prix: euros(x.prix) })}</option>)}
              </Select>
            </Field>
          </div>
          <a className="lfx-lien lfx-equipe-lien" href={e.produit.autre.href}>{e.produit.autre.label}</a>
        </Card>

        <Card padding="lg" className="lfx-equipe-carte" aria-labelledby="eq-2">
          <div className="lfx-equipe-tete-carte lfx-equipe-tete-carte--entre">
            <div className="lfx-equipe-tete-carte"><span className="lfx-etape-num" aria-hidden="true">2</span><Heading level={2} id="eq-2" className="lfx-equipe-h2">{e.tailles.titre}</Heading></div>
            <ToggleButton
              label={e.tailles.saisie.aria}
              value={saisie}
              onChange={(v) => { setSaisie(v as Saisie); if (v === "taille") setLivraison("groupee"); }}
              options={[{ value: "personne", label: e.tailles.saisie.personne }, { value: "taille", label: e.tailles.saisie.taille }]}
            />
          </div>

          {saisie === "personne" ? (
            <Stack gap="sm">
              <Checkbox label={e.tailles.nominatif.label} checked={nominatif} onChange={(ev) => setNominatif(ev.target.checked)} />
              {nominatif && <p className="lfx-note">{e.tailles.nominatif.aide}</p>}
              <div className={`lfx-equipe-entetes${nominatif ? " lfx-equipe-entetes--texte" : ""}`} aria-hidden="true">
                <span>{e.tailles.colonnes.nom}</span>{nominatif && <span>{e.tailles.colonnes.texte}</span>}<span>{e.tailles.colonnes.taille}</span><span>{e.tailles.colonnes.quantite}</span><span />
              </div>
              <ul className="lfx-liste-nue lfx-equipe-lignes">
                {lignes.map((l, i) => {
                  const n = i + 1;
                  return (
                    <li key={l.id} className={`lfx-equipe-ligne${nominatif ? " lfx-equipe-ligne--texte" : ""}`}>
                      <Field error={nomErreur(l, "nom") ? e.tailles.erreurs.nom : undefined}>
                        <Input aria-label={remplir(e.tailles.nomAria, { n })} placeholder={e.tailles.nomPlaceholder} value={l.nom} maxLength={80} onChange={(ev) => majLigne(l.id, { nom: ev.target.value })} />
                      </Field>
                      {nominatif && (
                        <Field error={nomErreur(l, "texte") ? e.tailles.erreurs.texte : undefined}>
                          <Input aria-label={remplir(e.tailles.texteAria, { n })} placeholder={e.tailles.textePlaceholder} value={l.texteNominatif ?? ""} maxLength={40} onChange={(ev) => majLigne(l.id, { texteNominatif: ev.target.value })} />
                        </Field>
                      )}
                      <Field error={nomErreur(l, "taille") ? e.tailles.erreurs.taille : undefined}>
                        <Select control aria-label={remplir(e.tailles.tailleAria, { n })} value={l.taille} onChange={(ev) => majLigne(l.id, { taille: ev.target.value })}>
                          {!unique && <option value="">{e.tailles.choisir}</option>}
                          {tailles.map((t) => <option key={t} value={t}>{t}</option>)}
                        </Select>
                      </Field>
                      <QuantitySelector value={l.quantite} min={1} max={QUANTITE_MAX_LIGNE} onChange={(q) => majLigne(l.id, { quantite: q })}
                        decreaseLabel={e.tailles.diminuer} increaseLabel={e.tailles.augmenter} itemLabel={remplir(e.tailles.quantiteAria, { n })} />
                      <Button type="button" variant="ghost" aria-label={remplir(e.tailles.supprimer, { n })} onClick={() => setLignes((ls) => ls.filter((x) => x.id !== l.id))} className="lfx-equipe-suppr">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /></svg>
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <div className="lfx-equipe-actions">
                <Button type="button" variant="outline" onClick={ajouter}>{e.tailles.ajouter}</Button>
              </div>
              <FileUpload
                className="lfx-equipe-import"
                accept=".csv,.txt,.tsv,text/csv,text/plain"
                aria-label={e.tailles.importer}
                buttonLabel={e.tailles.importer}
                dropLabel={e.tailles.deposer}
                info={false}
                onFiles={importer}
              />
              <p className="lfx-note">{e.tailles.format}</p>
              {import_ && <p className={`lfx-note lfx-equipe-import-${import_.ok ? "ok" : "ko"}`} role="status">{import_.texte}</p>}
            </Stack>
          ) : (
            <Stack gap="sm">
              <ul className="lfx-liste-nue lfx-equipe-grille">
                {tailles.map((t) => (
                  <li key={t} className="lfx-equipe-case">
                    <span className="lfx-equipe-case-taille">{t}</span>
                    <QuantitySelector value={grille[t] ?? 0} min={0} max={500} onChange={(q) => setGrille({ ...grille, [t]: q })}
                      decreaseLabel={e.tailles.diminuer} increaseLabel={e.tailles.augmenter} itemLabel={remplir(e.tailles.quantiteTailleAria, { taille: t })} />
                  </li>
                ))}
              </ul>
              <p className="lfx-note">{e.tailles.parTailleAide}</p>
            </Stack>
          )}
        </Card>

        <Card padding="lg" className="lfx-equipe-carte" aria-labelledby="eq-3">
          <div className="lfx-equipe-tete-carte"><span className="lfx-etape-num" aria-hidden="true">3</span><Heading level={2} id="eq-3" className="lfx-equipe-h2">{e.livraison.titre}</Heading></div>
          <fieldset className="lfx-groupe lfx-equipe-livraison">
            <legend className="sr-only">{e.livraison.titre}</legend>
            <label className="lfx-equipe-option">
              <Radio name="livraison" checked={livraison === "groupee"} onChange={() => setLivraison("groupee")} />
              <span><strong>{e.livraison.groupee.titre}</strong><span className="lfx-note">{e.livraison.groupee.texte}</span></span>
            </label>
            <label className="lfx-equipe-option">
              <Radio name="livraison" checked={livraison === "individuelle"} disabled={saisie === "taille"} onChange={() => setLivraison("individuelle")} />
              <span><strong>{e.livraison.individuelle.titre}</strong><span className="lfx-note">{saisie === "taille" ? e.livraison.individuelleIndisponible : e.livraison.individuelle.texte}</span></span>
            </label>
          </fieldset>
        </Card>

        <Card padding="lg" className="lfx-equipe-carte" aria-labelledby="eq-4">
          <div className="lfx-equipe-tete-carte"><span className="lfx-etape-num" aria-hidden="true">4</span><Heading level={2} id="eq-4" className="lfx-equipe-h2">{e.coordonnees.titre}</Heading></div>
          <Stack gap="md">
            <div className="lfx-form-ligne">
              <Field label={e.coordonnees.champs.entreprise}><Input autoComplete="organization" value={coord.entreprise} onChange={(ev) => setCoord({ ...coord, entreprise: ev.target.value })} /></Field>
              <Field label={e.coordonnees.champs.nom} error={essaye ? erreursCoord.nom : undefined}><Input autoComplete="name" value={coord.nom} onChange={(ev) => setCoord({ ...coord, nom: ev.target.value })} /></Field>
            </div>
            <Field label={e.coordonnees.champs.email} error={essaye ? erreursCoord.email : undefined}><Input type="email" autoComplete="email" value={coord.email} onChange={(ev) => setCoord({ ...coord, email: ev.target.value })} /></Field>
            <Field label={e.coordonnees.champs.message} help={e.coordonnees.logo}><Textarea rows={3} placeholder={e.coordonnees.exemple} value={coord.message} onChange={(ev) => setCoord({ ...coord, message: ev.target.value })} /></Field>
            <ChampPiege valeur={piege} changer={setPiege} libelle={ui.envoi.piege} />
          </Stack>
        </Card>
      </div>

      <aside className="lf-night lfx-equipe-recap" aria-labelledby="eq-recap">
        <Heading level={2} id="eq-recap" className="lfx-carte-titre">{e.recap.titre}</Heading>
        <div className="lfx-equipe-recap-produit">
          <span className="lfx-equipe-recap-vignette"><VisuelProduit forme={p.forme} teinte={p.teinte} /></span>
          <span><strong>{p.nom}</strong><span className="lfx-note">{p.ref}</span></span>
        </div>
        {repartition.length > 0 && (
          <ul className="lfx-liste-nue lfx-equipe-puces" aria-label={e.tailles.titre}>
            {repartition.map((r) => <li key={r.taille}><Badge>{r.taille} × {r.quantite}</Badge></li>)}
          </ul>
        )}
        <dl className="lfx-equipe-chiffres">
          <div><dt>{remplir(e.recap.pieces, { n: pieces })}</dt><dd>{remplir(e.recap.unitaire, { prix: euros(p.prix) })}</dd></div>
          <div><dt>{e.recap.degressif}</dt><dd>{e.recap.degressifValeur}</dd></div>
          <div><dt>{e.recap.livraison}</dt><dd>{e.recap.livraisonValeur}</dd></div>
        </dl>
        <div className="lfx-equipe-total">
          <span>{e.recap.total}</span>
          <span className="lfx-equipe-total-valeur">{euros(p.prix * pieces)}</span>
        </div>
        <p className="lfx-note">{e.recap.totalNote}</p>
        {essaye && lignesFausses && <p className="field-error" role="alert">{e.recap.erreurLignes}</p>}
        {essaye && pieces === 0 && <p className="field-error" role="alert">{e.recap.erreurPieces}</p>}
        {etat === "erreur" ? (
          <DemandeEnErreur textes={e.recap.erreur}><Button type="button" variant="outline" onClick={recommencer}>{e.recap.erreur.reessayer}</Button></DemandeEnErreur>
        ) : (
          <Button type="submit" size="lg" fullWidth loading={etat === "envoi"}>{etat === "envoi" ? e.recap.envoi : e.recap.envoyer}</Button>
        )}
      </aside>
    </form>
  );
}
