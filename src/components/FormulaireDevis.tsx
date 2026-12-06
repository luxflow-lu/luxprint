"use client";
/**
 * « Une commande en volume ? » (maquette : Catalogue, bloc #devis). `Field` / `Input` / `Textarea` /
 * `Button` de la banque ; envoi par `@luxflow/contacts/client`, origine `devis`.
 * Ajout au formulaire de la maquette : le nom (le paquet l'exige, et on répond à quelqu'un).
 */
import { useState, type FormEvent } from "react";
import { Button, Field, Input, Stack, Textarea } from "@luxflow/ui";
import { ChampPiege, emailValide, useEnvoiDemande } from "@luxflow/contacts/client";
import { catalogue, remplir, ui } from "@/lib/contenu";
import { DemandeEnErreur, DemandeRecue } from "./EtatDemande";

const d = catalogue.devis;
const VIDE = { entreprise: "", nom: "", email: "", besoin: "" };

export function FormulaireDevis() {
  const [f, setF] = useState(VIDE);
  const [essaye, setEssaye] = useState(false);
  const { etat, envoyer, recommencer, piege, setPiege } = useEnvoiDemande();
  const erreurs = {
    nom: f.nom.trim() ? undefined : d.erreurs.nom,
    email: emailValide(f.email) ? undefined : d.erreurs.email,
    besoin: f.besoin.trim().length >= 5 ? undefined : d.erreurs.besoin,
  };
  const montrer = (k: keyof typeof erreurs) => (essaye ? erreurs[k] : undefined);
  const set = (k: keyof typeof VIDE) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  function soumettre(e: FormEvent) {
    e.preventDefault();
    if (Object.values(erreurs).some(Boolean)) { setEssaye(true); return; }
    void envoyer({ origine: "devis", nom: f.nom, email: f.email, entreprise: f.entreprise, message: f.besoin });
  }

  if (etat === "recue") {
    return (
      <DemandeRecue textes={{ titre: d.recue.titre, texte: remplir(d.recue.texte, { email: f.email }) }}>
        <Button variant="outline" onClick={() => { recommencer(); setF(VIDE); setEssaye(false); }}>{d.encore}</Button>
      </DemandeRecue>
    );
  }
  if (etat === "erreur") {
    return <DemandeEnErreur textes={d.erreur}><Button variant="outline" onClick={recommencer}>{d.erreur.reessayer}</Button></DemandeEnErreur>;
  }
  return (
    <form onSubmit={soumettre} noValidate aria-label={d.aria} className="lfx-devis-form">
      <Stack gap="md">
        <div className="lfx-form-ligne">
          <Field label={d.champs.entreprise}><Input type="text" autoComplete="organization" value={f.entreprise} onChange={set("entreprise")} /></Field>
          <Field label={d.champs.nom} error={montrer("nom")}><Input type="text" autoComplete="name" value={f.nom} onChange={set("nom")} /></Field>
        </div>
        <Field label={d.champs.email} error={montrer("email")}><Input type="email" autoComplete="email" value={f.email} onChange={set("email")} /></Field>
        <Field label={d.champs.besoin} error={montrer("besoin")}><Textarea rows={3} placeholder={d.champs.exemple} value={f.besoin} onChange={set("besoin")} /></Field>
        <ChampPiege valeur={piege} changer={setPiege} libelle={ui.envoi.piege} />
        <div><Button type="submit" size="lg" loading={etat === "envoi"}>{etat === "envoi" ? d.envoi : d.envoyer}</Button></div>
      </Stack>
    </form>
  );
}
