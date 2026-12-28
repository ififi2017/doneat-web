import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ENDPOINT, fingerprint, run } from './indexnow.mjs';

const origin = 'https://site.test';
const key = 'a'.repeat(32);
const page = (body, asset = 'a1') => `<html lang="en"><head><title>T</title><link rel="stylesheet" href="/_astro/x.${asset}.css"><script src="/x.${asset}.js"></script></head><body class="c-${asset}">${body}</body></html>`;

/** A small build in a temporary folder and a fake IndexNow. No network. */
function world(t, pages, { answer = 202, indexed = false } = {}) {
  const dist = mkdtempSync(join(tmpdir(), 'indexnow-'));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const posts = [];
  const put = (path, text) => { const file = join(dist, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  const build = (next, listed = Object.keys(next)) => {
    rmSync(dist, { recursive: true, force: true });
    for (const [path, body] of Object.entries(next)) put(`${path}/index.html`, page(body));
    const urls = `<urlset>${listed.map(p => `<url><loc>${origin}${p}</loc></url>`).join('')}<url><loc>https://other.test/x</loc></url></urlset>`;
    put(indexed ? 's0.xml' : 'sitemap.xml', urls);
    if (indexed) put('sitemap.xml', `<sitemapindex><sitemap><loc>${origin}/s0.xml</loc></sitemap></sitemapindex>`);
  };
  build(pages);
  const fetcher = async (url, init) => {
    assert.equal(url, ENDPOINT);
    posts.push(JSON.parse(init.body));
    if (answer instanceof Error) throw answer;
    return new Response('', { status: answer });
  };
  return { posts, build, go: (before = {}, extra = {}) => run({ origin, key, dist, before, fetcher, log: () => {}, ...extra }) };
}

test('rebuilt bundles and class names do not change a fingerprint, content does', () => {
  assert.equal(fingerprint(page('Hello', 'a1')), fingerprint(page('Hello', 'b2')));
  assert.notEqual(fingerprint(page('Hello')), fingerprint(page('Hello!')));
  assert.notEqual(fingerprint(page('Hello')), fingerprint(page('Hello').replace('<title>T', '<title>U')));
  const meta = c => `<meta name="description" content="${c}">`;
  assert.notEqual(fingerprint(meta('a > b')), fingerprint(meta('a > c')));
  const ld = p => `<script type="application/ld+json">{"price":"${p}"}</script>`;
  assert.notEqual(fingerprint(ld(0)), fingerprint(ld(1)));
  const mail = h => `<a href="/cdn-cgi/l/email-protection#${h}">mail</a>`;
  assert.equal(fingerprint(mail('01')), fingerprint(mail('02')));
});

test('first run sends every page of this host, through a sitemap index too', async t => {
  for (const indexed of [false, true]) {
    const w = world(t, { '/en': '1', '/ja/': '2' }, { indexed });
    const { sent, state } = await w.go();
    assert.deepEqual(sent, [`${origin}/en`, `${origin}/ja/`]);
    assert.deepEqual(w.posts, [{ host: 'site.test', key, keyLocation: `${origin}/${key}.txt`, urlList: sent }]);
    assert.deepEqual(Object.keys(state), sent);
  }
});

test('later runs send only what changed, and nothing when nothing did', async t => {
  const w = world(t, { '/en': '1', '/ja': '2' });
  const { state } = await w.go();
  assert.deepEqual(await w.go(state), { sent: [], state });
  assert.equal(w.posts.length, 1);
  w.build({ '/en': '1', '/ja': '3' });
  assert.deepEqual((await w.go(state)).sent, [`${origin}/ja`]);
});

test('sends removed pages, but not pages that merely left the sitemap', async t => {
  const w = world(t, { '/en': '1', '/old': '2', '/hidden': '3' });
  const { state } = await w.go();
  w.build({ '/en': '1', '/hidden': '3' }, ['/en']);
  const next = await w.go(state);
  assert.deepEqual(next.sent, [`${origin}/old`]);
  assert.deepEqual(Object.keys(next.state), [`${origin}/en`]);
});

test('a busy or unreachable IndexNow keeps the old state without failing', async t => {
  for (const answer of [429, 503, new Error('offline')]) {
    assert.deepEqual(await world(t, { '/en': '1' }, { answer }).go(), { sent: [], state: null });
  }
});

test('a refused list, an empty sitemap and a listed page without a file fail', async t => {
  await assert.rejects(world(t, { '/en': '1' }, { answer: 403 }).go(), /refused the list \(403\)/);
  await assert.rejects(world(t, {}).go(), /lists no pages/);
  const w = world(t, { '/en': '1' });
  w.build({ '/en': '1' }, ['/en', '/nope']);
  await assert.rejects(w.go(), /has no such page/);
  assert.equal(w.posts.length, 0);
});

test('a dry run sends nothing and leaves the state alone', async t => {
  const w = world(t, { '/en': '1' });
  assert.deepEqual(await w.go({}, { dryRun: true }), { sent: [], state: null });
  assert.equal(w.posts.length, 0);
});
