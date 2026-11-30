# Shoot Out scorer – architecture

A scoring app for the Snooker Shoot Out format. It is a static web app (PWA) with no build step and no framework. It is hosted on GitHub Pages and uses Firebase Realtime Database for live following.

## Files

| Path | Purpose |
|---|---|
| `index.html` | Page shell, all CSS, and script loading order |
| `config.js` | Firebase web config and optional `APP_URL` |
| `manifest.webmanifest`, `icons/` | Install as an app (home screen / desktop) |
| `sw.js` | Service worker: offline support, network first |
| `database.rules.json` | Firebase security rules (paste into the Firebase console) |
| `js/translations.js` | UI translations (Finnish is the source language) |
| `js/changelog.js` | App version and release notes (shown as "What's new") |
| `CHANGELOG.md` | Release notes for the repository (Finnish) |
| `JATKOKEHITYS.md` | Backlog: agreed but not yet implemented items (Finnish) |
| `js/core.js` | Helpers, app state `S`, persistence, translation runtime |
| `js/audio.js` | Generated sounds, speech, vibration, wake lock, iOS audio unlock |
| `js/match.js` | Rules, scoring actions, clock loop, match view and modals |
| `js/tournament.js` | Knockout tournament with a random draw every round |
| `js/live.js` | Live broadcast and following via Firebase, share dialog with QR codes |
| `js/ui.js` | Home screen, `render()`, all event handlers |
| `js/main.js` | Startup |
| `vendor/`, `fonts/` | Bundled third-party code and fonts, so there are no external CDN dependencies |
| `OHJE.md` | Publishing and update guide (Finnish, for the owner) |

## How it works

- **Modules.** The JavaScript files are classic scripts that share one global scope. They load in this order: changelog → core → audio → match → tournament → live → ui → main. Cross-module calls happen only at runtime, so only top-level code depends on the order.
- **State.** Everything lives in one object, `S`, defined in `core.js`. It is saved to `localStorage` on every `save()`. Each device keeps its own games and tournaments.
- **Rendering.** `render()` rebuilds `#app` (the current screen) and `#ovl` (modals) from HTML strings after every state change. The clock loop updates only the clock elements between renders. Any value that does not come from the code itself passes through `esc()`.
- **Events.** Buttons carry `data-a="<action>"` and optionally `data-v="<value>"`. One delegated click handler in `ui.js` dispatches them.
- **Clocks.** A 10 Hz loop measures real elapsed time with `performance.now()`, so the clocks stay correct even when the browser throttles timers.
- **Rules.** `match.js` enforces the strict ball sequence with three phases:
  - `red`: a red is on.
  - `color`: any colour after a red.
  - `seq`: colours in order after the last red.

  `remain()` gives the points left on the table, which drives the "needs snookers" hint.
- **Translation.** UI strings are written in Finnish. For other languages, `translateDom()` translates the rendered text nodes and aria-labels using `js/translations.js`, with exact strings first and then regex patterns. Elements marked `data-notr` are skipped.

## Environments

The same code runs as the real app (`prod`, repository `shootout`, path `/shootout/`) and as a test copy (`test`, repository `shootout-test`, path `/shootout-test/`). The environment is set by `APP_ENV` in each repository's own `config.js`, and a missing value means `prod`.

Both copies live on the same origin, which means they share `localStorage` and the Cache Storage. To keep them apart:

- **Separate state:** the test copy stores its state under `shootout-test` instead of `shootout` (see `STORE_KEY` in `core.js`).
- **Separate caches:** cache names include the service worker's path (`shootout:/shootout/:v26`), and a service worker only deletes caches that carry its own prefix (see `sw.js`).
- **Clear marking:** the test copy shows a TESTI badge, a "TESTI –" title prefix and the home screen name "Shoot Out TESTI".

Both copies use the same Firebase database. Live games are told apart by their codes.

## Live following

- The scorer writes the whole match and tournament snapshot to `games/<code>`. The snapshot contains: `k` (device id), `t` (server time), `on` (online), `st` (match) and `tr` (tournament).
- The scorer writes on every change, plus a heartbeat every 5 s. Followers subscribe to the snapshot and extrapolate the clocks from `t` using the Firebase server clock offset.
- `onDisconnect` sets `on = false`. Followers also mark the data as stale after 15 s without an update.
- Security rules:
  - Only 4-character codes can be written.
  - Only the device whose id matches `k` can update a game.
  - A code can be reused after 6 hours.
  - The rest of the database is locked.
- The Firebase API key is public by design. Its use is restricted to the app's website in Google Cloud (APIs & Services → Credentials).

## iOS notes

- Audio must be unlocked inside a user gesture (`unlock()`).
- A looping silent `<audio>` element plus `navigator.audioSession.type = 'playback'` lets sounds play even when the phone is in silent mode.
- Vibration is not supported on iOS.

## App-store readiness

Nothing here prevents wrapping the app with Capacitor or a similar tool:

- All assets are local and all paths are relative.
- The app works offline, and state lives in `localStorage`.
- In a store build, set `APP_URL` in `config.js` so QR codes point to the public web address, and add the app's origin to the API key restrictions.

## Releasing a new version

1. Add an entry at the top of `RELEASES` in `js/changelog.js`: the version, the date, and the changes in Finnish (`fi`) and English (`en`). Versioning: 1.0.1 = fix, 1.1.0 = new feature, 2.0.0 = big change.
2. Bump `VERSION` in `sw.js`.
3. Copy the entry to `CHANGELOG.md`.
4. Upload to `shootout-test` first and test there. Then upload the same files, except `config.js`, to `shootout`.
5. Commit with a message such as `v1.1.0: <summary>`.

When devices that have seen an older version open the app, they get a one-time "What's new" dialog on the home screen. The dialog also opens from Settings.

## Adding a language

1. Add `['xx', 'Name']` to `LANGS` in `js/core.js`.
2. Add `window.I18N.xx = { exact: {…}, patterns: […] }` to `js/translations.js`. Use the `en` entry as the template.
3. Optionally, map the speech language in `say()` in `js/audio.js`.
