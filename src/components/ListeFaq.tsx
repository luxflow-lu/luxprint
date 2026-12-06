"use client";
/**
 * La FAQ filtrable (maquette : 4 · FAQ) : en-tête sombre (titre en dégradé + recherche), puis
 * thèmes en pastilles (`aria-pressed`), compte,
 * questions en `Accordion` de la banque, état vide (`EmptyState`). Les onglets `Tabs` de la banque
 * ne conviennent pas : un thème filtre une seule liste, il n'ouvre pas un panneau distinct.
 */
import { useState } from "react";
import { Accordion, AccordionItem, Button, Card, Container, EmptyState, Heading, SearchInput, Section, Text } from "@luxflow/ui";
import { faq, remplir } from "@/lib/contenu";
import { Loupe } from "./Pictos";

export function ListeFaq() {
  const [q, setQ] = useState("");
  const [theme, setTheme] = useState("tout");
  const r = q.trim().toLowerCase();
  const liste = faq.questions.filter((x) => (theme === "tout" || x.theme === theme) && (!r || `${x.q} ${x.a}`.toLowerCase().includes(r)));
  const n = liste.length;

  return (
    <>
      <Section size="md" className="lf-night lfx-lueur-haut" data-lf-section="FAQHero" aria-labelledby="faq-titre">
        <Container size="md">
          <div className="lfx-faq-tete">
            <Heading level={1} variant="gradient" id="faq-titre" className="lfx-titre-page">{faq.titre}</Heading>
            <Text size="lg">{faq.texte}</Text>
            <SearchInput variant="boxed" label={faq.recherche.libelle} placeholder={faq.recherche.exemple} value={q} onValueChange={setQ} icon={<Loupe className="icon-sm" />} className="lfx-faq-recherche" />
          </div>
        </Container>
      </Section>
      <Section size="md" data-lf-section="FAQ" aria-label={faq.reponsesAria}>
        <Container size="md">
          <div role="group" aria-label={faq.themesAria} className="lfx-puces">
            {faq.themes.map((t) => <button key={t.id} type="button" className="lfx-puce" aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>{t.label}</button>)}
          </div>
          <p aria-live="polite" className="lfx-catalogue-compte lfx-faq-compte">{remplir(n > 1 ? faq.compte.plusieurs : faq.compte.un, { n })}</p>
          {n === 0 ? (
            <EmptyState role="status" variant="dashed" titleAs="h2" title={faq.vide.titre} description={faq.vide.texte} action={<Button href={faq.vide.action.href} variant="outline">{faq.vide.action.label}</Button>} />
          ) : (
            <Accordion key={theme + r} className="lfx-details">
              {liste.map((x, k) => <AccordionItem key={x.q} title={x.q} defaultOpen={k === 0}><p>{x.a}</p></AccordionItem>)}
            </Accordion>
          )}
          <Card className="lfx-vendre lfx-faq-encore">
            <div>
              <Heading level={2} className="lfx-vendre-titre">{faq.encore.titre}</Heading>
              <Text>{faq.encore.texte}</Text>
            </div>
            <Button href={faq.encore.action.href} size="lg">{faq.encore.action.label}</Button>
          </Card>
        </Container>
      </Section>
    </>
  );
}
