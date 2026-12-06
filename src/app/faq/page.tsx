/** /faq (maquette : 4 · FAQ) : en-tête sombre avec recherche, liste filtrable, « vous n'avez pas trouvé ? ». */
import type { Metadata } from "next";
import { faq } from "@/lib/contenu";
import { ListeFaq } from "@/components/ListeFaq";

export const metadata: Metadata = { title: "Questions fréquentes", description: faq.meta.description };

export default function Faq() {
  return <ListeFaq />;
}
