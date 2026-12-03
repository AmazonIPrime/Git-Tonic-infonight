# Consignes agents

**Avant toute action Git (branche, commit, push, MR, merge) ou toute modification de CI/déploiement, lis et applique [REGLES.md](REGLES.md). Il fait foi.**

**Le projet** (sujet national « assistance numérique d'un explorateur en conditions extrêmes » + 5 défis greffés dessus, chantiers, méthode) : [docs/SUJET.md](docs/SUJET.md). Interface basique d'abord, on améliore ensuite. **Jamais de données simulées** : sources réelles uniquement (API, capteurs du téléphone, saisie utilisateur), factices seulement dans les tests.

Résumé : un seul compte GitLab (root) pour tous, donc identité Git obligatoire et approbation par commentaire `OK <prénom>` ; jamais de push ni de merge forcé sur `main`, rien sur GitHub (miroir automatique), branche `<pôle>/<type>-<sujet>`, petits commits réguliers avec tests, MR + pipeline verte + 1 approbation, déploiement uniquement par la pipeline, `.github/workflows/` figé, reste dans le périmètre de ton pôle.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
