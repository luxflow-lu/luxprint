/** /contact (maquette : 6 · Contact) : formulaire à gauche, « avant d'écrire » et e-mail à droite. */
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, Container, Heading, Section, Text } from "@luxflow/ui";
import { contact as c, site } from "@/lib/contenu";
import { EntetePage } from "@/components/EntetePage";
import { FormulaireContact } from "@/components/FormulaireContact";

export const metadata: Metadata = { title: "Contact", description: c.meta.description };

export default function Contact() {
  return (
    <Section size="md" data-lf-section="Contact">
      <Container size="xl">
        <EntetePage titre={c.titre} texte={c.texte} />
        <div className="lfx-contact">
          <Card padding="lg"><Suspense><FormulaireContact /></Suspense></Card>
          <div className="lfx-contact-aside">
            <Card padding="md">
              <Heading level={2} className="lfx-regle-titre">{c.avant.titre}</Heading>
              <ul className="lfx-liste-nue lfx-contact-liens">{c.avant.liens.map((l) => <li key={l.href}><Link className="lfx-lien" href={l.href}>{l.label}</Link></li>)}</ul>
            </Card>
            <Card padding="md">
              <Heading level={2} className="lfx-regle-titre">{c.parEmail.titre}</Heading>
              <Text><a className="lfx-lien" href={`mailto:${site.email}`}>{site.email}</a></Text>
              <p className="lfx-note">{c.parEmail.note}</p>
            </Card>
          </div>
        </div>
      </Container>
    </Section>
  );
}
