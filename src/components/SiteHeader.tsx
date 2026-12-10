"use client";
/**
 * En-tête sombre + menu mobile (maquette : composant En-tête) : `Navbar` de la banque, liens Next
 * (`linkAs`), menu replié sous 1 024 px (`collapseBelow="lg"`). Les mesures de la maquette (hauteur
 * 72 px, conteneur du site, liens en pilule, bouton du menu cerclé) sont posées par les jetons
 * `--lf-navbar-*` dans `.lfx-header` (theme/luxprint.css) ; les liens au centre par `linksAlign`.
 * Lot 1 (Contract SITE-006 § 6) : « Personnaliser », « Commande d'équipe », « Boutique intégrée »,
 * « Mon compte » et « Panier » sont retirés ; à leur place, la demande de devis.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, Navbar } from "@luxflow/ui";
import { site, ui } from "@/lib/contenu";
import { Logo } from "./Logo";

export function SiteHeader() {
  const chemin = usePathname();
  const actif = (href: string) => chemin === href || chemin.startsWith(`${href}/`);

  return (
    <Navbar
      className="lf-night lfx-header"
      data-lf-section="Header"
      linkAs={Link}
      collapseBelow="lg"
      linksAlign="center"
      toggleLabel={ui.menu.bouton}
      navLabel={ui.menu.principal}
      logo={<Logo />}
      logoHref="/"
      links={site.nav.map((l) => ({ label: l.label, href: l.href, active: actif(l.href) }))}
      actions={<Button href={site.cta.href} size="md">{site.cta.label}</Button>}
    />
  );
}
