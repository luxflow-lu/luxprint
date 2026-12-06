/**
 * Le gabarit des quatre pages légales (maquette : 7 · Informations légales) : en-tête, navigation
 * entre les documents (lien courant marqué), sections. Le texte vient de content/legal.json ;
 * ce qui n'est pas encore connu y reste entre crochets, à faire valider par un juriste.
 */
import Link from "next/link";
import { Container, Heading, Section } from "@luxflow/ui";
import { legal, remplir, site } from "@/lib/contenu";
import { EntetePage } from "./EntetePage";

export const documentLegal = (route: string) => legal.documents.find((d) => d.route === route)!;

export function PageLegale({ route }: { route: string }) {
  const d = documentLegal(route);
  return (
    <Section size="md" data-lf-section="Legal">
      <Container size="xl">
        <EntetePage titre={d.titre} texte={legal.miseAJour} />
        <div className="lfx-doc">
          <nav aria-label={legal.documentsAria} className="lfx-doc-sommaire lfx-legal-nav">
            {legal.documents.map((x) => <Link key={x.route} href={x.route} aria-current={x.route === route ? "page" : undefined}>{x.label}</Link>)}
          </nav>
          <div className="lfx-doc-corps lfx-legal">
            {d.sections.map((s) => (
              <section key={s.h}>
                <Heading level={2} className="lfx-regle-titre">{s.h}</Heading>
                {s.p.map((p) => <p key={p}>{remplir(p, { email: site.email })}</p>)}
              </section>
            ))}
          </div>
        </div>
      </Container>
    </Section>
  );
}
