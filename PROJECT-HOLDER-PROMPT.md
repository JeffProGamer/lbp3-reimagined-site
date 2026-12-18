# Prompt: put the LBP3 Reimagined server online for everyone

Give this to whoever runs the project (or to Claude Code in a session with access to the server machine). It
describes where things are and what "done" means; each step that changes something public waits for the project
holder's OK.

---

You are taking the LBP3 Reimagined server from "private, on one PC" to "online for everyone", with the website at the
project's domain showing it live. Read everything below before changing anything.

## Where things are

- **Website:** `github.com/JeffProGamer/lbp3-reimagined-site` (static, GitHub Pages). It reads the server's public API
  from the visitor's browser; the address is `servers` in `assets/config.js`.
- **Server (Refresh, AGPL-3.0):** `github.com/JeffProGamer/Refresh`, branch `lbp3-reimagined` = Refresh v3.7.2
  (`4060ec4`) + LBPPC's patches + the LBP3 Reimagined manifest store + the archive change (Cool Levels job skips
  archived levels).
- **Server scripts and docs:** `github.com/JeffProGamer/LBPPC-private-server` (`server/windows/*.py`,
  `tools/*.py`, `patches/`, `docs/private-server.md`, `docs/DEPLOY-PATCHED-REFRESH.md`).
- **Game client:** `github.com/JeffProGamer/LBPPC`. Its hosted-server guide, `server/linux/README.md`, is the reference
  for a public server (systemd, nginx, PostgreSQL, shadNet, backups, security).
- **Data:** the archive's database `dry.db` (archive.org item `dry23db`, 2.65 GB, SHA-1
  `e104f628619bb224fdbb705d94351ee07f76d23d`); `archive_catalog.py load` puts all 10.45M levels and 2.1M creators in
  Refresh's database (about 15-20 GB). Level files are fetched from archive.org on first play by `archive_proxy.py`.

## Hard rules

1. **No public server without the security patch working.** LBPPC's game makes its own login ticket, which proves
   nothing. Today the private server runs with `LBPPC_SHADNET_CHECK_URL=off`, so anyone who reaches it can sign in as
   anyone, including all 2.1M archived creators. A public server must run shadNet and Refresh with the check ON
   (`LBPPC_SHADNET_CHECK_URL`, `LBPPC_SHADNET_KEY`, `LBPPC_REQUIRE_LOGIN_CODE=1`), as in LBPPC's
   `server/linux/README.md` "Security". Test that a login for someone else's name is refused before opening the port.
2. **Archived creators' accounts:** on a public server, "sign in with a creator's name and you get their account" must
   not be automatic (anyone could take any creator's levels). Use LBPPC's claim process (`docs/accounts/DESIGN.md`,
   "Claiming archived levels") or keep archived accounts unclaimable until a claim is approved.
3. Secrets (`server.json`, Refresh's `*.json`, database passwords, shadNet keys) never go in a repository, a prompt,
   a log or a chat.
4. Only the API is public: PostgreSQL stays on 127.0.0.1; Refresh and the proxy sit behind nginx with HTTPS.
5. Refresh is AGPL-3.0: the running server's source (the fork's branch) stays published.

## Steps

1. **Machine:** a Linux VPS (4+ GB RAM, 60+ GB disk for the database and level cache), or the current PC if it can stay
   on and the project holder accepts running a public service from home. Follow LBPPC `server/linux/README.md`
   sections 1-4 with the `lbp3-reimagined` branch instead of the stock build.
2. **Data:** download `dry.db`, check its SHA-1, run `archive_catalog.py load` then `swap` (Refresh stopped), with a
   database backup first.
3. **shadNet + security patch:** set up as in the guide; verify a stranger's login with your name is refused.
4. **nginx + HTTPS:** `api.<domain>` → the archive proxy (it adds CORS for the website and fetches archive files on
   demand). Allow only `/api/v3/` GET for the website's origin if you want to narrow it; keep the game's `/lbp/` routes.
5. **Website:** put `https://api.<domain>` first in `assets/config.js`, push, and check the live dot turns green from a
   phone on mobile data (not the server's network).
6. **Backups and updates:** nightly `pg_dump` (LBPPC's `server/linux/backup/`), and a written rollback for each update.

## Done means

- From any network, `https://<domain>` shows live numbers, search, level and creator pages with pictures.
- The game signs in only as the player's own shadNet account; a login for another name is refused.
- No secret is in any repository; PostgreSQL isn't reachable from outside; HTTPS everywhere.
- The project holder has a short note of what runs where, how to restart it, and how to roll back.
