import { aboutHtml, aboutTitle, mountReciter } from './recite.js';
import { booksHtml } from './books.js';
import { cardOnTop, dragCards, showCard, turnCard } from './deck.js';
import { namesHtml, nasheedButton, nasheedHtml } from './names.js';
import { namazGroups, namazHtml } from './namaz.js';
import { createReflect } from './reflect.js';
import { createTutor } from './tutor.js';

const $ = (selector, root = document) => root.querySelector(selector);
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => escapes[c]);

const settings = { mode: 'words', colours: true, lang: 'en', voice: 'ar', ...load() };
const audio = new Audio();
let surahs = [];
let current = { id: null, lang: null, verses: [] };
let section = 'verses'; // or 'urdu', the whole surah in Urdu
let canListen = false; // is the speech model installed?
let reciting = null; // { number, close }
let playing = null; // { verse, keepGoing, voice, tracks, track }
let waiting = []; // the sounds to play after this one
const BACK = 5; // seconds

function load() {
  try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; }
}

async function get(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json();
}

const arabic = (parts) => parts
  .map(([text, family]) => (family ? `<span class="${family}">${esc(text)}</span>` : esc(text)))
  .join('');
const arabicNumber = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const urduNumber = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

/* ---------- Navigation ---------- */

$('#more-pages').addEventListener('click', (event) => {
  if (event.target.closest('a')) $('#more-pages').hidePopover?.();
});

/* ---------- Settings ---------- */

function applySettings() {
  localStorage.setItem('settings', JSON.stringify(settings));
  document.body.classList.toggle('reading', settings.mode === 'reading');
  document.body.classList.toggle('colours', settings.colours);
  $('#colours').checked = settings.colours;
  $('#lang').value = settings.lang;
  for (const button of $('#mode').children) {
    button.setAttribute('aria-pressed', button.dataset.value === settings.mode);
  }
}

/* ---------- Home page: a closed mushaf that opens onto the Reflect page ---------- */

const pageHtml = (surah, verses, bismillah) => `
  <span class="sheet"><span class="cartouche ar" lang="ar">${esc(surah.arabic)}</span>
    <span class="lines ar" lang="ar">${bismillah ? `<span class="first">${esc(bismillah)}</span>` : ''}
      ${verses.map((text, i) => `${esc(text)} <span class="no">﴿${arabicNumber(i + 1)}﴾</span>`).join(' ')}</span></span>`;

// Their line drawings, 48 by 48, are those of the navigation in index.html.
const SECTIONS = [
  ['surahs', 'Surahs', 'Read word by word'],
  ['learn', 'Learn', 'Short daily lessons'],
  ['adhkar', 'Adhkar', 'Daily duas'],
  ['prophets', 'Prophets', 'Their stories'],
  ['namaz', 'Namaz', 'How to pray'],
  ['names', 'Names', 'The names of Allah'],
  ['books', 'Books', 'Read the sources'],
  ['ask', 'Ask', 'Answers with sources'],
];
const SHAMSA = `<svg viewBox="-50 -50 100 100" fill="none" stroke="currentColor">
  ${[0, 22.5, 45, 67.5].map((turn) => `<rect x="-31" y="-31" width="62" height="62" transform="rotate(${turn})" stroke-width="1.1"/>`).join('')}
  <circle r="29" fill="var(--cover)" stroke-width="1.5"/>
  ${[0, 45].map((turn) => `<rect x="-18" y="-18" width="36" height="36" transform="rotate(${turn})" stroke-width="1.5"/>`).join('')}
  <circle r="11" stroke-width="1.1"/><path d="M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2z" fill="currentColor" stroke="none"/></svg>`;
const ARCH = 'M5 137V62C5 38 34 28 50 4 66 28 95 38 95 62V137Z';

async function showHome() {
  document.title = 'Fahm: understand the Quran, word by word';
  const page = $('#home');
  $('.book')?.classList.remove('open');
  if (page.innerHTML) return;
  page.innerHTML = `
    <a class="book" href="#/reflect" aria-label="Open the book to reflect">
      <span class="leaf left"></span>
      <span class="turning">
        <span class="cover">${SHAMSA}</span>
        <span class="leaf right"></span>
      </span>
    </a>
    <h1>Fahm <span class="ar" lang="ar">فهم</span></h1>
    <p class="motto">Understand the Quran, word by word</p>
    <ul class="doors">${SECTIONS.map(([id, name, about]) => `
      <li class="to-${id}"><a href="#/${id}">
        <svg class="arch" viewBox="0 0 100 140" aria-hidden="true">
          <path class="wall" d="${ARCH}"/><path class="line" d="${ARCH}" transform="translate(8 11.5) scale(.84)"/>
          <g class="drawing" transform="translate(22 58) scale(1.16)">${$(`.pages a[href="#/${id}"] svg`).innerHTML}</g></svg>
        <b>${name}</b><small>${about}</small></a></li>`).join('')}</ul>`;
  const pages = await get('/api/opening').catch(() => null); // seen while the book opens
  if (!pages) return;
  $('.book .left').innerHTML = pageHtml(surahs[1], pages[2], pages[1][0]);
  $('.book .right').innerHTML = pageHtml(surahs[0], pages[1]);
}

$('#home').addEventListener('click', (event) => {
  const book = event.target.closest('.book');
  if (!book || event.ctrlKey || event.metaKey || event.shiftKey || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  event.preventDefault();
  openBook(book);
});

function openBook(book) {
  if (book.classList.contains('open')) return;
  book.classList.add('open');
  setTimeout(() => { if (book.classList.contains('open') && !$('#home').hidden) location.hash = '#/reflect'; }, 1700);
}

/* ---------- Surahs page ---------- */

function showIndex() {
  document.title = 'Surahs · Fahm';
  const page = $('#index');
  if (!page.innerHTML) {
    page.innerHTML = `
      <header><h1>Surahs</h1>
        <div class="segmented" id="place" role="group" aria-label="Where it was revealed">
          <button data-place="" aria-pressed="true">All</button>
          <button data-place="makkah" aria-pressed="false">Makkah</button>
          <button data-place="madinah" aria-pressed="false">Madinah</button>
        </div>
        <input id="find" type="search" placeholder="Surah name or 2:255" aria-label="Find a surah or verse"></header>
      <p id="continue"></p>
      <ol id="all-surahs"></ol>`;
    renderIndex();
  }
  const last = surahs.find((s) => s.id === settings.last);
  $('#continue').innerHTML = last ? `<a class="primary" href="#/${last.id}">Continue ${esc(last.name)}</a>` : '';
}

function renderIndex() {
  const place = $('#place [aria-pressed=true]').dataset.place;
  const { found, verse } = findSurahs($('#find').value);
  $('#all-surahs').innerHTML = found.filter((s) => !place || s.place === place).map((s) => `
    <li><a href="#/${s.id}${verse}">
      <span class="star">${s.id}</span>
      <span><b>${esc(s.name)}</b><small>${esc(s.meaning)}</small><small>${s.verses} verses</small></span>
      <span class="ar" lang="ar">${esc(s.arabic)}</span>
    </a></li>`).join('') || '<li class="empty">No surah matches. Try a name, a number, or 2:255.</li>';
}

$('#index').addEventListener('input', renderIndex);
$('#index').addEventListener('click', (event) => {
  const chosen = event.target.closest('[data-place]');
  if (!chosen) return;
  for (const button of $('#place').children) button.setAttribute('aria-pressed', button === chosen);
  renderIndex();
});
$('#index').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.id === 'find') $('#all-surahs a')?.click();
});

/* ---------- Surah list ---------- */

/* By name, number, or a verse such as 2:255. */
function findSurahs(text) {
  const query = text.trim().toLowerCase();
  const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const reference = query.match(/^(\d+)\s*:\s*(\d+)$/);
  const found = surahs.filter((s) => reference
    ? s.id === +reference[1]
    : !query || String(s.id) === query || s.arabic.includes(query)
      || (plain(query) && plain(s.name + s.meaning).includes(plain(query))));
  return { found, verse: reference ? `/${+reference[2]}` : '' };
}

function renderSurahs() {
  const { found, verse } = findSurahs($('#search').value);
  $('#surah-list').innerHTML = found.map((s) => `
    <li><a href="#/${s.id}${verse}" ${s.id === current.id ? 'aria-current="page"' : ''}>
      <span class="no">${s.id}</span>
      <span>${esc(s.name)}<small>${esc(s.meaning)}</small></span>
      <span class="ar" lang="ar">${esc(s.arabic)}</span>
    </a></li>`).join('') || '<li class="empty">No surah matches. Try a name, a number, or 2:255.</li>';
}

/* ---------- Reader ---------- */

function renderSurah(surah, data) {
  const { lang } = settings;
  const words = (verse) => verse.words.map((w) => `
    <button class="w" data-word="${w.id}" data-position="${w.position}" aria-pressed="false">
      <span class="ar" lang="ar">${arabic(w.parts)}</span>
      <span class="gloss" lang="${lang}">${esc(w.meaning)}</span>
    </button>`).join('');
  $('#reader').innerHTML = `
    <div class="title">
      <h1 class="ar" lang="ar">${esc(surah.arabic)}</h1>
      <p>${esc(surah.name)}, “${esc(surah.meaning)}”. ${surah.verses} verses, revealed in ${surah.place === 'makkah' ? 'Makkah' : 'Madinah'}.</p>
      <div class="listen">
        <button class="primary" data-play-surah>Listen to surah</button>
        <div class="segmented" id="voice" role="group" aria-label="Listen in">
          <button data-voice="ar">Arabic</button>
          <button data-voice="ur" lang="ur">اردو</button>
          <button data-voice="both">Both</button>
        </div>
      </div>
      <div class="segmented" id="sections" role="group" aria-label="Show the surah as">
        <button data-section="verses">Verse by verse</button>
        <button data-section="urdu" lang="ur">اردو ترجمہ</button>
      </div>
    </div>
    ${surah.bismillah ? '<p class="bismillah ar" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ</p>' : ''}
    <section id="urdu" hidden></section>
    <section id="verses">
    <p class="note hint">Tap any word to see its letters, sound, root and meanings.</p>
    ${data.verses.map((v) => `
      <article class="verse" id="v${v.number}">
        <div class="verse-head"><b>${surah.id}:${v.number}</b>
          <button class="plain" data-play="${v.number}" data-label="Listen">Listen</button>
          <button class="plain" data-play="${v.number}" data-in="ur" data-label="Urdu audio">Urdu audio</button>
          ${canListen ? `<button class="plain" data-open-recite="${v.number}">Recite</button>` : ''}</div>
        <div class="words">${words(v)}<span class="end" lang="ar">﴿${arabicNumber(v.number)}﴾</span></div>
        <p class="meaning" lang="${lang}">${esc(v.translation)}</p>
      </article>`).join('')}
    <p class="source">Arabic text: <a href="https://tanzil.net">Tanzil Project</a>.
      Translation: ${esc(data.source)}, via Quran.com. Recitation: Mishary Alafasy.
      ${URDU_CREDIT}
      Grammar: <a href="https://corpus.quran.com">Quranic Arabic Corpus</a>.</p>
    </section>
    <div id="player" role="group" aria-label="Listening" hidden>
      <b></b>
      <button data-player="previous">Previous verse</button>
      <button data-player="back">Back ${BACK} s</button>
      <button data-player="pause">Pause</button>
      <button data-player="next">Next verse</button>
      <button data-player="stop">Stop</button>
    </div>`;
  showVoice();
}

/* The verses with their words, or the whole surah in Urdu. The Urdu is loaded when it is first opened. */
async function showSection(name) {
  section = name;
  for (const button of $('#sections').children) button.setAttribute('aria-pressed', button.dataset.section === name);
  $('#verses').hidden = name !== 'verses';
  const box = $('#urdu');
  box.hidden = name !== 'urdu';
  if (box.hidden) return;
  if (box.dataset.state) return showHindi();
  box.dataset.state = 'loading';
  box.innerHTML = '<p class="note" role="status">Loading the Urdu translation…</p>';
  try {
    const surah = surahs.find((s) => s.id === current.id);
    const { source, verses } = await get(`/api/surahs/${surah.id}?lang=ur`);
    box.innerHTML = `
      <div class="urdu-page" lang="ur">
        <h2>سورۃ <span class="ar" lang="ar">${esc(surah.arabic)}</span> <small>اردو ترجمہ</small></h2>
        <ol>${verses.map((v) => `<li id="u${v.number}">
          <button class="star" data-verse="${v.number}" aria-label="Verse ${v.number} in Arabic" title="Show in Arabic">${urduNumber(v.number)}</button>
          <div><p>${esc(v.translation)}</p>
            <button class="hear" lang="ur" data-play="${v.number}" data-in="ur" data-label="سنیں" data-stop="روکیں">سنیں</button></div></li>`).join('')}</ol>
      </div>
      <p class="source">Urdu translation: ${esc(source)}, via Quran.com. ${URDU_CREDIT} Tap a verse number to see its Arabic.</p>`;
    showPlaying();
  } catch {
    delete box.dataset.state;
    box.innerHTML = '<p class="empty">The Urdu translation could not be loaded. Check your connection, then <button class="plain" data-section="urdu">try again</button>.</p>';
  }
}

/* On the Urdu page, the Hindi is under each verse while the Urdu is read aloud. It is loaded the first time. */
async function showHindi() {
  const box = $('#urdu');
  const page = $('.urdu-page', box);
  if (!page) return;
  const wanted = Boolean(playing?.tracks.includes('ur'));
  page.classList.toggle('with-hindi', wanted);
  if (!wanted || section !== 'urdu' || page.dataset.hindi) return;
  page.dataset.hindi = 'loading';
  try {
    const { source, verses } = await get(`/api/surahs/${current.id}?lang=hi`);
    if (!page.isConnected) return; // another surah was opened meanwhile
    for (const v of verses) $(`#u${v.number} p`, page).insertAdjacentHTML('afterend', `<p class="hindi" lang="hi">${esc(v.translation)}</p>`);
    $('.source', box).insertAdjacentHTML('beforeend', ` Hindi translation: ${esc(source)}, via Quran.com.`);
    if (playing?.keepGoing) shownVerse(playing.verse.number)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch {
    delete page.dataset.hindi; // tried again with the next verse
  }
}

/* The verse as it is shown now, in either section. */
const shownVerse = (number) => $(`#${section === 'urdu' ? 'u' : 'v'}${number}`);

function closeRecite() {
  reciting?.close();
  reciting = null;
}

function openRecite(number) {
  const same = reciting?.number === number;
  closeRecite();
  if (same) return;
  stop();
  const verse = current.verses.find((v) => v.number === number);
  const box = document.createElement('div');
  $(`#v${number}`).append(box);
  const unmount = mountReciter(box, {
    surah: current.id, verse: number, words: verse.words, lang: settings.lang, esc, arabic,
    findAudio: async (position) => (await get(`/api/words/${verse.words.find((w) => w.position === position).id}`)).audio,
  });
  reciting = { number, close: () => { unmount(); box.remove(); } };
}

async function route() {
  if (!location.hash.split('/')[3]) closeWord(); // the address names no word
  const isAsk = location.hash === '#/ask';
  const isProphets = location.hash.startsWith('#/prophets');
  const isLearn = location.hash === '#/learn';
  const isAdhkar = location.hash === '#/adhkar';
  const isReflect = location.hash === '#/reflect';
  const isNamaz = location.hash === '#/namaz';
  const isBooks = location.hash === '#/books';
  const isNames = location.hash === '#/names';
  const isHome = ['', '#/'].includes(location.hash);
  const isIndex = location.hash === '#/surahs';
  document.body.classList.toggle('asking', isAsk);
  document.body.classList.toggle('prophets', isProphets);
  document.body.classList.toggle('learning', isLearn);
  document.body.classList.toggle('adhkar', isAdhkar);
  document.body.classList.toggle('reflect-page', isReflect);
  document.body.classList.toggle('namaz-page', isNamaz);
  document.body.classList.toggle('books', isBooks);
  document.body.classList.toggle('names-page', isNames);
  document.body.classList.toggle('home', isHome);
  $('#home').hidden = !isHome;
  $('#go-home').toggleAttribute('aria-current', isHome);
  document.body.classList.toggle('choosing', isIndex);
  $('#index').hidden = !isIndex;
  if (isAdhkar && $('#adhkar').hidden) scrollTo(0, 0); // a change of language keeps the place
  $('#adhkar').hidden = !isAdhkar;
  $('#go-adhkar').toggleAttribute('aria-current', isAdhkar);
  $('#reflect').hidden = !isReflect;
  $('#go-reflect').toggleAttribute('aria-current', isReflect);
  reflect.close();
  if (isNamaz && $('#namaz').hidden) scrollTo(0, 0);
  $('#namaz').hidden = !isNamaz;
  $('#go-namaz').toggleAttribute('aria-current', isNamaz);
  $('#names').hidden = !isNames;
  $('#names').innerHTML = ''; // this also stops the nasheed
  $('#go-names').toggleAttribute('aria-current', isNames);
  $('#books').hidden = !isBooks;
  $('#go-books').toggleAttribute('aria-current', isBooks);
  $('#learn').hidden = !isLearn;
  $('#go-learn').toggleAttribute('aria-current', isLearn);
  tutor.close();
  closeRecite();
  $('#ask').hidden = !isAsk;
  $('#prophets').hidden = !isProphets;
  $('#go-ask').toggleAttribute('aria-current', isAsk);
  $('#go-prophets').toggleAttribute('aria-current', isProphets);
  $('#go-read').toggleAttribute('aria-current', !isAsk && !isProphets && !isLearn && !isAdhkar && !isReflect && !isNamaz && !isBooks && !isNames && !isHome);
  if (isHome) {
    stop();
    scrollTo(0, 0);
    return showHome();
  }
  if (isIndex) {
    stop();
    scrollTo(0, 0);
    return showIndex();
  }
  if (isLearn) {
    stop();
    document.title = 'Learn · Fahm';
    return tutor.open();
  }
  if (isProphets) {
    stop();
    return showProphets(location.hash.split('/')[2]);
  }
  if (isAdhkar) {
    stop();
    return showAdhkar();
  }
  if (isReflect) {
    stop();
    scrollTo(0, 0);
    document.title = 'Reflect · Fahm';
    return reflect.open();
  }
  if (isNamaz) {
    stop();
    document.title = 'Namaz · Fahm';
    $('#namaz').innerHTML = namazHtml(settings.lang, beadsHtml(namazGroups(settings.lang), 'Jump to a step'));
    followBeads();
    return;
  }
  if (isNames) {
    stop();
    document.title = 'Names of Allah · Fahm';
    $('#names').innerHTML = namesHtml(settings.lang, esc);
    scrollTo(0, 0);
    return;
  }
  if (isBooks) {
    stop();
    document.title = 'Books · Fahm';
    $('#books').innerHTML ||= booksHtml(esc);
    scrollTo(0, 0);
    return;
  }
  if (isAsk) {
    stop();
    document.title = 'Ask · Fahm';
    $('#question').focus();
    return;
  }
  const [, id = '1', verse, wordId] = location.hash.split('/');
  const surah = surahs.find((s) => s.id === +id) ?? surahs[0];
  if (current.id !== surah.id || current.lang !== settings.lang) {
    if (current.id !== surah.id) {
      stop();
    }
    const { lang } = settings;
    let data;
    try {
      data = await get(`/api/surahs/${surah.id}?lang=${lang}`);
    } catch {
      $('#reader').innerHTML = '<p class="empty">This surah could not be loaded. Check your connection, then reload.</p>';
      return;
    }
    if (location.hash.split('/')[1] !== id) return; // moved on while loading
    current = { id: surah.id, lang, verses: data.verses };
    renderSurah(surah, data);
    showSection(verse ? 'verses' : section);
    renderSurahs();
    $('#surah-list [aria-current]')?.scrollIntoView({ block: 'nearest' });
    scrollTo(0, 0);
  }
  document.title = `${surah.name} · Fahm`;
  settings.last = surah.id; // for Continue on the Surahs page
  localStorage.setItem('settings', JSON.stringify(settings));
  if (verse) {
    if (section !== 'verses') showSection('verses');
    const target = $(`#v${+verse}`);
    target?.scrollIntoView();
    // Lines change height when the Arabic font arrives, so settle the position again.
    if (document.fonts.status === 'loading') document.fonts.ready.then(() => target?.scrollIntoView());
  }
  if (wordId) showWord(+wordId);
}

/* ---------- Word card ---------- */

const rows = (items, symbol, body) => `<ul class="rows">${items.map((item) => `
  <li><span class="ar" lang="ar">${symbol(item)}</span><div>${body(item)}</div></li>`).join('')}</ul>`;
const onCarrier = (mark) => `ـ${esc(mark.char)}`;
const named = (item) => `<strong>${esc(item.name)}</strong><p>${esc(item.how)}</p>`;
const stopSign = (s) => `<strong>${esc(s.name)}</strong> <span class="action ${s.action}">${esc(s.label)}</span><p>${esc(s.how)}</p>`;

const wordHead = ({ surah, verse, parts, say, meaning, lang }) => `<header>
    <p class="place">${esc(surahs[surah - 1].name)} ${surah}:${verse}</p>
    <p class="big ar" lang="ar">${arabic(parts)}</p>
    ${say ? `<p class="say">${esc(say)}</p>` : ''}
    <p class="main" lang="${lang}">${esc(meaning)}</p>`;

let wanted = null; // the word of the open card

async function showWord(id) {
  wanted = id;
  const dialog = $('#word');
  const card = $('#word-card');
  document.querySelectorAll('.w[aria-pressed=true]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
  $(`.w[data-word="${id}"]`)?.setAttribute('aria-pressed', 'true');
  // What the page already knows is shown at once, and the rest when it arrives.
  const verse = current.verses.find((v) => v.words.some((w) => w.id === id));
  const known = verse?.words.find((w) => w.id === id);
  card.innerHTML = `${known ? `${wordHead({ surah: current.id, verse: verse.number, ...known, lang: settings.lang })}</header>` : ''}<p class="note wait" role="status">Loading this word…</p>`;
  if (!dialog.open) dialog.showModal();
  card.scrollTop = 0;
  let w;
  try { w = await get(`/api/words/${id}`); } catch {
    if (wanted === id) $('.wait', card).innerHTML = `This word could not be loaded. <button class="plain" data-word="${id}">Try again</button>`;
    return;
  }
  if (wanted !== id) return; // closed, or another word was opened meanwhile
  const lang = w.meanings[settings.lang] ? settings.lang : 'en';
  const { total, groups } = w.occurrences;
  const letters = (l) => `<strong>${esc(l.name)}</strong>${l.say ? `<em>${esc(l.say)}</em>` : ''}
    <p>${esc(l.how)}${l.marks.map((m) => `<br><strong>${esc(m.name)}:</strong> ${esc(m.how)}`).join('')}</p>`;
  card.innerHTML = `${wordHead({ surah: w.surah, verse: w.verse, parts: w.parts, say: w.transliteration, meaning: w.meanings[lang], lang })}
      ${w.audio ? `<button class="hear" data-say="${esc(w.audio)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>Hear this word</button>` : ''}
    </header>
    <section id="study"><button class="primary" data-explain="${w.id}">Explain this word</button></section>
    ${w.stops.length ? `<section><h3>At this word</h3>${rows(w.stops, onCarrier, stopSign)}</section>` : ''}
    ${w.places.length ? `<section><h3>Page sign</h3>${rows(w.places, (p) => esc(p.char), named)}</section>` : ''}
    <section><h3>Letters</h3>${rows(w.letters, (l) => esc(l.display), letters)}</section>
    ${w.rules.length ? `<section><h3>Tajweed</h3>${rows(w.rules, (r) => `<span class="key ${r.family}">${esc(r.text)}</span>`, named)}</section>` : ''}
    <section><h3>Grammar</h3><dl class="facts">
      ${w.root ? `<div><dt>Root</dt><dd class="ar" lang="ar">${esc(w.root)}</dd></div>` : ''}
      ${w.lemma ? `<div><dt>Dictionary form</dt><dd class="ar" lang="ar">${esc(w.lemma)}</dd></div>` : ''}
      ${w.grammar.map((g) => `<div><dt>${esc(g.label)}${g.details ? `, ${esc(g.details)}` : ''}</dt><dd class="ar" lang="ar">${esc(g.text)}</dd></div>`).join('')}
    </dl></section>
    ${total > 1 ? `<section><h3>Meaning across the Quran</h3>
      <p class="note">Used ${total} times. Grouped by its English word-by-word translation.</p>
      ${groups.slice(0, 12).map((g, i) => `<details class="sense" ${i < 2 ? 'open' : ''}>
        <summary>${esc(g.meaning)} <span class="count">${g.count}×</span>${g.here ? ' <span class="here">here</span>' : ''}</summary>
        ${g.examples.map((e) => `<a href="#/${e.surah}/${e.verse}/${e.word_id}"><span>${esc(surahs[e.surah - 1].name)} ${e.surah}:${e.verse}</span><span class="ar" lang="ar">${arabic(e.parts)}</span></a>`).join('')}
      </details>`).join('')}
      ${groups.length > 12 ? `<p class="note">And ${groups.length - 12} rarer translations.</p>` : ''}
    </section>` : ''}`;
}

const steps = {
  collect: 'Finding every use of this word',
  read_context: 'Reading it in each verse',
  research_tafsir: 'Searching the commentary',
  write: 'Writing the explanation',
  check: 'Checking it against the verses',
  retry: 'Fixing what the reviewer found',
};

async function explainWord(id) {
  const box = $('#study');
  const { lang } = settings;
  const isCurrent = () => box.isConnected; // the learner may tap another word meanwhile
  const done = new Set();
  const progress = () => {
    // Steps report when they finish, so the next unfinished one is in progress.
    const order = ['collect', 'read_context', 'research_tafsir', 'write', ...(done.has('retry') ? ['retry'] : []), 'check'];
    const active = order.find((step) => !done.has(step));
    box.innerHTML = `<ul class="steps" role="status">${order.map((step) => `
      <li class="${done.has(step) ? 'done' : step === active ? 'active' : ''}">${steps[step]}</li>`).join('')}</ul>`;
  };
  const fail = (message) => {
    if (isCurrent()) box.innerHTML = `<p class="note">${esc(message)}</p><button class="primary" data-explain="${id}">Try again</button>`;
  };
  progress();
  try {
    await stream(`/api/words/${id}/explain?lang=${lang}`, null, (event) => {
      if (!isCurrent()) return;
      if (event.step) { done.add(event.step); progress(); }
      if (event.error) fail(event.error);
      if (event.result) box.innerHTML = studyHtml(event.result, lang);
    });
  } catch {
    fail('The explanation could not be loaded. Check that the server is running.');
  }
}

/* The agents send one JSON object per line while they work. */
async function stream(path, body, onEvent) {
  const response = await fetch(path, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let last = {};
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) { last = JSON.parse(line); onEvent(last); }
  }
  if (!last.result && !last.error) throw new Error('The stream ended early');
}

function studyHtml(study, lang) {
  const places = (sense) => sense.usages.map((u) => `<a href="#/${u.surah}/${u.verse}/${u.word_id}">${u.surah}:${u.verse}</a>`).join(' ');
  return `
    <h3>What it means here</h3>
    <p lang="${lang}">${esc(study.here)}</p>
    ${study.tafsir ? `<blockquote>${esc(study.tafsir.quote)}<cite>${esc(study.tafsir.source)}</cite></blockquote>` : ''}
    ${study.senses.length > 1 ? `<h3>Its meanings</h3>
      <p lang="${lang}">${esc(study.link)}</p>
      <ul class="senses">${study.senses.map((s) => `<li>
        <p lang="${lang}"><strong>${esc(s.meaning)}</strong>${s.here ? ' <span class="here">here</span>' : ''}<br>${esc(s.explanation)}</p>
        <p class="places">${places(s)}</p></li>`).join('')}</ul>` : ''}
    ${study.doubts.length ? `<p class="doubt">The reviewer still had doubts: ${esc(study.doubts.join(' '))}</p>` : ''}
    <p class="note">Written by AI from ${study.studied} of ${study.total} uses. Check important points with a teacher.</p>`;
}

function closeWord() {
  if ($('#word').open) $('#word').close();
}

$('#word').addEventListener('close', () => { // also after the Escape key
  wanted = null;
  document.querySelectorAll('.w[aria-pressed=true]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
  // Without the word in the address, its link works again and the card stays closed.
  const [, verse] = location.hash.match(/^(#\/\d+\/\d+)\/\d+$/) ?? [];
  if (verse) history.replaceState(history.state, '', verse);
});

/* ---------- Ask page ---------- */

let thread = crypto.randomUUID?.() ?? '00000000-0000-4000-8000-' + String(Date.now()).slice(-12);
let asking = false;
const starters = [
  'What do the Quran and hadith say about patience?',
  'How should we treat our neighbours?',
  'माता-पिता के बारे में क़ुरआन क्या कहता है?',
  'روزے کا مقصد کیا ہے؟',
  'Show me 2:255',
];
const chatSteps = {
  plan: 'Understanding the question',
  quran_researcher: 'Searching the Quran',
  hadith_researcher: 'Searching Bukhari and Muslim',
  write: 'Writing the answer',
  retry: 'Fixing what the reviewer found',
  verify: 'Checking it against the sources',
};

function newChat() {
  $('#chat').innerHTML = `<h1>Ask about the Quran and hadith</h1>
    <p class="note">Answers come only from the Quran, Sahih al-Bukhari and Sahih Muslim, and always show their sources. Ask in English, Urdu, Hindi or Arabic.</p>
    <div class="starters">${starters.map((q) => `<button data-ask="${esc(q)}" dir="auto">${esc(q)}</button>`).join('')}</div>`;
}

async function askQuestion(message) {
  if (asking || !message.trim()) return;
  asking = true;
  $('#ask-form button').disabled = true;
  if ($('.starters')) $('#chat').innerHTML = '';
  $('#chat').insertAdjacentHTML('beforeend', `<h2 class="asked" dir="auto">${esc(message)}</h2><div class="answer"></div>`);
  const box = $('#chat').lastElementChild;
  box.previousElementSibling.scrollIntoView();
  const done = new Set();
  let searching = ['quran', 'hadith'];
  const progress = () => {
    const order = ['plan', ...searching.map((s) => `${s}_researcher`), 'write', ...(done.has('retry') ? ['retry'] : []), 'verify'];
    const active = order.find((step) => !done.has(step));
    box.innerHTML = `<ul class="steps" role="status">${order.map((step) => `
      <li class="${done.has(step) ? 'done' : step === active ? 'active' : ''}">${chatSteps[step]}</li>`).join('')}</ul>`;
  };
  const fail = (text) => {
    box.innerHTML = `<p class="note">${esc(text)}</p><button class="plain" data-ask="${esc(message)}">Try again</button>`;
  };
  progress();
  try {
    await stream('/api/chat', { message, thread }, (event) => {
      if (event.searching) searching = event.searching;
      if (event.step) { done.add(event.step); progress(); }
      if (event.error) fail(event.error);
      if (event.result) box.innerHTML = answerHtml(event.result);
    });
  } catch {
    fail('The answer could not be loaded. Try again in a minute.');
  }
  asking = false;
  $('#ask-form button').disabled = false;
}

let answers = 0;
function answerHtml(answer) {
  const id = ++answers;
  const cite = (n) => `<a class="cite" href="#" data-source="s${id}-${n}" title="${esc(answer.sources[n - 1].label)}">${n}</a>`;
  return `
    ${answer.paragraphs.map((p) => `<p lang="${answer.language}" dir="auto">${esc(p.text)}${p.sources.map(cite).join('')}</p>`).join('')}
    ${answer.advice ? `<p class="advice" lang="${answer.language}" dir="auto">${esc(answer.advice)}</p>` : ''}
    ${answer.doubts.length ? `<p class="doubt">The reviewer still had doubts: ${esc(answer.doubts.join(' '))}</p>` : ''}
    ${answer.written_by_ai && answer.sources.length ? '<h2>Sources</h2>' : ''}
    ${answer.sources.map((s, i) => card(s, i + 1, `s${id}-${i + 1}`, answer.written_by_ai)).join('')}
    ${answer.written_by_ai ? '<p class="note">The answer is written by AI. The sources are exact. Read them, and check important points with a scholar.</p>' : ''}`;
}

function card(source, number, id, showNumber) {
  const badge = showNumber ? `<span class="cite">${number}</span>` : '';
  const long = source.text.length > 700;
  const text = `<p lang="${source.text_language}" class="${long ? 'long' : ''}">${esc(source.text)}</p>${long ? '<button class="plain" data-more>Show all</button>' : ''}`;
  if (source.kind === 'quran') {
    return `<article class="card" id="${id}">
      <header>${badge}<b>${esc(source.label)}</b><a href="#/${source.surah}/${source.verse}">Open in reader</a></header>
      <p class="ar verse-text" lang="ar">${source.words.map(arabic).join(' ')}</p>
      ${text}</article>`;
  }
  return `<article class="card" id="${id}">
    <header>${badge}<b>${esc(source.label)}</b><span>${esc(source.book)}</span>${source.url ? `<a href="${esc(source.url)}" target="_blank" rel="noopener">sunnah.com</a>` : ''}</header>
    ${text}
    <details><summary>Arabic text</summary><p class="ar hadith-text" lang="ar">${esc(source.arabic)}</p></details></article>`;
}

/* ---------- Prophets page: exact texts only, no AI ---------- */

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const fullName = (p) => (p.english ? `${p.name} (${p.english})` : p.name);

async function showProphets(id) {
  const page = $('#prophets');
  const here = location.hash;
  let data;
  try { data = await get(`/api/prophets${id ? `/${encodeURIComponent(id)}` : ''}`); } catch {
    page.innerHTML = '<p class="empty">This page could not be loaded. <a href="#/prophets">See all prophets</a></p>';
    return;
  }
  if (location.hash !== here) return; // moved on while loading
  document.title = `${id ? data.name : 'Prophets'} · Fahm`;
  page.innerHTML = id ? prophetHtml(data) : `
    <h1>Stories of the prophets</h1>
    <p class="note">The 25 prophets named in the Quran. Read where the Quran tells their stories, every verse that names them, and the hadiths of Bukhari and Muslim that speak of them. The verses and hadiths are exact texts, not AI answers.</p>
    <ul class="people">${data.map((p) => `<li><a href="#/prophets/${p.id}">
      <span class="ar" lang="ar">${esc(p.arabic)}</span>
      <span><b>${esc(fullName(p))}</b><small>Named in ${count(p.verses, 'verse')}${p.hadiths ? `, ${count(p.hadiths, 'hadith')}` : ''}</small></span>
    </a></li>`).join('')}</ul>`;
  scrollTo(0, 0);
  const first = $('.event', page);
  if (first) first.open = true;
}

const passageHtml = (p) => `<section class="passage" data-passage="${p.surah}/${p.first}/${p.last}">
  <header><b>${esc(p.label)}</b><a href="#/${p.surah}/${p.first}">Open in reader</a></header><div class="body"></div></section>`;

function prophetHtml(p) {
  const event = (title, passages) => `<details class="event">
    <summary><b>${esc(title)}</b><span>${passages.map((x) => esc(x.label)).join(' · ')}</span></summary>
    ${passages.map(passageHtml).join('')}</details>`;
  return `
    <a class="plain" href="#/prophets">All prophets</a>
    <div class="person"><h1>${esc(fullName(p))}</h1><span class="ar" lang="ar">${esc(p.arabic)}</span></div>
    <p class="note">Named in ${count(p.verses, 'verse')} of the Quran.</p>
    <h2>His story in the Quran</h2>
    <p class="note">Under each event you can see where the Quran tells it. Open one to read the verses.</p>
    ${p.events.map((e) => event(e.title, e.passages)).join('')}
    ${p.also_named.length ? `<h2>Other verses that name him</h2>
      <details class="event"><summary><b>${count(p.also_named.length, 'more passage')}</b><span>${p.also_named.map((x) => esc(x.label)).join(' · ')}</span></summary>
      ${p.also_named.map(passageHtml).join('')}</details>` : ''}
    <h2>In Bukhari and Muslim</h2>
    ${p.hadith_note ? `<p class="note">${esc(p.hadith_note)}</p>` : ''}
    ${p.hadiths ? `<div id="hadiths" data-prophet="${p.id}"></div><button class="primary" data-hadiths>Show ${count(p.hadiths, 'hadith')}</button>`
    : '<p>No hadith in these two books names him.</p>'}`;
}

/* Verses are fetched when an event is opened, because some stories are very long. */
async function openEvent(event) {
  const { lang } = settings;
  await Promise.all([...event.querySelectorAll('.passage')].map(async (section) => {
    const body = $('.body', section);
    if (body.innerHTML && body.dataset.lang === lang) return;
    body.dataset.lang = lang;
    try {
      const verses = await get(`/api/passages/${section.dataset.passage}?lang=${lang}`);
      if (body.dataset.lang !== lang) return; // the language changed meanwhile
      body.innerHTML = verses.map((v) => `<div class="told">
        <p class="ar verse-text" lang="ar">${v.words.map(arabic).join(' ')} <span class="end">﴿${arabicNumber(v.number)}﴾</span></p>
        <p lang="${lang}"><span class="no">${v.number}</span> ${esc(v.text)}</p></div>`).join('')
        + `<p class="note">Translation: ${esc(verses[0].credit)}</p>`;
    } catch {
      body.innerHTML = '<p class="note">These verses could not be loaded. Close and open the event to try again.</p>';
      body.dataset.lang = 'failed';
    }
  }));
}

async function moreHadiths(button) {
  const box = $('#hadiths');
  const start = box.children.length;
  button.disabled = true;
  try {
    const { total, hadiths } = await get(`/api/prophets/${box.dataset.prophet}/hadiths?start=${start}&lang=${settings.lang}`);
    box.insertAdjacentHTML('beforeend', hadiths.map((h, i) => card(h, start + i + 1, `h${start + i}`, false)).join(''));
    const left = total - box.children.length;
    button.textContent = `Show more (${left} left)`;
    if (!left) button.remove();
  } catch {
    button.textContent = 'Could not load. Try again';
  }
  button.disabled = false;
}

$('#prophets').addEventListener('toggle', (event) => {
  if (event.target.matches('.event') && event.target.open) openEvent(event.target);
}, true);

/* ---------- Adhkar page: a fixed collection, no AI ---------- */

const KINDS = { weak: 'Weak narration', personal: 'Personal dua' };

function duaHtml(dua, lang) {
  const link = dua.verse ? `<a href="#/${dua.verse}">Open in reader</a>`
    : dua.hadith ? `<a href="https://sunnah.com/${dua.hadith}" target="_blank" rel="noopener">sunnah.com</a>` : '';
  return `<article class="dua" tabindex="-1">
    <header><span class="star">${dua.number}</span><h3>${esc(dua.title)}</h3>${dua.times ? `<span class="times">${esc(dua.times)}</span>` : ''}</header>
    <p class="ar verse-text" lang="ar">${esc(dua.arabic)}</p>
    <p class="roman">${esc(dua.roman)}</p>
    <p lang="${lang}">${esc(dua[lang])}</p>
    <p class="note">${dua.kind ? `<b>${KINDS[dua.kind]}.</b> ` : ''}${esc(dua.source)} ${link}</p>
    ${dua.short_arabic ? `<p class="note">Short form</p><p class="ar verse-text" lang="ar">${esc(dua.short_arabic)}</p><p class="roman">${esc(dua.short_roman)}</p>` : ''}
    ${dua.note ? `<p class="note">${esc(dua.note)}</p>` : ''}</article>`;
}

/* The duas, or the steps of the namaz, as prayer beads on a string. The bead of the one on screen is lit,
   and a bead leads to its own. */
const beaded = () => [$('#adhkar'), $('#namaz')].find((page) => !page.hidden && $('.beads', page));

function beadsHtml(groups, label, name = '<p aria-hidden="true"></p>') {
  return `<nav class="beads" aria-label="${label}">
    <div class="string">${groups.map((g) => `<div class="strand"><small>${esc(g.title)}</small><div>${g.duas.map((d) =>
      `<button data-bead="${d.number}" aria-label="${d.number}. ${esc(d.title)}"><span>${d.number}</span></button>`).join('')}</div></div>`).join('')}</div>
    ${name}</nav>`;
}

function nameBead(bead) {
  $('p', bead.closest('.beads')).textContent = bead.getAttribute('aria-label').replace(/^\d+\. /, '');
}

function followBeads() {
  const page = beaded();
  if (!page) return;
  const nav = $('.beads', page);
  const line = nav.getBoundingClientRect().bottom + 40;
  const duas = [...page.querySelectorAll('.dua')];
  const deck = $('.deck', page);
  const atEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const at = deck ? cardOnTop(deck) : atEnd ? duas.length - 1 : Math.max(0, duas.findLastIndex((dua) => dua.getBoundingClientRect().top <= line));
  const beads = [...nav.querySelectorAll('[data-bead]')];
  if (deck) deck.style.height = `${duas[at].offsetHeight}px`; // the cards differ a lot in length
  if (beads[at].hasAttribute('aria-current')) return;
  beads.forEach((bead, i) => {
    bead.classList.toggle('passed', i < at);
    bead.toggleAttribute('aria-current', i === at);
    duas[i].classList.toggle('current', i === at);
  });
  nameBead(beads[at]);
  if (deck) {
    $('[data-step="-1"]', nav).disabled = at === 0;
    $('[data-step="1"]', nav).disabled = at === duas.length - 1;
    // After a long card, the next one starts at its top.
    const above = nav.getBoundingClientRect().bottom - deck.getBoundingClientRect().top;
    if (above > 0) scrollBy(0, -above - 16);
  }
  const string = $('.string', page);
  const middle = (element) => { const box = element.getBoundingClientRect(); return box.left + box.width / 2; };
  string.scrollTo({ left: string.scrollLeft + middle(beads[at]) - middle(string) });
}

addEventListener('scroll', followBeads, { passive: true });
addEventListener('resize', followBeads);
for (const page of [$('#adhkar'), $('#namaz')]) page.addEventListener('click', (event) => {
  const step = event.target.closest('[data-step]');
  if (step) return turnCard($('.deck', page), Number(step.dataset.step));
  const bead = event.target.closest('[data-bead]');
  if (!bead) return;
  const deck = $('.deck', page);
  if (deck) return showCard(deck, bead.dataset.bead - 1);
  const dua = page.querySelectorAll('.dua')[bead.dataset.bead - 1];
  dua.focus({ preventScroll: true });
  dua.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
// Pointing at a bead shows its name before you go there.
for (const type of ['mouseover', 'focusin', 'mouseout', 'focusout']) {
  $('.layout').addEventListener(type, (event) => {
    if (!event.target.closest('[data-bead]')) return;
    const leaving = type === 'mouseout' || type === 'focusout';
    nameBead(leaving ? $('[aria-current]', event.target.closest('.beads')) : event.target.closest('[data-bead]'));
  });
}

addEventListener('keydown', (event) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!by || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  const deck = $('main:not([hidden]) .deck');
  if (!deck || event.target.closest?.('input, select, textarea, dialog')) return;
  event.preventDefault();
  turnCard(deck, by);
});
for (const page of [$('#adhkar'), $('#reflect')]) dragCards(page);

$('#adhkar').addEventListener('scroll', followBeads, { capture: true, passive: true });
const cardSizes = new ResizeObserver(followBeads); // the height changes when the fonts arrive

async function showAdhkar() {
  const page = $('#adhkar');
  const place = Number($('.beads [aria-current]', page)?.dataset.bead ?? 1) - 1; // kept when the language changes
  document.title = 'Adhkar · Fahm';
  let groups;
  try { groups = await get('/api/adhkar'); } catch {
    page.innerHTML = '<p class="empty">This page could not be loaded. Check your connection, then reload.</p>';
    return;
  }
  const { lang } = settings;
  page.innerHTML = `
    <h1>Adhkar</h1>
    <p class="note">Duas and azkar in Arabic and Roman letters, with their meaning in English, Urdu or Hindi. You can learn any of them word by word on the <a href="#/learn">Learn page</a>.</p>
    ${beadsHtml(groups, 'Jump to a dua', `<div class="turn">
      <button data-step="-1" aria-label="Previous dua"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
      <p aria-hidden="true"></p>
      <button data-step="1" aria-label="Next dua"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>`)}
    <section class="deck" aria-label="Duas">${groups.flatMap((g) => g.duas).map((d) => duaHtml(d, lang)).join('')}</section>
    <h2>About the sources</h2>
    <ul class="about-sources">
      <li>Sources with a link were compared with the Quran text, Bukhari or Muslim. The others have not been checked against the hadith collections, so confirm them with a scholar or on sunnah.com before sharing.</li>
      <li>A personal dua has no known hadith source. Do not attribute it to the Prophet ﷺ.</li>
      <li>Do not present a weak narration as an authentic saying of the Prophet ﷺ.</li>
    </ul>`;
  const deck = $('.deck', page);
  showCard(deck, place, false);
  cardSizes.disconnect();
  for (const card of deck.children) cardSizes.observe(card);
  followBeads();
}

/* ---------- Reflect page ---------- */

const reflect = createReflect({
  page: $('#reflect'), get, esc, arabic, arabicNumber, settings, audio,
  save: () => localStorage.setItem('settings', JSON.stringify(settings)),
});

/* ---------- Learn page ---------- */

const tutor = createTutor({ page: $('#learn'), get, esc, arabic, settings,
  save: () => localStorage.setItem('settings', JSON.stringify(settings)),
});

/* ---------- Signs guide ---------- */

async function showSigns() {
  const dialog = $('#signs');
  if (!dialog.innerHTML || dialog.dataset.lang !== settings.lang) {
    dialog.dataset.lang = settings.lang;
    const s = await get('/api/signs');
    const families = { stretch: 'Stretch', nasal: 'Hum', bounce: 'Bounce', silent: 'Silent or merged' };
    dialog.innerHTML = `
      <header><h2>Signs guide</h2><button class="plain" data-close-signs>Close</button></header>
      <section><h3>Where to stop</h3>${rows(s.stops, onCarrier, stopSign)}</section>
      <section><h3>Vowels</h3>${rows(s.vowels, onCarrier, named)}</section>
      <section><h3>Tajweed colours</h3>${Object.entries(families).map(([family, label]) => `
        <p class="key ${family}"><strong>${label}</strong></p>
        ${rows(s.tajweed.filter((t) => t.family === family), () => `<span class="key ${family}">●</span>`, named)}`).join('')}</section>
      <section><h3>Other marks</h3>${rows([...s.marks, ...s.places], (m) => (/\p{M}/u.test(m.char) ? onCarrier(m) : esc(m.char)), named)}</section>
      <section><h3>Letters</h3>${rows(s.letters, (l) => esc(l.char), named)}</section>
      ${canListen ? `<section class="about"><h3 lang="${settings.lang}">${esc(aboutTitle(settings.lang))}</h3>${aboutHtml(settings.lang)}</section>` : ''}`;
  }
  dialog.showModal();
}

/* ---------- Audio ---------- */

// The Urdu translation read aloud, one file for each verse.
const URDU_AUDIO = 'https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/';
const URDU_CREDIT = 'Urdu audio: Shamshad Ali Khan, via <a href="https://everyayah.com">EveryAyah</a>.';
const TRACKS = { ar: ['ar'], ur: ['ur'], both: ['ar', 'ur'] };
const threeDigits = (n) => String(n).padStart(3, '0');
const urduAudio = (surah, verse) => `${URDU_AUDIO}${threeDigits(surah)}${threeDigits(verse)}.mp3`;

function play(number, keepGoing = false, voice = settings.voice) {
  const verse = current.verses[number - 1];
  if (!verse) return stop();
  stop();
  playing = { verse, keepGoing, voice, tracks: TRACKS[voice] ?? TRACKS.ar, track: 0 };
  $('#player').hidden = false;
  $('[data-player=previous]').disabled = number === 1;
  $('[data-player=next]').disabled = number === current.verses.length;
  startTrack(0);
  if (keepGoing) shownVerse(number)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); // after the Hindi has its place
}

/* The verse in Arabic or in Urdu. With both, one follows the other. */
function startTrack(track) {
  const now = playing;
  const { verse, tracks } = now;
  now.track = track;
  audio.src = tracks[track] === 'ur' ? urduAudio(current.id, verse.number) : verse.audio;
  audio.play().catch((error) => {
    if (error.name === 'AbortError' || playing !== now) return;
    stop();
    document.querySelectorAll(`[data-play="${verse.number}"]`).forEach((el) => {
      if ((el.dataset.in ?? now.voice) === now.voice) el.textContent = 'Audio unavailable';
    });
  });
  $('#player b').textContent = `${current.id}:${verse.number} ${tracks[track] === 'ur' ? 'Urdu' : 'Arabic'}`;
  showPlaying();
  cancelAnimationFrame(drawing);
  highlight();
}

/* The buttons and the verse that is read, after any change. */
function showPlaying() {
  document.querySelectorAll('[data-play]').forEach((el) => {
    el.textContent = isPlaying(el) ? el.dataset.stop ?? 'Stop' : el.dataset.label;
  });
  $('[data-play-surah]').textContent = playing?.keepGoing ? 'Stop listening' : 'Listen to surah';
  document.querySelectorAll('.playing').forEach((el) => el.classList.remove('playing'));
  showHindi();
  if (!playing) return;
  $(`#u${playing.verse.number}`)?.classList.add('playing');
  // The Urdu has no times for its words, so its whole verse is marked.
  if (playing.tracks[playing.track] === 'ur') $(`#v${playing.verse.number} .words`)?.classList.add('playing');
}
const isPlaying = (button) => playing?.verse.number === +button.dataset.play && playing.voice === (button.dataset.in ?? settings.voice);

function showVoice() {
  for (const button of $('#voice')?.children ?? []) button.setAttribute('aria-pressed', button.dataset.voice === settings.voice);
}

function chooseVoice(voice) {
  settings.voice = voice;
  applySettings();
  showVoice();
  if (playing) play(playing.verse.number, playing.keepGoing);
}

/* One word, or a name of several words, one after the other. */
function say(button, sounds) {
  stop();
  [audio.src, ...waiting] = sounds;
  audio.play().catch((error) => { if (error.name !== 'AbortError') { waiting = []; button.textContent = 'Audio unavailable'; } });
}

function stop() {
  audio.pause();
  waiting = [];
  if (!playing) return;
  playing = null;
  $('#player').hidden = true;
  showPlaying();
}

/* Another verse, still going on to the end of the surah if that was asked. */
function jump(number) {
  play(number, playing.keepGoing, playing.voice);
  shownVerse(number)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

const player = {
  previous: () => jump(playing.verse.number - 1),
  next: () => jump(playing.verse.number + 1),
  // At the start of a verse, back means the verse before it. At the start of its Urdu, the Arabic.
  back: () => {
    if (audio.currentTime < 1.5 && playing.track > 0) startTrack(playing.track - 1);
    else if (audio.currentTime < 1.5 && playing.verse.number > 1) player.previous();
    else audio.currentTime = Math.max(0, audio.currentTime - BACK);
  },
  pause: () => { if (audio.paused) audio.play().catch(() => stop()); else audio.pause(); },
  stop,
};

function showPaused() {
  const button = $('[data-player=pause]');
  if (button) button.textContent = audio.paused ? 'Continue' : 'Pause';
}
audio.addEventListener('play', showPaused);
audio.addEventListener('pause', showPaused);

let drawing = 0;
function highlight() {
  if (playing?.tracks[playing.track] !== 'ar') return;
  const now = audio.currentTime * 1000;
  const segment = playing.verse.segments.findLast(([, start]) => start <= now);
  for (const el of document.querySelectorAll(`#v${playing.verse.number} .w`)) {
    el.classList.toggle('playing', +el.dataset.position === segment?.[0]);
  }
  drawing = requestAnimationFrame(highlight);
}

audio.addEventListener('ended', () => {
  if (waiting.length) { audio.src = waiting.shift(); audio.play().catch(() => { waiting = []; }); return; }
  if (!playing) return;
  const { verse, keepGoing, voice, tracks, track } = playing;
  if (track + 1 < tracks.length) startTrack(track + 1);
  else if (keepGoing && verse.number < current.verses.length) play(verse.number + 1, true, voice);
  else stop();
});

/* ---------- Events ---------- */

document.addEventListener('click', (event) => {
  const cited = event.target.closest('[data-source]');
  if (cited) {
    event.preventDefault();
    const source = document.getElementById(cited.dataset.source);
    document.querySelectorAll('.card.lit').forEach((el) => el.classList.remove('lit'));
    source.classList.add('lit');
    source.scrollIntoView({ block: 'nearest' });
    return;
  }
  const el = event.target.closest('button');
  if (!el) return;
  const { word, play: verse, say: sounds, explain } = el.dataset;
  if (word) showWord(+word);
  else if (el.dataset.section) showSection(el.dataset.section);
  else if (el.dataset.verse) { showSection('verses'); $(`#v${el.dataset.verse}`).scrollIntoView(); }
  else if (explain) explainWord(+explain);
  else if (el.dataset.voice) chooseVoice(el.dataset.voice);
  else if (verse) isPlaying(el) ? stop() : play(+verse, playing?.keepGoing, el.dataset.in);
  else if (el.dataset.player) { if (playing) player[el.dataset.player](); }
  else if ('playSurah' in el.dataset) playing?.keepGoing ? stop() : play(1, true);
  else if (sounds) { if ($('#nasheed iframe')) $('#nasheed').innerHTML = nasheedButton; say(el, sounds.split(' ')); }
  else if ('nasheed' in el.dataset) { stop(); $('#nasheed').innerHTML = nasheedHtml; }
  else if (el.dataset.ask) askQuestion(el.dataset.ask);
  else if ('more' in el.dataset) { el.previousElementSibling.classList.remove('long'); el.remove(); }
  else if ('hadiths' in el.dataset) moreHadiths(el);
  else if ('close' in el.dataset) closeWord();
  else if (el.dataset.openRecite) openRecite(+el.dataset.openRecite);
  else if ('closeSigns' in el.dataset) $('#signs').close();
});
$('#mode').addEventListener('click', (event) => {
  if (event.target.dataset.value) { settings.mode = event.target.dataset.value; applySettings(); }
});
$('#colours').addEventListener('change', (event) => { settings.colours = event.target.checked; applySettings(); });
$('#lang').addEventListener('change', async (event) => {
  settings.lang = event.target.value;
  applySettings();
  stop();
  if (document.body.classList.contains('learning')) return tutor.changeLanguage();
  if (document.body.classList.contains('prophets')) {
    const box = $('#hadiths');
    document.querySelectorAll('.event[open]').forEach(openEvent);
    if (box?.children.length) { // hadiths have an Urdu text too
      const button = $('[data-hadiths]') ?? box.insertAdjacentElement('afterend', Object.assign(document.createElement('button'), { className: 'primary' }));
      button.dataset.hadiths = '';
      box.innerHTML = '';
      moreHadiths(button);
    }
    return;
  }
  await route();
});
$('#search').addEventListener('input', renderSurahs);
$('#search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('#surah-list a')?.click();
});
$('#open-signs').addEventListener('click', showSigns);
$('#signs').addEventListener('click', (event) => { if (event.target.id === 'signs') event.target.close(); });
$('#word').addEventListener('click', (event) => { if (event.target.id === 'word') closeWord(); }); // outside the card
$('#ask-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (asking) return;
  askQuestion($('#question').value);
  $('#question').value = '';
});
$('#question').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('#ask-form').requestSubmit(); }
});
addEventListener('hashchange', route);

applySettings();
newChat();
try {
  [surahs, { available: canListen }] = await Promise.all([get('/api/surahs'), get('/api/recite')]);
  renderSurahs();
  await route();
  // On a phone the book opens by itself, once: Home stays open when you come back to it.
  if (!$('#home').hidden && matchMedia('(max-width: 760px)').matches) {
    $('.book').getBoundingClientRect(); // draws it closed first, so that it turns
    openBook($('.book'));
  }
} catch {
  $('#reader').innerHTML = '<p class="empty">The app could not start. Check your connection or start the server, then reload this page.</p>';
}
