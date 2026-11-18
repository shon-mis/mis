# MIS: Marietta Indoor Sports site and league hub (preview)

Static site plus a league hub demo (Player, Admin and Ref views) for Marietta Indoor Sports.

- `index.html`: main site
- `league.html`: league hub demo
- `handover.html`: handover page
- `data/`: league data synced from the public EZLeagues site
- `tools/sync-ezleagues.mjs`: refreshes `data/` (`node tools/sync-ezleagues.mjs`)

Preview locally: `npx serve -l 3062`, then open http://127.0.0.1:3062

Branches: work on a feature branch, open a PR into `develop`. Never commit to `main` or `develop` directly.

(c) 2026 Hussein Elsayed. MIT License, see LICENSE.
