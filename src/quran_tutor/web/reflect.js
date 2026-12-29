/* The Reflect page: verses, hadiths, duas, words, names and stories to slide through, instead of a feed.

   The cards move on by themselves, slowly enough to read, until someone pauses them.
   All texts are exact. Which ones are shown is chosen in reflect.toml. */

import { cardOnTop, showCard, turnCard } from './deck.js';
import { NAMES, soundsOf } from './names.js';

const ROUND = ['verse', 'hadith', 'word', 'verse', 'story', 'hadith', 'dua', 'name'];
const LONGEST_DUA = 250; // letters; the long ones are for the Adhkar page
const KINDS = { verse: 'Ayah', hadith: 'Hadith', word: 'A word of the Quran', story: 'Story', dua: 'Dua', name: 'A name of Allah' };
const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

function shuffled(list) {
  const items = [...list];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function createReflect({ page, get, esc, arabic, arabicNumber, settings, save, audio }) {
  let all; // { verse: [...], hadith: [...], ... }
  const left = {}; // what has not been shown yet, so that nothing comes back early
  const items = [];
  let at = -1;
  let timer = null;
  let held = false; // a finger or the mouse is on the card

  const playing = () => settings.reflectMoves ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const deck = () => page.querySelector('.deck');

  async function choices() {
    const [chosen, groups] = await Promise.all([get('/api/reflect'), get('/api/adhkar')]);
    const places = (n) => Array.from({ length: n }, (_, i) => i);
    return {
      verse: chosen.verses, story: chosen.stories, hadith: places(chosen.hadiths),
      word: chosen.words.map((word, place) => ({ ...word, place })),
      dua: groups.flatMap((g) => g.duas).filter((d) => !d.kind && d.arabic.length <= LONGEST_DUA),
      name: NAMES,
    };
  }

  function add() {
    let kinds = shuffled(ROUND);
    while (kinds[0] === items.at(-1)?.kind || kinds.some((k, i) => k === kinds[i + 1])) kinds = shuffled(ROUND);
    for (const kind of kinds) {
      if (!left[kind]?.length) left[kind] = shuffled(all[kind]);
      items.push({ kind, item: left[kind].pop() });
      deck().insertAdjacentHTML('beforeend', `<article class="moment ${kind}" aria-label="${KINDS[kind]}"><div></div></article>`);
    }
  }

  const link = (address, text) => `<a href="${address}"${address.startsWith('#') ? '' : ' target="_blank" rel="noopener"'}>${text}</a>`;
  const listen = (sounds) => `<button class="plain" data-say="${esc(sounds)}">Listen</button>`;
  const source = (...parts) => `<p class="source">${parts.filter(Boolean).join(' ')}</p>`;

  async function versesHtml({ surah, first, last, label }, more) {
    const verses = await get(`/api/passages/${surah}/${first}/${last}?lang=${settings.lang}`);
    return `<p class="ar verse-text" lang="ar">${verses.map((v) => `${v.words.map(arabic).join(' ')} <span class="end">﴿${arabicNumber(v.number)}﴾</span>`).join(' ')}</p>
      <p class="meaning" lang="${settings.lang}">${verses.map((v) => esc(v.text)).join(' ')}</p>
      ${source(`<b>${esc(label)}</b>`, link(`#/${surah}/${first}`, 'Open in reader'), more)}
      <p class="credit">Translation: ${esc(verses[0].credit)}</p>`;
  }

  const html = {
    verse: (verse) => versesHtml(verse),
    story: async (story) => `<h2>${esc(story.title)}</h2>${await versesHtml(story, link(`#/prophets/${story.prophet}`, 'The whole story'))}`,
    hadith: async (place) => {
      const h = await get(`/api/reflect/hadith/${place}?lang=${settings.lang}`);
      return `<p class="meaning" lang="${h.text_language}">${esc(h.text)}</p>
        ${source(`<b>${esc(h.label)}</b>`, h.url && link(esc(h.url), 'sunnah.com'))}
        <details><summary>Arabic text</summary><p class="ar hadith-text" lang="ar">${esc(h.arabic)}</p></details>`;
    },
    word: async (word) => {
      const w = await get(`/api/reflect/word/${word.place}?lang=${settings.lang}`);
      return `<p class="ar big" lang="ar">${arabic(w.parts)}</p><p class="roman">${esc(w.say)}</p>
        <p class="meaning" lang="${settings.lang}">${esc(w.meaning)}</p>
        ${w.root ? `<p>Root <span class="ar root" lang="ar">${esc(w.root)}</span></p>` : ''}
        ${source(w.audio && listen(w.audio), link(`#/${word.surah}/${word.first}`, `See it in ${esc(word.label)}`))}`;
    },
    dua: (dua) => `<h2>${esc(dua.title)}</h2><p class="ar verse-text" lang="ar">${esc(dua.arabic)}</p>
      <p class="roman">${esc(dua.roman)}</p><p class="meaning" lang="${settings.lang}">${esc(dua[settings.lang])}</p>
      ${dua.times ? `<p class="times">${esc(dua.times)}</p>` : ''}${source(`<b>${esc(dua.source)}</b>`, link('#/adhkar', 'All adhkar'))}`,
    name: ([text, roman, en, ur, hi, place]) => `<p class="ar big" lang="ar">${esc(text)}</p><h2>${esc(roman)}</h2>
      <p class="meaning" lang="${settings.lang}">${esc({ en, ur, hi }[settings.lang])}</p>
      ${source(place && listen(soundsOf(place).join(' ')), link('#/names', 'All 99 names'))}`,
  };

  async function fill(index) {
    const card = deck().children[index];
    const { lang } = settings;
    if (!card || card.dataset.lang === lang) return;
    card.dataset.lang = lang;
    const { kind, item } = items[index];
    const body = card.firstElementChild;
    if (!body.innerHTML) body.innerHTML = '<p class="note">Loading…</p>';
    let text;
    try { text = await html[kind](item); } catch {
      text = '<p class="note">This card could not be loaded. Slide on, or come back to it to try again.</p>';
      if (card.dataset.lang === lang) card.dataset.lang = 'failed';
    }
    if (![lang, 'failed'].includes(card.dataset.lang)) return; // the language changed meanwhile
    body.innerHTML = `<p class="kind">${KINDS[kind]}</p>${text}`;
  }

  /* ---------- Moving on ---------- */

  const mayMove = () => playing() && !held && !document.hidden && audio.paused;
  function keepTime() {
    if (mayMove()) timer?.play(); else timer?.pause();
  }

  function startTimer() {
    timer?.cancel();
    const card = deck().children[at];
    const read = card.querySelector('.meaning')?.textContent.length ?? 0;
    const seconds = Math.min(60, 10 + read / 13);
    timer = page.querySelector('.time i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: seconds * 1000, fill: 'forwards' });
    timer.onfinish = () => {
      // Not while something is open over the page, or someone is reading the Arabic of a hadith or copying a text.
      const busy = document.querySelector('dialog[open], .tools:popover-open, #more-pages:popover-open') || card.querySelector('details[open]') || String(getSelection());
      if (busy) startTimer(); else turnCard(deck(), 1);
    };
    keepTime();
  }

  async function arrive(index) {
    at = index;
    if (at > items.length - 4) add();
    [...deck().children].forEach((card, i) => card.classList.toggle('current', i === at));
    page.querySelector('[data-step="-1"]').disabled = at === 0;
    timer?.cancel();
    for (const near of [at + 1, at + 2, at - 1]) fill(near);
    await fill(at);
    if (at === index && !page.hidden) startTimer();
  }

  function showButton() {
    const button = page.querySelector('[data-moves]');
    button.innerHTML = playing() ? icon('M8 5v14M16 5v14') : icon('M8 5l11 7-11 7z');
    button.setAttribute('aria-label', playing() ? 'Pause the cards' : 'Let the cards move on');
  }

  page.addEventListener('scroll', (event) => {
    if (page.hidden || event.target !== deck()) return;
    const index = cardOnTop(deck());
    if (index !== at) arrive(index);
  }, { capture: true, passive: true });
  page.addEventListener('click', (event) => {
    const step = event.target.closest('[data-step]');
    if (step) turnCard(deck(), Number(step.dataset.step));
    if (event.target.closest('[data-moves]')) {
      settings.reflectMoves = !playing();
      save();
      showButton();
      keepTime();
    }
  });
  page.addEventListener('pointerdown', (event) => { held = Boolean(event.target.closest('.deck')); keepTime(); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { held = false; if (!page.hidden) keepTime(); });
  document.addEventListener('visibilitychange', () => { if (!page.hidden) keepTime(); });
  for (const type of ['play', 'pause', 'ended']) audio.addEventListener(type, () => { if (!page.hidden) keepTime(); });

  return {
    async open() {
      if (!all) {
        try { all = await choices(); } catch {
          page.innerHTML = '<p class="empty">This page could not be loaded. Check your connection, then reload.</p>';
          return;
        }
      }
      if (page.hidden) return; // moved on while loading
      if (!deck()) {
        page.innerHTML = `<h1 class="unseen">Reflect</h1><div class="time" aria-hidden="true"><i></i></div>
          <section class="deck" aria-label="Cards"></section>
          <div class="turn"><button data-step="-1" aria-label="Previous card">${icon('M15 5l-7 7 7 7')}</button>
            <button data-moves></button>
            <button data-step="1" aria-label="Next card">${icon('M9 5l7 7-7 7')}</button></div>`;
        at = 0;
        add();
      }
      showButton();
      showCard(deck(), at, false);
      arrive(at);
    },
    close() { timer?.cancel(); },
  };
}
