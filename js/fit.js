// What a hobby asks for, and what you have right now. A hobby can be marked
// with the least time and energy it needs; the wheel can then draw only from
// what fits this moment. Pure: the marks live in js/extras.js.

export const TIME = Object.freeze([['short', 'A few minutes'], ['medium', 'About an hour'], ['long', 'A long stretch']]);
export const ENERGY = Object.freeze([['low', 'Low'], ['medium', 'Some'], ['high', 'Plenty']]);
const rank = (options, value) => options.findIndex(([id]) => id === value);

export const fitLabel = (options, value) => options.find(([id]) => id === value)?.[1] ?? '';

/** In words, what a mark asks: "About an hour, low energy". Empty when unmarked. */
export function describeFit(mark) {
  if (!mark) return '';
  const parts = [];
  if (mark.time) parts.push(fitLabel(TIME, mark.time));
  if (mark.energy) parts.push(`${fitLabel(ENERGY, mark.energy).toLowerCase()} energy`);
  const text = parts.join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}

/**
 * 'yes' when the mark asks no more than you have, 'no' when it asks more,
 * 'maybe' when the side you filtered on was never marked.
 */
export function fits(mark, have) {
  let unknown = false;
  for (const [key, options] of [['time', TIME], ['energy', ENERGY]]) {
    if (!have[key]) continue;
    const need = mark?.[key] ?? '';
    if (!need) { unknown = true; continue; }
    if (rank(options, need) > rank(options, have[key])) return 'no';
  }
  return unknown ? 'maybe' : 'yes';
}

/** A slice with hobbies inside fits when anything inside it does. */
function sliceFit(state, marks, id, have) {
  const node = state.nodes[id];
  if (!node.children.length) return fits(marks[id], have);
  const inside = node.children.map(child => sliceFit(state, marks, child, have));
  return inside.includes('yes') ? 'yes' : inside.includes('maybe') ? 'maybe' : 'no';
}

/**
 * The slices a spin may land on. Unmarked hobbies stay in as a maybe, so a
 * wheel nobody has marked yet still spins.
 */
export function spinPool(state, marks, focusId, have) {
  const ids = focusId ? state.nodes[focusId]?.children ?? [] : state.rootIds;
  const filtering = Boolean(have.time || have.energy);
  const verdicts = ids.map(id => (filtering ? sliceFit(state, marks, id, have) : 'yes'));
  return { filtering, total: ids.length,
    ids: ids.filter((_, index) => verdicts[index] !== 'no'),
    maybe: verdicts.filter(verdict => verdict === 'maybe').length };
}
