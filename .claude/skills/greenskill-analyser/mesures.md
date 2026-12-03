# Mesurer pour de vrai

Règle : même commande, mêmes conditions, avant et après. Noter la charge (`uptime`) : la machine peut
être partagée. Répéter au moins 3 fois toute mesure de durée et donner la médiane.

Les fichiers de mesure sont **temporaires** : les écrire hors du dépôt, ou, pour une sonde Vitest, dans
`src/` puis les supprimer aussitôt. Vérifier avec `git status --short` qu'il ne reste rien. Rien n'est
commité : ni sonde, ni base de mesure, ni relevé.

| Ce qu'on veut savoir | Mesure | Fiabilité |
|---|---|---|
| Nombre d'appels `fetch` ou de requêtes | sonde Vitest, ou relais compteur | déterministe |
| Lignes lues, octets produits | sonde Vitest | déterministe |
| Usage d'un index | `EXPLAIN QUERY PLAN` | déterministe |
| Poids d'une réponse HTTP | `curl -w "%{size_download}"` | déterministe à données égales |
| Poids des fichiers statiques | `npm run build` puis `du -sb .next/static` | déterministe |
| Temps CPU, mémoire, durée | répétitions + médiane | bruité |
| Batterie, GPS, radio | téléphone réel et profileur du navigateur | sinon écrire « non mesuré » |

## Sonde Vitest (appels, volumes, plan SQL)

`src/zz-sonde-green.test.ts`, à supprimer après usage. Adapter les imports à la cible.

```ts
// @vitest-environment node
import { afterAll, expect, it, vi } from "vitest";
import { obtenirMeteo } from "@/lib/data/cockpit";
import { fermerDb, getDb } from "@/lib/db/connexion";

process.env.DB_PATH = ":memory:";
afterAll(fermerDb);

it("compte les appels réseau pour 5 lectures de la même position", async () => {
  const appels = vi.fn(async () => new Response("{}", { status: 503 }));
  vi.stubGlobal("fetch", appels);
  for (let i = 0; i < 5; i++) await obtenirMeteo({ lat: -24.75, lon: 15.29 });
  console.info("appels fetch :", appels.mock.calls.length);
  expect(appels).toHaveBeenCalled();
});

it("montre le plan d'une requête", () => {
  console.info(getDb().prepare("EXPLAIN QUERY PLAN SELECT * FROM equipements ORDER BY categorie").all());
});
```

```bash
npx vitest run src/zz-sonde-green.test.ts --disableConsoleIntercept ; rm src/zz-sonde-green.test.ts
```

Le double ci-dessus répond en erreur : il mesure le chemin « source injoignable ». Pour le chemin
nominal, utiliser le relais compteur, qui transmet les vraies réponses.

Pour étudier la montée en charge, remplir la base `:memory:` par paliers (10, 100, 1000, 10000 lignes)
avec les fonctions d'écriture de `src/lib/data/`, puis relever nombre de lignes, taille de
`JSON.stringify(resultat)` et durée médiane. Dire à partir de quel palier cela compte.

## Relais compteur (appli réellement construite)

Dans un dossier temporaire hors dépôt, `relais.mjs` :

```js
import http from "node:http";
const AMONT = "https://api.open-meteo.com/v1/forecast";
let n = 0;
http.createServer(async (requete, reponse) => {
  if (requete.url === "/n") return reponse.end(String(n));
  n++;
  const r = await fetch(AMONT + requete.url.slice(requete.url.indexOf("?")));
  reponse.writeHead(r.status, { "content-type": "application/json" });
  reponse.end(await r.text());
}).listen(47811, "127.0.0.1");
```

Lancer le relais, puis l'appli construite avec `METEO_URL` pointant dessus et une base jetable :

```bash
npm run build
METEO_URL=http://127.0.0.1:47811/ DB_PATH=<dossier-temporaire>/mesure.db npx next start -H 127.0.0.1 -p 47812
# dans un autre terminal
for i in 1 2 3 4 5; do curl -s -o /dev/null -w "%{http_code} %{size_download} o\n" "http://127.0.0.1:47812/cockpit?lat=-24.7500&lon=15.2900"; done
curl -s http://127.0.0.1:47811/n
```

`next start` avertit que la sortie est `standalone` (la production lance `server.js`) : le signaler
dans les conditions. Arrêter les deux processus par leur PID. Limiter le nombre d'appels vers l'API
publique.

## Coût des tests

```bash
time npx vitest run --pool=forks
time npx vitest run --pool=vmThreads
```

Alterner les deux au moins 3 fois chacun. Comparer le temps CPU (`user` + `sys`), moins sensible à la
charge que la durée. Vérifier que tous les tests passent dans les deux cas.
