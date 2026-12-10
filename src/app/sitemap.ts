import type { MetadataRoute } from "next";
import { legal, produits, site } from "@/lib/contenu";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/catalogue", "/equipe", "/faq", "/ressources", "/contact"];
  return [
    ...pages.map((p) => ({ url: `${site.url}${p}`, changeFrequency: "weekly" as const, priority: p ? 0.8 : 1 })),
    ...produits.map((p) => ({ url: `${site.url}/catalogue/${p.slug}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...legal.documents.map((d) => ({ url: `${site.url}${d.route}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
