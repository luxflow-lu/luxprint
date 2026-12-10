/**
 * Accueil (maquette : 1 · Accueil entreprises). Composé avec la banque : `Section` (portée sombre,
 * lueur), `Container`, `Heading`, `Text`, `Button`, `Stats`, `SectionHeader`, `Card`, `Steps`,
 * `Grid`, `StatusBadge`, et `FaqSection` de @luxflow/sections. Les écrans des lots 2 et 3 (studio, boutique, commande d'équipe) ne
 * sont pas atteints : leurs boutons mènent à une demande (Contract SITE-006 § 5).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card, Container, Flex, Grid, Heading, Section, SectionHeader, Stack, Stats, StatusBadge, Steps, Table, Text } from "@luxflow/ui";
import { FaqSection } from "@luxflow/sections";
import { accueil, faq, produitParSlug, type Forme, type Produit } from "@/lib/contenu";
import { ApercuHero } from "@/components/ApercuHero";
import { CarteProduit } from "@/components/CarteProduit";
import { Coche } from "@/components/Pictos";
import { VisuelProduit } from "@/components/VisuelProduit";

export const metadata: Metadata = { description: accueil.meta.description };

export default function Accueil() {
  const { hero, chiffres, usages, integration: int, etapes, selection, techniques, equipe, fin } = accueil;
  const choix = selection.produits.map(produitParSlug).filter((p): p is Produit => Boolean(p));
  const questions = accueil.faq.questions.map((q) => faq.questions.find((x) => x.q === q)).filter((x): x is (typeof faq.questions)[number] => Boolean(x));

  return (
    <>
      {/* Hero — sombre, lueur orange, grille de fond */}
      <Section size="lg" className="lf-night lfx-lueur-haut lfx-hero" data-lf-section="Hero" aria-labelledby="hero-titre">
        <Container size="xl" className="lfx-grille-fond">
          <div className="lfx-hero-grille">
            <Stack gap="lg" align="start">
              <span className="lfx-pastille-marque">{hero.surtitre}</span>
              <Heading level="display" variant="gradient" id="hero-titre" className="lfx-hero-titre">{hero.titre}</Heading>
              <Text size="lg" className="lfx-hero-texte">{hero.texte}</Text>
              <Flex wrap gap="sm">
                <Button href={hero.actions[0].href} size="lg" className="lfx-lueur-ombre">{hero.actions[0].label}</Button>
                <Button href={hero.actions[1].href} size="lg" variant="outline">{hero.actions[1].label}</Button>
              </Flex>
              <ul className="lfx-liste-nue lfx-points">
                {hero.points.map((p) => <li key={p}><Coche className="icon-sm" />{p}</li>)}
              </ul>
            </Stack>
            <ApercuHero />
          </div>
        </Container>
      </Section>

      {/* Chiffres */}
      <Section size="sm" className="lfx-bordee-bas" data-lf-section="Figures" aria-label={chiffres.aria}>
        <Container size="xl">
          <Stats items={chiffres.items} columns={4} variant="divided" className="lfx-chiffres" />
        </Container>
      </Section>

      {/* Trois usages */}
      <Section size="lg" data-lf-section="Uses">
        <Container size="xl">
          <SectionHeader align="left" title={usages.titre} subtitle={usages.texte} />
          <Grid cols={3} colsMd={1} gap="lg">
            {usages.items.map((u) => (
              <Card key={u.titre} className="lfx-usage">
                <span className="lfx-usage-visuels" aria-hidden="true">
                  {u.visuels.map((v, k) => <span key={k}><VisuelProduit forme={v.forme as Forme} teinte={v.teinte} /></span>)}
                </span>
                <Heading level={3} className="lfx-carte-titre">{u.titre}</Heading>
                <Text>{u.texte}</Text>
                <Link className="lfx-lien" href={u.lien.href}>{u.lien.label}</Link>
              </Card>
            ))}
          </Grid>
        </Container>
      </Section>

      {/* Boutique intégrée — présentation (le service arrive au lot 3) */}
      <Section size="lg" id="integration" className="lf-night lfx-lueur-coin lfx-ancre" data-lf-section="Integration" aria-labelledby="int-titre">
        <Container size="xl">
          <div className="lfx-duo">
            <Stack gap="lg" align="start">
              <span className="lfx-pastille-marque">{int.surtitre}</span>
              <Heading level={2} id="int-titre">{int.titre}</Heading>
              <Text size="lg">{int.texte}</Text>
              <ul className="lfx-liste-nue lfx-points lfx-points--colonne">
                {int.points.map((p) => <li key={p.fort}><Coche className="icon-sm" /><span><strong>{p.fort}</strong> {p.texte}</span></li>)}
              </ul>
              <Button href={int.action.href} size="lg">{int.action.label}</Button>
            </Stack>
            <Card variant="glass" padding="none" className="lfx-demo" role="img" aria-label={int.demo.aria}>
              <span className="lfx-demo-barre" aria-hidden="true"><span /><span /><span /><span className="lfx-demo-adresse">{int.demo.adresse}</span></span>
              <span className="lfx-demo-page" aria-hidden="true">
                <span className="lfx-demo-tete"><strong>{int.demo.nom}</strong><span>{int.demo.sousTitre}</span></span>
                <span className="lfx-demo-titre">{int.demo.titre}</span>
                <span className="lfx-demo-produits">
                  {int.demo.produits.map((d) => (
                    <span key={d.nom} className="lfx-demo-produit">
                      <span className="lfx-demo-media"><VisuelProduit forme={d.forme as Forme} teinte={d.teinte} /></span>
                      <span className="lfx-demo-nom">{d.nom}</span>
                      <span className="lfx-demo-prix">{d.prix}</span>
                      <span className="lfx-demo-acheter">{int.demo.acheter}</span>
                    </span>
                  ))}
                </span>
                <span className="lfx-demo-mention">{int.demo.mention}</span>
              </span>
            </Card>
          </div>
        </Container>
      </Section>

      {/* Quatre étapes */}
      <Section size="lg" data-lf-section="HowItWorks">
        <Container size="xl">
          <SectionHeader align="left" title={etapes.titre} subtitle={etapes.texte} />
          <Steps items={etapes.items} direction="horizontal" variant="cards" stepHeadingLevel={3} className="lfx-etapes" />
        </Container>
      </Section>

      {/* Modèles recommandés */}
      <Section size="lg" surface={1} className="lfx-bordee" data-lf-section="Starters">
        <Container size="xl">
          <SectionHeader align="left" title={selection.titre} subtitle={selection.texte} actions={<Button href={selection.lien.href} variant="outline">{selection.lien.label}</Button>} className="lfx-entete-actions" />
          <ul className="lfx-liste-nue lfx-grille-produits">
            {choix.map((p) => <li key={p.slug}><CarteProduit p={p} /></li>)}
          </ul>
        </Container>
      </Section>

      {/* Techniques */}
      <Section size="lg" id="techniques" surface={1} className="lfx-ancre lfx-bordee" data-lf-section="Techniques">
        <Container size="xl">
          <SectionHeader align="left" title={techniques.titre} subtitle={techniques.texte} actions={<Button href={techniques.lien.href} variant="outline">{techniques.lien.label}</Button>} className="lfx-entete-actions" />
          <Grid cols={3} colsMd={1} gap="lg">
            {techniques.items.map((t) => (
              <Card key={t.titre} className="lfx-technique">
                <Heading level={3} className="lfx-carte-titre">{t.titre}</Heading>
                <Text>{t.texte}</Text>
                <span className="lfx-technique-ideale"><strong>{techniques.idealePour}</strong> {t.ideale}</span>
              </Card>
            ))}
          </Grid>
        </Container>
      </Section>

      {/* Commandes d'équipe */}
      <Section size="lg" data-lf-section="Teams" aria-labelledby="equipe-titre">
        <Container size="xl">
          <div className="lfx-duo">
            <Stack gap="lg" align="start">
              <Heading level={2} id="equipe-titre">{equipe.titre}</Heading>
              <Text size="lg">{equipe.texte}</Text>
              <Flex wrap gap="sm">
                <Button href={equipe.actions[0].href} size="lg">{equipe.actions[0].label}</Button>
                <Button href={equipe.actions[1].href} size="lg" variant="outline">{equipe.actions[1].label}</Button>
              </Flex>
            </Stack>
            <Card className="lfx-equipe" role="group" aria-label={equipe.exemple.aria}>
              <span className="lfx-equipe-tete">
                <span className="lfx-carte-titre">{equipe.exemple.titre}</span>
                <StatusBadge status="reussi" label={equipe.exemple.statut} />
              </span>
              <Table
                variant="plain"
                className="lfx-equipe-table"
                rowHeader="c0"
                columns={equipe.exemple.colonnes.map((c, k, tout) => ({ key: `c${k}`, title: c, align: k === tout.length - 1 ? "right" as const : undefined }))}
                data={equipe.exemple.lignes.map((l) => ({ id: l[0], ...Object.fromEntries(l.map((v, k) => [`c${k}`, v])) }))}
                footer={<tr><th scope="row" colSpan={2} className="table-td table-row-header">{equipe.exemple.total[0]}</th><td className="table-td table-cell--right">{equipe.exemple.total[1]}</td></tr>}
              />
            </Card>
          </div>
        </Container>
      </Section>

      {/* FAQ (extrait) : `FaqSection` de @luxflow/sections, avec son lien vers toutes les questions. */}
      <FaqSection
        title={accueil.faq.titre}
        items={questions.map((x) => ({ question: x.q, answer: x.a }))}
        defaultOpen={[0]}
        cta={{ label: accueil.faq.lien.label, href: accueil.faq.lien.href, variant: "outline" }}
        className="lfx-faq-accueil"
      />

      {/* Appel final */}
      <Section size="lg" className="lf-night lfx-lueur-haut" data-lf-section="CTA" aria-labelledby="fin-titre">
        <Container size="md">
          <Stack gap="lg" align="center">
            <Heading level={2} align="center" id="fin-titre">{fin.titre}</Heading>
            <Text size="lg" align="center">{fin.texte}</Text>
            <Flex wrap gap="sm" justify="center">
              <Button href={fin.actions[0].href} size="lg" className="lfx-lueur-ombre">{fin.actions[0].label}</Button>
              <Button href={fin.actions[1].href} size="lg" variant="outline">{fin.actions[1].label}</Button>
            </Flex>
          </Stack>
        </Container>
      </Section>
    </>
  );
}
