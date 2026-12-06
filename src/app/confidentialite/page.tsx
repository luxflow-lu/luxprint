import type { Metadata } from "next";
import { PageLegale, documentLegal } from "@/components/PageLegale";

const d = documentLegal("/confidentialite");
export const metadata: Metadata = { title: d.titre, description: d.description };

export default function Page() {
  return <PageLegale route="/confidentialite" />;
}
