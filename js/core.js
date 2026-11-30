'use strict';
/**
 * core.js – shared helpers, application state, persistence and translation.
 *
 * Loaded first. All modules are classic scripts that share the global scope,
 * in this order: changelog → core → audio → match → tournament → live → ui → main.
 */

// ---------------------------------------------------------------------------
// DOM and formatting helpers

// ---------------------------------------------------------------------------

/** Shorthand for document.querySelector. */
const $ = s => document.querySelector(s);

/**
 * Escapes a value for safe insertion into an HTML string.
 * Every user-provided value (player names, live data) must pass through this.
 */
const esc = v =>
  String(v ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** Ball buttons: [point value, background colour, text colour]. Index 0 = red (1 point). */
const BALLS = [
  [1, '#c8102e', '#fff'],
  [2, '#f5d000', '#222'],
  [3, '#1d8a3a', '#fff'],
  [4, '#7a4a24', '#fff'],
  [5, '#1f4fd1', '#fff'],
  [6, '#f08cb0', '#222'],
  [7, '#111', '#fff'],
];

/** Formats seconds as m:ss (rounded up, never negative). */
const fmt = t => {
  t = Math.max(0, Math.ceil(t));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};

// ---------------------------------------------------------------------------
// Environment
//
// The same code runs as the real app ('prod', /shootout/) and as a test copy
// ('test', /shootout-test/). Set by APP_ENV in each repository's config.js.
// Both live on the same origin (villepajunen.github.io), so the test copy keeps
// its state under its own storage key and never touches the real app's data.
// ---------------------------------------------------------------------------

/** 'prod' or 'test'. */
const ENV = window.APP_ENV === 'test' ? 'test' : 'prod';

/** localStorage key for the app state in this environment. */
const STORE_KEY = ENV === 'test' ? 'shootout-test' : 'shootout';

// ---------------------------------------------------------------------------
// Application state

// ---------------------------------------------------------------------------

/**
 * The whole app state. Persisted to localStorage on every save().
 *
 * view    'home' | 'match' | 'tour' | 'watch'
 * mode    'single' | 'tour'                 – selected tab on the home screen
 * set     settings: frame length (min), shot clock before/after split (s),
 *         split point (min), number of reds, sound on/off, volume (%), voice on/off,
 *         voices = chosen speech voice per language ({ fi: voiceURI }, empty = automatic)
 * names   last used player names for a single game
 * tplayers tournament player names, one per input field (may contain empty entries)
 * m       current match, or null (see newMatch() in match.js for its fields)
 * t       current tournament, or null (see tournament.js)
 * lang    UI language code (see LANGS)
 * hk      random id of this device; proves ownership of a live game in Firebase
 * lc      live code of the game this device is broadcasting, if any
 * liveOn  true if live broadcasting should resume after a reload
 * seenVersion  newest app version whose release notes this device has seen
 */
let S = {
  view: 'home',
  mode: 'single',
  set: { frame: 10, sc1: 15, sc2: 10, split: 5, reds: 15, snd: true, vol: 80, voice: true, voices: {} },
  names: ['Pelaaja 1', 'Pelaaja 2'],
  tplayers: [],
  m: null,
  t: null,
};

/** True when this device already had saved state before this page load (not a first-time user). */
let hadSavedState = false;

/**
 * Restore saved state. Older saves are migrated by filling in fields that
 * were added later; a match saved before the strict ball sequence existed is dropped.
 */
try {
  const x = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (x) {
    hadSavedState = true;
    S = Object.assign(S, x);
    if (S.m) S.m.running = false;
    if (S.view === 'watch') S.view = 'home';
    if (!S.set.reds) S.set.reds = 15;
    if (!S.set.voices) S.set.voices = {};
    if (S.set.snd === undefined) Object.assign(S.set, { snd: true, vol: 80, voice: true });
    if (S.m && S.m.reds === undefined) S.m = null;
    // Older versions kept tournament players as one text block, one name per line.
    if (x.tnames && !(Array.isArray(x.tplayers) && x.tplayers.length))
      S.tplayers = String(S.tnames || '')
        .split('\n')
        .map(x => x.trim())
        .filter(Boolean);
    delete S.tnames;
    if (S.m)
      S.m.p.forEach(p => {
        for (const k of ['hb', 'fc', 'fp', 'pots', 'tv']) p[k] = p[k] || 0;
      });
  }
} catch (e) {}

// ---------------------------------------------------------------------------
// Internationalisation
//
// Finnish is the source language: all UI strings are written in Finnish in the
// code. For other languages, the rendered DOM is translated after each render
// using the dictionaries in js/translations.js (exact matches and regex patterns).
// To add a language: add it to LANGS and add a dictionary to window.I18N.

// ---------------------------------------------------------------------------

/** Available languages: [code, name in its own language]. */
const LANGS = [
  ['fi', 'Suomi'],
  ['en', 'English'],
];

/** Default language: Finnish if the device is Finnish, otherwise English. */
if (!S.lang) S.lang = /^fi\b/i.test(navigator.language || '') ? 'fi' : 'en';

/**
 * Translates one Finnish string into the current language.
 * Leading/trailing whitespace is preserved. Unknown strings are returned unchanged.
 */
const tx = str => {
  if (S.lang === 'fi' || typeof str !== 'string') return str;
  const D = (window.I18N || {})[S.lang];
  if (!D) return str;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(str),
    core = m[2];
  if (!core) return str;
  if (Object.prototype.hasOwnProperty.call(D.exact, core)) return m[1] + D.exact[core] + m[3];
  for (const [re, rep] of D.patterns) if (re.test(core)) return m[1] + core.replace(re, rep) + m[3];
  return str;
};

/**
 * Translates all text nodes and aria-labels under `root` in place.
 * Elements marked with data-notr (e.g. the language picker) are skipped.
 * Placeholders are translated as well.
 * Default player names in inputs are translated too.
 */
function translateDom(root) {
  if (S.lang === 'fi' || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    if (n.parentElement && n.parentElement.closest('[data-notr]')) continue;
    const t = tx(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
  root.querySelectorAll('[aria-label],[placeholder],input[value]').forEach(el => {
    if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', tx(el.getAttribute('aria-label')));
    if (el.hasAttribute('placeholder')) el.setAttribute('placeholder', tx(el.getAttribute('placeholder')));
    if (el.tagName === 'INPUT' && /^Pelaaja [12]$/.test(el.value)) el.value = tx(el.value);
  });
}

// ---------------------------------------------------------------------------
// Persistence

// ---------------------------------------------------------------------------

/** Saves state locally and pushes the current score to live followers. */
const save = () => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
  } catch (e) {}
  pushLive();
};
