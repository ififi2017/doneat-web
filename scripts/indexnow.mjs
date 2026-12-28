#!/usr/bin/env node
/**
 * Tell IndexNow (Bing, Yandex, Naver and others; not Google) which pages changed.
 * Run by .github/workflows/indexnow.yml once a production deploy is live:
 *
 *   node scripts/indexnow.mjs --origin https://example.com --key-file public/<key>.txt \
 *     --state .indexnow/state.json [--dry-run]
 *
 * It reads the live sitemap and pages, fingerprints what a search engine would
 * read, and sends only the pages whose fingerprint differs from the state file
 * left by the last accepted submission, plus pages that are gone. Without a
 * state file every page counts as changed. Because it reads the live site, it
 * can never announce something visitors cannot see yet.
 *
 * Exit code 1 means someone has to fix something (bad key, broken sitemap).
 * A busy or unreachable IndexNow only warns: the state stays as it was, so the
 * next deploy sends the same pages again.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS = 10_000; // per request, from the IndexNow documentation
const WORKERS = 4;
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

async function get(fetcher, url) {
  return fetcher(url, {
    redirect: 'manual',
    headers: { 'User-Agent': 'indexnow-deploy-check', 'Accept-Language': 'en' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function text(fetcher, url) {
  const response = await get(fetcher, url);
  if (response.status !== 200) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

/** Every page the live sitemap lists, following one level of sitemap index. */
export async function sitemapPages(fetcher, origin, sitemap) {
  const xml = await text(fetcher, sitemap);
  const own = url => new URL(url).origin === origin;
  let pages = locs(xml);
  if (/<sitemapindex\b/.test(xml)) {
    pages = (await Promise.all(pages.filter(own).map(url => text(fetcher, url)))).flatMap(locs);
  }
  pages = [...new Set(pages.filter(own))].sort();
  if (pages.length === 0) throw new Error(`${sitemap} lists no pages on ${origin}`);
  return pages;
}

/** URL → fingerprint for live pages. A page that does not answer 200 gets null. */
export async function crawl(fetcher, pages) {
  const result = {};
  const queue = [...pages];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let url; (url = queue.shift());) {
      try { result[url] = fingerprint(await text(fetcher, url)); }
      catch { result[url] = null; }
    }
  }));
  return Object.fromEntries(pages.map(url => [url, result[url]]));
}

const differs = (now, before) => Object.keys(now).filter(url => now[url] && now[url] !== before[url]);

/**
 * The host reports a deploy as done around the time the domain switches over,
 * so read until two passes in a row agree and show a change, or passes run out.
 */
async function settle({ fetcher, origin, sitemap, before, passes, wait }) {
  const pass = async () => crawl(fetcher, await sitemapPages(fetcher, origin, sitemap));
  let now = await pass();
  for (let n = 1; n < passes; n++) {
    await wait();
    const next = await pass();
    const stable = JSON.stringify(next) === JSON.stringify(now);
    now = next;
    if (stable && differs(now, before).length) break;
  }
  return now;
}

/**
 * Pages sent before that left the sitemap: `gone` when they now answer 404, 410
 * or a redirect, `unsure` when the site could not say (asked again next time).
 */
async function checkMissing(fetcher, urls) {
  const gone = [], unsure = [];
  for (const url of urls) {
    const status = await get(fetcher, url).then(response => response.status, () => 0);
    if (status === 404 || status === 410 || (status >= 300 && status < 400)) gone.push(url);
    else if (status !== 200) unsure.push(url);
  }
  return { gone, unsure };
}

/** Search engines check the key file, so it must be live before anything is sent. */
async function waitForKey({ fetcher, keyLocation, key, passes, wait }) {
  for (let n = 1; ; n++) {
    const live = await text(fetcher, keyLocation).catch(error => error);
    if (typeof live === 'string' && live.trim() === key) return;
    if (n === passes) throw typeof live === 'string' ? new Error(`${keyLocation} does not contain the key`) : live;
    await wait();
  }
}

export async function run({
  origin, key, before, dryRun = false, sitemap = `${origin}/sitemap.xml`,
  fetcher = fetch, passes = 4, wait = () => sleep(30_000), log = console.log,
}) {
  const keyLocation = `${origin}/${key}.txt`;
  if (!dryRun) await waitForKey({ fetcher, keyLocation, key, passes, wait });
  const now = await settle({ fetcher, origin, sitemap, before, passes, wait });
  const failed = Object.keys(now).filter(url => !now[url]);
  if (failed.length) log(`::warning::${failed.length} sitemap page(s) did not answer 200 and are left out: ${failed.slice(0, 5).join(' ')}`);
  if (failed.length === Object.keys(now).length) throw new Error('No sitemap page answered 200');

  const changed = differs(now, before);
  const missing = Object.keys(before).filter(url => !(url in now) && new URL(url).origin === origin);
  const { gone, unsure } = await checkMissing(fetcher, missing);
  const urlList = [...changed, ...gone];
  // A page that failed this time keeps its old fingerprint and is compared again next time.
  const state = Object.fromEntries([...Object.keys(now), ...unsure].map(url => [url, now[url] ?? before[url]]).filter(([, hash]) => hash));

  log(`${Object.keys(now).length} pages in the sitemap, ${changed.length} changed, ${gone.length} removed`);
  for (const url of urlList) log(`  ${url}`);
  if (urlList.length === 0) return { sent: [], state };
  if (dryRun) { log('Dry run: nothing sent'); return { sent: [], state: null }; }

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
    origin: { type: 'string' }, 'key-file': { type: 'string' }, state: { type: 'string' },
    sitemap: { type: 'string' }, 'dry-run': { type: 'boolean', default: false },
  } });
  try {
    const key = basename(values['key-file'], '.txt');
    if (!/^[A-Za-z0-9-]{8,128}$/.test(key) || readFileSync(values['key-file'], 'utf8').trim() !== key) {
      throw new Error('The key file must be named after the key it contains');
    }
    const { state } = await run({
      origin: new URL(values.origin).origin, key, sitemap: values.sitemap,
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
