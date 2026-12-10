# LuxPrint — vitrine (lot 1)

Site de LuxPrint (luxprint.lu), construit par la chaîne LuxFlow : Contract → Build → Gate → Export.
Contract : `luxflow/reports/site-006-luxprint/LUXPRINT_CONTRACT.md`. Point de départ : le template
`next-ecommerce-stripe-checkout`, dont la partie achat (panier, paiement, compte) est retirée au lot 1.

## Où vit le contenu

Tout le texte est dans `content/*.json`, lu par `src/lib/contenu.ts` : rien n'est écrit dans les pages.
Ce qui n'est pas encore confirmé reste entre crochets (`[X] jours ouvrés`, `[N] pays`, éditeur…).

| Fichier | Contenu |
| --- | --- |
| `site.json` | nom, adresse, e-mail, navigation, pied de page, libellés communs |
| `produits.json` | les 6 techniques et les 20 produits du catalogue |
| `accueil.json`, `catalogue.json`, `fiche.json`, `faq.json`, `ressources.json`, `contact.json` | les pages |
| `legal.json` | mentions légales, conditions, confidentialité, cookies |
| `courriels.json` | notification et accusés des formulaires |

## Style

`src/styles/index.css` charge le contrat de la banque, ses composants, puis `theme/theme.css`
(palette et jetons LuxPrint) et `theme/luxprint.css` (extensions `lfx-*`). Pas de Tailwind, pas de
style en ligne hors variables `--x`.

## Formulaires

Contact, devis et nouveautés passent par `@luxflow/contacts` (`src/app/api/demande/route.ts`).
Variables : voir `.env.example`. Sans elles, les formulaires affichent l'état d'erreur, jamais un faux « reçu ».

## Commerce (lot 2, en cours)

Contract : `luxflow/reports/site-006-luxprint/LUXPRINT_CONTRACT_LOT2.md`.

- `src/lib/printful/` : le client Printful, porté de MUZIMERCH par recopie (jamais `@avnir/*`). `PRINTFUL_MODE=mock` par défaut.
- `src/lib/commerce/` : prix en centimes, commande d'équipe (liste, import, paliers, lien de collecte), message de devis.
- `supabase/migrations/0002_commerce.sql` : le schéma, non appliqué tant que le projet Supabase n'existe pas. La 0001 vient de `@luxflow/contacts`.
- `/equipe` : la commande d'équipe ; elle part en demande de devis (origine `equipe`) tant que le paiement n'existe pas.

## Commandes

```bash
npm install
npm run dev      # http://localhost:3170
npm run verify   # lint, types, tests, épreuve du schéma, build, gate du standard LuxFlow
npm test         # vitest : client Printful et domaine du commerce
npm run eprouver:schema  # applique les migrations sur un Postgres en mémoire (PGlite) et vérifie chaque garde-fou
```
