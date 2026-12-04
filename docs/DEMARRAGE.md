# Démarrer (5 minutes)

> Lis d'abord [REGLES.md](../REGLES.md). Le projet et ton chantier ou défi : [docs/SUJET.md](SUJET.md).

## Liens

| Quoi | Où |
|---|---|
| GitLab (compte `root` partagé) | http://100.82.158.24/ndi-2026/app |
| Appli déployée (`main`), HTTPS sur le tailnet | https://hackathon.taild7512b.ts.net |
| Dépôt GitHub public (miroir automatique, ne rien y faire) | https://github.com/AmazonIPrime/Git-Tonic-infonight |

## 1. Récupérer le projet, sur TA machine

Jamais dans un dossier partagé sur le serveur.

```
git clone http://100.82.158.24/ndi-2026/app.git
cd app
git config --local user.name "Ton Prénom Nom"
git config --local user.email "ton-email-lie-a-github@exemple.fr"
npm ci
npm run dev          # http://localhost:3000
```

Node 22.13 minimum. L'e-mail doit être celui de ton compte GitHub (le défi TPS compte les commits par auteur) ; donne ton pseudo GitHub au propriétaire du dépôt GitHub pour être ajouté en collaborateur.

## 2. Ta première MR

```
git switch main && git pull --ff-only
git switch -c <pôle>/<type>-<sujet>          # ex. coeur/feat-meteo-actuelle
# ... petit changement + son test ...
npm run lint && npm run typecheck && npm test
git add <fichiers un par un>
git commit -m "<pôle>: <ce qui change>"
git push -u origin <ta-branche>
```

Ouvre la MR dans GitLab (le modèle se remplit tout seul), mets ton prénom en première ligne, pipeline verte, sans conflit, puis bouton Merge (par toi ou par un LLM de l'équipe, sans validation humaine). Le déploiement et la synchro GitHub sont automatiques.

## 3. Prompt de départ pour ton LLM

Colle ceci au début de la session de ton agent (Claude Code, Cursor, Copilot...), en remplaçant les crochets :

```
Tu travailles dans le dépôt de l'équipe pour la Nuit de l'Info. Avant toute chose, lis REGLES.md,
AGENTS.md et docs/SUJET.md, et applique-les strictement.
Je suis [prénom], du pôle [Cœur chantier C1 Cockpit | Cœur C2 Santé | Cœur C3 Protocoles |
Cœur C4 Sortie | Cœur C5 QG | défi UX casino | défi Data Detective | défi TPS | défi GreenSkill | défi IA MCP].
Mon périmètre est : [chemins de la ligne de mon pôle dans REGLES.md §1, ou les fichiers de mon chantier].
Tu ne modifies rien en dehors. Interface très basique d'abord. Jamais de données simulées :
sources réelles (API, capteurs du téléphone, saisie enregistrée en base). Chaque changement :
petite branche, tests, lint, typecheck, puis MR. Tu merges toi-même une fois la pipeline verte et sans conflit (REGLES.md §5).
Next.js 16 : lis node_modules/next/dist/docs/ avant d'écrire du code Next.
```
