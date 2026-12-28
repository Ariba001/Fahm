/* The rules of symbols.py and colour_word() in ingest.py, for the browser. The tables come from Python. */

const isMark = (ch) => /\p{Mn}/u.test(ch);
const SMALL_MEEMS = '\u06e2\u06ed';
const TANWEEN = '\u064b\u064c\u064d';
const OPEN = { '\u064b': '\u08f0', '\u064c': '\u08f1', '\u064d': '\u08f2' };
const SINGLE = { '\u064b': '\u064e', '\u064c': '\u064f', '\u064d': '\u0650' };
const IGNORED = ' \u0640\u200f\u200c';

function isIqlab(before, meem) {
  if (before === '\u064b' || before === '\u064c') return meem === '\u06e2';
  if (before === '\u064d') return meem === '\u06ed';
  return true;
}

export function printed(text) {
  let result = '';
  for (const ch of text) {
    const before = result.slice(-1);
    if (SMALL_MEEMS.includes(ch) && before && TANWEEN.includes(before)) {
      const joined = isIqlab(before, ch);
      result = result.slice(0, -1) + (joined ? SINGLE : OPEN)[before];
      if (!joined) continue;
    }
    result += ch === '\u0652' ? '\u06e1' : ch;
  }
  return result;
}

export function skeleton(text) {
  const plain = text.normalize('NFD').replaceAll('\u066e', 'ى').replaceAll('ي', 'ى');
  return [...plain].filter((c) => c >= '\u0621' && c <= '\u064a' && c !== '\u0640').join('');
}

export function createSymbols({ letters: LETTERS, vowels: VOWELS, marks: MARKS, stops: STOPS, places: PLACES, tajweed: TAJWEED, iqlab, saktah, seen }) {
  const mark = (ch, [name, how]) => ({ char: printed(ch), name, how });
  const stop = (ch) => {
    const [name, action, label, how] = STOPS[ch];
    return { char: ch, name, action, label, how };
  };

  function bareLetter(item, before, after) {
    if (item.marks.length || !before) return null;
    const { letter } = item;
    const had = before.marks.map((m) => m.char);
    if ('اى'.includes(letter) && had.some((c) => TANWEEN.includes(c))) return 'Silent when continuing; a long “a” if you stop';
    if ('يى'.includes(letter) && had.includes('\u0650')) return 'Long “i”: stretches the kasra before it';
    if (letter === 'و' && had.includes('\u064f')) return 'Long “u”: stretches the damma before it';
    if ('اى'.includes(letter)) return 'Long “a”: stretches the fatha before it';
    if (after?.marks.some((m) => m.char === '\u0651')) return 'Not read; it merges into the next letter';
    return letter === 'ن' ? 'Hidden or merged into the next letter' : null;
  }

  function sayLetter(item) {
    const chars = item.marks.map((m) => m.char);
    if (chars.includes('\u06df') || !chars.length) return '';
    let sound = LETTERS[item.letter][1];
    if (chars.includes('\u0651')) sound += sound;
    const vowelled = item.marks.find((m) => m.vowel);
    let vowel = vowelled ? VOWELS[vowelled.vowel][1] : '';
    if (vowel === 'a' && chars.includes('\u0670')) vowel = 'ā';
    return sound + vowel;
  }

  function readWord(text) {
    const letters = [];
    const stops = [];
    const places = [];
    let previous = '';
    let carrier = false;
    for (const ch of text) {
      if (IGNORED.includes(ch)) {
        carrier = ch === '\u0640' || (carrier && ch !== ' ');
        continue;
      }
      const last = letters.at(-1);
      if (STOPS[ch]) stops.push(stop(ch));
      else if (PLACES[ch]) places.push(mark(ch, PLACES[ch]));
      else if (LETTERS[ch]) letters.push({ letter: ch, marks: [], raw: ch });
      else if (ch === '\u0654' && carrier) letters.push({ letter: 'ء', marks: [], raw: 'ء' });
      else if (VOWELS[ch]) last.marks.push({ ...mark(ch, [VOWELS[ch][0], VOWELS[ch][2]]), vowel: ch });
      else if (SMALL_MEEMS.includes(ch)) {
        if (isIqlab(previous, ch)) last.marks.push(mark(ch, iqlab));
        else {
          const vowel = last.marks.at(-1);
          vowel.name = `Open ${vowel.name.toLowerCase()}`;
          vowel.how += '; its n hides in or merges with the next letter';
        }
      } else if (ch === '\u06dc') last.marks.push(mark(ch, last.letter === 'ص' ? seen : saktah));
      else if (MARKS[ch]) last.marks.push(mark(ch, MARKS[ch]));
      else throw new Error(`Unknown symbol ${ch.codePointAt(0).toString(16)}`);
      const now = letters.at(-1);
      if (now && ((isMark(ch) && !STOPS[ch]) || ch === '\u06e5' || ch === '\u06e6') && (now.raw !== 'ء' || ch !== '\u0654')) now.raw += ch;
      previous = ch;
      carrier = false;
    }
    letters.forEach((item, i) => {
      const [name, , how] = LETTERS[item.letter];
      item.name = name;
      item.how = bareLetter(item, letters[i - 1], letters[i + 1]) || how;
      item.say = sayLetter(item);
      item.display = printed(item.raw);
    });
    for (const item of letters) delete item.raw;
    return { letters, stops, places };
  }

  /* '<rule class=x>…</rule>' to [[text, rule]]. For nested tags the outermost real rule wins. */
  function parseMarkup(markup) {
    const stack = [];
    const parts = [];
    for (const [, close, name, data] of markup.matchAll(/<(\/)?\w+(?:\s+class="?([\w-]+)"?)?[^>]*>|([^<]+)/g)) {
      if (data !== undefined) parts.push([data.replaceAll('\u200c', ''), stack.find((r) => TAJWEED[r]) ?? null]);
      else if (close) stack.pop();
      else stack.push(name);
    }
    return parts;
  }

  function soundUnits(parts) {
    const units = [];
    let seat = '';
    for (const [text, rule] of parts) {
      for (const ch of text) {
        const last = units.at(-1);
        const bare = skeleton(ch);
        if (ch === '\u0640') seat += ch;
        else if (ch === '\u0670') {
          if (!seat && last?.[2] === 'ى') {
            last[0] += ch;
            last[1] ||= rule;
            last[2] = ch;
          } else units.push([seat + ch, rule, ch]);
          seat = '';
        } else if (bare || '\u06e5\u06e6\u0671'.includes(ch)) {
          units.push([seat + ch, rule, bare || ch]);
          seat = '';
        } else if (last) {
          last[0] += seat + ch;
          seat = '';
        } else seat += ch;
      }
    }
    return units;
  }

  /* Tanzil's spelling with the colours of the marked-up source. */
  function colourWord(text, markup) {
    const plain = printed(text).replace(/ (?=[\u06d6-\u06dc])/g, '');
    const units = soundUnits([[plain, null]]);
    const rules = soundUnits(parseMarkup(markup));
    if (units.length !== rules.length || units.some((u, i) => u[2] !== rules[i][2])) return [[plain, null]];
    const parts = [];
    units.forEach(([chars], i) => {
      const rule = rules[i][1];
      const last = parts.at(-1);
      if (last && (last[1] === rule || isMark([...chars][0]))) {
        last[0] += chars;
        last[1] ||= rule;
      } else parts.push([chars, rule]);
    });
    return parts;
  }

  return {
    readWord,
    plain: (text) => printed(text).replace(/ (?=[\u06d6-\u06dc])/g, ''),
    colourWord,
    withFamilies: (parts) => parts.map(([text, rule]) => [text, TAJWEED[rule]?.[0] ?? null]),
    explainRules: (parts) => {
      const found = new Map();
      for (const [text, rule] of parts) {
        if (TAJWEED[rule] && !found.has(rule)) {
          const [family, name, how] = TAJWEED[rule];
          found.set(rule, { text, family, name, how });
        }
      }
      return [...found.values()];
    },
  };
}
