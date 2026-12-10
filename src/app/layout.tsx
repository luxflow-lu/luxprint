import type { Metadata } from "next";
import { Inter, Inter_Tight } from "next/font/google";
/* Les feuilles, dans l'ordre : voir src/styles/index.css, et pourquoi pas ici. */
import "../styles/index.css";
import { SkipLink } from "@luxflow/ui";
import { Analytics } from "@vercel/analytics/next";
import { site, ui } from "@/lib/contenu";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

/* Inter et Inter Tight, auto-hébergées par next/font : aucune requête vers Google à la visite. SIL OFL 1.1. */
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-inter-tight", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.nom} — ${site.titreOnglet}`, template: `%s · ${site.nom}` },
  description: site.description,
  openGraph: { siteName: site.nom, locale: "fr_FR", type: "website" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} ${interTight.variable}`}>
      <body className="lf-root">
        <SkipLink href="#contenu" label={ui.evitement} />
        <SiteHeader />
        <main id="contenu" tabIndex={-1}>{children}</main>
        <SiteFooter />
        {/* Mesure d'audience Vercel : sans cookie, pages vues anonymes (voir /cookies). */}
        <Analytics />
      </body>
    </html>
  );
}
