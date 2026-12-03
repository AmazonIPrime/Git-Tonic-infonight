---
name: greenskill-analyser
description: >-
  Éco-conception du code TypeScript / React / Next.js du projet : détecte et corrige les structures
  qui surconsomment mémoire, CPU, entrées/sorties, réseau, batterie ou base de données (appels réseau
  ou requêtes SQL en boucle, requêtes répétées sans réutilisation, timers et capteurs jamais arrêtés,
  fuites mémoire, calculs quadratiques, JavaScript client inutile), avec mesure avant et après.
  À utiliser dès que l'utilisateur écrit « réduis la consommation de ... », « /greenskill-analyser »,
  « analyse la sobriété », « éco-conception », « green IT », « ça consomme trop », « optimise la
  batterie / le réseau / la mémoire », même si le mot « skill » n'est pas prononcé.
argument-hint: "[fichier, dossier, route ou fonctionnalité] [--analyse]"
---

# GreenSkill : réduire la consommation du code

Objectif : moins de travail machine pour le même service. L'appli tourne sur le téléphone d'un
explorateur isolé (batterie et réseau rares) et sur un petit serveur Node avec SQLite.

Deux fichiers complètent celui-ci. Les lire au moment voulu :

- [catalogue.md](catalogue.md) : motifs à détecter, commandes de recherche, exemples avant / après (étapes 2 et 4) ;
- [mesures.md](mesures.md) : comment obtenir un chiffre réel (étapes 3 et 6).

## Règles qui priment

1. **Le dépôt a ses règles.** Lire `REGLES.md` (il fait foi) et `AGENTS.md` avant toute action. Next.js
   de ce projet a des changements cassants : lire la doc dans `node_modules/next/dist/docs/` avant
   d'écrire du code Next.
2. **Aucun gain inventé.** Un chiffre n'apparaît dans le rapport que s'il a été mesuré pendant cette
   session, avec la commande et les conditions. Sinon écrire « non mesuré » et décrire le mécanisme.
3. **Même service rendu.** Une correction qui change ce que voit l'utilisateur (fraîcheur d'une donnée,
   alerte retardée, liste tronquée) est une décision humaine : la proposer, ne pas l'imposer.
4. **Ne pas optimiser l'insignifiant.** Trois passes sur un tableau de 13 éléments ne sont pas un
   problème. Le dire et passer : une correction inutile coûte de la lisibilité et des tests.
5. **Jamais de données simulées** dans l'appli. Les doubles de test sont permis dans les tests et dans les
   sondes de mesure temporaires.

## Méthode

### 0. Comprendre la demande

La cible est ce qui suit « réduis la consommation de » ou les arguments de la commande (`$ARGUMENTS`) :

| Demande | Cible |
|---|---|
| un fichier ou un dossier | ce chemin et ce qu'il importe |
| une route (`/cockpit`) | `src/app/<route>/`, puis ses imports dans `src/lib/` et `src/components/` |
| une fonctionnalité (« la météo ») | la retrouver par recherche, annoncer les fichiers retenus |
| rien | tout `src/` (hors tests), puis `next.config.ts` et `vitest.config.mts` |

Si la demande précise une ressource (batterie, réseau, mémoire, base), la traiter en premier.
Avec `--analyse`, ou si l'utilisateur demande seulement un avis : s'arrêter après l'étape 3 et rendre
le rapport, sans modifier aucun fichier.

### 1. Cibler

Dresser la liste des fichiers, et pour chacun noter **quand son code s'exécute** : au build, à chaque
requête, à chaque rendu client, à chaque événement capteur, une seule fois à l'ouverture. C'est ce qui
décide si un motif compte.

```bash
git ls-files 'src/**/*.ts' 'src/**/*.tsx' | grep -v '\.test\.'
```

### 2. Détecter

Passer les recherches de [catalogue.md](catalogue.md), puis **lire chaque fichier ciblé** : une
recherche textuelle trouve des candidats, pas des constats. Pour chaque candidat, répondre à :

- **Fréquence** : combien de fois par requête, par minute, par session ?
- **Volume** : sur combien d'éléments ? Borné par le code, ou grandit-il avec l'usage ?
- **Coût unitaire** : CPU (négligeable en dessous de quelques centaines d'éléments) < disque (SQLite)
  < réseau < radio et GPS d'un téléphone.

Un constat = `fichier:ligne`, motif, fréquence x volume, ressource touchée, correction proposée, risque.
Classer : **à corriger**, **à décider par un humain**, **à surveiller** (coûteux seulement si le volume
grandit), **écarté** (avec la raison). Lister aussi les écartés : ils montrent ce qui a été regardé.

### 3. Mesurer avant

Pour chaque constat à corriger, obtenir une valeur de départ avec [mesures.md](mesures.md). Préférer
les compteurs déterministes (appels réseau, requêtes SQL, lignes lues, octets transférés) aux durées,
qui varient avec la charge de la machine. Si la mesure est impossible ici (batterie d'un téléphone),
l'écrire.

### 4. Corriger

Avant la première modification :

1. **Périmètre** (`REGLES.md` §1) : identifier le pôle de l'humain qui pilote et le propriétaire de
   chaque fichier visé. Fichier hors de son périmètre : **s'arrêter et demander**. S'il est d'accord,
   la correction part dans une petite MR séparée, approuvée par le pôle propriétaire. Jamais dans une
   MR d'un autre sujet. Jamais `.github/workflows/`.
2. **Annonces** (`AGENTS.md`) : lire `ANNONCES.md` (branche `annonces`). Fichier annoncé par un autre
   sans `FIN` : ne pas y toucher, prévenir l'humain. Sinon annoncer `DÉBUT` et pousser avant de modifier.
3. **Branche** : partir de `origin/main` à jour, préfixe du pôle (ex. `green/refactor-cache-meteo`).

Puis corriger **un constat à la fois** :

- la plus petite modification qui supprime le gaspillage ; pas de nouvelle dépendance pour optimiser ;
- les règles de décision (fraîcheur, seuils, bornes) vont dans `src/lib/domain/`, testées ;
- ajouter un test qui échouerait si le gaspillage revenait (ex. « deux lectures rapprochées, un seul
  appel `fetch` ») ;
- un commit par constat, message préfixé par le pôle, `git add` fichier par fichier.

### 5. Vérifier

```bash
npm run lint && npm run typecheck
npm test -- --coverage --coverage.thresholds.lines=80 --coverage.thresholds.branches=80
npm run build   # si une page, une route ou la configuration a changé
```

Une vérification rouge se corrige ou la modification s'annule. Ne jamais désactiver une règle de lint
ou un test. Vérifier le périmètre : `git diff --stat origin/main...HEAD`.

### 6. Mesurer après

Refaire **la même mesure, dans les mêmes conditions** qu'à l'étape 3. Aucun écart ou écart dans le
bruit : le dire, et se demander si la correction mérite d'être gardée.

### 7. Rapporter

```markdown
## GreenSkill : <cible> (commit <sha court>)

| # | fichier:ligne | motif | ressource | statut | avant | après |
|---|---|---|---|---|---|---|

### Mesures
Commande, conditions (machine, charge, volume de données), nombre de répétitions.

### Écartés
fichier:ligne et raison.

### Non vérifié
Ce qui n'a pas été mesuré ou testé, et pourquoi.
```

Écrire « 5 appels au lieu de 1 pour 5 affichages » et non « 80 % d'économie d'énergie » : aucun
wattmètre ni facteur CO2 n'a été utilisé, ne pas convertir en kWh ou en grammes de CO2.

Livraison : MR vers `main` selon `REGLES.md` §5 (première ligne `Auteur : <prénom> (<pôle>)`, quoi /
pourquoi / comment tester). **Ne jamais merger, ne jamais écrire de commentaire `OK <prénom>`, ne
jamais pousser sur `main`.** Annoncer `FIN` avec le lien de la MR.
