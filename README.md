# lbp3-reimagined-site

The LBP3 Reimagined website: a static site (no build step) that shows the server's data live: how many levels and
players, who is playing now, Team Picks, the most hearted levels and creators, search over every archived level, and
a page for each level and creator with their archived pictures and real dates.

It reads a Refresh server's public API (`/api/v3`, read-only, no sign-in) from the visitor's browser. Which server:
`assets/config.js` (`servers`, tried in order), or `?server=<address>` in the page's address, or the About page.

## Files

| File | What |
|---|---|
| `index.html` | the page (Content-Security-Policy: scripts only from this site) |
| `assets/app.js` | the pages: home, level lists, search, level, creator, about; live numbers every minute |
| `assets/style.css` | the look (no outside fonts or scripts) |
| `assets/config.js` | the server address(es) |
| `PROJECT-HOLDER-PROMPT.md` | the steps to put the server online for everyone, as a prompt |

## Publishing (GitHub Pages)

Settings → Pages → Deploy from branch `main`, folder `/`. For a domain: enter it under Custom domain (GitHub adds
`CNAME`), add the DNS records GitHub lists at your registrar, then tick Enforce HTTPS.

## While the server is private

The server listens on 127.0.0.1 on the PC that runs it, so the site shows live data only when opened on that PC
(the browser may ask to allow access to the local network). Everyone else sees an "offline" page until the server
is online for everyone: see `PROJECT-HOLDER-PROMPT.md`.

## Try it locally

```powershell
python -m http.server 8765 --bind 127.0.0.1
```
then open http://127.0.0.1:8765.
