"use client";
/**
 * Le catalogue filtrable (maquette : 2 · Catalogue) : recherche, trois familles de filtres à cases,
 * filtres actifs retirables, tri, compte, grille, état vide. Assemble `SearchInput`, `Checkbox`,
 * `Select`, `Field`, `Badge`, `EmptyState` et `Button` de la banque. `FacetedSearch` de la banque
 * pose sa propre recherche et ses propres cases sans compte par option désactivable ni légende
 * par famille : manque nommé dans TICKETS_BANQUE.md.
 * Retiré (lot 2) : les favoris, qui supposent un compte.
 */
import { useMemo, useState } from "react";
import { Badge, Button, Checkbox, EmptyState, Field, SearchInput, Select } from "@luxflow/ui";
import { catalogue, produits, remplir, techniques, type CodeTechnique } from "@/lib/contenu";
import { CarteProduit } from "./CarteProduit";
import { Croix, Loupe } from "./Pictos";

type Famille = "type" | "impression" | "marque";
const c = catalogue;
const uniques = (v: string[]) => Array.from(new Set(v));
const VALEURS: Record<Famille, string[]> = {
  type: uniques(produits.map((p) => p.type)),
  impression: Object.keys(techniques),
  marque: uniques(produits.map((p) => p.marque)),
};
const libelle = (f: Famille, v: string) => (f === "impression" ? techniques[v as CodeTechnique].nom : v);
const VIDE: Record<Famille, string[]> = { type: [], impression: [], marque: [] };

export function ListeCatalogue() {
  const [q, setQ] = useState("");
  const [tri, setTri] = useState("");
  const [sel, setSel] = useState(VIDE);

  const recherche = q.trim().toLowerCase();
  const correspond = (p: (typeof produits)[number], sauf: Famille | null) =>
    (!recherche || [p.nom, p.ref, p.type, p.marque].join(" ").toLowerCase().includes(recherche)) &&
    (sauf === "type" || !sel.type.length || sel.type.includes(p.type)) &&
    (sauf === "impression" || !sel.impression.length || p.techniques.some((t) => sel.impression.includes(t))) &&
    (sauf === "marque" || !sel.marque.length || sel.marque.includes(p.marque));

  const liste = useMemo(() => {
    const l = produits.filter((p) => correspond(p, null));
    if (tri === "prix-asc") return [...l].sort((a, b) => a.prix - b.prix);
    if (tri === "prix-desc") return [...l].sort((a, b) => b.prix - a.prix);
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `correspond` ne lit que q et sel
  }, [recherche, sel, tri]);

  const basculer = (f: Famille, v: string) =>
    setSel({ ...sel, [f]: sel[f].includes(v) ? sel[f].filter((x) => x !== v) : [...sel[f], v] });
  const compte = (f: Famille, v: string) =>
    produits.filter((p) => correspond(p, f) && (f === "type" ? p.type === v : f === "impression" ? p.techniques.includes(v as CodeTechnique) : p.marque === v)).length;
  const actifs = (Object.keys(sel) as Famille[]).flatMap((f) => sel[f].map((v) => ({ f, v })));
  const toutEffacer = () => { setQ(""); setSel(VIDE); };
  const n = liste.length;

  return (
    <div className="lfx-catalogue">
      <SearchInput
        className="lfx-catalogue-recherche"
        variant="boxed"
        label={c.recherche.libelle}
        placeholder={c.recherche.exemple}
        value={q}
        onValueChange={setQ}
        icon={<Loupe className="icon-sm" />}
      />
      <div className="lfx-catalogue-corps">
        <aside aria-labelledby="filtres-titre" className="lfx-filtres">
          <div className="lfx-filtres-tete">
            <h2 id="filtres-titre" className="lfx-filtres-titre">{c.filtres.titre}</h2>
            {(actifs.length > 0 || recherche) && <button type="button" className="lfx-lien lfx-lien-bouton" onClick={toutEffacer}>{c.filtres.effacer}</button>}
          </div>
          {(["type", "impression", "marque"] as Famille[]).map((f) => (
            <fieldset key={f} className="lfx-famille">
              <legend>{c.filtres[f]}</legend>
              {VALEURS[f].map((v) => (
                <div key={v} className="lfx-option">
                  <Checkbox label={libelle(f, v)} checked={sel[f].includes(v)} onChange={() => basculer(f, v)} />
                  <span className="lfx-option-compte">{compte(f, v)}</span>
                </div>
              ))}
            </fieldset>
          ))}
        </aside>
        <div className="lfx-catalogue-resultats">
          <div className="lfx-catalogue-barre">
            <span aria-live="polite" className="lfx-catalogue-compte">{remplir(n > 1 ? c.compte.plusieurs : c.compte.un, { n })}</span>
            <Field label={c.tri.libelle} className="lfx-tri">
              <Select className="select__control" value={tri} onChange={(e) => setTri(e.target.value)}>
                {c.tri.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>
          </div>
          {actifs.length > 0 && (
            <div role="group" aria-label={c.filtres.actifs} className="lfx-actifs">
              {actifs.map(({ f, v }) => (
                <button key={f + v} type="button" className="lfx-actif" aria-label={remplir(c.filtres.retirer, { label: libelle(f, v) })} onClick={() => basculer(f, v)}>
                  <Badge>{libelle(f, v)}<Croix className="icon-xs" /></Badge>
                </button>
              ))}
            </div>
          )}
          {n === 0 ? (
            <EmptyState role="status" variant="dashed" titleAs="h2" title={c.vide.titre} description={c.vide.texte} action={<Button variant="outline" onClick={toutEffacer}>{c.vide.action}</Button>} />
          ) : (
            <ul className="lfx-liste-nue lfx-grille-produits lfx-grille-produits--3">
              {liste.map((p) => <li key={p.slug}><CarteProduit p={p} avecTechniques /></li>)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
