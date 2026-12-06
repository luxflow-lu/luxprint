"use client";
/**
 * En-tête sombre + menu mobile (maquette : composant En-tête). Assemble `Container`, `Flex`, `Stack`
 * et `Button` de la banque ; la section Header de la banque n'a pas de menu mobile → extension `lfx-header`.
 * Lot 1 (Contract SITE-006 § 6) : « Personnaliser », « Commande d'équipe », « Boutique intégrée »,
 * « Mon compte » et « Panier » sont retirés ; à leur place, la demande de devis.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Container, Flex, Stack } from "@luxflow/ui";
import { site, ui } from "@/lib/contenu";
import { Logo } from "./Logo";
import { Croix, Menu } from "./Pictos";

export function SiteHeader() {
  const m = ui.menu;
  const [ouvert, setOuvert] = useState(false);
  const chemin = usePathname();
  useEffect(() => setOuvert(false), [chemin]);
  const actif = (href: string) => (chemin === href || chemin.startsWith(`${href}/`) ? "page" : undefined);

  return (
    <header className="lfx-header lf-night" data-lf-section="Header">
      <Container size="xl">
        <Flex align="center" justify="between" gap="lg" className="lfx-header-barre">
          <Link href="/" aria-label={m.logo} className="lfx-header-brand"><Logo /></Link>
          <nav className="lfx-nav-desktop" aria-label={m.principal}>
            {site.nav.map((l) => (
              <Link key={l.href} className="lfx-nav-link" href={l.href} aria-current={actif(l.href)}>{l.label}</Link>
            ))}
          </nav>
          <Stack direction="horizontal" align="center" gap="xs">
            <Button href={site.cta.href} size="md" className="lfx-nav-desktop">{site.cta.label}</Button>
            <button
              type="button"
              className="lfx-burger"
              onClick={() => setOuvert((o) => !o)}
              aria-expanded={ouvert}
              aria-controls="menu-mobile"
              aria-label={ouvert ? m.fermer : m.ouvrir}
            >
              {ouvert ? <Croix className="icon-sm" /> : <Menu className="icon-sm" />}
            </button>
          </Stack>
        </Flex>
      </Container>
      {ouvert && (
        <nav id="menu-mobile" className="lfx-menu-mobile" aria-label={m.mobile}>
          <Link href="/">{m.accueil}</Link>
          {site.nav.map((l) => <Link key={l.href} href={l.href} aria-current={actif(l.href)}>{l.label}</Link>)}
          <Button href={site.cta.href} size="lg" className="btn--block">{site.cta.label}</Button>
        </nav>
      )}
    </header>
  );
}
