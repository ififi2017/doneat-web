# DoneAt web

DoneAt 4.0 on the web, served at `web.doneat.app`. A static SvelteKit app on
Cloudflare Workers, in the Fill look the iOS and Android apps use.

Hours and pay never leave the browser. The only server code is a small
Worker that sends `/` to the visitor's language, draws share previews and
keeps anonymous daily event counts.

## Event counts

A few actions (opening the page, starting, sharing, overtime, the share
page) add one to a daily count: `POST /api/e` with the event's name as the
body. Only names in `src/lib/analytics-events.ts` count. Nothing else is
sent or stored: no cookie, identifier, IP, User-Agent, hours, pay or query
string. Browsers with Global Privacy Control or Do Not Track send nothing.

Counts go to the D1 database `doneat-web-events` (binding `EVENTS`), one
row per day and event in table `event_counts` (`day` in Beijing time,
`event`, `n`). The first deploy creates the database; the Worker creates
the table on first use. Only `web.doneat.app` and local development count:
Preview deployments share the binding and count nothing.

## Rules

Countdown, pay, summary and share-link rules come from
[Off-Work-Countdown](https://github.com/ififi2017/Off-Work-Countdown), pinned
as a submodule at `vendor/off-work-countdown` on a `rules-*` tag. They are
imported read-only as `@/lib/…`; their tests run here too. To move to a newer
tag:

```bash
git -C vendor/off-work-countdown fetch --tags && git -C vendor/off-work-countdown checkout rules-YYYY.MM.DD
```

## Develop

```bash
git clone --recurse-submodules https://github.com/ififi2017/doneat-web.git
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm run check` | Type and Svelte checks |
| `npm test` | Unit tests, including the shared rule tests |
| `npm run build` | Static site in `build/` |
| `npm run check:size` | First-load JavaScript budget (70 KB gzip, a hard ceiling; see below) |
| `npm run preview:worker` | Build output behind the Worker, on port 8788 |
| `npm run font:digits` | Rebuild the digit font subset |
| `npm run test:indexnow` | Tests for the IndexNow script (no network) |

## JavaScript budget

The JavaScript a language page loads on a first visit must stay under
70 KB gzip; `npm run check:size` fails the build above it. The owner
raised the budget from 60 KB on 2026-12-10 so the web app could carry
DoneAt 4.0's full iPhone motion without splitting the Now page or
cutting motion. 70 KB is a hard ceiling: new features fit under it, and
may not raise it again on the same grounds.

## Search and link previews

Each language page's title, description, canonical and language links are in
`src/routes/[lang=lang]/+page.svelte`. Its preview image and structured data
come from `src/lib/page-meta.ts`, written into the HTML at build time so they
add no JavaScript. The structured data says a free `WebApplication` by the same
`Organization` as doneat.app, with no ratings: Google does not allow ratings
copied from the app stores, so its Rich Results Test reports that field as
missing.

`static/og-1200x630.png` is doneat.app's preview image. Social sites cache it by
address, so a new picture needs a new file name. Share links get their own image
from the Worker (`worker/og.ts`).

## IndexNow

After each production deploy, `.github/workflows/indexnow.yml` tells
[IndexNow](https://www.indexnow.org/) (Bing, Yandex, Naver, Seznam and Yep;
not Google) which pages changed. On a push to `main` it waits for the
`Workers Builds: doneat-web` check to succeed, builds the same commit, and
sends the sitemap pages whose title, metadata, links or text differ from the
last submission. Rebuilt CSS or JavaScript does not count as a change. It does
not read the live site, where Cloudflare challenges automated visitors.

It runs apart from the deploy, so a failed notice never affects the site. If
IndexNow is busy, the next deploy sends the same pages again; a refused key
fails the run. The last fingerprints are the workflow artifact
`indexnow-state`, kept 90 days; with none, every page is sent once. To list
the changed pages without sending, run the workflow by hand.

The key is the file `static/0716709de5ab1246f1e76ba4292e3c99.txt`; IndexNow
keys are public by design. `scripts/indexnow.mjs` also lives in `doneat.app`;
change both.

## Fonts

- Digits: Roboto Flex (OFL-1.1), pinned to width 151, weight 1000, optical
  size 144 and cut to `0–9 : . , % + −` by `scripts/build-digits-font.mjs`.
- Text: Geist (OFL-1.1).

## License

[MPL-2.0](LICENSE).
