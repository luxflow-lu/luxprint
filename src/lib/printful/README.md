# Client Printful de LuxPrint

Porté le 07/12/2026 depuis `avnir-studio-core/packages/printful` (MUZIMERCH), par recopie : LuxPrint
ne dépend jamais de `@avnir/*`. Les mentions « checkpoint muzimerch K-02, H-03, MUZIMERCH-2/-4 » dans
les commentaires renvoient à l'origine des correctifs, côté AVNIR-Studio.

Le reste de l'application ne parle qu'à l'interface `PrintfulClient` (`client.ts`). `PRINTFUL_MODE` :
`mock` (défaut, aucune clé), `test` ou `live` (exigent `PRINTFUL_API_KEY`, côté serveur seulement).

⚠️ `createOrder` en live a rendu un **400** côté MUZIMERCH le 17/07/2026, jamais reprouvé depuis.
À éprouver avec une commande en brouillon (`confirm: false`) avant d'ouvrir les ventes (lot 2.0).

Destiné à devenir `@luxflow/printful` quand un deuxième site client en aura besoin.
