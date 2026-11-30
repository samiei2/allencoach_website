# Nuvio — website

A static marketing site (home, services, industries, about, contact with a
quote-request form, privacy policy, terms of service) that builds to plain
HTML/CSS/JS. No frontend framework, no build tooling beyond a tiny
zero-dependency script — so it deploys identically on **Vercel** and on
**any static host / nginx**, with an optional small Node process to handle
the quote-request form outside of Vercel.

## Project structure

```
src/
  layout.html        Shared header/nav/footer shell
  pages/*.html        One file per page (content + a few <!-- TITLE/DESCRIPTION/NAV --> comments)
  assets/              CSS, JS, images — copied as-is into dist/
  static/              robots.txt, sitemap.xml — copied as-is to dist/ root
build.js               Stitches src/pages/* into layout.html -> dist/*.html
dist/                  Generated output (git-ignored) — this is what you deploy
lib/quote-handler.js   Shared quote-form validation + delivery logic
api/quote.js           Vercel serverless function: POST /api/quote
server/local-server.js Zero-dependency Node server for local dev / nginx setups
nginx/nuvio.conf  Example nginx config
vercel.json             Vercel build settings
```

## Building

```bash
node build.js
```

This writes the full static site to `dist/`. There's nothing else to
install — `build.js` and `server/local-server.js` use only Node's built-in
modules.

## Running locally

```bash
node build.js
node server/local-server.js
# -> http://localhost:4000
```

`npm run dev` does both in one step. This local server serves `dist/` as
static files **and** handles `POST /api/quote`, so the quote form works
end-to-end without any extra setup.

## Deploying to Vercel

1. Push this repo to GitHub/GitLab/Bitbucket and import it in Vercel, or run `vercel` from this directory.
2. Vercel reads `vercel.json`, which sets:
   - Build command: `node build.js`
   - Output directory: `dist`
3. `api/quote.js` is picked up automatically as a serverless function at `/api/quote` — no extra configuration needed.
4. In the Vercel project's **Environment Variables**, optionally set the variables from `.env.example` (see "Configuring the quote form" below) so submissions actually get delivered somewhere.

## Deploying to nginx / any static host

1. On the server, build the site: `node build.js` (produces `dist/`).
2. Point nginx's `root` at that `dist/` directory. See `nginx/nuvio.conf` for a ready-to-adapt server block, including clean-URL handling (`/services` → `services.html`) that matches Vercel's behavior.
3. For the quote form to work, run the small API process and let nginx proxy `/api/` to it:
   ```bash
   PORT=4000 node server/local-server.js
   # keep it running with pm2, systemd, or similar
   ```
4. Don't want to run any Node process at all? Edit `src/assets/js/config.js` and point `quoteEndpoint` at a third-party form service instead (e.g. a Formspree endpoint), then rebuild. The rest of the site is pure static HTML/CSS/JS either way.

## Configuring the quote form

`lib/quote-handler.js` is shared by both `api/quote.js` (Vercel) and
`server/local-server.js` (local/nginx), so submission handling behaves the
same everywhere. It tries, in order:

1. **Email via [Resend](https://resend.com)** — set `RESEND_API_KEY` and `QUOTE_NOTIFY_EMAIL` (and optionally `RESEND_FROM_EMAIL`).
2. **A generic JSON webhook** — set `FORM_WEBHOOK_URL` (a Slack incoming webhook, Zapier catch hook, your own endpoint, etc).
3. **Local file fallback** (`data/submissions.jsonl`) — only on `server/local-server.js`, since Vercel's filesystem is ephemeral. Vercel instead just logs the submission to the function logs if nothing above is configured.

Copy `.env.example` to `.env` for local use, or set the same variables in
your hosting provider's dashboard. None of this is required to get the
site running — without it, submissions are simply logged/stored locally
instead of emailed, so nothing is lost while you decide on a provider.

## Before going live — replace these placeholders

- **Contact details**: email (`hello@nuvioflow.com`), phone, and location on `src/pages/contact.html` and in `src/layout.html`'s footer.
- **Domain name**: `src/static/robots.txt` and `src/static/sitemap.xml` reference `https://www.nuvioflow.com`.
- **Legal pages**: `src/pages/privacy.html` and `src/pages/terms.html` contain `[bracketed placeholders]` (effective date, legal entity name, governing jurisdiction) and should be reviewed by counsel before publishing.
- **Favicon/brand mark**: `src/assets/img/favicon.svg` and the `AC` mark in `src/layout.html` — swap for a real logo if you have one.
