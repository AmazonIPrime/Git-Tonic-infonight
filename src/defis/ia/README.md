# Défi « IA qu'à demander » : serveur MCP du site

Le serveur MCP fait partie du site : même application Next.js, même base, mêmes règles de calcul (`src/lib/domain`, `src/lib/data`).
Point d'entrée : `POST <URL_DU_SITE>/api/mcp` (transport « Streamable HTTP » sans état, réponses JSON).

`<URL_DU_SITE>` vaut :

- **en prod** : `https://hackathon.taild7512b.ts.net` (HTTPS sur le tailnet de l'équipe). Toujours cette adresse HTTPS, jamais
  `http://<IP>:3000` : le jeton circule dans un en-tête et partirait en clair ;
- **en local** : `http://localhost:3000` (après `npm run dev`).

## Outils

| Outil | Rôle | Arguments |
|---|---|---|
| `lister_equipements` | Paquetage enregistré sur la page Sortie | aucun |
| `evaluer_paquetage` | Verdict prêt / pas prêt, problèmes et besoins | `heures` (plus de 0, au plus 72), `difficulte` (`facile`, `moderee`, `difficile`) |
| `consulter_meteo` | Météo réelle et alertes ; à défaut, dernier relevé reçu (`enDirect: false`) | `lat`, `lon` |
| `ajouter_equipement` (**agit**) | Ajoute un équipement au paquetage, en deux temps | `nom`, `categorie`, `quantite`, `operationnel`, `batterie` et `autonomie` (optionnels, ensemble), `confirmer`, `codeConfirmation` |
| `lister_protocoles` | Protocoles de la page Protocoles, triés par échéance (en retard et à refaire d'abord) | `urgentsSeulement` (optionnel) |
| `consulter_alertes_robots` | Alertes non traitées de CH2019 (serpent...) et QrX16 (batterie, panne...), saisies sur la page Santé | aucun |
| `acquitter_alerte_robot` (**agit**) | Marque une alerte robot comme traitée, en deux temps comme `ajouter_equipement` | `id`, `confirmer`, `codeConfirmation` |
| `evaluer_risque_chaleur` | Risque de coup de chaleur du jour et « reporter le départ », avec facteurs et données manquantes (même calcul que la page Santé) | `lat` et `lon` (optionnels, ensemble ; sinon position du cockpit) |

`consulter_meteo` passe par la même fonction que le cockpit : un relevé reçu en direct devient son dernier relevé connu.

Exemples de demandes : « Mon paquetage suffit-il pour 6 h en difficulté modérée ? », « Y a-t-il une alerte météo à -24.73, 15.34 ? »,
« Ajoute 3 litres d'eau au paquetage ».

## Prompt

| Prompt | Rôle | Arguments |
|---|---|---|
| `bilan_avant_sortie` | Enchaîne risque de chaleur, météo, paquetage, alertes robots et protocoles en retard, puis conclut « PARTIR » ou « NE PAS PARTIR » | `heures`, `difficulte`, `lat` et `lon` (optionnels, ensemble) |

Dans Claude Code : `/mcp__explorateur__bilan_avant_sortie 6 moderee`. Les arguments sont contrôlés puis normalisés avant d'entrer
dans le texte du prompt : une valeur refusée (texte libre, durée hors bornes...) renvoie une erreur au lieu d'être recopiée.

## 1. Définir le jeton

Sans `MCP_TOKEN` (au moins 16 caractères), le serveur refuse tout (HTTP 503). Générer un jeton : `openssl rand -hex 32`.

- **En local** : dans `.env.local` (jamais versionné), ligne `MCP_TOKEN=<jeton>`, puis `npm run dev`.
- **En prod** : GitLab > Settings > CI/CD > Variables > `APP_ENV_FILE` (type **File**). Ajouter la ligne `MCP_TOKEN=<jeton>`
  aux lignes existantes. La valeur est lue à l'exécution : elle prend effet au prochain déploiement (pipeline de `main`).
- Ne jamais écrire le jeton dans Git, une MR ou le journal des annonces.

`MCP_ORIGINES` (optionnel) : origines de navigateur autorisées, séparées par des virgules. Les clients hors navigateur n'envoient pas
d'en-tête `Origin` et n'en ont pas besoin ; toute origine non déclarée est refusée (HTTP 403).

## 2. Brancher un client

### Claude Code

```sh
export MCP_TOKEN='<jeton>'
claude mcp add --transport http explorateur <URL_DU_SITE>/api/mcp --header "Authorization: Bearer $MCP_TOKEN"
claude mcp list
```

Ou, dans un fichier `.mcp.json` non secret (la variable d'environnement est substituée au lancement) :

```json
{
  "mcpServers": {
    "explorateur": {
      "type": "http",
      "url": "<URL_DU_SITE>/api/mcp",
      "headers": { "Authorization": "Bearer ${MCP_TOKEN}" }
    }
  }
}
```

### Autre client MCP

Tout client qui parle « Streamable HTTP » (versions `2025-11-25` et `2025-06-18`) et permet d'ajouter l'en-tête
`Authorization: Bearer <jeton>` : URL `<URL_DU_SITE>/api/mcp`. Pas d'OAuth.

### Essai à la main

```sh
curl -sS <URL_DU_SITE>/api/mcp \
  -H "Authorization: Bearer $MCP_TOKEN" -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"evaluer_paquetage","arguments":{"heures":4,"difficulte":"moderee"}}}'
```

## 3. Sécurité

- **Authentification** : jeton exigé sur chaque appel (POST, GET, DELETE), comparé à temps constant ; refus si non configuré.
- **Origin** : vérifiée comme le demande la spécification MCP (protection contre le « DNS rebinding »).
- **Entrées** : message JSON-RPC unique de 16 Kio au plus ; arguments contrôlés (types, listes, aucun champ inconnu), puis
  règles métier de `src/lib/domain`.
- **Confirmation** : `ajouter_equipement` n'écrit rien au premier appel. Il renvoie un aperçu et un `codeConfirmation` lié à ces
  valeurs exactes et à l'heure de l'aperçu ; l'écriture exige `confirmer: true` et ce code, dans les 5 minutes (le code expire
  au plus tard 10 minutes après l'aperçu). Une notification (sans `id`) n'exécute jamais rien.
- **Injection de prompt** : les textes saisis par des utilisateurs ne sont renvoyés que dans des champs de données JSON, avec un
  avertissement, après retrait des caractères de contrôle et invisibles.
- **Débit** : 60 appels d'outils par minute au plus.

Limites connues : le serveur ne peut pas prouver qu'un humain a lu l'aperçu (garder la demande d'autorisation du client activée
pour `ajouter_equipement`) ; tant qu'il n'a pas expiré, un code permet de répéter le même ajout ; un seul jeton partagé ; la limite de débit est en
mémoire, commune à tous les clients. Le jeton circule dans un en-tête : hors de la machine locale, utiliser une adresse HTTPS.

Les versions du protocole sans `initialize` (`2026-07-28` et suivantes) ne sont pas prises en charge : le serveur répond 400, et un
client compatible avec les deux époques repasse alors à `initialize`.
