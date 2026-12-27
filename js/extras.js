// What the website keeps beside the journal: a compass per hobby (where you
// left off, the next step, what blocks it) and the seasons you declare (a
// banner, the hobbies in focus, dates; they earn double while it runs), and the
// time and energy each hobby asks for. It lives under its own key so
// `hobbyorbit:state:v1` stays exactly the shape the iPhone app reads, and it
// travels in a backup as an optional `extras` field that older readers ignore.
import { requireValue, plainObject, exactFields, textField, identifier, instant, localDate, cloneData, freezeData } from './model-validation.js';

export const EXTRAS_KEY = 'hobbyorbit:extras:v1';
const EXTRAS_RECOVERY_KEY = 'hobbyorbit:extras:recovery';
export const COMPASS_FIELDS = Object.freeze(['leftOff', 'nextStep', 'blocker']);
export const COMPASS_MAX = 600;

export const FIT_TIME = Object.freeze(['', 'short', 'medium', 'long']);
export const FIT_ENERGY = Object.freeze(['', 'low', 'medium', 'high']);

export const SEASON_TITLE_MAX = 60;
const SEASON_FIELDS = ['id', 'title', 'hobbyIds', 'startDate', 'endDate', 'createdAt', 'deletedAt'];

const empty = () => ({ schema: 1, compass: {}, seasons: [] });

function checkSeason(season) {
  exactFields(season, SEASON_FIELDS, 'Season');
  identifier(season.id, 'Season ID');
  textField(season.title, 'Season name', 1, SEASON_TITLE_MAX, true);
  requireValue(Array.isArray(season.hobbyIds) && season.hobbyIds.length >= 1 && season.hobbyIds.length <= 200,
    'Choose at least one hobby for the season.');
  season.hobbyIds.forEach(id => identifier(id, 'Season hobby ID'));
  requireValue(new Set(season.hobbyIds).size === season.hobbyIds.length, 'A season lists each hobby once.');
  localDate(season.startDate, 'Season start');
  localDate(season.endDate, 'Season end');
  requireValue(season.startDate <= season.endDate, 'A season ends on or after the day it starts.');
  instant(season.createdAt, 'Season time');
  if (season.deletedAt !== null) instant(season.deletedAt, 'Season end time');
}

export function validateExtras(value) {
  try {
    plainObject(value, 'Extras');
    // Seasons arrived after the compass, so data saved before them has no list.
    const withSeasons = value !== null && typeof value === 'object' && Object.hasOwn(value, 'seasons');
    // Fit marks arrived last. The field is written only when it has something in
    // it, so data without marks stays readable by a copy of the site from before them.
    const withFit = value !== null && typeof value === 'object' && Object.hasOwn(value, 'fit');
    exactFields(value, ['schema', 'compass', ...(withSeasons ? ['seasons'] : []), ...(withFit ? ['fit'] : [])], 'Extras');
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
    const seasons = withSeasons ? value.seasons : [];
    requireValue(Array.isArray(seasons) && seasons.length <= 500, 'Seasons must be a list.');
    seasons.forEach(checkSeason);
    requireValue(new Set(seasons.map(season => season.id)).size === seasons.length, 'Season IDs must be unique.');
    if (withFit) {
      plainObject(value.fit, 'Fit marks');
      for (const [id, mark] of Object.entries(value.fit)) {
        identifier(id, 'Fit hobby ID');
        plainObject(mark, 'Fit mark');
        exactFields(mark, ['time', 'energy', 'updatedAt'], 'Fit mark');
        requireValue(FIT_TIME.includes(mark.time) && FIT_ENERGY.includes(mark.energy), 'A fit mark has a time and an energy the site knows.');
        requireValue(mark.time !== '' || mark.energy !== '', 'A fit mark needs a time or an energy.');
        instant(mark.updatedAt, 'Fit time');
      }
    }
    const fit = withFit && Object.keys(value.fit).length ? { fit: value.fit } : {};
    return { ok: true, extras: cloneData({ schema: 1, compass: value.compass, seasons, ...fit }) };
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
    hasContent: () => Object.keys(extras.compass).length > 0 || extras.seasons.length > 0 || Object.keys(extras.fit ?? {}).length > 0,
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
    /** Marks the least time and energy a hobby asks for; two blanks remove the mark. */
    setFit(hobbyId, fields, now = new Date()) {
      try {
        identifier(hobbyId, 'Hobby ID');
        requireValue(FIT_TIME.includes(fields.time) && FIT_ENERGY.includes(fields.energy), 'Choose a time and an energy from the list.');
        const next = cloneData(extras);
        const fit = { ...(next.fit ?? {}) };
        if (fields.time === '' && fields.energy === '') delete fit[hobbyId];
        else fit[hobbyId] = { time: fields.time, energy: fields.energy, updatedAt: now.toISOString() };
        if (Object.keys(fit).length) next.fit = fit; else delete next.fit;
        return commit(next);
      } catch (error) {
        return { ok: false, saved: false, error: error instanceof Error ? error.message : 'The mark could not be saved.' };
      }
    },
    /** Declares a season. Dates are local YYYY-MM-DD, both inclusive. */
    declareSeason(fields, now = new Date()) {
      try {
        requireValue(typeof globalThis.crypto?.randomUUID === 'function', 'This browser cannot create a secure ID.');
        const season = { id: `season.${globalThis.crypto.randomUUID()}`, title: String(fields.title ?? '').trim(),
          hobbyIds: [...(fields.hobbyIds ?? [])], startDate: fields.startDate, endDate: fields.endDate,
          createdAt: now.toISOString(), deletedAt: null };
        requireValue(season.title !== '', 'Give the season a name.');
        requireValue(season.title.length <= SEASON_TITLE_MAX, `Keep the name under ${SEASON_TITLE_MAX} characters.`);
        requireValue(Boolean(season.startDate) && Boolean(season.endDate), 'Choose the day it starts and the day it ends.');
        checkSeason(season);
        const next = cloneData(extras);
        next.seasons.push(season);
        return commit(next);
      } catch (error) {
        return { ok: false, saved: false, error: error instanceof Error ? error.message : 'The season could not be saved.' };
      }
    },
    /** Takes a banner down. Days already recorded inside it keep what they earned. */
    endSeason(id, now = new Date()) {
      const next = cloneData(extras);
      const season = next.seasons.find(item => item.id === id && item.deletedAt === null);
      if (!season) return { ok: false, saved: false, error: 'That season is no longer running.' };
      season.deletedAt = now.toISOString();
      return commit(next);
    },
    /** Replaces everything with a validated value, as an import does. */
    replace(value) {
      const checked = validateExtras(value);
      if (!checked.ok) return { ok: false, saved: false, error: checked.error };
      return commit(checked.extras);
    },
  };
}
