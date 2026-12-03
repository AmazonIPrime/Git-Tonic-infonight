# Défi « All in sur l'expérience utilisateur » : le tirage de vérification

## Le besoin

Un explorateur épuisé ne relit pas une liste de 30 lignes. Il peut en revanche tirer **une** carte,
vérifier **un** point avec ses mains, et appuyer sur l'un de deux gros boutons.

## La mécanique de casino, détournée

| Casino | Ici |
|---|---|
| Paquet de cartes | Un contrôle physique par carte, construit à partir de l'équipement **réellement saisi** |
| Tirage | « Tirer une carte » : hasard de `crypto.getRandomValues`, pondéré par ce que l'IA a appris |
| Main | Une seule carte à la fois, gardée en base : recharger la page ne permet pas de retirer au sort |
| Se coucher | « Reposer la carte » : ni jeton, ni apprentissage |
| Défausse | Une carte vérifiée sort du jeu pendant 2 h |
| Jetons | Un par contrôle fait, **quelle que soit la réponse** (pas d'intérêt à mentir). Aucune valeur, aucun argent |
| Cote | Chance estimée de trouver un problème, avec son incertitude |
| Jackpot | Tout le paquet est vérifié |

Les cartes signalées par le calcul de la sortie (`evaluerPaquetage` de `src/lib/domain/sortie`, appelé
sans recopier ses règles) passent avant les autres : un manque déjà connu ne se joue pas aux dés. Un
problème de batterie met en tête les cartes batterie et câble ; une panne, la carte d'essai.

## L'IA : un bandit qui apprend en ligne

Ce n'est **pas un modèle de langage** (aucune clé d'API) : c'est un bandit Bêta-Bernoulli à
**échantillonnage de Thompson**, écrit ici et testé.

- Chaque carte est un bras ; la récompense est « problème trouvé ».
- A priori uniforme Bêta(1, 1). Chaque « problème » ajoute 1 à alpha, chaque « conforme » 1 à bêta.
- Une carte peu vue emprunte aux autres cartes du même genre (batterie, présence...), pour au plus
  4 observations : ce qu'on apprend sur la batterie du GPS renseigne un peu celle de la radio.
- Au tirage, on échantillonne un taux dans la loi de chaque carte candidate (Marsaglia-Tsang,
  Box-Muller) et la plus forte valeur gagne : exploitation des contrôles qui révèlent des problèmes,
  exploration de ceux qu'on connaît mal.
- La cote affichée est la moyenne de la loi, avec son intervalle de crédibilité à 90 % (intégration
  numérique) et le nombre d'observations, propres et empruntées.

**Honnêteté** : sans aucune observation, l'interface dit que la cote n'est pas informative au lieu
d'afficher « 50 % ». Sous 5 observations, elle la dit fragile. L'IA n'apprend que des réponses réelles
de l'explorateur : aucun historique n'est préchargé.

**Limites** : les réponses sont déclaratives ; un seul explorateur donne peu d'observations en une
nuit ; le modèle suppose un taux de problème stable et n'oublie pas les anciennes réponses.

## Fichiers

| Fichier | Rôle |
|---|---|
| `paquet.ts` | Construit les cartes à partir du paquetage |
| `beta.ts` | Tirage et intervalle de la loi Bêta |
| `cotes.ts` | Cotes, défausse, choix de la carte |
| `donnees.ts` | Tables `ux_verifications` et `ux_carte_en_main` |
| `table.ts`, `actions.ts` | État du jeu et Server Actions |
| `tirage-verifications.tsx` | Composant à placer dans une page : `<TirageVerifications searchParams={searchParams} />` |

## Essayer

Sur `/sortie` (une fois le branchement mergé) : saisir un équipement, choisir durée et difficulté,
tirer une carte, répondre, puis ouvrir « Tableau des cotes ».
