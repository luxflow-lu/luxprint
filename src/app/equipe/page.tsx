/**
 * /equipe (maquette : écran Equipe) — la commande d'équipe, niveau 1 : le responsable saisit tout.
 * Le produit de départ vient de `?produit=<slug>` (bouton « Commander pour mon équipe » d'une fiche).
 * Tant que le paiement n'existe pas, la commande part en demande de devis (origine `equipe`).
 */
import type { Metadata } from "next";
import { Container, Heading, Section, Text } from "@luxflow/ui";
import { equipe as e } from "@/lib/contenu";
import { CommandeEquipe } from "@/components/CommandeEquipe";

export const metadata: Metadata = { title: e.meta.titre, description: e.meta.description };

export default function Equipe({ searchParams }: { searchParams: { produit?: string | string[] } }) {
  const produit = typeof searchParams.produit === "string" ? searchParams.produit : undefined;
  return (
    <Section size="md" data-lf-section="TeamOrder" aria-labelledby="equipe-titre">
      <Container size="xl">
        <div className="lfx-equipe-intro">
          <span className="lfx-pastille-marque">{e.pastille}</span>
          <Heading level={1} id="equipe-titre">{e.titre}</Heading>
          <Text size="lg">{e.texte}</Text>
        </div>
        <CommandeEquipe key={produit ?? ""} produitInitial={produit} />
      </Container>
    </Section>
  );
}
