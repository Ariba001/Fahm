/* The small backend of Fahm, for Cloudflare Workers.

   The site asks this program for verses, and it asks Quran Foundation with our account, so the
   Client Secret never reaches a browser. It gives only what the site shows, and only to the site.

     GET /verses/by_chapter/2?language=hi&page=6    fifty verses
     GET /verses/by_key/2:255?language=hi           one verse
     POST /chat { message, history, key? }          an answer, as one JSON object on each line

   The chat uses our free Groq key until the free questions of the day are used up, or the
   visitor's own key. A visitor's key is passed on to Groq, and never saved or logged. */

import { Stop, answerQuestion } from './chat.js';

const TRANSLATIONS = { en: 20, ur: 234, hi: 122 }; // the same as in ingest.py
const RECITER = 7;
const PAGE = 50;
const DAY = 86400;
// Their terms allow one week at most. Together these stay below it.
const KEEP_HERE = 5 * DAY;
const KEEP_IN_BROWSER = DAY;
const SERVERS = {
  production: ['https://oauth2.quran.foundation', 'https://apis.quran.foundation'],
  prelive: ['https://prelive-oauth2.quran.foundation', 'https://apis-prelive.quran.foundation'],
};
const SCOPES = 'content.quran.read content.translations.read content.audio.read';
const VERSES = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];

class Problem extends Error {
  constructor(status, message, wait) {
    super(message);
    this.status = status;
    this.wait = wait;
  }
}

let token = null; // { value: Promise, until }
let pausedUntil = 0; // after "too many requests"

async function askToken(env) {
  const [login] = SERVERS[env.QF_ENV];
  const response = await fetch(`${login}/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${env.QF_CLIENT_ID}:${env.QF_CLIENT_SECRET}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: SCOPES }),
  });
  if (!response.ok) throw new Problem(502, `The login was refused (${response.status})`);
  return response.json();
}

/* One token for everyone, asked for again shortly before it ends. */
function getToken(env) {
  if (!token || token.until < Date.now()) {
    const asked = { until: Infinity };
    asked.value = askToken(env).then(({ access_token: value, expires_in: seconds }) => {
      asked.until = Date.now() + (seconds - 60) * 1000;
      return value;
    });
    asked.value.catch(() => { if (token === asked) token = null; });
    token = asked;
  }
  return token.value;
}

async function askQuran(env, path) {
  if (pausedUntil > Date.now()) throw new Problem(503, 'Busy, try again soon', Math.ceil((pausedUntil - Date.now()) / 1000));
  const [, api] = SERVERS[env.QF_ENV];
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${api}/content/api/v4${path}`, {
      headers: { 'x-auth-token': await getToken(env), 'x-client-id': env.QF_CLIENT_ID },
    });
    if (response.ok) return response.json();
    if (response.status === 401 && !attempt) {
      token = null; // it ended early, so log in once more
      continue;
    }
    if (response.status === 429) {
      const wait = Number(response.headers.get('Retry-After')) || 120;
      pausedUntil = Date.now() + wait * 1000;
      throw new Problem(503, 'Busy, try again soon', wait);
    }
    throw new Problem(502, `Quran Foundation answered ${response.status}`);
  }
}

/* Only the fields the site uses. */
const small = (verse) => ({
  verse_number: verse.verse_number,
  juz_number: verse.juz_number,
  page_number: verse.page_number,
  audio: { url: verse.audio.url, segments: verse.audio.segments },
  translations: [{ text: verse.translations[0].text }],
  words: verse.words.filter((w) => w.char_type_name === 'word').map((w) => ({
    char_type_name: 'word',
    text_uthmani_tajweed: w.text_uthmani_tajweed,
    translation: { text: w.translation.text },
    transliteration: { text: w.transliteration.text },
  })),
});

/* Fifty verses at a time, also for a single verse, because every request counts toward the limit. */
async function versePage(env, ctx, surah, page, language) {
  const name = `v1/${env.QF_ENV}/${language}/${surah}/${page}`;
  const saved = await env.VERSES.get(name, 'json');
  if (saved) return saved;
  const query = new URLSearchParams({
    language, words: 'true', word_fields: 'text_uthmani_tajweed', translations: TRANSLATIONS[language], audio: RECITER, per_page: PAGE, page,
  });
  const verses = (await askQuran(env, `/verses/by_chapter/${surah}?${query}`)).verses.map(small);
  ctx.waitUntil(env.VERSES.put(name, JSON.stringify(verses), { expirationTtl: KEEP_HERE }).catch((error) => console.error('not saved', error)));
  return verses;
}

async function answer(request, env, ctx) {
  const url = new URL(request.url);
  const language = url.searchParams.get('language') ?? 'en';
  const [, chapter] = url.pathname.match(/^\/verses\/by_chapter\/(\d{1,3})$/) ?? [];
  const [, surah, verse] = url.pathname.match(/^\/verses\/by_key\/(\d{1,3}):(\d{1,3})$/) ?? [];
  const count = VERSES[(chapter ?? surah) - 1];
  if (!count || !Object.hasOwn(TRANSLATIONS, language)) throw new Problem(404, 'Not found');
  if (chapter) {
    const page = Number(url.searchParams.get('page') ?? 1);
    if (!Number.isInteger(page) || page < 1 || page > Math.ceil(count / PAGE)) throw new Problem(404, 'Not found');
    return { verses: await versePage(env, ctx, Number(chapter), page, language) };
  }
  if (verse < 1 || verse > count) throw new Problem(404, 'Not found');
  const verses = await versePage(env, ctx, Number(surah), Math.ceil(verse / PAGE), language);
  return { verse: verses.find((v) => v.verse_number === Number(verse)) };
}

/* ---------- The chat ---------- */

const GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const LONGEST_REQUEST = 12_000; // characters

const isText = (value, longest) => typeof value === 'string' && value.trim() !== '' && value.length <= longest;

async function readQuestion(request) {
  const text = await request.text();
  if (text.length > LONGEST_REQUEST) throw new Problem(413, 'The question is too long');
  let body;
  try { body = JSON.parse(text); } catch { throw new Problem(422, 'Not a question'); }
  const { message, history = [], key = null } = body ?? {};
  if (!isText(message, 500)) throw new Problem(422, 'Write a question of up to 500 characters');
  if (!Array.isArray(history) || history.length > 3 || !history.every((t) => isText(t?.question, 500) && isText(t?.answer, 400))) throw new Problem(422, 'Not a conversation');
  if (key !== null && !(isText(key, 200) && /^[\w-]+$/.test(key))) throw new Problem(422, 'This is not a Groq key');
  return { message: message.trim(), history, key };
}

/* One more question today for this name, unless the limit is reached. */
async function countOne(db, day, who, most) {
  const row = await db.prepare(`INSERT INTO used (day, who, count) VALUES (?1, ?2, 1)
    ON CONFLICT (day, who) DO UPDATE SET count = count + 1 WHERE count < ?3 RETURNING count`).bind(day, who, most).first();
  return row?.count ?? null;
}

/* Visitors are counted under a scrambled name that changes every day, so no address is saved. */
async function visitorName(env, day, address) {
  const network = address.includes(':') ? address.split(':').slice(0, 4).join(':') : address; // one home has many IPv6 addresses
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day} ${env.GROQ_API_KEY} ${network}`)));
  return [...bytes.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function allowFree(env, request) {
  if (!env.GROQ_API_KEY) throw new Stop('Free questions are not switched on. You can use your own free Groq key.', { limit: true });
  const day = new Date().toISOString().slice(0, 10);
  const visitor = await visitorName(env, day, request.headers.get('CF-Connecting-IP') ?? '');
  // The visitor comes first, so that someone over their own limit does not use up everyone's.
  if (!await countOne(env.CHAT, day, visitor, Number(env.FREE_EACH))) {
    throw new Stop(`You have asked your ${env.FREE_EACH} free questions for today. Come back tomorrow, or use your own free Groq key.`, { limit: true });
  }
  const total = await countOne(env.CHAT, day, 'everyone', Number(env.FREE_TOTAL));
  if (!total) throw new Stop('Today’s free questions are used up. Come back tomorrow, or use your own free Groq key.', { limit: true });
  if (total === 1) await env.CHAT.prepare('DELETE FROM used WHERE day < ?').bind(day).run();
}

async function chat(request, env, ctx, headers) {
  const { message, history, key } = await readQuestion(request);
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event) => writer.write(encoder.encode(`${JSON.stringify(event)}\n`)); // fails when the visitor has left
  const work = async () => {
    try {
      const result = await answerQuestion({ message, history }, {
        db: env.CHAT, key: key ?? env.GROQ_API_KEY, own: key !== null, url: env.GROQ_URL ?? GROQ, send,
        allow: () => (key === null ? allowFree(env, request) : null),
      });
      await send({ result });
    } catch (error) {
      if (!(error instanceof Stop)) console.error('chat', error?.message);
      const event = error instanceof Stop ? { error: error.message, ...error.more } : { error: 'The answer could not be completed. Wait a minute and try again.' };
      await send(event).catch(() => {});
    }
    await writer.close().catch(() => {});
  };
  ctx.waitUntil(work());
  return new Response(readable, { headers: { ...headers, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function respond(request, env, ctx, isChatRoom = false) {
  const origin = request.headers.get('Origin');
  const headers = { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin' };
  const reply = (status, body, more) => new Response(JSON.stringify(body), { status, headers: { ...headers, ...more } });
  // This is the backend of one site, not a public API.
  if (!env.SITES.split(' ').includes(origin)) return reply(403, { message: 'Only for the Fahm site' });
  headers['Access-Control-Allow-Origin'] = origin;
  const isChat = new URL(request.url).pathname === '/chat';
  const method = isChat ? 'POST' : 'GET';
  if (isChat && request.method === 'OPTIONS') { // browsers ask this before they send a question
    return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
  }
  if (request.method !== method) return reply(405, { message: `Only ${method}` }, { Allow: method });
  try {
    if (isChatRoom) return await chat(request, env, ctx, headers);
    if (isChat) return await env.CHATS.get(env.CHATS.newUniqueId()).fetch(request);
    return reply(200, await answer(request, env, ctx), { 'Cache-Control': `private, max-age=${KEEP_IN_BROWSER}` });
  } catch (error) {
    if (!(error instanceof Problem) || error.status === 502) console.error(error.message);
    const wait = error.wait ? { 'Retry-After': String(error.wait) } : {};
    return reply(error.status ?? 502, { message: error.status ? error.message : 'Something went wrong' }, { 'Cache-Control': 'no-store', ...wait });
  }
}

/* Answers one question. A Worker may compute for 10 ms on the free plan, which is too short for
   the chat, and an object like this one for 30 seconds. It is new each time and stores nothing. */
export class ChatRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  fetch(request) {
    return respond(request, this.env, this.state, true);
  }
}

export default { fetch: (request, env, ctx) => respond(request, env, ctx) };
