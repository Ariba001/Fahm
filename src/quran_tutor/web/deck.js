/* Cards side by side. Touch and trackpads swipe them by scrolling; the mouse drags them. */

const step = (deck) => deck.children[1].offsetLeft - deck.children[0].offsetLeft;
const inside = (deck, index) => Math.max(0, Math.min(deck.children.length - 1, index));
export const cardOnTop = (deck) => inside(deck, Math.round(deck.scrollLeft / step(deck)));

export function showCard(deck, index, smooth = Math.abs(index - cardOnTop(deck)) < 2) {
  const still = !smooth || matchMedia('(prefers-reduced-motion: reduce)').matches;
  deck.scrollTo({ left: index * step(deck), behavior: still ? 'instant' : 'smooth' });
}

export function turnCard(deck, by) {
  const index = cardOnTop(deck) + by;
  if (index === inside(deck, index)) showCard(deck, index);
}

export function dragCards(page) {
  let settle;
  page.addEventListener('pointerdown', (event) => {
    const deck = event.target.closest('.deck');
    if (!deck || event.pointerType !== 'mouse' || event.button || event.target.closest('a')) return;
    const { clientX: from, pointerId } = event;
    const index = cardOnTop(deck);
    const left = deck.scrollLeft;
    let moved = 0;
    const move = (e) => {
      if (e.pointerId !== pointerId) return;
      moved = e.clientX - from;
      if (Math.abs(moved) < 5 && !deck.classList.contains('dragging')) return;
      clearTimeout(settle);
      deck.classList.add('dragging');
      deck.scrollLeft = left - moved;
    };
    const drop = (e) => {
      if (e.pointerId !== pointerId) return;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      if (!deck.classList.contains('dragging')) return;
      const by = Math.abs(moved) > 60 ? -Math.sign(moved) : 0;
      showCard(deck, inside(deck, index + by), true);
      // Snapping comes back after the card has glided into place; earlier, it would jump.
      settle = setTimeout(() => deck.classList.remove('dragging'), 700);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  });
  // A drag must not select text. A double or triple click still does, for copying.
  page.addEventListener('mousedown', (event) => {
    if (event.button || event.detail > 1 || !event.target.closest('.deck') || event.target.closest('a')) return;
    event.preventDefault();
    getSelection().removeAllRanges();
  });
}
