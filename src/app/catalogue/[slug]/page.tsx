/**
 * /catalogue/[slug] — UN gabarit pour les 20 produits (maquette : 3 · Fiche produit).
 * Le contenu vient de content/produits.json ; ce que la maquette ne détaille que pour le sweat 18500
 * (coloris, tailles, description, emplacements) n'apparaît que là où il est déclaré, jamais inventé.
 * Lot 1 : « Personnaliser ce produit » devient une demande de devis pré-remplie ; les favoris
 * (compte) et la bascule HT/TTC (taux de TVA non fixé) ne sont pas repris.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Accordion, AccordionItem, Badge, Breadcrumbs, Button, Card, Container, Flex, Heading, Section, Stack } from "@luxflow/ui";
import { euros, fiche, produitParSlug, produits, techniques, ui } from "@/lib/contenu";
import { CarteProduit } from "@/components/CarteProduit";
import { ChoixProduit } from "@/components/ChoixProduit";

export const dynamicParams = false;
export function generateStaticParams() {
  return produits.map((p) => ({ slug: p.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const p = produitParSlug(params.slug);
  return p ? { title: p.nom, description: `${p.nom} (${p.ref}), personnalisable dès une pièce. ${ui.aPartirDe} ${euros(p.prix)} TTC.` } : {};
}

export default function FicheProduit({ params }: { params: { slug: string } }) {
  const p = produitParSlug(params.slug);
  if (!p) notFound();
  const d = fiche.details;
  const famille = produits.filter((x) => x.type === p.type && x.slug !== p.slug);
  const proches = (famille.length ? famille : produits.filter((x) => x.forme === p.forme && x.slug !== p.slug)).slice(0, 4);
  const devis = `/contact?sujet=devis&produit=${encodeURIComponent(p.slug)}`;

  const entete = (
    <Stack gap="sm" align="start">
      <Flex wrap gap="sm">{p.techniques.map((t) => <Badge key={t}>{techniques[t].nom}</Badge>)}</Flex>
      <Heading level={1} className="lfx-fiche-titre">{p.titre ?? p.nom}</Heading>
      <span className="lfx-fiche-ref">{[p.ref, p.grammage].filter(Boolean).join(" · ")}</span>
      <p className="lfx-fiche-prix"><span>{ui.aPartirDe}</span> <strong>{euros(p.prix)}</strong> <span>{fiche.prix.taxe}</span></p>
      <p className="lfx-note">{fiche.prix.note}</p>
    </Stack>
  );
  const suite = (
    <>
      <Card padding="md" className="lfx-paliers">
        <span className="lfx-paliers-titre">{fiche.degressif.titre}</span>
        <dl className="lfx-paliers-liste">
          {fiche.degressif.paliers.map((t) => (
            <div key={t.quantite}><dt>{t.quantite}</dt><dd>{t.prix === "base" ? euros(p.prix) : t.prix}</dd></div>
          ))}
        </dl>
      </Card>
      <Flex wrap gap="sm">
        <Button href={devis} size="lg">{fiche.actions.devis}</Button>
        <Button href={`/equipe?produit=${p.slug}`} size="lg" variant="outline">{fiche.actions.equipe}</Button>
      </Flex>
      <ul className="lfx-liste-nue lfx-reperes">
        {fiche.reperes.map((r) => <li key={r.libelle}><strong>{r.valeur}</strong><span>{r.libelle}</span></li>)}
      </ul>
    </>
  );

  return (
    <>
      <Section size="md" data-lf-section="Product">
        <Container size="xl">
          <Breadcrumbs aria-label={ui.ariane} linkAs={Link} className="lfx-ariane lfx-fiche-ariane" items={[{ label: "Catalogue", href: "/catalogue" }, { label: p.type }, { label: p.nom, current: true }]} />
          <ChoixProduit p={p} entete={entete} suite={suite} />
        </Container>
      </Section>

      <Section size="md" data-lf-section="ProductDetails" aria-labelledby="details-titre">
        <Container size="md">
          <Heading level={2} id="details-titre" className="lfx-fiche-soustitre">{d.titre}</Heading>
          <Accordion className="lfx-details">
            {p.description && (
              <AccordionItem title={d.description} defaultOpen>
                {p.description.map((b, k) => (Array.isArray(b) ? <ul key={k}>{b.map((x) => <li key={x}>{x}</li>)}</ul> : <p key={k}>{b}</p>))}
              </AccordionItem>
            )}
            {p.emplacements && (
              <AccordionItem title={d.emplacements}>
                <ul>{p.emplacements.map((x) => <li key={x}>{x}</li>)}</ul>
                <p>{d.emplacementsNote}</p>
              </AccordionItem>
            )}
            <AccordionItem title={d.techniques} defaultOpen={!p.description}>
              <ul>{p.techniques.map((t) => <li key={t}><strong>{techniques[t].nom} :</strong> {techniques[t].texte} {techniques[t].ideale && `Idéale pour : ${techniques[t].ideale}.`}</li>)}</ul>
            </AccordionItem>
            <AccordionItem title={d.livraison}><p>{d.livraisonTexte}</p></AccordionItem>
          </Accordion>
        </Container>
      </Section>

      {proches.length > 0 && (
        <Section size="lg" surface={1} className="lfx-bordee" data-lf-section="Related" aria-labelledby="famille-titre">
          <Container size="xl">
            <Heading level={2} id="famille-titre" className="lfx-fiche-soustitre">{famille.length ? fiche.famille.titre : fiche.famille.autres}</Heading>
            <ul className="lfx-liste-nue lfx-grille-produits">
              {proches.map((x) => <li key={x.slug}><CarteProduit p={x} /></li>)}
            </ul>
          </Container>
        </Section>
      )}
    </>
  );
}
