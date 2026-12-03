# Le projet : sujet national + 5 défis

> Référence pour toute l'équipe et les LLM. L'appli principale répond au **sujet national**. Les **5 défis** se greffent dessus, intégrés dans l'appli (jamais posés à côté).
> Sujet complet : https://nuitdelinfo.com/materiel_communication/2026/sujets/LaNuitDeLInfo2026-Sujet-2-Explorateur-2018.pdf
> Défis : https://nuitdelinfo.com/defis

## 1. Sujet national : l'assistance numérique d'un explorateur en conditions extrêmes

Mission « Seul dans le Namib » (Stéphane Lévin) : 121 jours en solitaire dans un désert brûlant, faible hygrométrie. Sa vigilance baisse avec la fatigue. L'appli (web, multi-plateforme, **format smartphone**) fait une partie du travail à sa place pour qu'il garde sa concentration sur la mission et sa sécurité vitale. Domaines : santé, habitat, eau, énergie, sécurité, télécoms, drones, robots.

Exigences transverses du sujet : **ergonomie, simplicité, utilisable épuisé**, système d'alertes et d'informations, visuel pertinent. Robots cités : **QrX16** (mule 4x4 qui suit l'explorateur et peut le ramener au camp ou à l'hélisurface), **CH2019** (robot à capteurs qui tourne autour du camp, détecte par exemple un serpent).

Les trois axes du sujet :

| Axe | Ce que demande le sujet |
|---|---|
| **Cockpit numérique portable** | Tableau de bord simple : environnement, position, itinéraire, météo temps réel et prévisionnelle pour décider ; alertes (orage imminent, serpent...). |
| **Check-list, planification, suivi** | Protocoles médicaux et techniques, tâches ponctuelles ou répétitives (bilans de santé, entretien panneaux solaires, éoliennes, robots, systèmes de survie, contrôle du camp) vérifiées conformes au cahier des charges. Avant une sortie : tout le nécessaire est présent ET opérationnel pour la durée et la difficulté (communication, sécurité, eau, vivres, technique ; téléphone et radio chargés, bonne connectique), vérifié le plus vite et le plus automatiquement possible. |
| **Télé-assistance vie** | Vérifier automatiquement, avec le téléphone, que l'explorateur est actif, conscient, réactif, en pleine possession de ses moyens ; envoyer ces informations au QG central (« Star Command »). |

## 2. Chantiers du pôle Cœur (5 personnes, une par chantier)

Le squelette fournit une page vide par chantier (déjà dans le menu) et un fichier de tables vide par chantier (`src/lib/db/schemas/`). Chaque chantier met sa logique dans `src/lib/domain/<chantier>` (fonctions pures testées), ses requêtes dans `src/lib/data/<chantier>`, et sa page dans `src/app/<route>/`.

| # | Chantier | Contenu | Pistes techniques |
|---|---|---|---|
| C1 | **Cockpit** (`/cockpit`) | Tableau de bord : position, itinéraire, météo actuelle + prévision, bandeau d'alertes. | Geolocation API du téléphone ; carte OpenStreetMap (Leaflet) ; météo réelle Open-Meteo (sans clé, URL en variable d'env). Hors ligne : on affiche la dernière donnée réelle reçue avec son heure, jamais une valeur inventée. |
| C2 | **Environnement et santé** (`/sante`) | Conditions des derniers jours (température jour/nuit, hygrométrie, vent) + constantes (fréquence cardiaque, hydratation) : calcul du **risque de coup de chaleur** et recommandation « reporter le départ ». Alertes robots (CH2019 : serpent ; QrX16 : état, retour au camp). | Conditions réelles : historique et prévisions Open-Meteo à la position de l'explorateur. Constantes : saisies par l'explorateur (ou capteur réel si on en a un). Robots : pas de faux flux, on affiche leurs alertes seulement si on a une vraie source (saisie, API). Règles de risque dans `src/lib/domain/`. |
| C3 | **Protocoles et tâches** (`/protocoles`) | Liste des protocoles et tâches récurrentes, échéances, validation étape par étape, conformité au cahier des charges, historique. | Persistance SQLite (volume `/app/data`). |
| C4 | **Sortie et paquetage** (`/sortie`) | Saisie de l'équipement par l'explorateur, choix durée et difficulté, besoins en eau et vivres calculés, batteries vs durée, connectique, verdict prêt / pas prêt. | Équipements saisis par l'explorateur et enregistrés en base. Charge batterie : Battery Status API du téléphone quand elle existe, sinon saisie. |
| C5 | **Télé-assistance et QG** (`/qg`) | Test de vigilance (temps de réaction), activité via les capteurs du téléphone, alerte si inactivité ; page **QG** qui suit l'état de l'explorateur. Socle UX transverse : mobile d'abord, gros boutons, contraste, mode nuit, alertes son + vibration. | DeviceMotion API, Vibration API ; PWA si le temps le permet. |

## 3. Les 5 défis et où ils se branchent

| Défi | Ce que veut le jury (résumé) | Accroche prévue dans l'appli |
|---|---|---|
| **All in sur l'expérience utilisateur** (CGI) | Fonctionnalité **inspirée du casino** (roue, jetons, cartes, jackpot, bluff, probabilités...) **intégrée** au projet, utile à l'utilisateur, avec une **vraie composante IA**, **sans argent réel**. Une machine à sous dans un coin ne suffit pas. Notés : pertinence, intégration, mécanique détournée, IA utile, qualité UX, qualité technique. Bonus : références casino en plus (404 thématisée, sons...) et démo en ligne. | `src/defis/ux/`, branché dans les pages par MR. Piste : jetons gagnés en tenant protocoles et check-lists, cartes de conseils de survie adaptées par l'IA, probabilités pour rendre un risque compréhensible. Hasard : `crypto.getRandomValues`. |
| **Data Detective** (BGH) | Sur **un résultat déjà affiché**, l'utilisateur peut : voir les **données sources ou la règle de calcul** ; **rejouer une incohérence** (donnée manquante, incohérente, en double) et comparer avant / après correction ; **accepter** la correction ou **laisser l'anomalie à vérifier**, avec son **motif**, le tout **consultable ensuite**. Un résultat et un contrôle suffisent. | `src/defis/data-detective/`, branché par MR à côté d'un résultat affiché : par ex. l'état du paquetage (C4) ou le risque de coup de chaleur (C2). |
| **Développez façon TPS** (Toyota) | Discipline de production : dépôt GitHub public, workflow Toyota figé, SonarCloud sans exclusion, Quality Gate vert, couverture (≥ 60 % pour les points), dépendances saines, 20 commits minimum, régularité sur la nuit, progression du score. | Tout le dépôt : voir `REGLES.md` §7. Le responsable TPS veille sur SonarCloud et la qualité, et aide les autres à tester. |
| **GreenSkill** (éco-conception) | Un **skill d'IA** (au sens Claude) qui **détecte et corrige** dans le code du projet les structures qui surconsomment (mémoire, CPU, entrées/sorties, appels réseau en boucle...). Activé par « réduis la consommation de... » ou `/greenskill-analyser`. | `.claude/skills/greenskill-analyser/` (à créer : `SKILL.md`), appliqué à NOTRE code TypeScript / React / Next.js. |
| **IA qu'à demander** (MCP) | Un **serveur MCP branché sur le site** (pas une démo à part), **au moins 3 tools** qui utilisent vraiment le site, dont un qui **agit**, noms et descriptions clairs, **README** pour brancher un client. Bonus : serveur en ligne (HTTP), sécurité (authentification, validation des entrées, confirmation avant action sensible, protection contre l'injection de prompt), usage malin. | `src/defis/ia/` + `src/app/api/mcp/route.ts` (à créer). Tools candidats : `lister_equipements`, `evaluer_paquetage`, `consulter_meteo`, `valider_protocole`, `signaler_alerte` (action, avec confirmation). |

## 4. Méthode : basique d'abord, puis on améliore

**Consigne d'équipe : on commence avec une interface très basique et des fonctionnalités basiques, puis on améliore par petites itérations.** Pas de design poussé ni de fonctionnalité complète d'emblée : HTML simple, peu de style. Ça colle au défi TPS : petites MR fréquentes, score qui progresse sur toute la nuit.

**Jamais de données simulées : on n'a qu'une nuit, on n'aura pas le temps de les remplacer.** Dès la première version, chaque donnée vient d'une source réelle : API publique (Open-Meteo...), capteurs du téléphone (position, mouvement, batterie), ou saisie de l'utilisateur enregistrée en base. Une fonctionnalité sans vraie source attend, ou commence par la saisie manuelle.

1. **Itération 1 (basique)** : chaque chantier et chaque défi livre une version minimale qui marche de bout en bout sur des données réelles (logique de domaine + tests + page simple), mergée tôt.
2. **Itérations suivantes** : une amélioration = une petite MR (une source de plus, une alerte de plus, un peu d'UX...). La couverture et le Quality Gate restent verts à chaque MR.
3. **Design et finitions** en dernier, une fois que tout fonctionne.
4. **Dernière heure** : gel des fonctionnalités, on ne merge plus que des correctifs (voir `REGLES.md` §7).
