"use client";
/**
 * Le formulaire de contact (maquette : 6 · Contact) : `Field`, `Input`, `Select`, `Textarea`,
 * `Button` de la banque ; envoi par `@luxflow/contacts/client`, origine `contact`.
 * Lit `?sujet=` et `?produit=` : les boutons « Demander un devis pour ce produit » des fiches
 * arrivent ici avec le sujet choisi et le produit nommé.
 */
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, Select, Stack, Textarea } from "@luxflow/ui";
import { ChampPiege, emailValide, useEnvoiDemande } from "@luxflow/contacts/client";
import { contact as c, produitParSlug, remplir, ui } from "@/lib/contenu";
import { DemandeEnErreur, DemandeRecue } from "./EtatDemande";

export function FormulaireContact() {
  const params = useSearchParams();
  const sujetDepart = c.sujets.some((s) => s.value === params.get("sujet")) ? params.get("sujet")! : "";
  const produit = produitParSlug(params.get("produit") ?? "");
  const vide = { nom: "", email: "", entreprise: "", sujet: sujetDepart, message: "" };
  const [f, setF] = useState(vide);
  const [essaye, setEssaye] = useState(false);
  const { etat, envoyer, recommencer, piege, setPiege } = useEnvoiDemande();

  const manque = Math.max(0, c.minimum - f.message.trim().length);
  const erreurs = {
    nom: f.nom.trim() ? undefined : c.erreurs.nom,
    email: emailValide(f.email) ? undefined : c.erreurs.email,
    sujet: f.sujet ? undefined : c.erreurs.sujet,
    message: manque ? remplir(c.aide.encore, { n: manque }) : undefined,
  };
  const montrer = (k: keyof typeof erreurs) => (essaye ? erreurs[k] : undefined);
  const set = (k: keyof typeof vide) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  function soumettre(e: FormEvent) {
    e.preventDefault();
    if (Object.values(erreurs).some(Boolean)) { setEssaye(true); return; }
    /* La route traduit le sujet en libellé pour le récapitulatif (src/app/api/demande/route.ts). */
    const details = { sujet: f.sujet, ...(produit ? { produit: `${produit.nom} (${produit.ref})` } : {}) };
    void envoyer({ origine: "contact", nom: f.nom, email: f.email, entreprise: f.entreprise, message: f.message, details });
  }

  if (etat === "recue") {
    return (
      <DemandeRecue textes={{ titre: remplir(c.recue.titre, { nom: f.nom.trim() }), texte: remplir(c.recue.texte, { email: f.email.trim() }) }}>
        <Button variant="outline" onClick={() => { recommencer(); setF({ ...vide, sujet: "" }); setEssaye(false); }}>{c.encore}</Button>
      </DemandeRecue>
    );
  }
  if (etat === "erreur") return <DemandeEnErreur textes={c.erreur}><Button variant="outline" onClick={recommencer}>{c.erreur.reessayer}</Button></DemandeEnErreur>;

  return (
    <form onSubmit={soumettre} noValidate aria-label={c.aria}>
      <Stack gap="md">
        <div className="lfx-form-ligne">
          <Field label={c.champs.nom} required error={montrer("nom")}><Input type="text" autoComplete="name" value={f.nom} onChange={set("nom")} /></Field>
          <Field label={c.champs.email} required error={montrer("email")}><Input type="email" autoComplete="email" value={f.email} onChange={set("email")} /></Field>
        </div>
        <div className="lfx-form-ligne">
          <Field label={c.champs.entreprise}><Input type="text" autoComplete="organization" value={f.entreprise} onChange={set("entreprise")} /></Field>
          <Field label={c.champs.sujet} required error={montrer("sujet")}>
            <Select className="select__control" value={f.sujet} onChange={set("sujet")}>
              <option value="">{c.champs.sujetVide}</option>
              {c.sujets.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </Select>
          </Field>
        </div>
        {produit && <Field label={c.champs.produit}><Input type="text" readOnly value={`${produit.nom} (${produit.ref})`} /></Field>}
        <Field label={c.champs.message} required error={montrer("message")} help={essaye ? undefined : manque ? remplir(c.aide.encore, { n: manque }) : c.aide.assez}>
          <Textarea rows={6} value={f.message} onChange={set("message")} />
        </Field>
        <ChampPiege valeur={piege} changer={setPiege} libelle={ui.envoi.piege} />
        <div><Button type="submit" size="lg" loading={etat === "envoi"}>{c.envoyer}</Button></div>
      </Stack>
    </form>
  );
}
