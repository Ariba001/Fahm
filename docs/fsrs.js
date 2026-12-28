/* When a word comes back. The same FSRS-6 formulas as py-fsrs, without steps inside one day. */

const DAY = 86400000;
const AGAIN = 1;
const GOOD = 3;
const clamp = (x, low, high) => Math.min(Math.max(x, low), high);

export function createScheduler(w, retention) {
  const decay = -w[20];
  const factor = 0.9 ** (1 / decay) - 1;
  const firstDifficulty = (rating) => w[4] - Math.exp(w[5] * (rating - 1)) + 1;

  function stabilityAfter({ stability, difficulty }, days, rating) {
    if (days < 1) {
      const change = Math.exp(w[17] * (rating - 3 + w[18])) * stability ** -w[19];
      return stability * (rating === GOOD ? Math.max(change, 1) : change);
    }
    const forgotten = 1 - (1 + (factor * days) / stability) ** decay;
    if (rating === AGAIN) {
      return Math.min(
        w[11] * difficulty ** -w[12] * ((stability + 1) ** w[13] - 1) * Math.exp(forgotten * w[14]),
        stability / Math.exp(w[17] * w[18]),
      );
    }
    return stability * (1 + Math.exp(w[8]) * (11 - difficulty) * stability ** -w[9] * (Math.exp(forgotten * w[10]) - 1));
  }

  function difficultyAfter(difficulty, rating) {
    const moved = difficulty + ((10 - difficulty) * -(w[6] * (rating - 3))) / 9;
    return clamp(w[7] * firstDifficulty(4) + (1 - w[7]) * moved, 1, 10);
  }

  /* card: { stability, difficulty, last, due } with times in milliseconds, or null for a new word */
  return function review(card, right, now) {
    const rating = right ? GOOD : AGAIN;
    const stability = Math.max(0.001, card ? stabilityAfter(card, Math.floor((now - card.last) / DAY), rating) : w[rating - 1]);
    const difficulty = card ? difficultyAfter(card.difficulty, rating) : clamp(firstDifficulty(rating), 1, 10);
    const days = clamp(Math.round((stability / factor) * (retention ** (1 / decay) - 1)), 1, 36500);
    return { stability, difficulty, last: now, due: now + days * DAY };
  };
}
