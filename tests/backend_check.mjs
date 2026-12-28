/* Run by test_backend.py. The backend with a pretend Quran Foundation, so no account is needed. */

import assert from 'node:assert/strict';
import fs from 'node:fs';

const [workerFile, rawFolder] = process.argv.slice(2);
const SITE = 'https://ariba001.github.io';
const calls = [];
let refuse = []; // statuses to give before a real answer
globalThis.fetch = async (url, options = {}) => {
  const { hostname, pathname, searchParams } = new URL(url);
  calls.push({ hostname, pathname, options });
  if (pathname === '/oauth2/token') {
    assert.equal(hostname, 'oauth2.quran.foundation');
    assert.equal(options.headers.Authorization, `Basic ${btoa('id:top-secret')}`);
    return Response.json({ access_token: `t${calls.length}`, expires_in: 3600 });
  }
  assert.equal(hostname, 'apis.quran.foundation');
  assert.match(options.headers['x-auth-token'], /^t\d+$/);
  if (refuse.length) return new Response('{}', { status: refuse.shift() });
  const surah = pathname.split('/').at(-1).padStart(3, '0');
  return new Response(fs.readFileSync(`${rawFolder}/${searchParams.get('language')}_${surah}_${searchParams.get('page')}.json`));
};
const quiet = console.error;
console.error = () => {};

const store = new Map();
const env = {
  QF_ENV: 'production', QF_CLIENT_ID: 'id', QF_CLIENT_SECRET: 'top-secret', SITES: `${SITE} http://localhost:8770`,
  VERSES: {
    get: async (name) => (store.has(name) ? JSON.parse(store.get(name).text) : null),
    put: async (name, text, { expirationTtl }) => { store.set(name, { text, expirationTtl }); },
  },
};
const fresh = async () => (await import(`${workerFile}?${Math.random()}`)).default;
const ask = (worker, path, { origin = SITE, method = 'GET' } = {}) => worker.fetch(
  new Request(`https://fahm.example.workers.dev${path}`, { method, headers: origin ? { Origin: origin } : {} }), env, { waitUntil: () => {} },
);
const upstream = () => calls.filter((c) => c.pathname.includes('/verses/')).length;
const logins = () => calls.filter((c) => c.pathname === '/oauth2/token').length;

// Many visitors at once: one login, and one request for each page of verses.
let worker = await fresh();
const replies = await Promise.all(['255', '256', '286'].map((v) => ask(worker, `/verses/by_key/2:${v}?language=hi`)));
assert.ok(replies.every((r) => r.status === 200));
assert.equal(logins(), 1);
const first = upstream();
const { verse } = await (await ask(worker, '/verses/by_key/2:255?language=hi')).json();
assert.equal(upstream(), first); // from the saved copy
assert.equal(verse.verse_number, 255);
assert.equal(verse.words.length, 50);
assert.deepEqual(Object.keys(verse.words[0]), ['char_type_name', 'text_uthmani_tajweed', 'translation', 'transliteration']);
const page = await (await ask(worker, '/verses/by_chapter/2?language=en&page=6&per_page=999&translations=131')).json();
assert.deepEqual([page.verses.length, page.verses[0].verse_number], [36, 251]);

// Nothing is kept longer than a week, here and in the browser together.
const reply = await ask(worker, '/verses/by_chapter/112?language=ur');
const seconds = Number(reply.headers.get('Cache-Control').match(/max-age=(\d+)/)[1]);
for (const { expirationTtl } of store.values()) assert.ok(expirationTtl + seconds < 7 * 86400);

// Only our site, and only verses that exist.
assert.equal(reply.headers.get('Access-Control-Allow-Origin'), SITE);
const before = calls.length;
for (const origin of [null, 'https://evil.example', `${SITE}.evil.example`]) {
  const refused = await ask(worker, '/verses/by_chapter/1', { origin });
  assert.deepEqual([refused.status, refused.headers.get('Access-Control-Allow-Origin')], [403, null]);
}
for (const path of ['/', '/chapters', '/verses/by_key/1:8', '/verses/by_key/115:1', '/verses/by_key/1:0', '/verses/by_chapter/0', '/verses/by_chapter/1?page=2',
  '/verses/by_chapter/1?page=x', '/verses/by_chapter/1?language=fr', '/verses/by_chapter/1?language=toString', '/verses/by_chapter/1/../../users']) {
  assert.equal((await ask(worker, path)).status, 404, path);
}
assert.equal((await ask(worker, '/verses/by_chapter/1', { method: 'POST' })).status, 405);
assert.equal(calls.length, before);

// A login that ended early is renewed once.
refuse = [401];
const again = logins();
assert.equal((await ask(worker, '/verses/by_chapter/1')).status, 200);
assert.equal(logins(), again + 1);

// After "too many requests" everyone waits, and saved verses still work.
refuse = [429];
const busy = await ask(worker, '/verses/by_chapter/3');
assert.deepEqual([busy.status, busy.headers.get('Retry-After'), busy.headers.get('Cache-Control')], [503, '120', 'no-store']);
const paused = upstream();
assert.equal((await ask(worker, '/verses/by_chapter/4')).status, 503);
assert.equal(upstream(), paused);
assert.equal((await ask(worker, '/verses/by_chapter/1')).status, 200);

// Other failures say nothing about the account.
worker = await fresh();
refuse = [500];
const broken = await ask(worker, '/verses/by_chapter/5');
assert.equal(broken.status, 502);
assert.ok(!/secret|Basic|t\d+/.test(await broken.text()));
console.error = quiet;

// Every surah has the number of verses the backend expects.
const text = fs.readFileSync(workerFile, 'utf8');
const counts = JSON.parse(text.match(/const VERSES = (\[.*?\]);/)[1]);
const chapters = JSON.parse(fs.readFileSync(`${rawFolder}/chapters.json`)).chapters;
assert.deepEqual(counts, chapters.map((c) => c.verses_count));

const start = process.cpuUsage();
const big = JSON.parse(fs.readFileSync(`${rawFolder}/hi_002_6.json`));
JSON.stringify(big);
console.log(`ok ${Math.round(process.cpuUsage(start).user / 1000)}ms to read the largest page`);
