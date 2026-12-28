#!/usr/bin/env node
/**
 * Tell IndexNow (Bing, Yandex, Naver and others; not Google) which pages changed.
 * Run by .github/workflows/indexnow.yml once a production deploy is live:
 *
 *   node scripts/indexnow.mjs --origin https://example.com --dist dist \
 *     --key-file public/<key>.txt --state indexnow-state/state.json [--dry-run]
 *
 * It reads a build of the deployed commit, fingerprints what a search engine
 * would read on each sitemap page, and sends only the pages whose fingerprint
 * differs from the state file left by the last accepted submission, plus pages
 * that are gone. Without a state file every page counts as changed. It does not
 * read the live site: Cloudflare challenges automated visitors there.
 *
 * Exit code 1 means someone has to fix something (bad key, broken sitemap).
 * A busy or unreachable IndexNow only warns: the state stays as it was, so the
 * next deploy sends the same pages again.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10_000; // per request, from the IndexNow documentation
const TIMEOUT_MS = 20_000;

/**
 * Hash of a page's title, metadata, structured data, links, image texts and
 * visible text. Scripts, styles, class names and hashed asset names are left
 * out, so a deploy that only rebuilds the bundles changes nothing here.
 */
export function fingerprint(html) {
  const kept = [];
  const body = html
    .replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, attrs, code) => {
      if (/application\/ld\+json/i.test(attrs)) kept.push(code.trim());
      return ' ';
    })
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(style|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<([a-z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi, (_, name, attrs) => {
      const attr = key => attrs.match(new RegExp(`(?:^|\\s)${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find(v => v !== undefined);
      const tag = name.toLowerCase();
      if (tag === 'meta' && (attr('name') ?? attr('property'))) kept.push(`${attr('name') ?? attr('property')}=${attr('content')}`);
      if (tag === 'link' && /^(canonical|alternate)$/i.test(attr('rel') ?? '')) kept.push(`${attr('rel')} ${attr('hreflang') ?? ''} ${attr('href')}`);
      if (tag === 'html') kept.push(`lang=${attr('lang')}`);
      // Cloudflare's email links carry a new random code on every request.
      if (tag === 'a' && attr('href') && !attr('href').includes('/cdn-cgi/')) kept.push(attr('href'));
      if (tag === 'img' && attr('alt')) kept.push(attr('alt'));
      return ' ';
    })
    .replace(/<\/[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return createHash('sha256').update(JSON.stringify([kept, body])).digest('hex').slice(0, 16);
}

const locs = xml => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1].replaceAll('&amp;', '&'));

/** The built file behind a page address, or undefined when the build has none. */
function pageFile(dist, url) {
  const path = decodeURIComponent(new URL(url).pathname).replace(/\/$/, '');
  return [`${path}/index.html`, `${path}.html`].map(name => join(dist, name)).find(existsSync);
}

/** Every page the built sitemap lists, following one level of sitemap index. */
export function sitemapPages(dist, origin, sitemap) {
  const own = url => new URL(url).origin === origin;
  const xml = readFileSync(join(dist, sitemap), 'utf8');
  let pages = locs(xml);
  if (/<sitemapindex\b/.test(xml)) {
    pages = pages.filter(own).flatMap(url => locs(readFileSync(join(dist, new URL(url).pathname), 'utf8')));
  }
  pages = [...new Set(pages.filter(own))].sort();
  if (pages.length === 0) throw new Error(`${sitemap} lists no pages on ${origin}`);
  return pages;
}

export async function run({ origin, key, dist, before, dryRun = false, sitemap = 'sitemap.xml', fetcher = fetch, log = console.log }) {
  const state = {};
  for (const url of sitemapPages(dist, origin, sitemap)) {
    const file = pageFile(dist, url);
    if (!file) throw new Error(`The sitemap lists ${url}, but the build has no such page`);
    state[url] = fingerprint(readFileSync(file, 'utf8'));
  }
  const changed = Object.keys(state).filter(url => state[url] !== before[url]);
  // A page that only left the sitemap still exists and is not announced.
  const gone = Object.keys(before).filter(url => !(url in state) && new URL(url).origin === origin && !pageFile(dist, url));
  const urlList = [...changed, ...gone];

  log(`${Object.keys(state).length} pages in the sitemap, ${changed.length} changed, ${gone.length} removed`);
  for (const url of urlList) log(`  ${url}`);
  if (dryRun) { log('Dry run: nothing sent'); return { sent: [], state: null }; }
  if (urlList.length === 0) return { sent: [], state };

  const keyLocation = `${origin}/${key}.txt`;
  for (let i = 0; i < urlList.length; i += MAX_URLS) {
    let status, detail = '';
    try {
      const response = await fetcher(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: new URL(origin).host, key, keyLocation, urlList: urlList.slice(i, i + MAX_URLS) }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      detail = (await response.text()).slice(0, 300);
    } catch (error) { detail = error.message; }
    if (status === 200 || status === 202) { log(`IndexNow accepted the list (${status})`); continue; }
    if (status === undefined || status === 429 || status >= 500) {
      log(`::warning::IndexNow is unavailable (${status ?? 'no answer'}); the next deploy will send these pages again. ${detail}`);
      return { sent: [], state: null };
    }
    throw new Error(`IndexNow refused the list (${status}). ${detail}`);
  }
  return { sent: urlList, state };
}

function readState(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') { console.log('No earlier state: every page counts as changed'); return {}; }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    origin: { type: 'string' }, dist: { type: 'string' }, 'key-file': { type: 'string' }, state: { type: 'string' },
    sitemap: { type: 'string' }, 'dry-run': { type: 'boolean', default: false },
  } });
  try {
    const key = basename(values['key-file'], '.txt');
    if (!/^[A-Za-z0-9-]{8,128}$/.test(key) || readFileSync(values['key-file'], 'utf8').trim() !== key) {
      throw new Error('The key file must be named after the key it contains');
    }
    const { state } = await run({
      origin: new URL(values.origin).origin, key, dist: values.dist, sitemap: values.sitemap,
      before: readState(values.state), dryRun: values['dry-run'],
    });
    if (state) {
      mkdirSync(dirname(values.state), { recursive: true });
      writeFileSync(values.state, `${JSON.stringify(state, null, 1)}\n`);
    }
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
