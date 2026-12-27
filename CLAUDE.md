# Hobby Orbit

An installable hobby wheel and private, device-local journal. Zero build, browser
ES modules, no runtime npm dependencies or server. Port 8901. Domain:
`hobbyorbit.neorgon.com`.

## Work here

```bash
make serve
node --test tests/*.test.mjs
node scripts/build-offline.mjs
node scripts/build-offline.mjs --check
```

The offline asset list is generated and committed, not built by hosting. Run its
generator after changing any app file or asset. Service worker updates wait until
the user reloads; they must never clear personal data.

## Boundaries

- `data/catalog.json` is generated from the sibling Aficion site's catalog with
  `node scripts/build-catalog.mjs`. Aficion's source is read-only here.
- `js/model.js` owns mutations, with validation and observation helpers alongside.
- `js/state.js` owns the versioned local journal, recovery, and backups.
- `js/wheel.js` and its helpers own SVG geometry, selection, zoom, and spin.
- `js/render.js`, `js/events.js`, `js/dialogs.js`, and `js/ui-*.js` own UI.
- `js/progress.js` and `js/cycles.js` are pure engines: levels, titles, rested
  glow and the calendar lenses, all derived from the journal and never stored.
  The XP rules are the iPhone app's (`../hobbyorbit-ios`, `GameEngine.swift`);
  change them in both or not at all.
- `js/year.js` is the same kind of engine for one calendar year. It never
  reads notes, triggers or moods, because its only use is a picture people share
  (`js/share-card.js`, `js/year-card.js`).
- `js/extras.js` owns the compass (where you left off, next step, blocker) and
  declared seasons (double XP for their hobbies while they run) under its own key, `hobbyorbit:extras:v1`, and in a backup's optional `extras` field.
  It also keeps what each hobby asks for (time, energy), read by `js/fit.js` to
  narrow a spin. An optional field there is written only when it holds
  something: a copy of the site from before it would set the whole key aside.
- `js/pwa.js`, `sw.js`, `offline-assets.js` own installation and offline access.
  The service worker answers only the app's own page from its cache; any other
  page on the origin goes to the network. A returning visitor's older worker,
  which answered every page with the wheel, keeps doing so until the new one
  takes over: they accept the app's update, or every tab of the site closes.
- `about/` explains the product to someone arriving from a search: what it does,
  where it runs, common questions. Static, same kits and `kurukuru/info.css`,
  no app JS. A claim there (free, no account, no analytics, what a feature
  does) must stay true of the app. `es/` is the same page in Spanish: change
  both together. The app itself is in English, and the Spanish page says so.
- `kurukuru/` is the iOS app's static support and privacy pages (Kurukuru, the
  App Store listing's URLs): the header and footer kits, no app JS. Its privacy
  page describes the native app, so a change to what the app stores or sends
  changes that page and its effective date.
- Fleet styles remain canonical CDN links and are cached for offline use. Never
  edit vendored `neorgon-*` files; update the kit and sync it.

## Invariants

A spin and a reorder never change current activity or create a journal entry.
Current activity, suggested activity, and the check-in draft are separate values.
Only explicit check-ins change current activity. Locking blocks a change of
activity, including rest, and allows repeated moods for the current hobby.
Deleted or renamed hobbies keep their historical snapshots. Empty history is
honest; never seed it with example personal records.

Never rename `hobbyorbit:state:v1`, add a field to it or raise its schema: the
iPhone app reads that shape exactly and refuses any other schema, so new data
goes beside it (`js/extras.js`). Never silently overwrite malformed/future data.
Blocked/quota-limited storage has a persistent warning and an export path. Notes
are shared only after explicit opt-in and preview. No analytics is enabled.

Use text nodes for all user content, preserve drafts on unrelated renders, keep
`app.js` under 50 lines and site-owned JS modules under 500. The shared kit files
are exempt. Respect reduced motion and keep equivalent labeled controls for
small wheel sectors.
