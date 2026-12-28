import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENDPOINT, fingerprint, run } from './indexnow.mjs';

const origin = 'https://site.test';
const key = 'a'.repeat(32);
const page = (body, asset = 'a1') => `<html lang="en"><head><title>T</title><link rel="stylesheet" href="/_astro/x.${asset}.css"><script src="/x.${asset}.js"></script></head><body class="c-${asset}">${body}</body></html>`;

/** A fake site plus IndexNow. Nothing here touches the network. */
function world(pages, { answer = 202, indexed = false } = {}) {
  const posts = [];
  const site = { ...pages };
  const listed = Object.keys(pages);
  const fetcher = async (url, init = {}) => {
    if (url === ENDPOINT) {
      posts.push(JSON.parse(init.body));
      if (answer instanceof Error) throw answer;
      return new Response('', { status: answer });
    }
    const path = url.slice(origin.length);
    const urls = `<urlset>${listed.map(p => `<url><loc>${origin}${p}</loc></url>`).join('')}<url><loc>https://other.test/x</loc></url></urlset>`;
    if (path === '/sitemap.xml') return new Response(indexed ? `<sitemapindex><sitemap><loc>${origin}/s0.xml</loc></sitemap></sitemapindex>` : urls);
    if (path === '/s0.xml') return new Response(urls);
    if (path === `/${key}.txt`) return site.key === null ? new Response('', { status: 404 }) : new Response(site.key ?? key);
    if (typeof site[path] === 'number') return new Response('', { status: site[path] });
    return site[path] === undefined ? new Response('', { status: 404 }) : new Response(site[path]);
  };
  return { posts, site, listed, go: (before = {}, extra = {}) => run({ origin, key, before, fetcher, wait: async () => {}, log: () => {}, ...extra }) };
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

test('first run sends every page of this host, through a sitemap index too', async () => {
  for (const indexed of [false, true]) {
    const w = world({ '/en': page('1'), '/ja': page('2') }, { indexed });
    const { sent, state } = await w.go();
    assert.deepEqual(sent, [`${origin}/en`, `${origin}/ja`]);
    assert.deepEqual(w.posts, [{ host: 'site.test', key, keyLocation: `${origin}/${key}.txt`, urlList: sent }]);
    assert.deepEqual(Object.keys(state), sent);
  }
});

test('later runs send only what changed, and nothing when nothing did', async () => {
  const w = world({ '/en': page('1'), '/ja': page('2') });
  const { state } = await w.go();
  assert.deepEqual((await w.go(state)).sent, []);
  assert.equal(w.posts.length, 1);
  w.site['/ja'] = page('3');
  assert.deepEqual((await w.go(state)).sent, [`${origin}/ja`]);
});

test('waits for the domain to switch to the new version', async () => {
  const w = world({ '/en': page('old') });
  const { state } = await w.go();
  let waits = 0;
  const wait = async () => { if (++waits === 2) w.site['/en'] = page('new'); };
  assert.deepEqual((await w.go(state, { wait })).sent, [`${origin}/en`]);
});

test('sends removed pages, but not pages that merely left the sitemap', async () => {
  const w = world({ '/en': page('1'), '/old': page('2'), '/hidden': page('3') });
  const { state } = await w.go();
  w.listed.splice(1, 2);
  delete w.site['/old'];
  const next = await w.go(state);
  assert.deepEqual(next.sent, [`${origin}/old`]);
  assert.deepEqual(Object.keys(next.state), [`${origin}/en`]);
});

test('a removed page the site cannot answer for is asked about again', async () => {
  const w = world({ '/en': page('1'), '/old': page('2') });
  const { state } = await w.go();
  w.listed.pop();
  w.site['/old'] = 503;
  const next = await w.go(state);
  assert.deepEqual(next, { sent: [], state });
  delete w.site['/old'];
  assert.deepEqual((await w.go(next.state)).sent, [`${origin}/old`]);
});

test('the first deploy waits for its own key file', async () => {
  const w = world({ '/en': page('1') });
  w.site.key = null;
  assert.equal((await w.go({}, { wait: async () => { w.site.key = key; } })).sent.length, 1);
  w.site.key = null;
  await assert.rejects(w.go(), /answered 404/);
});

test('a listed page that fails is not sent and is compared again next time', async () => {
  const w = world({ '/en': page('1'), '/ja': page('2') });
  const { state } = await w.go();
  delete w.site['/ja'];
  const next = await w.go(state);
  assert.deepEqual(next.sent, []);
  assert.deepEqual(next.state, state);
});

test('a busy or unreachable IndexNow keeps the old state without failing', async () => {
  for (const answer of [429, 503, new Error('offline')]) {
    assert.deepEqual(await world({ '/en': page('1') }, { answer }).go(), { sent: [], state: null });
  }
});

test('a refused list, a wrong live key and an empty sitemap fail', async () => {
  await assert.rejects(world({ '/en': page('1') }, { answer: 403 }).go(), /refused the list \(403\)/);
  const wrong = world({ '/en': page('1') });
  wrong.site.key = 'nope';
  await assert.rejects(wrong.go(), /does not contain the key/);
  assert.equal(wrong.posts.length, 0);
  await assert.rejects(world({}).go(), /lists no pages/);
});

test('a dry run sends nothing and leaves the state alone', async () => {
  const w = world({ '/en': page('1') });
  assert.deepEqual(await w.go({}, { dryRun: true }), { sent: [], state: null });
  assert.equal(w.posts.length, 0);
});
