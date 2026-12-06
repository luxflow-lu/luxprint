/** 404 (maquette : Page introuvable). Rendue dans le gabarit : en-tête et pied restent. */
import type { Metadata } from "next";
import Link from "next/link";
import { Button, Container, Flex, Heading, Section, Stack, Text } from "@luxflow/ui";
import { introuvable as t } from "@/lib/contenu";

export const metadata: Metadata = { title: "Page introuvable", robots: { index: false } };

export default function Introuvable() {
  return (
    <Section size="xl" className="lf-night lfx-lueur-haut" data-lf-section="NotFound">
      <Container size="md">
        <Stack gap="lg" align="center">
          <span className="lfx-code-erreur" aria-hidden="true">{t.code}</span>
          <Heading level={1} variant="gradient" align="center">{t.titre}</Heading>
          <Text size="lg" align="center">{t.texte}</Text>
          <Flex wrap gap="sm" justify="center">
            <Button href={t.actions[0].href} size="lg">{t.actions[0].label}</Button>
            <Button href={t.actions[1].href} size="lg" variant="outline">{t.actions[1].label}</Button>
          </Flex>
          <Link className="lfx-lien" href={t.signaler.href}>{t.signaler.label}</Link>
        </Stack>
      </Container>
    </Section>
  );
}
