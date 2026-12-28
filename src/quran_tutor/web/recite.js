/* Recite a verse or a word, and see which sounds were different.
   The recording goes only to the server on this computer and is not kept. */

const RATE = 16000;
const MAX_SECONDS = 60;
const SHOWN = 3; // corrections at a time, like a teacher would

const TEXT = {
  en: {
    ready: 'Recite this verse', readyWord: 'Recite this word', stop: 'Stop', listening: 'Listening… press Stop when you finish', checking: 'Checking your sounds…',
    good: 'Every sound I check was right', goodWord: 'This word was right', some: (n) => (n === 1 ? 'One thing to look at' : `${n} things to look at`), more: 'Recite again to see the rest.',
    missing: 'I did not hear this word', sure: 'You said', maybe: 'This may have sounded like', should: 'it should be', correct: 'Hear it', mine: 'Hear yourself',
    word: 'Practise this word', verse: 'Back to the whole verse', unclear: 'I could not match this with the verse. Recite it once, from start to end, close to the microphone.',
    quiet: 'I could not hear you. Check your microphone and speak a little louder.', denied: 'Allow the microphone in your browser to recite.', failed: 'This could not be checked. Try again.', busy: 'This verse cannot be checked.',
    agree: 'I understand', about: 'About this helper', limits: 'It checks letters, short vowels and skipped words. It does not check yet how long you hold a sound, or nasal sounds. Your recording stays on this computer and is not saved.',
    notice: 'This Quranic Teacher is an artificial-intelligence model that may make mistakes. It is intended for assistance only and must not be relied upon. It is not a replacement for a proficient, authorized teacher, because the Quran is only received through oral transmission (mushafahah).',
  },
  ur: {
    ready: 'یہ آیت پڑھیں', readyWord: 'یہ لفظ پڑھیں', stop: 'روکیں', listening: 'سن رہا ہوں… پڑھ کر روکیں دبائیں', checking: 'آپ کی آوازیں جانچی جا رہی ہیں…',
    good: 'جو آوازیں جانچی گئیں وہ سب درست تھیں', goodWord: 'یہ لفظ درست تھا', some: (n) => `${n} جگہ توجہ دیں`, more: 'باقی دیکھنے کے لیے دوبارہ پڑھیں۔',
    missing: 'یہ لفظ سنائی نہیں دیا', sure: 'آپ نے پڑھا', maybe: 'شاید یہ آواز سنائی دی', should: 'صحیح آواز', correct: 'صحیح سنیں', mine: 'اپنی آواز سنیں',
    word: 'اس لفظ کی مشق کریں', verse: 'پوری آیت پر واپس', unclear: 'یہ اس آیت سے نہیں ملا۔ مائیک کے قریب، شروع سے آخر تک ایک بار پڑھیں۔',
    quiet: 'آواز سنائی نہیں دی۔ مائیک دیکھیں اور ذرا اونچا پڑھیں۔', denied: 'پڑھنے کے لیے براؤزر میں مائیک کی اجازت دیں۔', failed: 'جانچ نہیں ہو سکی۔ دوبارہ کوشش کریں۔', busy: 'اس آیت کی جانچ نہیں ہو سکتی۔',
    agree: 'میں سمجھ گیا/گئی', about: 'اس مددگار کے بارے میں', limits: 'یہ حروف، زبر زیر پیش اور چھوٹے ہوئے الفاظ جانچتا ہے۔ مد کی لمبائی اور غنہ ابھی نہیں جانچتا۔ آپ کی آواز اسی کمپیوٹر پر رہتی ہے اور محفوظ نہیں کی جاتی۔',
    notice: 'یہ قرآنی معلّم ایک مصنوعی ذہانت (AI) کا ماڈل ہے جو غلطیاں کر سکتا ہے۔ یہ صرف مدد کے لیے ہے اور اس پر بھروسا نہیں کیا جانا چاہیے۔ یہ کسی ماہر اور مجاز معلّم کا متبادل نہیں ہے، کیونکہ قرآن صرف مشافہہ (زبانی روایت) سے حاصل کیا جاتا ہے۔',
  },
  hi: {
    ready: 'यह आयत पढ़ें', readyWord: 'यह शब्द पढ़ें', stop: 'रोकें', listening: 'सुन रहा हूँ… पढ़कर रोकें दबाएँ', checking: 'आपकी आवाज़ें जाँची जा रही हैं…',
    good: 'जाँची गई सभी आवाज़ें सही थीं', goodWord: 'यह शब्द सही था', some: (n) => `${n} जगह ध्यान दें`, more: 'बाक़ी देखने के लिए फिर पढ़ें।',
    missing: 'यह शब्द सुनाई नहीं दिया', sure: 'आपने पढ़ा', maybe: 'शायद यह आवाज़ सुनाई दी', should: 'सही आवाज़', correct: 'सही सुनें', mine: 'अपनी आवाज़ सुनें',
    word: 'इस शब्द का अभ्यास करें', verse: 'पूरी आयत पर वापस', unclear: 'यह इस आयत से नहीं मिला। माइक के पास, शुरू से आख़िर तक एक बार पढ़ें।',
    quiet: 'आवाज़ सुनाई नहीं दी। माइक देखें और थोड़ा ऊँचा पढ़ें।', denied: 'पढ़ने के लिए ब्राउज़र में माइक की इजाज़त दें।', failed: 'जाँच नहीं हो सकी। फिर कोशिश करें।', busy: 'इस आयत की जाँच नहीं हो सकती।',
    agree: 'मैं समझ गया/गई', about: 'इस मददगार के बारे में', limits: 'यह अक्षर, ज़बर ज़ेर पेश और छूटे हुए शब्द जाँचता है। मद की लंबाई और ग़ुन्ना अभी नहीं जाँचता। आपकी आवाज़ इसी कंप्यूटर पर रहती है और सहेजी नहीं जाती।',
    notice: 'यह क़ुरआन शिक्षक एक कृत्रिम बुद्धिमत्ता (AI) मॉडल है जो ग़लतियाँ कर सकता है। यह केवल सहायता के लिए है और इस पर भरोसा नहीं किया जाना चाहिए। यह किसी कुशल और अधिकृत शिक्षक का विकल्प नहीं है, क्योंकि क़ुरआन केवल मौखिक परंपरा (मुशाफ़हा) से प्राप्त होता है।',
  },
};
const NOTICE_AR = 'هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.';

/* letter: [name, how to make it] */
const SOUNDS = {
  en: {
    'س': ['Seen', 'A light, thin s. Keep the back of the tongue low.'], 'ص': ['Ṣad', 'A heavy s. Raise the back of the tongue and fill the mouth.'],
    'ث': ['Tha', 'Put the tip of the tongue between the teeth and blow softly, as in “think”.'], 'ز': ['Zay', 'Like s, but let the voice buzz.'],
    'ت': ['Ta', 'A light t, tongue tip behind the top teeth, with a little breath.'], 'ط': ['Ṭa', 'A heavy t. Raise the back of the tongue, with no breath.'],
    'د': ['Dal', 'A light d. Use your voice, or it turns into t.'], 'ض': ['Ḍad', 'Press the side of the tongue against the upper molars. Heavy.'],
    'ذ': ['Dhal', 'Tongue tip between the teeth with voice, as in “this”. Light.'], 'ظ': ['Ẓa', 'Tongue tip between the teeth with voice, and the back of the tongue raised. Heavy.'],
    'ه': ['Ha', 'A soft breath from the deepest part of the throat, as in “hat”.'], 'ح': ['Ḥa', 'Tighten the middle of the throat and breathe out strongly, with no voice.'],
    'خ': ['Kha', 'A scraping sound from the top of the throat, with no voice.'], 'غ': ['Ghayn', 'The same place as خ, but with voice, like a gargle.'],
    'ء': ['Hamza', 'A clean stop in the deepest part of the throat.'], 'ع': ['ʿAyn', 'Squeeze the middle of the throat and keep the voice going.'],
    'ق': ['Qaf', 'Touch the soft palate with the very back of the tongue. Heavy.'], 'ك': ['Kaf', 'A little further forward than ق, light, with some breath.'],
    'ش': ['Sheen', 'Spread the air over the middle of the tongue, as in “ship”.'], 'ج': ['Jeem', 'Press the middle of the tongue to the palate, with voice.'],
    'َ': ['Fatha', 'Open the mouth: a short “a”.'], 'ِ': ['Kasra', 'Lower the jaw and spread the lips: a short “i”.'], 'ُ': ['Damma', 'Round the lips: a short “u”.'],
  },
  ur: {
    'س': ['سین', 'باریک آواز، زبان کی جڑ نیچے رکھیں۔'], 'ص': ['صاد', 'موٹی آواز، زبان کی جڑ اوپر اٹھائیں اور منہ بھر کر پڑھیں۔'],
    'ث': ['ثا', 'زبان کی نوک دانتوں کے بیچ رکھ کر نرمی سے ہوا نکالیں۔'], 'ز': ['زا', 'سین کی جگہ سے، مگر آواز کی بھنبھناہٹ کے ساتھ۔'],
    'ت': ['تا', 'باریک، زبان کی نوک اوپر کے دانتوں کی جڑ پر، ہلکی سانس کے ساتھ۔'], 'ط': ['طا', 'موٹی آواز، زبان کی جڑ اٹھائیں، سانس نہ نکلے۔'],
    'د': ['دال', 'باریک، آواز کے ساتھ پڑھیں ورنہ تا بن جاتی ہے۔'], 'ض': ['ضاد', 'زبان کا کنارہ اوپر کی داڑھوں سے لگائیں، موٹی آواز۔'],
    'ذ': ['ذال', 'زبان کی نوک دانتوں کے بیچ، آواز کے ساتھ، باریک۔'], 'ظ': ['ظا', 'زبان کی نوک دانتوں کے بیچ اور زبان کی جڑ اوپر، موٹی آواز۔'],
    'ه': ['ہا', 'حلق کے سب سے نچلے حصے سے نرم سانس۔'], 'ح': ['حا', 'حلق کے درمیان کو سکیڑ کر زور سے سانس نکالیں، بغیر آواز کے۔'],
    'خ': ['خا', 'حلق کے اوپری حصے سے رگڑ والی موٹی آواز۔'], 'غ': ['غین', 'خا ہی کی جگہ سے، مگر آواز کے ساتھ، جیسے غرارہ۔'],
    'ء': ['ہمزہ', 'حلق کے سب سے نچلے حصے سے صاف جھٹکا۔'], 'ع': ['عین', 'حلق کے درمیان کو سکیڑیں اور آواز جاری رکھیں۔'],
    'ق': ['قاف', 'زبان کی بالکل جڑ نرم تالو سے لگائیں، موٹی آواز۔'], 'ك': ['کاف', 'قاف سے ذرا آگے، باریک، ہلکی سانس کے ساتھ۔'],
    'ش': ['شین', 'ہوا کو زبان کے درمیان پر پھیلائیں۔'], 'ج': ['جیم', 'زبان کا درمیان تالو سے لگائیں، آواز کے ساتھ۔'],
    'َ': ['زبر', 'منہ کھولیں، چھوٹی آواز۔'], 'ِ': ['زیر', 'جبڑا نیچے کریں اور ہونٹ پھیلائیں، چھوٹی آواز۔'], 'ُ': ['پیش', 'ہونٹ گول کریں، چھوٹی آواز۔'],
  },
  hi: {
    'س': ['सीन', 'बारीक आवाज़, ज़बान की जड़ नीचे रखें।'], 'ص': ['साद', 'मोटी आवाज़, ज़बान की जड़ ऊपर उठाएँ और मुँह भरकर पढ़ें।'],
    'ث': ['सा', 'ज़बान की नोक दाँतों के बीच रखकर नरमी से हवा निकालें।'], 'ز': ['ज़ा', 'सीन की जगह से, मगर आवाज़ की भनभनाहट के साथ।'],
    'ت': ['ता', 'बारीक, ज़बान की नोक ऊपर के दाँतों की जड़ पर, हल्की साँस के साथ।'], 'ط': ['तो (ط)', 'मोटी आवाज़, ज़बान की जड़ उठाएँ, साँस न निकले।'],
    'د': ['दाल', 'बारीक, आवाज़ के साथ पढ़ें वरना ता बन जाती है।'], 'ض': ['ज़ाद', 'ज़बान का किनारा ऊपर की दाढ़ों से लगाएँ, मोटी आवाज़।'],
    'ذ': ['ज़ाल', 'ज़बान की नोक दाँतों के बीच, आवाज़ के साथ, बारीक।'], 'ظ': ['ज़ो (ظ)', 'ज़बान की नोक दाँतों के बीच और ज़बान की जड़ ऊपर, मोटी आवाज़।'],
    'ه': ['हा (ه)', 'हलक़ के सबसे निचले हिस्से से नरम साँस।'], 'ح': ['हा (ح)', 'हलक़ के बीच को सिकोड़कर ज़ोर से साँस निकालें, बिना आवाज़ के।'],
    'خ': ['ख़ा', 'हलक़ के ऊपरी हिस्से से रगड़ वाली मोटी आवाज़।'], 'غ': ['ग़ैन', 'ख़ा की ही जगह से, मगर आवाज़ के साथ, जैसे ग़रारा।'],
    'ء': ['हम्ज़ा', 'हलक़ के सबसे निचले हिस्से से साफ़ झटका।'], 'ع': ['ऐन', 'हलक़ के बीच को सिकोड़ें और आवाज़ जारी रखें।'],
    'ق': ['क़ाफ़', 'ज़बान की बिल्कुल जड़ नरम तालू से लगाएँ, मोटी आवाज़।'], 'ك': ['काफ़', 'क़ाफ़ से थोड़ा आगे, बारीक, हल्की साँस के साथ।'],
    'ش': ['शीन', 'हवा को ज़बान के बीच पर फैलाएँ।'], 'ج': ['जीम', 'ज़बान का बीच तालू से लगाएँ, आवाज़ के साथ।'],
    'َ': ['ज़बर', 'मुँह खोलें, छोटी आवाज़।'], 'ِ': ['ज़ेर', 'जबड़ा नीचे करें और होंठ फैलाएँ, छोटी आवाज़।'], 'ُ': ['पेश', 'होंठ गोल करें, छोटी आवाज़।'],
  },
};

export const letterName = (lang, letter) => SOUNDS[lang][letter]?.[0] ?? letter;
export const letterTip = (lang, letter) => SOUNDS[lang][letter]?.[1] ?? '';
export const onCarrier = (letter) => (/\p{M}/u.test(letter) ? `ـ${letter}` : letter);

/* Shown before first use, and always in the Signs guide. */
export const aboutHtml = (lang) => `<p lang="${lang}">${TEXT[lang].notice}</p>
  <p lang="ar" dir="rtl" class="notice-ar">${NOTICE_AR}</p><p lang="${lang}">${TEXT[lang].limits}</p>
  <p class="note" lang="en">Speech model: <a href="https://huggingface.co/obadx/muaalem-model-v3_2">Quran Muaalem</a>, under the Quran Muaalem License 1.1.</p>`;
export const aboutTitle = (lang) => TEXT[lang].about;

let open = null; // only one recording at a time
const sound = new Audio();

export function stopReciting() {
  open?.cancel();
  sound.pause();
}

/* 16 kHz, one channel, 16 bits: what the model needs. */
async function toSamples(blob) {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally { context.close(); }
}

/* words: [{ position, parts, audio? }]. findAudio(position) is used when a word has no audio. */
export function mountReciter(box, { surah, verse, words, lang, esc, arabic, findAudio }) {
  const t = TEXT[lang];
  let only = null; // the position of the word being practised
  let recorder = null;
  let mine = null; // the learner's own recording
  let ended = false;
  box.className = 'recite';
  box.lang = lang;

  const button = () => `<button class="primary" data-recite="start">${esc(only ? t.readyWord : t.ready)}</button>`;
  const wordOf = (position) => words.find((w) => w.position === position);
  const ar = (w) => `<span class="ar mid" lang="ar">${arabic(w.parts)}</span>`;

  function idle(message = '') {
    box.innerHTML = `${only ? `<p>${ar(wordOf(only))} <button class="plain" data-recite="correct" data-at="${only}">${esc(t.correct)}</button></p>` : ''}
      ${message ? `<p role="status">${esc(message)}</p>` : ''}${button()}
      ${only ? `<button class="plain" data-recite="verse">${esc(t.verse)}</button>` : ''}`;
  }

  function notice() {
    box.innerHTML = `<div class="about">${aboutHtml(lang)}</div><button class="primary" data-recite="agree">${esc(t.agree)}</button>`;
  }

  async function start() {
    stopReciting();
    let stream;
    try {
      // Cleaning up the sound would also remove the thin sounds we want to hear.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
    } catch { return idle(t.denied); }
    if (ended) return stream.getTracks().forEach((track) => track.stop());
    fetch('/api/recite/warm', { method: 'POST' }).catch(() => {}); // load the model while they speak
    const chunks = [];
    let cancelled = false;
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const timer = setTimeout(() => recorder.stop(), (MAX_SECONDS - 1) * 1000);
    recorder.onstop = () => {
      clearTimeout(timer);
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks, { type: recorder.mimeType });
      recorder = null;
      open = null;
      if (!cancelled) check(blob);
      else if (!ended) idle();
    };
    recorder.start();
    open = { cancel: () => { cancelled = true; if (recorder?.state === 'recording') recorder.stop(); } };
    box.innerHTML = `<p class="live" role="status"><span class="dot"></span>${esc(t.listening)}</p><button class="primary" data-recite="stop">${esc(t.stop)}</button>`;
    box.querySelector('button').focus();
  }

  async function check(blob) {
    if (mine) URL.revokeObjectURL(mine);
    mine = URL.createObjectURL(blob);
    box.innerHTML = `<p role="status">${esc(t.checking)}</p>`;
    try {
      const samples = await toSamples(blob);
      const loudest = samples.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
      if (samples.length < RATE * 0.3 || loudest < 0.01) return idle(t.quiet);
      const gain = 0.7 / Math.max(loudest, 0.05);
      const body = Int16Array.from(samples, (x) => Math.max(-1, Math.min(1, x * gain)) * 32767);
      const response = await fetch(`/api/recite/${surah}/${verse}${only ? `?word=${only}` : ''}`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body,
      });
      if (ended) return;
      if (response.status === 404) return idle(t.busy);
      if (!response.ok) throw new Error(response.status);
      show(await response.json());
    } catch { if (!ended) idle(t.failed); }
  }

  function show({ problems }) {
    if (!problems) {
      idle(t.unclear);
      box.querySelector('[role=status]').insertAdjacentHTML('beforeend', ` <button class="plain" data-recite="mine">${esc(t.mine)}</button>`);
      return;
    }
    const first = [...problems].sort((a, b) => (b.missing ? 2 : +b.sure) - (a.missing ? 2 : +a.sure)).slice(0, SHOWN).sort((a, b) => a.word - b.word);
    const letter = (c) => `<b><span class="ar mid" lang="ar">${esc(onCarrier(c))}</span> ${esc(letterName(lang, c))}</b>`;
    box.innerHTML = `<p role="status" class="${problems.length ? '' : 'well'}"><strong>${esc(!problems.length ? (only ? t.goodWord : t.good) : t.some(problems.length))}</strong>
        <button class="plain" data-recite="mine">${esc(t.mine)}</button></p>
      <ul class="fixes">${first.map((p) => `<li>${ar(wordOf(p.word))}<div>
        ${p.missing ? `<p>${esc(t.missing)}</p>` : `<p>${esc(p.sure ? t.sure : t.maybe)} ${letter(p.heard)}, ${esc(t.should)} ${letter(p.expected)}</p><p class="tip">${esc(letterTip(lang, p.expected))}</p>`}
        <button class="plain" data-recite="correct" data-at="${p.word}">${esc(t.correct)}</button>
        ${only ? '' : `<button class="plain" data-recite="word" data-at="${p.word}">${esc(t.word)}</button>`}</div></li>`).join('')}</ul>
      ${problems.length > first.length ? `<p class="tip">${esc(t.more)}</p>` : ''}
      ${button()} ${only ? `<button class="plain" data-recite="verse">${esc(t.verse)}</button>` : ''}`;
  }

  async function play(url) {
    if (!url) return;
    sound.src = url;
    await sound.play().catch(() => {});
  }

  const actions = {
    agree: () => { localStorage.setItem('recite-notice', '1'); idle(); },
    start,
    stop: () => recorder?.state === 'recording' && recorder.stop(),
    mine: () => play(mine),
    correct: async (at) => play(wordOf(at).audio ?? await findAudio?.(at).catch(() => null)),
    word: (at) => { only = at; idle(); },
    verse: () => { only = null; idle(); },
  };
  box.onclick = (event) => {
    const el = event.target.closest('[data-recite]');
    if (!el) return;
    event.stopPropagation();
    actions[el.dataset.recite](+el.dataset.at);
  };
  if (localStorage.getItem('recite-notice')) idle(); else notice();
  return () => { ended = true; stopReciting(); if (mine) URL.revokeObjectURL(mine); box.innerHTML = ''; };
}
