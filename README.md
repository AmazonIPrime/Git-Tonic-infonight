# Assistant explorateur (Nuit de l'Info 2026)

Assistance numérique d'un explorateur en conditions extrêmes (sujet « Seul dans le Namib »), en trois axes : cockpit numérique portable (position, météo, alertes), check-list, planification et suivi (protocoles, paquetage de sortie), télé-assistance vie (vigilance remontée au QG).

Le projet, ses 5 chantiers et les 5 défis : [docs/SUJET.md](docs/SUJET.md). Pour démarrer : [docs/DEMARRAGE.md](docs/DEMARRAGE.md).

**Avant de toucher au dépôt : [REGLES.md](REGLES.md).**

## Démarrer

```
git clone http://100.82.158.24/ndi-2026/app.git    # identifiants : compte root partagé de l'équipe
cd app
git config --local user.name "Ton Nom"
git config --local user.email "ton-email-github@exemple.fr"
npm ci
npm run dev          # http://localhost:3000
```

| Commande | Rôle |
|---|---|
| `npm test` | tests (Vitest) |
| `npm run test:cov` | tests + couverture |
| `npm run lint` | ESLint + règles SonarJS |
| `npm run typecheck` | TypeScript |
| `npm run build` | build de production |

## Liens

- GitLab : http://100.82.158.24/ndi-2026/app
- Appli déployée (branche `main`) : https://hackathon.taild7512b.ts.net (HTTPS, tailnet) ou http://100.82.158.24:3000
- Dépôt GitHub public (miroir automatique, ne rien y pousser) : https://github.com/AmazonIPrime/Git-Tonic-infonight

## Stack

Next.js 16 (App Router, TypeScript), Tailwind 4, Vitest + Testing Library, ESLint + SonarJS, Docker (standalone, non root), CI GitLab, miroir GitHub pour le défi TPS.
