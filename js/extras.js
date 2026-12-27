// What the website keeps beside the journal: a compass per hobby (where you
// left off, the next step, what blocks it). It lives under its own key so
// `hobbyorbit:state:v1` stays exactly the shape the iPhone app reads, and it
// travels in a backup as an optional `extras` field that older readers ignore.
import { requireValue, plainObject, exactFields, textField, identifier, instant, cloneData, freezeData } from './model-validation.js';

export const EXTRAS_KEY = 'hobbyorbit:extras:v1';
const EXTRAS_RECOVERY_KEY = 'hobbyorbit:extras:recovery';
export const COMPASS_FIELDS = Object.freeze(['leftOff', 'nextStep', 'blocker']);
export const COMPASS_MAX = 600;

const empty = () => ({ schema: 1, compass: {} });

export function validateExtras(value) {
  try {
    plainObject(value, 'Extras');
    exactFields(value, ['schema', 'compass'], 'Extras');
    requireValue(value.schema === 1, 'This compass data comes from a newer version. Keep the original file.');
    plainObject(value.compass, 'Compass');
    for (const [id, item] of Object.entries(value.compass)) {
      identifier(id, 'Compass hobby ID');
      plainObject(item, 'Compass entry');
      exactFields(item, [...COMPASS_FIELDS, 'updatedAt'], 'Compass entry');
      for (const name of COMPASS_FIELDS) textField(item[name], 'Compass text', 0, COMPASS_MAX);
      requireValue(COMPASS_FIELDS.some(name => item[name] !== ''), 'A compass entry needs some text.');
      instant(item.updatedAt, 'Compass time');
    }
    return { ok: true, extras: cloneData(value) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'The compass data could not be validated.' };
  }
}

export function createExtras(options = {}) {
  const storage = options.storage ?? globalThis.localStorage;
  let extras = empty();
  let writable = true;
  const listeners = new Set();
  try {
    const raw = storage.getItem(EXTRAS_KEY);
    if (raw !== null) {
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch { /* handled as unreadable below */ }
      const checked = validateExtras(parsed);
      if (checked.ok) extras = checked.extras;
      else {
        // Unreadable or newer data is set aside untouched, never overwritten.
        if (storage.getItem(EXTRAS_RECOVERY_KEY) === null) storage.setItem(EXTRAS_RECOVERY_KEY, raw);
        else writable = false;
      }
    }
  } catch { writable = false; }
  extras = freezeData(extras);

  function commit(next) {
    let saved = false;
    if (writable) {
      try { storage.setItem(EXTRAS_KEY, JSON.stringify(next)); saved = true; }
      catch { saved = false; }
    }
    extras = freezeData(next);
    for (const fn of listeners) fn(extras);
    return { ok: true, saved };
  }

  return {
    get: () => extras,
    hasContent: () => Object.keys(extras.compass).length > 0,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Saves one hobby's compass; three blank fields remove it. */
    setCompass(hobbyId, fields, now = new Date()) {
      try {
        identifier(hobbyId, 'Hobby ID');
        const item = {};
        for (const name of COMPASS_FIELDS) {
          requireValue(typeof fields[name] === 'string', 'Compass text must be text.');
          item[name] = fields[name].trim();
          requireValue(item[name].length <= COMPASS_MAX, `Keep each compass note under ${COMPASS_MAX} characters.`);
        }
        const next = cloneData(extras);
        if (COMPASS_FIELDS.every(name => item[name] === '')) delete next.compass[hobbyId];
        else next.compass[hobbyId] = { ...item, updatedAt: now.toISOString() };
        return commit(next);
      } catch (error) {
        return { ok: false, saved: false, error: error instanceof Error ? error.message : 'The compass could not be saved.' };
      }
    },
    /** Replaces everything with a validated value, as an import does. */
    replace(value) {
      const checked = validateExtras(value);
      if (!checked.ok) return { ok: false, saved: false, error: checked.error };
      return commit(checked.extras);
    },
  };
}
