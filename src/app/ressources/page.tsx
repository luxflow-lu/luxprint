/**
 * /ressources (maquette : 5 · Ressources) : sommaire (`TableOfContents`), préparer son fichier
 * (`Card` en `Grid`), calculateur de résolution, techniques (depuis content/produits.json),
 * prise de mesures, entretien.
 */
import type { Metadata } from "next";
import { Button, Card, Container, Grid, Heading, Section, TableOfContents, Text } from "@luxflow/ui";
import { ressources as r, techniques, type CodeTechnique } from "@/lib/contenu";
import { CalculResolution } from "@/components/CalculResolution";
import { EntetePage } from "@/components/EntetePage";

export const metadata: Metadata = { title: "Ressources", description: r.meta.description };

export default function Ressources() {
  return (
    <Section size="md" data-lf-section="Resources">
      <Container size="xl">
        <EntetePage titre={r.titre} texte={r.texte} />
        <div className="lfx-doc">
          <div className="lfx-doc-sommaire">
            <p className="lfx-sommaire-titre" aria-hidden="true">{r.sommaire}</p>
            <TableOfContents title="" aria-label={r.sommaire} items={r.parties} />
          </div>
          <div className="lfx-doc-corps">
            <section id="fichier" className="lfx-ancre lfx-doc-partie" aria-labelledby="fichier-titre">
              <Heading level={2} id="fichier-titre">{r.fichier.titre}</Heading>
              <Grid cols={2} colsSm={1} gap="md">
                {r.fichier.regles.map((x) => (
                  <Card key={x.title} padding="md"><Heading level={3} className="lfx-regle-titre">{x.title}</Heading><Text>{x.description}</Text></Card>
                ))}
              </Grid>
            </section>
            <section id="calcul" className="lfx-ancre lfx-doc-partie lf-night lfx-lueur-coin lfx-bloc-sombre" aria-labelledby="calcul-titre">
              <Heading level={2} id="calcul-titre">{r.calcul.titre}</Heading>
              <Text>{r.calcul.texte}</Text>
              <CalculResolution />
            </section>
            <section id="techniques" className="lfx-ancre lfx-doc-partie" aria-labelledby="tech-titre">
              <Heading level={2} id="tech-titre">{r.techniques.titre}</Heading>
              <Text>{r.techniques.texte}</Text>
              <div className="lfx-doc-liste">
                {r.techniques.ordre.map((code) => {
                  const t = techniques[code as CodeTechnique];
                  return (
                    <Card key={code} padding="md">
                      <Heading level={3} className="lfx-regle-titre">{t.nom}</Heading>
                      <Text>{t.texte}</Text>
                      {t.ideale && <p className="lfx-note"><strong>{r.techniques.ideale}</strong> {t.ideale}</p>}
                      {t.note && <p className="lfx-note"><strong>{r.techniques.note}</strong> {t.note}</p>}
                    </Card>
                  );
                })}
              </div>
            </section>
            <section id="tailles" className="lfx-ancre lfx-doc-partie" aria-labelledby="tailles-titre">
              <Heading level={2} id="tailles-titre">{r.tailles.titre}</Heading>
              <Text>{r.tailles.texte}</Text>
              <ul className="lfx-doc-puces">{r.tailles.etapes.map((e) => <li key={e.fort}><strong>{e.fort}</strong> {e.texte}</li>)}</ul>
              <div><Button href={r.tailles.action.href} variant="outline">{r.tailles.action.label}</Button></div>
            </section>
            <section id="entretien" className="lfx-ancre lfx-doc-partie" aria-labelledby="entretien-titre">
              <Heading level={2} id="entretien-titre">{r.entretien.titre}</Heading>
              <Grid cols={3} colsMd={1} gap="md">
                {r.entretien.items.map((x) => <Card key={x.titre} padding="md"><Heading level={3} className="lfx-regle-titre">{x.titre}</Heading><Text>{x.texte}</Text></Card>)}
              </Grid>
            </section>
          </div>
        </div>
      </Container>
    </Section>
  );
}
