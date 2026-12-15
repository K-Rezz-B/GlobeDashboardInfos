# Vigie

L'actualité du monde, située sur une carte : un globe interactif qui se déroule en planisphère, un tableau des sujets
les plus chauds par domaine et un mode vidéo pour en tirer des séquences prêtes à monter.

- **Carte** : sujets situés par ville ou par pays, liens entre les pays cités ensemble, jour et nuit en temps réel,
  couches économiques par pays, séismes et catastrophes naturelles.
- **Tableau** : les sujets les plus chauds de chaque domaine (géopolitique, conflits, économie, énergie, santé,
  climat, technologie, société).
- **Mode vidéo** : la caméra va d'un sujet à l'autre avec titre, lieu et nombre de médias.

## Lancer en local

Il faut Node 22 ou plus et pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

Vérifications : `pnpm typecheck`, `pnpm test`, `pnpm build`.

## Déployer sur Vercel

Aucune variable d'environnement ni base de données n'est nécessaire.

**Depuis un dépôt Git (conseillé)**

1. Pousser ce dossier sur un dépôt GitHub, GitLab ou Bitbucket.
2. Sur [vercel.com/new](https://vercel.com/new), importer le dépôt.
3. Laisser les réglages détectés (Next.js, pnpm) et cliquer sur « Deploy ».

Chaque push sur la branche principale redéploie ensuite le site.

**En ligne de commande**

```bash
pnpm dlx vercel          # première fois : connexion, puis déploiement d'aperçu
pnpm dlx vercel --prod   # mise en production
```

## Mode vidéo

Formats 9:16, 16:9 et 1:1, de 1080p à 4K (60 images par seconde, 30 en 4K). « Enregistrer la vidéo » fabrique un MP4
H.264 image par image, sans capture d'écran : la cadence reste régulière même si l'ordinateur est lent, mais la
fabrication peut durer plus longtemps que la vidéo. Échap l'annule. Chrome ou Edge à jour sont conseillés, en HTTPS
(Vercel) ou sur `localhost`. Le fichier n'a pas de son : voix et musique s'ajoutent au montage.

Raccourcis : `Espace` lecture, `←` `→` sujet précédent ou suivant, `R` enregistrer.

Avant de publier : les titres appartiennent aux médias, citez-les, et vérifiez chaque information dans l'article
d'origine. Le lieu et le domaine d'un sujet sont déduits automatiquement de son titre et peuvent se tromper.

## Comment c'est calculé

- **Sujet** : les articles qui parlent du même fait sont regroupés par ressemblance de leurs titres et de leurs chapôs.
- **Chaleur** : nombre de médias différents qui en parlent, divisé par deux toutes les 12 heures depuis le dernier article.
- **Domaine** : mots et expressions du titre, puis du chapô, et rubrique du flux. La vie politique française va dans
  Société ; Géopolitique garde les relations entre États et la politique des autres pays.
- **Lieu** : villes, pays, dirigeants et institutions reconnus dans les titres. Sans lieu cité, le sujet reste dans le
  tableau mais pas sur la carte.
- **Fenêtre** : les articles des 72 dernières heures.

## Sources et licences

| Donnée | Source | Conditions |
|---|---|---|
| Actualités | Flux RSS publics des médias (liste dans `src/lib/feeds.ts`) | Titres, extraits courts et liens vers l'article ; les contenus restent la propriété des médias, dont les conditions s'appliquent (usage commercial compris) |
| Indicateurs par pays | [Banque mondiale](https://data.worldbank.org) | CC BY 4.0, source à citer |
| Séismes | [USGS](https://earthquake.usgs.gov) | Domaine public |
| Cyclones, incendies, volcans | [NASA EONET](https://eonet.gsfc.nasa.gov) | Données publiques |
| Images de la Terre | NASA (Blue Marble, lumières nocturnes) | Domaine public |
| Frontières | [Natural Earth](https://www.naturalearthdata.com) via `world-atlas` | Domaine public |
| Noms et gentilés des pays | [world-countries](https://github.com/mledoze/countries) | ODbL |
| Marchés | Yahoo Finance | Interface **non officielle**, sans garantie : elle peut s'arrêter, le bandeau disparaît alors sans gêner le reste |

Les frontières sont celles de Natural Earth ; elles ne valent pas prise de position.

## Ajouter un flux

Une ligne dans `src/lib/feeds.ts` :

```ts
{ media: "Nom du média", url: "https://exemple.fr/rss.xml", domain: "economie" },
```

`domain` est la rubrique du flux (`null` pour un flux généraliste). Deux flux du même média portent le même nom : ils
comptent pour un seul média. Pour reconnaître un nouveau lieu ou une personnalité, compléter `CITIES` ou `ALIASES` dans
`src/lib/gazetteer.ts`.

## Structure

```
src/app          pages et routes /api (news, markets, indicators, hazards)
src/lib          lecture des sources, regroupement, lieux, domaines, couches de la carte
src/globe        moteur 3D : globe, planisphère, repères, étiquettes
src/components   interface
src/studio       mode vidéo
src/data         pays (généré par pnpm geo)
public           textures et frontières
tests            tests unitaires (Vitest)
```
