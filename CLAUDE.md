# Vigie : conventions

Next.js (App Router) sur Vercel, React, three.js, TypeScript strict, pnpm. Présentation et sources : `README.md`.

- Interface et commentaires en français ; pas de tiret cadratin, pas d'emoji, pas de point d'exclamation.
- **Rien d'inventé** : une source en échec donne une absence ou une erreur affichée, jamais une valeur de remplacement.
- Toute source externe se lit côté serveur (`src/lib/*.ts`, exposée par `src/app/api/*/route.ts`), avec un délai
  maximal et un cache ; la fonction qui lit (`getX`) est séparée de celle qui analyse (`parseX`, testée sans réseau).
- Jamais de secret ni de variable obligatoire : l'application se déploie telle quelle.
- `src/globe/contract.ts` est le contrat entre le moteur, la carte et le studio : le moteur ne connaît pas React.
- Couleurs des domaines dans `src/lib/domains.ts`, dans un ordre validé pour le daltonisme : ne pas les permuter. Autres
  couleurs, rayons et durées : jetons de `src/app/globals.css`.
- Surfaces graphite neutres, sans lueur ni dégradé ; la couleur vient de la carte et des données. Icônes Phosphor seulement.
- `src/data/countries.json` et `public/geo` sont générés par `pnpm geo`, pas modifiés à la main.
- Avant de livrer : `pnpm typecheck && pnpm test && pnpm build`.
