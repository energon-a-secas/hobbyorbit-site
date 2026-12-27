// Turns a pasted list into hobby names: one per line or separated by commas or
// semicolons, with bullets, numbering and checkboxes stripped. Pure.

export const PASTE_MAX = 40;
export const NAME_MAX = 80;
// A calm spread for hobbies that arrive without a color of their own.
export const PASTE_COLORS = Object.freeze(['#fca5a5', '#fcd34d', '#86efac', '#67e8f9', '#a5b4fc', '#f0abfc', '#fdba74', '#5eead4']);

/** `existing` are names already at the destination; matches are left out, case ignored. */
export function parseHobbyList(text, existing = []) {
  const taken = new Set(existing.map(name => name.trim().toLocaleLowerCase()));
  const names = []; let duplicates = 0; let shortened = 0;
  for (const raw of String(text).split(/[\n\r,;]+/)) {
    let name = raw.replace(/^\s*(?:[-*•·–]+|\d+[.)])?\s*(?:\[[ xX]?\])?\s*/, '').replace(/\s+/g, ' ').trim();
    if (!name) continue;
    if (name.length > NAME_MAX) { name = name.slice(0, NAME_MAX).trim(); shortened += 1; }
    const key = name.toLocaleLowerCase();
    if (taken.has(key)) { duplicates += 1; continue; }
    taken.add(key);
    names.push(name);
  }
  return { names: names.slice(0, PASTE_MAX), duplicates, shortened, dropped: Math.max(0, names.length - PASTE_MAX) };
}
