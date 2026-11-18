# CLAUDE.md: MIS (Marietta Indoor Sports site and league hub)

## Isolation rule (set by the owner, 2026-11-17)

This repo stands alone. Nothing in it, and no session working on it, may know about,
reference or depend on any other project, product, company or personal system of the owner.

- Do not add references, links, imports, shared code, shared config, screenshots or data from any other project.
- Do not copy in notes, plans, pricing, agreements or internal process documents. Keep those out of the repo and out of commit messages and PR text.
- Do not paste personal, financial or employer information anywhere in the repo.
- Only this site's own content belongs here: the pages, assets, league data synced from the public EZLeagues site, and the sync script.
- If a task seems to need something from outside this repo, stop and ask the owner. Do not go and fetch it.

## Working rules

- Work on a feature branch and open a PR into `develop`. Never commit or push to `main` or `develop` directly (the `.githooks` enforce this once `git config core.hooksPath .githooks` is set after cloning).
- Check for secrets before every commit. Keep `.env` files out of git.
- Preview locally with `npx serve -l 3062`, open http://127.0.0.1:3062, and look at the page before calling a change done.

(c) 2026 Hussein Elsayed. All rights reserved.
