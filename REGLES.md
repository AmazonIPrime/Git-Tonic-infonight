# Règles du dépôt : branches, push, merge, déploiement

> **À lire avant toute action Git, par chaque humain ET chaque LLM (Claude, Copilot, Cursor, Codex, GLM...).**
> Ce fichier fait foi. On le modifie par MR comme le reste, jamais en direct sur `main`.
> `CLAUDE.md` et `AGENTS.md` renvoient ici.

**Les 3 interdits absolus**
1. Jamais de push sur `main`, jamais de force-push sur `main` ni sur la branche de quelqu'un d'autre.
2. Jamais de merge forcé : pas de « Merge immediately », pas de pipeline sautée (`[skip ci]`), pas de contournement d'une pipeline rouge, pas de merge en ligne de commande vers `main`.
3. Jamais de modification de `.github/workflows/` (fichier Toyota figé : toute modification disqualifie l'équipe du défi TPS).

---

## 1. L'équipe (10 personnes)

| Pôle | Qui | Périmètre possédé | Préfixe de branche |
|---|---|---|---|
| Cœur de l'appli (5) | à remplir | `src/app/` (pages), `src/lib/`, `src/components/`, `deploy/`, `Dockerfile`, `.gitlab-ci.yml`, configs racine | `coeur` |
| Défi « All in sur l'expérience utilisateur » (casino + IA) | à remplir | `src/defis/ux/` | `ux` |
| Défi « Data Detective » | à remplir | `src/defis/data-detective/` | `data` |
| Défi « Développez façon TPS » | à remplir | `.github/`, `vitest.config.mts`, règles ESLint qualité, `ci/defis/tps.yml`, SonarCloud | `tps` |
| Défi « GreenSkill » | à remplir | `.claude/skills/greenskill-analyser/`, `ci/defis/greenskill.yml` | `green` |
| Défi « IA qu'à demander » (serveur MCP) | à remplir | `src/defis/ia/`, `src/app/api/mcp/` | `ia` |

Remplir « Qui » avec les prénoms.

**Un seul compte GitLab pour tous : `root`.** GitLab ne sait donc pas qui fait quoi. Conséquences :
- l'**identité Git** de chacun (§4) est la seule trace de l'auteur : elle est obligatoire ;
- chaque MR indique son auteur en première ligne de description : `Auteur : <prénom> (<pôle>)` ;
- l'**approbation** se fait par un commentaire `OK <prénom>` d'une AUTRE personne sur la MR (le bouton « Approuver » ne prouve rien avec un compte partagé) ;
- on ne ferme pas, ne merge pas, ne rebase pas la MR d'un autre sans lui demander.

**Chacun possède son périmètre.** Les défis ne sont PAS posés à côté de l'appli : le jury de 3 défis sur 5 sanctionne une démo isolée. Ils s'intègrent par des **points d'accroche** (voir §2). Toucher un fichier hors de son périmètre (une page, la logique métier, la CI racine) = **petite MR séparée**, approuvée par quelqu'un qui possède ce périmètre. On ne glisse jamais ce changement dans la MR de son défi.

## 2. Arborescence et intégration des défis

```
src/app/                    pages et routes Next.js (pôle Cœur)
src/app/api/mcp/            endpoint MCP (défi IA)
src/lib/domain/             logique métier pure et testée : LA source de vérité
src/lib/data/               accès aux données
src/components/             composants partagés
src/defis/<defi>/           code d'un défi
ci/defis/<defi>.yml         jobs CI propres à un défi (inclus automatiquement)
.claude/skills/greenskill-analyser/   livrable du défi GreenSkill
.github/workflows/          fichier d'appel Toyota (figé)
deploy/docker-compose.yml   déploiement (lancé par la CI uniquement)
```

**Points d'accroche déjà posés** (le défi remplace le contenu, le pôle Cœur a placé l'appel) :

| Défi | Composant | Où il est rendu |
|---|---|---|
| Data Detective | `SlotDataDetective` (`src/defis/data-detective`) | à côté du résumé « x/y équipements prêts » de `/sortie` |
| UX casino | `SlotCasino` (`src/defis/ux`) | accueil `/` et `/sortie` |
| IA / MCP | `src/defis/ia` + `src/app/api/mcp/route.ts` | les tools appellent `src/lib/domain` |

Besoin d'un nouveau point d'accroche ? Issue ou petite MR au pôle Cœur. **Les défis appellent `src/lib/domain`, ils ne recopient jamais la logique.** Aucun défi n'importe le code interne d'un autre défi.

## 3. Branches propres

- `main` = ce qui tourne en prod. **Protégée**.
- Une branche = un sujet = une MR. Courte : quelques heures maximum, mergée ou supprimée avant de partir sur autre chose.
- Nom : `<préfixe>/<type>-<sujet-court>` en minuscules et tirets.
  Exemples : `ia/feat-tool-evaluer-paquetage`, `coeur/fix-menu-mobile`, `green/feat-catalogue-boucles`, `data/feat-rejeu-doublon`.
  `<type>` : `feat`, `fix`, `test`, `refactor`, `ci`, `docs`, `chore`.
- Toujours partir d'un `main` à jour :
  ```
  git switch main && git pull --ff-only
  git switch -c data/feat-rejeu-doublon
  ```
- Pour se remettre à jour : **rebase**, jamais de merge de `main` dans sa branche.
  ```
  git fetch origin && git rebase origin/main
  git push --force-with-lease      # uniquement sur SA branche
  ```
- Branche supprimée automatiquement après merge. Pas de branches mortes : une branche abandonnée, on la supprime.

## 4. Commits

- **Petits et réguliers** : un commit par étape qui compile et passe les tests. Le défi TPS note la **régularité des commits sur toute la nuit** (minimum 20) et la **progression** : pas de gros commit à 6 h du matin.
- Message : `<préfixe>: <ce qui change, au présent>` , ex. `data: affiche les sources du résumé paquetage`.
- `git add` **par nom de fichier**. Jamais `git add .` ni `git add -A`.
- **Identité Git** : on est tous root sur le serveur. Avant de committer où que ce soit, chacun règle SON identité dans le dépôt, avec l'e-mail lié à son compte GitHub (sinon le défi TPS ne nous compte pas) :
  ```
  git config --local user.name "Ton Nom"
  git config --local user.email "ton-email-github@exemple.fr"
  ```
- **Aucun secret dans Git** (clés API, tokens, mots de passe) : variables CI/CD GitLab masquées, ou `.env.local` non versionné. Modèle dans `.env.example`.
- Rien de généré : `node_modules/`, `.next/`, `coverage/`.

## 5. Merge Request

1. Rebase sur `origin/main`, puis `npm run lint && npm run typecheck && npm test` en local.
2. Push de sa branche, ouverture de la MR vers `main` : titre clair, description = quoi / pourquoi / comment tester, défi concerné.
3. **Toute MR qui ajoute du code ajoute ses tests.** Pas de test = pas de merge.
4. **Conditions de merge, toutes obligatoires** (GitLab bloque les deux premières) :
   - pipeline **verte** ;
   - toutes les discussions résolues ;
   - **1 commentaire `OK <prénom>`** d'une autre personne que l'auteur (du pôle propriétaire si la MR touche un périmètre qui n'est pas le sien) ;
   - branche rebasée sur `main`, sans conflit. Conflit avec le code d'un autre : on le résout AVEC lui, jamais à l'aveugle.
5. Merge par le **bouton GitLab** uniquement. Réglages du projet : merge commit avec historique semi-linéaire, **squash interdit** (chaque commit compte pour le défi TPS), branche source supprimée.
6. Un LLM ne merge **jamais** une MR qui touche `src/app/`, `src/lib/`, `deploy/`, `.gitlab-ci.yml`, `.github/` ou `REGLES.md` sans le feu vert explicite d'un humain du pôle propriétaire.

## 6. Pipeline CI/CD (GitLab)

Étapes : `verifier` (lint + types, tests + couverture, audit dépendances) → `construire` (build, sur MR) → `deployer` (sur `main` uniquement).

- **Couverture** : la pipeline échoue sous 60 % de lignes couvertes. Viser 80 % sur le nouveau code (seuil du Quality Gate SonarCloud « Sonar way »).
- **Audit** : la pipeline échoue s'il y a une vulnérabilité haute ou critique dans les dépendances (5 pts TPS).
- **Lint SonarJS** : ESLint embarque les règles SonarJS. Une erreur de lint, c'est un défaut que SonarCloud aurait vu : on corrige, on ne désactive pas la règle.
- **Jobs propres à un défi** (tests d'accessibilité, mesures de sobriété, vérif de données, évals IA...) :
  - dans `ci/defis/<defi>.yml` (le fichier existe déjà, inclus automatiquement par la CI racine) ;
  - nommés `<defi>:<nom>`, limités par `rules: changes:` au périmètre du défi ;
  - `allow_failure: true` tant qu'ils sont expérimentaux : un job de défi ne bloque jamais le déploiement des autres ;
  - moins de 10 min, pas de téléchargement de plusieurs Go : le runner (3 jobs en parallèle) est partagé par les 10.
- Pipeline rouge sur `main` = **priorité absolue** de celui qui l'a cassée : correctif ou revert immédiat. Pour le défi TPS, un Quality Gate rouge plus de 30 min coûte des points.

## 7. Défi TPS : contraintes qui s'appliquent à TOUT le monde

- GitLab est la **seule source de vérité**. Le dépôt GitHub public **https://github.com/AmazonIPrime/Git-Tonic-infonight** est synchronisé automatiquement : le job `miroir-github` pousse `main` à chaque pipeline de `main`, en parallèle du déploiement. SonarCloud scanne chaque push sur GitHub.
- **On ne pousse jamais, on ne commite jamais, on ne merge jamais sur GitHub** (ni web, ni PR, ni push) : le miroir refuse de forcer, la synchro casserait. Seule exception : aucune, même pas le fichier Toyota, qui passe par une MR GitLab avec le label `toyota-ok`.
- Les auteurs des commits sont reconnus sur GitHub par leur e-mail Git (§4) : chacun doit être **collaborateur** du dépôt GitHub (le propriétaire AmazonIPrime l'ajoute dans Settings > Collaborators).
- Job `miroir-github` rouge = GitHub n'est plus à jour : prévenir tout de suite le pôle Cœur.
- **Aucune exclusion** SonarCloud (interdit par le règlement) : tout `src/` compte, pages comprises. D'où des tests pour les composants aussi (Testing Library est installé).
- Pièges SonarCloud à éviter dès l'écriture :
  - `Math.random()` (défi casino !) : utiliser `crypto.getRandomValues` ;
  - adresses IP ou URL `http://` en dur dans `src/` : passer par une variable d'environnement ;
  - code dupliqué, fonctions trop complexes, `console.log` oubliés, `any`.
- **Fin de nuit** : gel des merges risqués la dernière heure. Le dernier scan doit être vert (−10 pts sinon) et pas moins bon que le précédent (−5 pts).

## 8. Déploiement

- **Uniquement par la pipeline de `main`** (job `deployer`, en parallèle du job `miroir-github`) : `docker compose -f deploy/docker-compose.yml up -d --build`, projet `ndi-app`, port 3000. Appli : `http://100.82.158.24:3000`.
- **On est tous root sur le serveur : personne (humain ou LLM) ne le modifie à la main.** Pas de `docker` manuel, pas de fichier édité en SSH, pas de `git pull` dans un dossier de prod, pas de changement de config GitLab ou du runner sans prévenir l'équipe. Exception : panne, et on l'annonce dans le canal de l'équipe.
- **Rollback** : bouton « Revert » de la MR fautive dans GitLab, ce qui crée une MR de revert qui repasse par la pipeline. Pas de bidouille sur le serveur.
- Après chaque déploiement, l'auteur vérifie que l'appli répond et que sa fonctionnalité s'affiche.

## 9. Consignes pour les LLM

Si tu es un agent IA qui travaille dans ce dépôt :

1. Lis ce fichier en entier avant ta première commande Git de la session, et `AGENTS.md` (Next.js 16 a des changements cassants : lire `node_modules/next/dist/docs/` avant d'écrire du code Next).
2. Identifie le pôle de l'humain qui te pilote et **reste dans son périmètre** (§1).
3. Jamais : push ou force-push sur `main`, force-push sur une branche d'autrui, merge forcé ou pipeline sautée, `git add .`, `git reset --hard` ou `git clean` sur du travail non poussé, suppression de la branche d'un autre, modification de `.github/workflows/`, intervention sur le serveur en SSH, secret en clair dans un fichier versionné, désactivation d'une règle de lint ou d'un test pour faire passer la pipeline.
4. Avant de proposer un merge, vérifie : pipeline verte, tests ajoutés, pas de fichier hors périmètre (`git diff --stat origin/main...HEAD`), historique propre (`git log --oneline origin/main..HEAD`).
5. Règle pas claire ou tâche qui oblige à sortir du périmètre : **arrête-toi et demande** à l'humain.
6. **Jamais de données simulées, fictives ou « de démo »** (pas de mock dans le code de l'appli, pas de valeurs inventées, pas de faux capteurs) : on n'a qu'une nuit, on ne les remplacerait jamais. Sources réelles uniquement : API publiques, capteurs du téléphone, saisie de l'utilisateur enregistrée en base. Les données factices sont autorisées **dans les tests seulement**. Le projet, ses chantiers et les défis sont décrits dans `docs/SUJET.md`.
7. Si tu changes une façon de travailler (nouveau job, nouveau dossier, nouveau point d'accroche), mets ce fichier à jour **dans la même MR**.

## 10. Journal des changements de règles

| Date | Qui | Changement |
|---|---|---|
| 2026-12-03 | Julien | Création : branches, MR sans squash, CI, contraintes TPS, déploiement par pipeline |
| 2026-12-03 | Julien | Compte GitLab root partagé (approbation par commentaire `OK <prénom>`), synchro GitHub par le job `miroir-github` |
| 2026-12-03 | Julien | Projet décrit dans `docs/SUJET.md` ; jamais de données simulées ; basique d'abord puis itérations |
