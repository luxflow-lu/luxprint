/**
 * L'en-tête des pages intérieures claires (maquette : Catalogue, Ressources, Contact, Informations
 * légales) : titre de page (h1) et chapeau, sans fil d'Ariane (la maquette n'en met que sur la fiche).
 * `SectionHeader` de la banque rend son titre en h2 : on compose donc `Heading level={1}` + `Text`.
 */
import { Heading, Stack, Text } from "@luxflow/ui";

export function EntetePage({ titre, texte }: { titre: string; texte?: string }) {
  return (
    <Stack gap="md" align="start" className="lfx-entete-page">
      <Heading level={1} className="lfx-titre-page">{titre}</Heading>
      {texte && <Text size="lg" className="lfx-chapeau">{texte}</Text>}
    </Stack>
  );
}
