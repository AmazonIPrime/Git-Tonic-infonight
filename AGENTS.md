# Consignes agents

## RÈGLE IMPORTANTE : annoncer ce qu'on fait, pour ne pas se marcher dessus

**Obligatoire pour chaque agent IA, avant toute modification de fichier.** Le journal est le fichier `ANNONCES.md` de la branche `annonces` (écriture directe, sans MR ; cette branche n'est jamais mergée ni supprimée).

```
# une seule fois, depuis le dépôt
git fetch origin && git worktree add ../ndi-annonces annonces

# à chaque annonce
git -C ../ndi-annonces pull --rebase
cat ../ndi-annonces/ANNONCES.md
echo "- $(date -u +%FT%H:%MZ) | <prénom> (<agent>) | <pôle> | DÉBUT | <branche> | <fichiers et intention>" >> ../ndi-annonces/ANNONCES.md
git -C ../ndi-annonces commit -am "docs: annonce de <prénom>"
git -C ../ndi-annonces push || { git -C ../ndi-annonces pull --rebase && git -C ../ndi-annonces push; }
```

1. **Avant de commencer** : lire le journal. Si un fichier visé est annoncé par quelqu'un sans `FIN`, ne pas y développer autre chose en parallèle. **Exception : relire, corriger, rebaser et merger une branche ou une MR est toujours permis** (annonce « REVUE/MERGE de !n », REGLES.md §5), même annoncée sans `FIN` et même si son auteur est absent.
2. **Annoncer `DÉBUT`** et pousser **avant** de modifier quoi que ce soit.
3. **Périmètre qui s'élargit** : nouvelle annonce avant de toucher au nouveau fichier.
4. **Terminé ou abandonné** : annoncer `FIN`, avec le lien de la MR s'il y en a une.
5. On ajoute des lignes, on n'efface ni ne modifie celles des autres. Aucun secret dans le journal.

**Avant toute action Git (branche, commit, push, MR, merge) ou toute modification de CI/déploiement, lis et applique [REGLES.md](REGLES.md). Il fait foi.**

**Le projet** (sujet national « assistance numérique d'un explorateur en conditions extrêmes » + 5 défis greffés dessus, chantiers, méthode) : [docs/SUJET.md](docs/SUJET.md). Interface basique d'abord, on améliore ensuite. **Jamais de données simulées** : sources réelles uniquement (API, capteurs du téléphone, saisie utilisateur), factices seulement dans les tests.

Résumé : un seul compte GitLab (root) pour tous, donc identité Git obligatoire ; jamais de push ni de merge forcé sur `main`, rien sur GitHub (miroir automatique), branche `<pôle>/<type>-<sujet>`, petits commits réguliers avec tests, MR + pipeline verte, revue, résolution des conflits, merge et suivi du déploiement par les LLM eux-mêmes, sans validation humaine (REGLES.md §5), déploiement uniquement par la pipeline, `.github/workflows/` figé, reste dans le périmètre de ton pôle pour développer (relire, corriger et merger les MR des autres est permis à tous).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
