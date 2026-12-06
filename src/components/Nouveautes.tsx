"use client";
/**
 * Inscription aux nouveautés du pied de page (maquette : Pied de page). Assemble les sous-composants
 * `Footer.Newsletter / Text / Form / Input / Button` de la banque ; l'envoi passe par
 * `@luxflow/contacts/client` (origine `nouveautes`) : « c'est noté » n'existe que sur la réponse du serveur.
 */
import { useState, type FormEvent } from "react";
import { Footer } from "@luxflow/ui";
import { ChampPiege, emailValide, useEnvoiDemande } from "@luxflow/contacts/client";
import { remplir, site, ui } from "@/lib/contenu";

const t = site.pied.nouveautes;

export function Nouveautes() {
  const [email, setEmail] = useState("");
  const [essaye, setEssaye] = useState(false);
  const { etat, envoyer, piege, setPiege } = useEnvoiDemande();
  const invalide = essaye && !emailValide(email);

  function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!emailValide(email)) { setEssaye(true); return; }
    void envoyer({ origine: "nouveautes", nom: email.trim(), email: email.trim() });
  }

  return (
    <Footer.Newsletter className="lfx-nouveautes">
      <div className="lfx-nouveautes-textes">
        <p className="lfx-nouveautes-titre">{t.titre}</p>
        <Footer.Text>{t.texte}</Footer.Text>
      </div>
      {etat === "recue" ? (
        <p role="status" className="lfx-nouveautes-etat">{remplir(t.recue, { email: email.trim() })}</p>
      ) : (
        <div className="lfx-nouveautes-saisie">
          <Footer.Form onSubmit={soumettre} noValidate aria-label={t.titre}>
            <label htmlFor="nouveautes-email" className="sr-only">{t.libelle}</label>
            <Footer.Input
              id="nouveautes-email"
              type="email"
              autoComplete="email"
              placeholder={t.exemple}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={invalide || undefined}
              aria-describedby={invalide ? "nouveautes-erreur" : undefined}
            />
            <ChampPiege valeur={piege} changer={setPiege} libelle={ui.envoi.piege} />
            <Footer.Button type="submit" disabled={etat === "envoi"}>{t.bouton}</Footer.Button>
          </Footer.Form>
          {invalide && <p id="nouveautes-erreur" className="field-error">{t.erreur}</p>}
          {etat === "erreur" && <p role="alert" className="field-error">{remplir(t.echec, { email: site.email })}</p>}
        </div>
      )}
    </Footer.Newsletter>
  );
}
