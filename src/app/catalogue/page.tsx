/**
 * /catalogue (maquette : 2 · Catalogue). En-tête (`EntetePage`),
 * catalogue filtrable (composant client), encart « vendre ces produits » (`Card`), demande de devis
 * en volume (portée sombre, `#devis`).
 */
import type { Metadata } from "next";
import { Button, Card, Container, Heading, Section, Text } from "@luxflow/ui";
import { catalogue as c } from "@/lib/contenu";
import { EntetePage } from "@/components/EntetePage";
import { FormulaireDevis } from "@/components/FormulaireDevis";
import { ListeCatalogue } from "@/components/ListeCatalogue";

export const metadata: Metadata = { title: c.ariane, description: c.meta.description };

export default function Catalogue() {
  return (
    <>
      <Section size="md" data-lf-section="Catalog">
        <Container size="xl">
          <EntetePage titre={c.titre} texte={c.texte} />
          <ListeCatalogue />
        </Container>
      </Section>

      <Section size="sm" data-lf-section="Sell">
        <Container size="xl">
          <Card className="lfx-vendre">
            <div>
              <Heading level={2} className="lfx-vendre-titre">{c.vendre.titre}</Heading>
              <Text>{c.vendre.texte}</Text>
            </div>
            <Button href={c.vendre.action.href} size="lg" className="lfx-bouton-sombre">{c.vendre.action.label}</Button>
          </Card>
        </Container>
      </Section>

      <Section size="lg" id="devis" className="lfx-ancre" data-lf-section="Quote" aria-labelledby="devis-titre">
        <Container size="xl">
          <div className="lf-night lfx-lueur-coin lfx-devis">
            <div className="lfx-devis-textes">
              <Heading level={2} id="devis-titre">{c.devis.titre}</Heading>
              <Text size="lg">{c.devis.texte}</Text>
            </div>
            <FormulaireDevis />
          </div>
        </Container>
      </Section>
    </>
  );
}
