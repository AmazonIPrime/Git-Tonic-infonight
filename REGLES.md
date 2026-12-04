# Règles du dépôt : branches, push, merge, déploiement

> **À lire avant toute action Git, par chaque humain ET chaque LLM (Claude, Copilot, Cursor, Codex, GLM...).**
> Ce fichier fait foi. On le modifie par MR comme le reste, jamais en direct sur `main`.
> `CLAUDE.md` et `AGENTS.md` renvoient ici.

> **EN VIGUEUR (04/12, Julien) : tout le monde, humain ou LLM, peut relire, corriger, rebaser et merger N'IMPORTE QUELLE branche poussée ou MR, de n'importe quel pôle, ancienne ou récente.** Aucune validation humaine, aucun accord de l'auteur ou du « propriétaire » du périmètre à attendre (des membres sont partis). Une branche poussée sans MR : on ouvre la MR et on la merge. Seules conditions : pipeline verte, discussions résolues, ordre des MR empilées, et les 3 interdits ci-dessous. Circuit au §5.

**Les 3 interdits absolus**
1. Jamais de push sur `main`, jamais de force-push sur `main`. Sur la branche de quelqu'un d'autre, seul le rebase de résolution de conflit avant merge est permis (§5, `--force-with-lease`).
2. Jamais de merge forcé : pas de « Merge immediately », pas de pipeline sautée (`[skip ci]`), pas de contournement d'une pipeline rouge, pas de merge en ligne de commande vers `main`.
3. Jamais de modification de `.github/workflows/` (fichier Toyota figé : toute modification disqualifie l'équipe du défi TPS).

---

## 1. L'équipe (10 personnes)

| Pôle | Qui | Périmètre possédé | Préfixe de branche |
|---|---|---|---|
| Cœur de l'appli (5) | à remplir | `src/app/` (pages), `src/lib/`, `src/components/` (hors UI), `deploy/`, `Dockerfile`, `.gitlab-ci.yml`, configs racine | `coeur` |
| UI / design (thème, navigation, composants) | Julien | `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx` (accueil), `src/components/navigation.ts`, `src/components/ui/`, `src/components/carte/` ; le style des pages de chantier passe par ces composants | `coeur` (sujet `ui-…`, ex. `coeur/feat-ui-menu`) |
| Défi « All in sur l'expérience utilisateur » (casino + IA) | à remplir | `src/defis/ux/` | `ux` |
| Défi « Data Detective » | à remplir | `src/defis/data-detective/` | `data` |
| Défi « Développez façon TPS » | à remplir | `.github/`, `vitest.config.mts`, règles ESLint qualité, `ci/defis/tps.yml`, SonarCloud | `tps` |
| Défi « GreenSkill » | à remplir | `.claude/skills/greenskill-analyser/`, `ci/defis/greenskill.yml` | `green` |
| Défi « IA qu'à demander » (serveur MCP) | à remplir | `src/defis/ia/`, `src/app/api/mcp/` | `ia` |

Remplir « Qui » avec les prénoms.

**Un seul compte GitLab pour tous : `root`.** GitLab ne sait donc pas qui fait quoi. Conséquences :
- l'**identité Git** de chacun (§4) est la seule trace de l'auteur : elle est obligatoire ;
- chaque MR indique son auteur en première ligne de description : `Auteur : <prénom> (<pôle>)` ;
- **pas de validation humaine** : ce sont les LLM de l'équipe qui mergent les MR, les leurs comme celles des autres, dès que les conditions du §5 sont réunies ;
- n'importe quel LLM de l'équipe peut **relire, corriger, rebaser et merger** la MR d'un autre (§5) ; on ne la ferme pas sans prévenir son auteur dans `ANNONCES.md`.

**Chacun possède son périmètre.** Les défis ne sont PAS posés à côté de l'appli : le jury de 3 défis sur 5 sanctionne une démo isolée. Ils s'intègrent dans les pages de l'appli (voir §2). Toucher un fichier hors de son périmètre (une page, la logique métier, la CI racine) = **petite MR séparée**, sans approbation à attendre. Corriger la branche d'un autre pour la rendre mergeable est toujours permis (§5). On ne glisse jamais ce changement dans la MR de son défi.

## 2. Arborescence et intégration des défis

```
src/app/                    pages et routes Next.js (pôle Cœur)
src/app/api/mcp/            endpoint MCP (défi IA)
src/lib/domain/<chantier>   logique métier pure et testée : LA source de vérité (un fichier ou dossier par chantier)
src/lib/data/<chantier>     accès aux données (requêtes SQL du chantier)
src/lib/db/connexion.ts     base SQLite unique (getDb), ouverte à la demande
src/lib/db/schemas/<c>.ts   tables d'un chantier : chacun n'édite que le sien
src/components/navigation.ts  menu : les 5 routes des chantiers, déjà posées
src/components/             composants partagés
src/defis/<defi>/           code d'un défi (dossiers vides au départ)
ci/defis/<defi>.yml         jobs CI propres à un défi (inclus automatiquement)
.claude/skills/greenskill-analyser/   livrable du défi GreenSkill
.github/workflows/          fichier d'appel Toyota (figé)
deploy/docker-compose.yml   déploiement (lancé par la CI uniquement)
```

**Contraintes de l'usine Toyota** (elle parcourt tout le dépôt, `.claude/` compris) : un seul `package.json`, à la racine. Aucun sous-paquet npm (ni dans `.claude/skills/`, ni dans `src/defis/ia/`, ni pour le serveur MCP, qui vit dans le projet Next.js racine). Aucun fichier `test_*.py` ou `*_test.py` (Toyota lancerait pytest dessus et la run deviendrait rouge) : nommer les scripts Python autrement, par ex. `mesure_*.py`.

**Le squelette ne contient aucune fonctionnalité** : 5 pages vides (une par chantier, déjà dans le menu), une base SQLite vide, un dossier vide par défi. Chaque chantier et chaque défi construit le sien.

**Brancher un défi dans une page** : le défi écrit son composant dans `src/defis/<defi>/`, puis une **petite MR** ajoute l'appel de ce composant dans la page du chantier concerné. Le serveur MCP du défi IA vit dans `src/defis/ia/` + `src/app/api/mcp/route.ts`.

**Pages et base** : une page qui lit la base est dynamique. Lire dans un composant `async` qui commence par `await connection()` (`import { connection } from "next/server"`), placé dans un `<Suspense>`. Écrire par une Server Action (`"use server"`) qui appelle `refresh()` (`next/cache`). Tests de la base : `// @vitest-environment node` en tête du fichier et `DB_PATH=":memory:"`. **Les défis appellent `src/lib/domain`, ils ne recopient jamais la logique.** Aucun défi n'importe le code interne d'un autre défi.

## 3. Branches propres

- `main` = ce qui tourne en prod. **Protégée**.
- Une branche = un sujet = une MR. Courte : quelques heures maximum, mergée ou supprimée avant de partir sur autre chose.
- Nom : `<préfixe>/<type>-<sujet-court>` en minuscules et tirets.
  Exemples : `ia/feat-tool-consulter-meteo`, `coeur/fix-menu-mobile`, `green/feat-catalogue-boucles`, `data/feat-rejeu-doublon`.
  `<type>` : `feat`, `fix`, `test`, `refactor`, `ci`, `docs`, `chore`.
- Toujours partir d'un `main` à jour :
  ```
  git switch main && git pull --ff-only
  git switch -c data/feat-rejeu-doublon
  ```
- Pour se remettre à jour : **rebase**, jamais de merge de `main` dans sa branche.
  ```
  git fetch origin && git rebase origin/main
  git push --force-with-lease --force-if-includes origin <ta-branche>   # uniquement sur SA branche
  ```
- Push refusé avec « stale info » ou « remote ref updated » : quelqu'un a poussé sur ta branche. **Ne force pas.** `git pull --rebase origin <ta-branche>`, vérifie avec `git log` que ses commits sont là, puis recommence. Branche partagée à plusieurs : préférer le bouton « Rebase » de la MR dans GitLab.
- Branche supprimée automatiquement après merge. Pas de branches mortes : une branche abandonnée, on la supprime.

## 4. Commits

- **Petits et réguliers** : un commit par étape qui compile et passe les tests. Le défi TPS note la **régularité des commits sur toute la nuit** (minimum 20) et la **progression** : pas de gros commit à 6 h du matin.
- Message : `<préfixe du pôle>: <ce qui change, au présent>` , ex. `data: affiche la règle de calcul du résultat contrôlé`. Pour un changement transverse de CI ou de doc, `ci:` ou `docs:` sont acceptés.
- `git add` **par nom de fichier**. Jamais `git add .` ni `git add -A`.
- **Identité Git** : on est tous root sur le serveur. Avant de committer où que ce soit, chacun règle SON identité dans le dépôt, avec l'e-mail lié à son compte GitHub (sinon le défi TPS ne nous compte pas) :
  ```
  git config --local user.name "Ton Nom"
  git config --local user.email "ton-email-github@exemple.fr"
  ```
- **Aucun secret dans Git** (clés API, tokens, mots de passe) : variables CI/CD GitLab masquées, ou `.env.local` non versionné. Modèle dans `.env.example`.
- **Secret poussé par erreur** (même sur une branche, même retiré au commit suivant) : on le **révoque et on le régénère tout de suite chez le fournisseur**, puis on prévient le pôle Cœur. Pas de squash et `main` part telle quelle sur le GitHub public : un commit de suppression laisse le secret dans l'historique.
- Rien de généré : `node_modules/`, `.next/`, `coverage/`, `data/` (base locale).
- **Conflit sur `package-lock.json`** au rebase : ne jamais le fusionner à la main. Prendre celui de `main` (`git checkout --theirs package-lock.json` pendant un rebase), relancer `npm install`, puis `git add package-lock.json` et `git rebase --continue`.

## 5. Merge Request

1. Rebase sur `origin/main`, puis `npm run lint && npm run typecheck && npm test` en local.
2. Push de sa branche, ouverture de la MR vers `main` : titre clair, description = quoi / pourquoi / comment tester, défi concerné.
3. **Toute MR qui ajoute du code ajoute ses tests.** Pas de test = pas de merge.
4. **Conditions de merge, toutes obligatoires** (GitLab bloque les deux premières) :
   - pipeline **verte** ;
   - toutes les discussions résolues ;
   - branche rebasée sur `main`, sans conflit.
5. Merge par le **bouton GitLab** uniquement. Réglages du projet : merge commit avec historique semi-linéaire, **squash interdit** (chaque commit compte pour le défi TPS), branche source supprimée.
6. **Les LLM relisent et mergent eux-mêmes, sans validation humaine**, toute MR (y compris `src/app/`, `src/lib/`, `deploy/`, `.gitlab-ci.yml`, `REGLES.md`). Le circuit, comme une équipe normale :
   1. **Annonce** dans `ANNONCES.md` : « REVUE/MERGE de !n ».
   2. **Revue** du diff (`git diff origin/main...origin/<branche>`) : bugs, tests présents et utiles, données simulées, secrets, URL en dur, fichiers hors périmètre, règles SonarJS. Un défaut réel : on le corrige sur la branche (petit commit) ou on le note en commentaire de la MR, puis on recommence la revue.
   3. **Collisions** : branche en retard ou en conflit avec `main` → on la rebase (`git fetch origin && git rebase origin/main`, ou le bouton « Rebase » de GitLab) et on résout les conflits soi-même en gardant les deux intentions (lire les deux versions et les MR d'origine, jamais `--ours`/`--theirs` à l'aveugle ; `package-lock.json` : règle du §4). On relance `npm run lint && npm run typecheck && npm run test:cov && npm run build`, puis `git push --force-with-lease`.
   4. **Ordre** : MR empilées dans l'ordre (celle du dessous d'abord, ce que dit sa description) ; deux MR qui touchent les mêmes fichiers, une à la fois (merge, puis rebase de l'autre).
   5. **Merge** par GitLab (bouton ou API de merge, jamais en ligne de commande vers `main`), pipeline verte uniquement : jamais de merge forcé ni de pipeline sautée.
   6. **Déploiement** : automatique par la pipeline de `main` (§8). Le LLM qui a mergé suit le job `deployer` jusqu'au vert, vérifie que l'appli répond et que la fonctionnalité s'affiche en prod ; rouge = correctif ou revert immédiat (§6).
   7. **FIN** dans `ANNONCES.md` avec le lien de la MR.
   Seule exception : `.github/` reste soumis au label `toyota-ok` du responsable TPS (§7).

## 6. Pipeline CI/CD (GitLab)

Étapes : `verifier` (lint + types, tests + couverture, audit dépendances) → `construire` (build, sur MR) → `deployer` (sur `main` uniquement).

- **Couverture** : la pipeline échoue sous 80 % de lignes ou de branches couvertes (condition du Quality Gate SonarCloud « Sonar way »). Le gate vérifie aussi la duplication (3 % max, tests compris) : factoriser plutôt que copier-coller.
- **Audit** : la pipeline échoue s'il y a une vulnérabilité haute ou critique dans les dépendances de production (périmètre de l'audit Toyota, 5 pts). Le job `audit-complet` signale celles des dépendances de dev sans bloquer.
- **Lint SonarJS typé** : ESLint embarque les règles SonarJS avec l'analyse de types. Une erreur de lint, c'est un défaut que SonarCloud aurait vu : on corrige, on ne désactive pas la règle.
- **Runners** : le runner général (3 jobs en parallèle) n'a **pas** accès à Docker. Seul le runner `deploy`, protégé (il ne prend que `main`), a le socket Docker et ne sert qu'au job `deployer`. Aucun autre job ne doit utiliser `docker`.
- **Jobs propres à un défi** (tests d'accessibilité, mesures de sobriété, vérif de données, évals IA...) :
  - dans `ci/defis/<defi>.yml` (le fichier existe déjà, inclus automatiquement par la CI racine) ;
  - nommés `<defi>:<nom>` (le job `garde-ci-defis` refuse toute autre clé de premier niveau : pas de `default`, `variables`, `include`, ni de job racine redéfini), limités par `rules: changes:` au périmètre du défi ;
  - `allow_failure: true` tant qu'ils sont expérimentaux : un job de défi ne bloque jamais le déploiement des autres ;
  - moins de 10 min, pas de téléchargement de plusieurs Go : le runner (3 jobs en parallèle) est partagé par les 10.
- Pipeline rouge sur `main` = **priorité absolue** de celui qui l'a cassée : correctif ou revert immédiat. Pour le défi TPS, un Quality Gate rouge plus de 30 min coûte des points.
- **Rouge sans coupable** (nouvelle alerte `npm audit`, panne d'infra au déploiement) : un revert ne sert à rien. Le pôle Cœur prend la main : MR prioritaire `coeur/fix-audit-<dépendance>` (montée de version ou `overrides` dans `package.json`) par le circuit normal ; pour l'infra, annonce dans le canal puis exception panne du §8. Un LLM diagnostique, prépare la MR et la merge une fois sa pipeline verte.

## 7. Défi TPS : contraintes qui s'appliquent à TOUT le monde

- GitLab est la **seule source de vérité**. Le dépôt GitHub public **https://github.com/AmazonIPrime/Git-Tonic-infonight** est synchronisé automatiquement : le job `miroir-github` pousse `main` à chaque pipeline de `main`, en parallèle du déploiement. SonarCloud scanne chaque push sur GitHub.
- **On ne pousse jamais, on ne commite jamais, on ne merge jamais sur GitHub** (ni web, ni PR, ni push) : le miroir refuse de forcer, la synchro casserait. Aucune exception, même pas le fichier Toyota, qui passe par une MR GitLab avec le label `toyota-ok`. Le responsable TPS ne pose ce label que quand TOUT est prêt, car une seule run Toyota rouge fait perdre le bonus de 5 pts pour la nuit :
  1. dépôt GitHub public et job `miroir-github` vert ;
  2. inscription validée : `teams/<slug>.yml` existe sur Haingue/nuitdelinfo2026 ;
  3. projet importé sur SonarCloud, « Automatic Analysis » désactivée (Administration > Analysis Method) ;
  4. secret `SONAR_TOKEN` posé dans le dépôt GitHub ;
  5. fichier d'appel copié tel quel depuis l'issue d'inscription.
- Une fois SonarCloud branché, définir la variable CI GitLab `SONAR_PROJECT_KEY` (et `SONAR_TOKEN`, masquée et protégée, si l'API l'exige) : le job `tps:quality-gate` affiche alors le Quality Gate de chaque commit de `main` dans GitLab.
- Les auteurs des commits sont reconnus sur GitHub par leur e-mail Git (§4) : chacun doit être **collaborateur** du dépôt GitHub (le propriétaire AmazonIPrime l'ajoute dans Settings > Collaborators).
- Job `miroir-github` rouge = GitHub n'est plus à jour : prévenir tout de suite le pôle Cœur.
- **Aucune exclusion** SonarCloud (interdit par le règlement). Le scan Toyota analyse **tout le dépôt**, pas seulement `src/` : pages, configs racine, tout script ajouté ailleurs. Vitest ne mesure la couverture que dans `src/` : du code exécutable hors de `src/` compte comme non couvert. Donc le code va dans `src/` avec ses tests (Testing Library est installé pour les composants). Ne pas ranger de code dans des dossiers `dto/`, `entity/` ou `model/` : Toyota les ignore d'office.
- Pièges SonarCloud à éviter dès l'écriture :
  - `Math.random()` (défi casino !) : utiliser `crypto.getRandomValues` ;
  - adresses IP ou URL `http://` en dur dans `src/` : passer par une variable d'environnement lue côté serveur (route API, Server Action, composant serveur), fournie en prod par la variable CI `APP_ENV_FILE`. Pas de `NEXT_PUBLIC_*` (le build Docker ne reçoit aucune variable). Côté navigateur, appeler une URL relative (`/api/...`) ;
  - code dupliqué, fonctions trop complexes, `console.log` oubliés, `any`.
- **Fin de nuit** : gel des merges risqués la dernière heure. Le dernier scan doit être vert (−10 pts sinon) et pas moins bon que le précédent (−5 pts).

## 8. Déploiement

- **Uniquement par la pipeline de `main`** (job `deployer`, en parallèle du job `miroir-github`) : `docker compose -f deploy/docker-compose.yml up -d --build`, projet `ndi-app`, port 3000. Appli : `http://100.82.158.24:3000`.
- **SSH sur le CT `hackathon` autorisé aux humains et aux LLM** (diagnostic, logs, dépannage, installation d'outils). Conditions : annoncer dans `ANNONCES.md` avant toute modification du serveur (diagnostic en lecture seule libre) ; rien de destructif (données, volumes, comptes, branches) ni de redémarrage de GitLab, de Docker ou du CT sans le feu vert d'un humain. Le déploiement de l'appli reste fait par la pipeline : pas de `git pull` dans un dossier de prod. Le SSH s'arrête au CT : jamais le host Proxmox ni les autres machines du réseau.
- **Variables de prod** (`APP_ENV_FILE`, copiée en `deploy/.env.prod`) : elles n'existent qu'à l'exécution, jamais au build. Lire `process.env` côté serveur après `await connection()` (`import { connection } from "next/server"`) ou dans un handler POST, sinon la route est prérendue au build avec une valeur vide.
- Si le contrôle de santé échoue après un déploiement, le job `deployer` remet automatiquement l'image précédente et reste rouge.
- **Rollback** : bouton « Revert » de la MR fautive dans GitLab, ce qui crée une MR de revert qui repasse par la pipeline. Pas de bidouille sur le serveur.
- Après chaque déploiement, celui qui a mergé (humain ou LLM) vérifie que l'appli répond et que la fonctionnalité s'affiche.

## 9. Consignes pour les LLM

Si tu es un agent IA qui travaille dans ce dépôt :

0. **Règle importante : annonce ce que tu fais** dans `ANNONCES.md` (branche `annonces`) avant de modifier un fichier, et annonce la fin. Ne touche pas à un fichier annoncé par quelqu'un d'autre. Mode d'emploi : [AGENTS.md](AGENTS.md).
1. Lis ce fichier en entier avant ta première commande Git de la session, et `AGENTS.md` (Next.js 16 a des changements cassants : lire `node_modules/next/dist/docs/` avant d'écrire du code Next).
2. Identifie le pôle de l'humain qui te pilote et **reste dans son périmètre** (§1).
3. Jamais : push ou force-push sur `main`, force-push sur une branche d'autrui hors rebase de résolution de conflit avant merge (§5), merge forcé ou pipeline sautée, `git add .`, `git reset --hard` ou `git clean` sur du travail non poussé, suppression de la branche d'un autre, modification de `.github/workflows/`, intervention SSH hors du CT `hackathon` ou hors des conditions du §8, secret en clair dans un fichier versionné, désactivation d'une règle de lint ou d'un test pour faire passer la pipeline.
4. Avant de proposer un merge, vérifie : pipeline verte, tests ajoutés, pas de fichier hors périmètre (`git diff --stat origin/main...HEAD`), historique propre (`git log --oneline origin/main..HEAD`).
5. Règle pas claire ou tâche qui oblige à sortir du périmètre : **arrête-toi et demande** à l'humain.
6. **Jamais de données simulées, fictives ou « de démo »** (pas de mock dans le code de l'appli, pas de valeurs inventées, pas de faux capteurs) : on n'a qu'une nuit, on ne les remplacerait jamais. Sources réelles uniquement : API publiques, capteurs du téléphone, saisie de l'utilisateur enregistrée en base. Les données factices sont autorisées **dans les tests seulement**. Le projet, ses chantiers et les défis sont décrits dans `docs/SUJET.md`.
7. Si tu changes une façon de travailler (nouveau job, nouveau dossier, nouvelle intégration d'un défi), mets ce fichier à jour **dans la même MR**.

## 10. Journal des changements de règles

| Date | Qui | Changement |
|---|---|---|
| 2026-12-03 | Julien | Création : branches, MR sans squash, CI, contraintes TPS, déploiement par pipeline |
| 2026-12-03 | Julien | Compte GitLab root partagé (approbation par commentaire `OK <prénom>`), synchro GitHub par le job `miroir-github` |
| 2026-12-03 | Julien | Projet décrit dans `docs/SUJET.md` ; jamais de données simulées ; basique d'abord puis itérations |
| 2026-12-03 | Julien | Pôle UI / design réservé à Julien (§1) : thème, layout, navigation, `src/components/ui/`, carte |
| 2026-12-03 | Julien | Squelette pur (aucune fonctionnalité, dossiers de défis vides), base SQLite, merge commit simple, HTTPS tailnet, règle du lockfile |
| 2026-12-03 | Julien | Revue du squelette : runner `deploy` protégé seul à piloter Docker, couverture 80 %, audit prod, lint typé, garde des CI de défis, repli auto du déploiement, procédures (force-push, secret poussé, rouge sans coupable, label `toyota-ok`) |
| 2026-12-03 | Saidi | Annonces obligatoires des agents dans `ANNONCES.md` (branche `annonces`, hors MR, conservée) |
| 2026-12-03 | Saidi | SSH sur le CT `hackathon` autorisé aux LLM, sous conditions (§8) ; host et autres machines exclus |
| 2026-12-04 | Julien | Plus de validation humaine ni de commentaire `OK <prénom>` : les LLM relisent, règlent les collisions (rebase et conflits, y compris sur la MR d'un autre), mergent par GitLab et suivent le déploiement (§1, §5, §6, §8) |
