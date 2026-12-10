/**
 * Pied de page : `Footer` composé de la banque, dans la portée sombre (maquette : Pied de page).
 * Lot 1 : les liens vers le studio, la commande d'équipe, la boutique intégrée et le compte sont
 * remplacés par la demande de devis et le contact (Contract SITE-006 § 6).
 */
import Link from "next/link";
import { Footer } from "@luxflow/ui";
import { site, ui } from "@/lib/contenu";
import { Logo } from "./Logo";
import { Nouveautes } from "./Nouveautes";

export function SiteFooter() {
  const { pied } = site;
  return (
    <Footer contained className="lf-night lfx-footer" data-lf-section="Footer" aria-labelledby="pied-titre">
      {/* Les colonnes de la banque sont des h3 : ce h2 masqué les rattache au plan de chaque page. */}
      <h2 id="pied-titre" className="sr-only">{pied.titre}</h2>
      <Footer.Top>
        <Nouveautes />
      </Footer.Top>
      <Footer.Top className="lfx-footer-liens">
        <Footer.Brand>
          <Link href="/" aria-label={ui.menu.logo} className="lfx-header-brand"><Logo /></Link>
          <Footer.Tagline>{site.accroche}</Footer.Tagline>
        </Footer.Brand>
        <Footer.Links>
          {pied.colonnes.map((c) => (
            <Footer.Column key={c.titre} title={c.titre}>
              {c.liens.map((l) => <Footer.Link key={l.label} href={l.href}>{l.label}</Footer.Link>)}
            </Footer.Column>
          ))}
        </Footer.Links>
      </Footer.Top>
      <Footer.Bottom>
        <Footer.Copyright>{pied.copyright}</Footer.Copyright>
        <Footer.Link href={pied.propulse.href}>{pied.propulse.label}</Footer.Link>
      </Footer.Bottom>
    </Footer>
  );
}
