# Catalogue des motifs de surconsommation

Pile visée : Next.js 16 (App Router, `cacheComponents: true`), React 19, `node:sqlite`, capteurs du
téléphone. Chaque motif donne : quoi chercher, avant / après, et **quand ne pas corriger**.

Les exemples sont des patrons à adapter, pas du code à coller.

## Sommaire

- Réseau : R1 appels en boucle, R2 même donnée redemandée, R3 requête sans délai ni abandon
- Base : B1 requêtes en boucle, B2 écritures en boucle, B3 lecture non bornée
- Capteurs et client : C1 GPS, C2 timers et écouteurs, C3 flux capteurs, C4 JavaScript envoyé au téléphone
- CPU et mémoire : M1 recherche dans une boucle, M2 cache qui ne fait que grandir, M3 entrées/sorties répétées
- Outillage : O1 environnement de test
- Faux positifs fréquents

## Recherches de départ

Depuis la racine du dépôt. Elles donnent des candidats à lire, pas des constats.

```bash
g() { git grep -nE "$1" -- 'src/*.ts' 'src/*.tsx' ':!*.test.*'; }
g '\bfor \(|\.map\(async|\.forEach\(async|while \('                    # boucles : fetch ou SQL dedans ?
g 'fetch\('                                                                # R1 R2 R3
g '\.prepare\(|\.exec\('                                                   # B1 B2 B3
g 'getCurrentPosition|watchPosition|devicemotion|deviceorientation'        # C1 C3
g 'setInterval|setTimeout|addEventListener|requestAnimationFrame|new (WebSocket|EventSource)'   # C2
g '"use client"'                                                            # C4
g '\.(find|filter|includes|indexOf)\('                                       # M1
g 'new (Map|Set)\b|readFileSync|writeFileSync'                              # M2 M3
```

## R1. Appels réseau en boucle (N+1)

Avant : N points, N requêtes l'une après l'autre.

```ts
for (const p of positions) {
  const r = await fetch(`${base}?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m`);
  releves.push(await r.json());
}
```

Après : une requête groupée quand l'API le permet (Open-Meteo accepte des listes séparées par des
virgules ; vérifier la forme de la réponse, un tableau dès qu'il y a plusieurs points).

```ts
const params = new URLSearchParams({
  latitude: positions.map((p) => p.lat).join(","),
  longitude: positions.map((p) => p.lon).join(","),
  current: "temperature_2m",
});
const r = await fetch(`${base}?${params}`, { signal: AbortSignal.timeout(8000) });
```

Attention : remplacer la boucle par `Promise.all` réduit l'**attente**, pas le **nombre** d'appels. Ne
pas le présenter comme un gain de consommation.

## R2. Même donnée redemandée

Chaque affichage relance l'appel alors que la source n'a pas changé. Chercher la donnée déjà reçue
(base, mémoire) et son âge avant d'appeler.

Avant :

```ts
const releve = await interroger(position);        // à chaque rendu
if (!releve) return dernierEnregistre();
```

Après, règle pure et testée dans `src/lib/domain/`, la durée étant **validée par un humain** :

```ts
export const FRAICHEUR_MS = 15 * 60 * 1000;

export function reutilisable(
  dernier: { position: Position; recu: string },
  position: Position,
  maintenant: number,
): boolean {
  const age = maintenant - Date.parse(dernier.recu);
  const memeLieu = dernier.position.lat === position.lat && dernier.position.lon === position.lon;
  return memeLieu && age >= 0 && age < FRAICHEUR_MS;
}
```

```ts
const dernier = dernierEnregistre();
if (dernier && reutilisable(dernier, position, Date.now())) return dernier;
const releve = await interroger(position);
```

Pièges à traiter avant de livrer :

- si l'interface affiche « source injoignable » dès que `enDirect` vaut `false`, une donnée réutilisée
  déclencherait ce message à tort : distinguer trois origines (direct, récent, secours) ;
- toujours afficher l'heure de réception ; une alerte (orage, chaleur) peut arriver avec ce retard ;
- offrir un « actualiser » explicite si la décision est critique.

Autres outils, selon le cas :

| Besoin | Outil | Limite |
|---|---|---|
| Plusieurs composants lisent la même chose dans **une** requête | `cache()` de React autour de la fonction de lecture | ne survit pas à la requête |
| Réutiliser **entre** requêtes un résultat en lecture seule | `"use cache"` + `cacheLife(...)` | pas pour une fonction qui écrit, ni qui lit `cookies()` / `searchParams` ; entrées en mémoire, clé = arguments |
| Invalider après une écriture | `cacheTag` + `updateTag` / `revalidateTag` | à tester |

Ne pas corriger si la donnée doit être exacte à chaque affichage (état d'urgence, vigilance).

## R3. Requête sans délai ni abandon

Avant : `await fetch(url)` peut garder la connexion ouverte très longtemps sur un réseau faible.

Après : `fetch(url, { signal: AbortSignal.timeout(8000) })`. Côté client, annuler au démontage :

```tsx
useEffect(() => {
  const controle = new AbortController();
  fetch("/api/etat", { signal: controle.signal })
    .then((r) => r.json())
    .then(setEtat)
    .catch(() => {});
  return () => controle.abort();
}, []);
```

Mieux encore si possible : lire la donnée dans un composant serveur et ne rien demander depuis le client.

## B1. Requêtes SQL en boucle

Avant :

```ts
const taches = db.prepare("SELECT id, titre FROM taches").all();
for (const t of taches) {
  t.etapes = db.prepare("SELECT libelle FROM etapes WHERE tache_id = ?").all(t.id);
}
```

Après : une jointure, puis regroupement en mémoire en une passe.

```ts
const lignes = getDb()
  .prepare(
    `SELECT t.id, t.titre, e.libelle FROM taches t
     LEFT JOIN etapes e ON e.tache_id = t.id ORDER BY t.id`,
  )
  .all();
```

Ajouter l'index sur la colonne de jointure dans le fichier de schéma du chantier
(`CREATE INDEX IF NOT EXISTS ...`), et le vérifier avec `EXPLAIN QUERY PLAN`.

## B2. Écritures SQL en boucle

Avant : chaque `run` est une transaction, donc une écriture validée sur disque.

```ts
for (const m of mesures) db.prepare("INSERT INTO mesures (v) VALUES (?)").run(m);
```

Après : requête préparée une fois, une seule transaction (`node:sqlite` : `exec` explicite).

```ts
const ajout = db.prepare("INSERT INTO mesures (v) VALUES (?)");
db.exec("BEGIN");
try {
  for (const m of mesures) ajout.run(m);
  db.exec("COMMIT");
} catch (erreur) {
  db.exec("ROLLBACK");
  throw erreur;
}
```

Même famille : une écriture déclenchée par une **lecture** (journaliser ou mémoriser à chaque affichage).
N'écrire que si la valeur a changé.

## B3. Lecture non bornée

Avant : `SELECT * FROM historique ORDER BY date DESC` puis tout est rendu à l'écran.

Après : colonnes utiles, `LIMIT`, pagination, index qui sert le tri.

```sql
CREATE INDEX IF NOT EXISTS historique_date ON historique (date DESC);
SELECT id, date, libelle FROM historique ORDER BY date DESC LIMIT ?;
```

Ne pas corriger si le volume est borné par l'usage (quelques dizaines de lignes saisies à la main), ou
si un calcul a besoin de toutes les lignes : tronquer fausserait le résultat. Pour une somme, la faire
en SQL (`SUM ... GROUP BY`) seulement si la règle métier reste à un seul endroit et testée.

## C1. Géolocalisation

Le GPS pèse lourd sur la batterie.

Avant : chaque appui force une nouvelle mesure (`maximumAge` vaut 0 par défaut) ; plusieurs appuis
empilent les demandes.

```ts
navigator.geolocation.getCurrentPosition(succes, echec, { timeout: 10000 });
```

Après : accepter une position récente, bloquer le bouton pendant la recherche.

```ts
setEnCours(true);
navigator.geolocation.getCurrentPosition(succes, echec, {
  timeout: 10000,
  maximumAge: 60_000,          // durée à valider : dépend de la vitesse de déplacement
  enableHighAccuracy: false,
});
// succes et echec appellent setEnCours(false) ; <button disabled={enCours}>
```

`watchPosition` : toujours `clearWatch` au démontage, et seulement tant que l'écran en a besoin.

## C2. Timers, écouteurs et connexions jamais arrêtés

Avant :

```tsx
useEffect(() => {
  setInterval(rafraichir, 5000);
}, []);
```

Après : nettoyage, et silence quand la page est masquée.

```tsx
useEffect(() => {
  const id = setInterval(() => {
    if (!document.hidden) rafraichir();
  }, 60_000);
  return () => clearInterval(id);
}, [rafraichir]);
```

Même exigence pour `addEventListener`, `requestAnimationFrame`, `WebSocket`, `EventSource`. La période
d'une surveillance de sécurité (inactivité) ne s'allonge pas sans accord humain.

## C3. Flux capteurs traités à pleine fréquence

`devicemotion` émet des dizaines de fois par seconde. Un `setState` par événement = un rendu par
événement.

Avant : `window.addEventListener("devicemotion", (e) => setMesure(e));`

Après : mémoriser dans une référence, publier à période fixe, tout retirer au démontage.

```tsx
useEffect(() => {
  let dernierMouvement = 0;
  const capter = (e: DeviceMotionEvent) => {
    if (depasseSeuil(e.acceleration)) dernierMouvement = Date.now(); // seuil dans src/lib/domain
  };
  window.addEventListener("devicemotion", capter);
  const id = setInterval(() => setActivite(dernierMouvement), 1000);
  return () => {
    window.removeEventListener("devicemotion", capter);
    clearInterval(id);
  };
}, []);
```

## C4. JavaScript envoyé au téléphone

- `"use client"` en haut d'une page alors qu'un seul bouton est interactif : descendre la directive sur
  ce composant.
- Bibliothèque lourde (carte, graphique) chargée avant d'être visible : depuis un composant client,

```tsx
const Carte = dynamic(() => import("@/components/carte"), { ssr: false });
```

- Image lourde dans une balise `img` : `next/image` avec dimensions.
- `<Link prefetch>` sur de longues listes : laisser le préchargement par défaut ou `prefetch={false}`
  après lecture de `node_modules/next/dist/docs/app/guides/adopting-partial-prefetching.md`.

## M1. Recherche linéaire dans une boucle (quadratique)

Avant : `const jointes = a.map((x) => ({ ...x, y: b.find((y) => y.id === x.id) }));`

Après :

```ts
const parId = new Map(b.map((y) => [y.id, y]));
const jointes = a.map((x) => ({ ...x, y: parId.get(x.id) }));
```

Seulement si les deux tableaux peuvent dépasser quelques centaines d'éléments.

## M2. Cache en mémoire qui ne fait que grandir

Avant : `const cache = new Map<string, Releve>();` au niveau du module, jamais purgé (le serveur vit
longtemps, le conteneur est limité en mémoire).

Après : taille bornée (retirer la plus ancienne clé avec `cache.keys().next().value`) ou durée de vie.
Une seule instance pour les ressources chères : la base s'obtient par `getDb()`, jamais par un
`new DatabaseSync` dans une requête.

## M3. Entrées/sorties répétées sur le chemin d'une requête

Avant : `JSON.parse(readFileSync(chemin, "utf8"))` à chaque requête pour un fichier qui ne change pas.

Après : lecture paresseuse mémorisée dans le module (comme `getDb`), ou import statique du JSON.
Même famille : journalisation dans une boucle, sérialisation d'un gros objet pour n'en lire qu'un champ.

## O1. Environnement de test

Chaque fichier de test recrée `jsdom`, même quand il ne touche pas au DOM. Par fichier :
`// @vitest-environment node` en première ligne. Globalement : essayer `--pool=vmThreads` en ligne de
commande et comparer (voir mesures.md). `vitest.config.mts` appartient au pôle `tps` : proposer, ne pas
modifier.

## Faux positifs fréquents

- Quelques `filter` / `reduce` successifs sur une petite liste : la lisibilité prime.
- Boucle exécutée une seule fois au démarrage (création des tables dans `getDb`).
- Calcul sur des constantes dans une page prérendue au build : coût nul à l'exécution.
- `useMemo` / `useCallback` ajoutés partout : ils coûtent aussi ; seulement sur un calcul mesuré cher.
- `await` successifs dont chacun dépend du précédent.
- `prepare` d'une requête unitaire à chaque appel : négligeable à faible fréquence.
