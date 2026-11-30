'use strict';
/**
 * ui.js – home screen, top-level render() and all event handlers.
 *
 * The UI is rendered as HTML strings into #app (screens) and #ovl (modals).
 * There is no framework: state changes call save() and render().
 */

/** Whether the Settings section is expanded; kept across re-renders (not persisted). */
let settingsOpen = false;

/** One-line summary of the current rules, shown under the title. */
const summaryText = () => {
  const s = S.set;
  return `Yksi frame, ${s.reds} punaista, ${s.frame} min, laukaisukello ${s.sc1} s / ${s.sc2} s, kaikista virheistä käsipallo.`;
};

// ---------------------------------------------------------------------------
// Tournament player list: one input per player
// ---------------------------------------------------------------------------

/** Minimum number of input rows shown for tournament players. */
const MIN_PLAYER_ROWS = 4;

/** Non-empty, trimmed tournament player names in input order. */
const tourNames = () => S.tplayers.map(x => String(x).trim()).filter(Boolean);

/** First name entered more than once (case-insensitive), or null. */
const duplicateName = () => {
  const seen = new Set();
  for (const n of tourNames()) {
    const k = n.toLocaleLowerCase();
    if (seen.has(k)) return n;
    seen.add(k);
  }
  return null;
};

/** Player count text, e.g. "6 pelaajaa". */
const playerCountText = () => {
  const n = tourNames().length;
  return n === 1 ? '1 pelaaja' : n + ' pelaajaa';
};

/** Duplicate warning text, or '' when all names are unique. */
const duplicateText = () => {
  const d = duplicateName();
  return d ? 'Sama nimi useammin: ' + d : '';
};

/** HTML for the tournament player inputs, add button, count and duplicate warning. */
function tourPlayersForm() {
  while (S.tplayers.length < MIN_PLAYER_ROWS) S.tplayers.push('');
  const rows = S.tplayers
    .map(
      (v, i) =>
        `<div class="prow"><span class="pnum">${i + 1}</span><input data-tp="${i}" value="${esc(v)}" placeholder="Pelaaja ${i + 1}" aria-label="Pelaaja ${i + 1}" autocomplete="off" enterkeyhint="next"><button data-a="tpdel" data-v="${i}" aria-label="Poista pelaaja ${i + 1}" ${S.tplayers.length <= 2 ? 'disabled' : ''}>×</button></div>`,
    )
    .join('');
  return `<div class="tag" style="margin-top:0">Pelaajat</div>${rows}<button data-a="tpadd" style="width:100%;margin:4px 0 8px">+ Lisää pelaaja</button><p class="note" id="tpcount">${playerCountText()}</p><p class="note warn" id="tpdup" role="alert">${esc(duplicateText())}</p>`;
}

/** Updates the count and duplicate warning without re-rendering (keeps input focus). */
function refreshPlayerInfo() {
  const c = $('#tpcount');
  if (c) c.textContent = tx(playerCountText());
  const d = $('#tpdup');
  if (d) d.textContent = tx(duplicateText());
}

/** Re-renders and focuses the tournament player input at index i. */
function focusPlayer(i) {
  render();
  const el = document.querySelector(`[data-tp="${i}"]`);
  if (el) el.focus();
}

/** A default name ("Pelaaja 1" / "Player 2") is shown as a placeholder, not as a value. */
const customName = n => (/^(Pelaaja|Player) [12]$/.test(n || '') ? '' : n || '');

/** Options for the speech voice picker: automatic first, then the device's voices, best first. */
function voiceOptionsHtml() {
  const list = langVoices(),
    chosen = (S.set.voices || {})[S.lang] || '',
    best = list[0];
  if (!list.length) return `<option value="">${esc(tx('Ei puheääntä tälle kielelle'))}</option>`;
  return (
    `<option value="" ${chosen ? '' : 'selected'}>${esc(tx('Automaattinen'))} (${esc(best.name)})</option>` +
    list
      .map(
        v =>
          `<option value="${esc(v.voiceURI)}" ${v.voiceURI === chosen ? 'selected' : ''}>${esc(v.name)}</option>`,
      )
      .join('')
  );
}

/** Advice shown when the device has no good voice for the current language. */
const voiceHint = () =>
  hasGoodVoice()
    ? ''
    : 'Luonnollisin ääni: Edge-selain tai iPhonen parannettu ääni (Asetukset → Käyttöapu → Puhuttu sisältö → Äänet). Voit myös käyttää pelkkiä äänimerkkejä.';

/** Updates the voice picker and hint when the browser delivers its voice list (no re-render). */
function refreshVoiceSettings() {
  const sel = $('#voicesel');
  if (sel) sel.innerHTML = voiceOptionsHtml();
  const h = $('#voicehint');
  if (h) h.textContent = tx(voiceHint());
}

// ---------------------------------------------------------------------------
// Numeric settings with steppers (− value +)
// ---------------------------------------------------------------------------

/** Sizes a stepper's number field to its digits, so the number and unit stay centred together. */
const fitValue = el => (el.style.width = String(el.value).length + 0.4 + 'ch');

/** Allowed range [min, max] for each numeric setting. The split point cannot exceed the frame length. */
const limits = k =>
  ({ reds: [1, 15], frame: [1, 30], split: [1, S.set.frame], sc1: [5, 60], sc2: [5, 60], vol: [10, 100] })[
    k
  ] || [1, 999];

/**
 * Sets a numeric setting (clamped to its range) and updates the inputs, stepper
 * buttons and summary in place. A full render() would rebuild the form, closing
 * Settings and interrupting typing or a long press.
 */
function setSetting(k, n) {
  const [lo, hi] = limits(k);
  S.set[k] = Math.min(hi, Math.max(lo, Math.round(n) || lo));
  // A shorter frame may push the split point out of range.
  if (k === 'frame' && S.set.split > S.set.frame) S.set.split = S.set.frame;
  save();
  for (const key of ['reds', 'frame', 'split', 'sc1', 'sc2']) {
    const el = $('#s_' + key);
    if (!el) continue;
    const [a, b] = limits(key);
    el.max = b;
    if (document.activeElement !== el || key !== k) el.value = S.set[key];
    fitValue(el);
    document.querySelectorAll(`[data-step="${key}"]`).forEach(btn => {
      btn.disabled = +btn.dataset.d < 0 ? S.set[key] <= a : S.set[key] >= b;
    });
  }
  const sum = $('#summary');
  if (sum) {
    sum.innerHTML = summaryHtml(true);
    sum.classList.toggle('modified', !isOfficial());
  }
  const vol = $('#volVal');
  if (vol) vol.textContent = S.set.vol + ' %';
}

/** Official WPBSA Shoot Out values for the rule settings. */
const OFFICIAL = { reds: 15, frame: 10, split: 5, sc1: 15, sc2: 10 };

/** Are the rule settings the official ones? */
const isOfficial = () => Object.keys(OFFICIAL).every(k => S.set[k] === OFFICIAL[k]);

/**
 * Summary line HTML; adds a "Muokatut säännöt" badge when the rules differ from the
 * official ones, so nobody misses changed settings. `translate` is true when the
 * HTML is inserted outside render() (render() translates the whole DOM itself).
 */
const summaryHtml = translate => {
  const t = translate ? tx : x => x;
  return (
    esc(t(summaryText())) + (isOfficial() ? '' : ` <span class="badge">${esc(t('Muokatut säännöt'))}</span>`)
  );
};

// ---------------------------------------------------------------------------
// Install as an app (home screen / desktop)
//
// Chrome and Edge (Android, Windows) fire beforeinstallprompt; the saved event
// opens the browser's own install dialog. iOS Safari has no such API, so on
// iPhone/iPad the button shows instructions for Share → Add to Home Screen.
// The button is hidden when the app already runs installed (standalone).
// ---------------------------------------------------------------------------

/** Saved beforeinstallprompt event, or null when the browser offers no install dialog. */
let installEvent = null;

/** Is the iOS install instructions dialog open? */
let installOpen = false;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); // show our own button instead of the browser's mini-infobar
  installEvent = e;
  if (S.view === 'home') render();
});
window.addEventListener('appinstalled', () => {
  installEvent = null;
  if (S.view === 'home') render();
});

/** Is the app running from the home screen / as an installed app? */
const isStandalone = () =>
  (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

/** iPhone or iPad (iPadOS reports itself as a Mac with touch). */
const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Show the install button? */
const canInstall = () => !isStandalone() && (!!installEvent || isIOS());

/** Download icon for the install button. */
const DL_ICON =
  '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The iOS Share icon (square with an up arrow), drawn in the instructions. */
const SHARE_ICON =
  '<svg class="ico" viewBox="0 0 24 24" aria-label="Jaa"><path d="M12 3v12M12 3L8 7M12 3l4 4M8 10H6v10h12V10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** HTML for the iOS "Add to Home Screen" instructions. */
function installOv() {
  return `<div class="ov"><div class="card" style="text-align:left"><h2>Lisää sovellus Koti-valikkoon</h2>
  <ol class="steps"><li>Napauta Safarin Jaa-kuvaketta ${SHARE_ICON}<br><span class="note">Uusimmissa iOS-versioissa se löytyy ⋯-valikosta.</span></li><li>Valitse Lisää Koti-valikkoon</li><li>Napauta Lisää</li></ol>
  <p class="note">Jos sivu on auki muussa sovelluksessa, avaa se ensin Safarissa.</p>
  <button class="pri" style="width:100%;margin-top:8px" data-a="closeinstall">Sulje</button></div></div>`;
}

// ---------------------------------------------------------------------------
// "What's new" (release notes)
// ---------------------------------------------------------------------------

/** Version whose notes the dialog shows from (exclusive), or null when closed. */
let whatsNewFrom = null;

// A new device starts at the current version (no notes to show). A device that
// last saw an older version gets the notes for everything newer, once, on the
// home screen (never in the middle of a match).
// Devices that used the app before versioning (1.0.0) have saved state but no
// seenVersion; they get the notes for everything after 1.0.0. The seen version is
// saved immediately, so it survives even if the app is closed right away.
if (!S.seenVersion && hadSavedState) S.seenVersion = '1.0.0';
if (!S.seenVersion) {
  S.seenVersion = APP_VERSION;
  save();
} else if (cmpVersion(S.seenVersion, APP_VERSION) < 0) whatsNewFrom = S.seenVersion;

/** HTML for the release notes dialog. Notes are written per language, so they are not auto-translated. */
function whatsNewOv() {
  const lang = S.lang === 'fi' ? 'fi' : 'en';
  const list = RELEASES.filter(
    r => !whatsNewFrom || whatsNewFrom === 'all' || cmpVersion(r.v, whatsNewFrom) > 0,
  );
  return `<div class="ov"><div class="card" style="text-align:left"><h2>Mitä uutta</h2><div class="notes" data-notr>${list
    .map(
      r =>
        `<h3>${esc(r.v)} · ${esc(r.date)}</h3><ul>${(r[lang] || r.en).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`,
    )
    .join(
      '',
    )}</div><button class="pri" style="width:100%;margin-top:8px" data-a="closewhatsnew">Selvä</button></div></div>`;
}

// ---------------------------------------------------------------------------
// Bug report
//
// The user describes the problem; technical details are attached automatically
// (no player names). The report is sent with the device's share sheet (WhatsApp,
// Messages, email…) or copied to the clipboard where sharing is not available.
// ---------------------------------------------------------------------------

/** Is the bug report dialog open? */
let reportOpen = false;

/** Status message in the report dialog. */
let reportMsg = '';

/** Technical details for a bug report, in English. Player names are replaced by P1/P2. */
function reportDetails() {
  const s = S.set,
    m = S.m,
    lines = [
      'App: Snooker Shoot Out ' + APP_VERSION + ' (' + APP_DATE + ')' + (ENV === 'test' ? ' TEST' : ''),
      'Device: ' + navigator.userAgent,
      'Screen: ' + innerWidth + '×' + innerHeight + (isStandalone() ? ', installed app' : ', browser'),
      'Language: ' + S.lang,
      `Rules: reds ${s.reds}, frame ${s.frame} min, split ${s.split} min, shot clock ${s.sc1}/${s.sc2} s` +
        (isOfficial() ? ' (official)' : ' (custom)'),
      `Sound: ${s.snd ? 'on' : 'off'}, voice ${s.voice ? 'on' : 'off'}, volume ${s.vol} %`,
      'Audio: ' + audioState(true),
      'Live: ' + (live ? 'broadcasting' : 'off'),
    ];
  if (m)
    lines.push(
      `Match: P1 ${m.p[0].s} – P2 ${m.p[1].s}, at table P${m.cur + 1}, phase ${m.ph}` +
        (m.ph === 'seq' ? ' (next ' + m.nx + ')' : '') +
        `, reds ${m.reds}, break ${m.brk}, ball in hand ${m.bih ? 'yes' : 'no'}`,
      `Clocks: frame ${fmt(m.frameLeft)}, shot ${Math.ceil(m.shotLeft)} s, ` +
        (m.done ? 'finished' : !m.started ? 'not started' : m.running ? 'running' : 'paused') +
        (m.viol ? ', violation pending' : '') +
        (m.tref ? ', tournament match' : ''),
    );
  if (S.t)
    lines.push(
      `Tournament: ${S.t.rounds.length} round(s), ${S.t.rounds[0].length * 2} slots` +
        (S.t.champ ? ', finished' : ''),
    );
  lines.push('Time: ' + new Date().toISOString());
  return lines.join('\n');
}

/** Full report text: the user's description, then the technical details. */
const reportText = desc =>
  tx('Snooker Shoot Out – vikailmoitus') + '\n\n' + (desc.trim() || '-') + '\n\n---\n' + reportDetails();

/** HTML for the bug report dialog. */
function reportOv() {
  return `<div class="ov"><div class="card" style="text-align:left"><h2>Ilmoita viasta</h2>
  <label for="bugtext">Mitä tapahtui? Mitä odotit tapahtuvan?</label>
  <textarea id="bugtext" rows="5" class="bugtext"></textarea>
  <p class="note">Mukaan liitetään automaattisesti versio, laite, kieli, asetukset ja pelin tilanne ilman pelaajien nimiä. Voit lisätä viestiin kuvakaappauksen.</p>
  ${reportMsg ? `<p class="note warn">${esc(reportMsg)}</p>` : ''}
  <div class="row"><button data-a="closereport">Peruuta</button><button class="pri" data-a="sendreport">Lähetä</button></div></div></div>`;
}

/** HTML for the home screen: language, game/tournament setup, follow, settings. */
function homeView() {
  const s = S.set;
  return `<div class="top"><h1 style="margin:0">Snooker Shoot Out</h1><div class="row" style="flex:0 0 auto;gap:6px"><label class="langsel" data-notr><span class="sr">Kieli / Language</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><select id="langsel" aria-label="Kieli / Language">${LANGS.map(([c, n]) => `<option value="${c}" ${S.lang === c ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button data-a="share" style="flex:none">${live ? 'Jaa · live ' + esc(S.lc) : 'Jaa'}</button></div></div>
  <p id="summary" class="${isOfficial() ? '' : 'modified'}" style="margin-top:-4px">${summaryHtml(false)}</p>
  <div class="card"><div class="seg" style="margin-bottom:14px"><button class="${S.mode === 'single' ? 'on' : ''}" data-a="mode" data-v="single">Yksittäinen peli</button><button class="${S.mode === 'tour' ? 'on' : ''}" data-a="mode" data-v="tour">Turnaus</button></div>
  ${
    S.mode === 'single'
      ? `<div class="row"><div><label for="n0">Pelaaja 1 (aloittaa)</label><input id="n0" value="${esc(customName(S.names[0]))}" placeholder="Pelaaja 1" autocomplete="off"></div><div><label for="n1">Pelaaja 2</label><input id="n1" value="${esc(customName(S.names[1]))}" placeholder="Pelaaja 2" autocomplete="off"></div></div><p class="note">Ratkaise aloittaja lagilla: kumpikin lyö valkoisen baulk-viivalta yläpäätyyn ja takaisin, lähemmäs alavallia jäänyt valitsee.</p><button class="pri" style="width:100%" data-a="startSingle">Aloita peli</button>`
      : `${tourPlayersForm()}<p class="note">Pudotuspeli, parit arvotaan joka kierrokselle uudelleen kuten ammattilaisturnauksessa. Pariton määrä → vapaa vuoro.</p><button class="pri" style="width:100%" data-a="startTour">${S.t && !S.t.champ ? 'Aloita uusi turnaus' : 'Arvo 1. kierros'}</button>${S.t && !S.t.champ ? '<button style="width:100%;margin-top:8px" data-a="toTourView">Jatka käynnissä olevaa turnausta</button>' : ''}`
  }
  </div>
  <div class="card"><h2>Seuraa peliä</h2><div class="row" style="align-items:end"><div><label for="wcode">Kirjaajan live-koodi</label><input id="wcode" maxlength="4" autocapitalize="off" autocomplete="off" value="${esc(wcode || '')}"></div><button class="pri" data-a="watch" style="flex:0 0 auto">Seuraa</button></div>${wmsg ? `<p class="note">${esc(wmsg)}</p>` : ''}</div>
  ${S.m && !S.m.done ? '<button style="width:100%;margin-bottom:14px" data-a="resume">Jatka keskeneräistä peliä</button>' : ''}
  ${canInstall() ? '<button class="install" data-a="install">' + DL_ICON + 'Asenna sovellus</button>' : ''}
  <details class="card" id="settings" ${settingsOpen ? 'open' : ''}><summary style="cursor:pointer;font-weight:600;min-height:28px">Asetukset</summary>
  <div class="sgroup">Peli</div>
  <div class="slist">${[
    ['reds', 'Punaiset', ''],
    ['frame', 'Framen pituus', 'min'],
    ['split', 'Lyhyempi kello alkaa', 'min'],
    ['sc1', 'Laukaisukello alussa', 's'],
    ['sc2', 'Laukaisukello lopussa', 's'],
  ]
    .map(
      ([k, l, unit]) =>
        `<div class="srow"><label for="s_${k}">${l}</label><div class="stpr"><button data-step="${k}" data-d="-1" aria-label="Vähennä" ${s[k] <= limits(k)[0] ? 'disabled' : ''}>−</button><span class="sval"><input id="s_${k}" type="number" inputmode="numeric" pattern="[0-9]*" min="${limits(k)[0]}" max="${limits(k)[1]}" value="${s[k]}" data-set="${k}" style="width:${String(s[k]).length + 0.4}ch">${unit ? `<span class="unit">${unit}</span>` : ''}</span><button data-step="${k}" data-d="1" aria-label="Lisää" ${s[k] >= limits(k)[1] ? 'disabled' : ''}>+</button></div></div>`,
    )
    .join('')}</div>
  <div class="sgroup">Äänet</div>
  <div class="slist">
    <label class="srow"><span>Äänet</span><input type="checkbox" class="switch" data-chk="snd" ${s.snd ? 'checked' : ''}></label>
    <label class="srow"><span>Puhutut ilmoitukset</span><input type="checkbox" class="switch" data-chk="voice" ${s.voice ? 'checked' : ''}></label>
    <div class="srow"><label for="vol">Äänenvoimakkuus</label><div class="volc"><input id="vol" type="range" min="10" max="100" step="10" value="${s.vol}" data-set="vol"><span id="volVal">${s.vol} %</span></div></div>
    <div class="srow"><label for="voicesel">Puheääni</label><select id="voicesel" class="sel inline" data-notr>${voiceOptionsHtml()}</select></div>
  </div>
  <p class="note warn" id="voicehint">${voiceHint()}</p>
  <div class="sbtns"><button data-a="test">Testaa äänet</button><button data-a="defaults">Palauta viralliset</button><button data-a="report">Ilmoita viasta</button></div>
  <p class="note" id="ast" data-notr></p>
  <p class="note ver">Versio ${APP_VERSION} · ${APP_DATE} · <button class="link" data-a="whatsnew">Mitä uutta</button></p></details>
  <p class="note">Säännöt mukailevat WPBSA:n Shoot Out -sääntöjä. Tasatilanteessa sininen pallo ratkaisee.</p>`;
}

/**
 * Re-renders the whole UI from state, then translates it, draws QR codes and
 * updates the clocks. Called after every state change (not on clock ticks).
 */
function render() {
  $('#app').innerHTML =
    S.view === 'watch'
      ? watchView()
      : S.view === 'match' && S.m
        ? matchView()
        : S.view === 'tour' && S.t
          ? tourView()
          : homeView();
  $('#ovl').innerHTML = overlay();
  document.documentElement.lang = S.lang;
  translateDom($('#app'));
  translateDom($('#ovl'));
  if (shareOpen) drawQR();
  if (S.view === 'match' && S.m) tick();
}

// ---------------------------------------------------------------------------
// Event handling

// ---------------------------------------------------------------------------

// Unlock audio on the first touch (iOS requires a user gesture).
document.addEventListener('touchend', unlock, { passive: true });

/**
 * All buttons use data-a="<action>" (and optionally data-v="<value>").
 * One delegated listener dispatches to the handlers below.
 */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b || b.disabled) return;
  const a = b.dataset.a,
    v = b.dataset.v,
    m = S.m;
  unlock();
  const fx = {
    mode() {
      S.mode = v;
      save();
      render();
    },
    startSingle() {
      S.names = [$('#n0').value.trim() || tx('Pelaaja 1'), $('#n1').value.trim() || tx('Pelaaja 2')];
      newMatch(S.names[0], S.names[1]);
    },
    startTour() {
      const n = tourNames();
      if (n.length < 2) {
        $('#tpdup').textContent = tx('Lisää vähintään 2 pelaajaa');
        focusPlayer(S.tplayers.findIndex(x => !String(x).trim()));
        return;
      }
      if (duplicateName()) {
        refreshPlayerInfo();
        return;
      }
      S.tplayers = n; // drop empty rows
      S.t = { rounds: [drawRound(n)], champ: null };
      S.view = 'tour';
      save();
      render();
    },
    tpadd() {
      S.tplayers.push('');
      save();
      focusPlayer(S.tplayers.length - 1);
    },
    tpdel() {
      S.tplayers.splice(+v, 1);
      save();
      render();
    },
    toTourView() {
      S.view = 'tour';
      render();
    },
    resume() {
      S.view = 'match';
      render();
    },
    home() {
      if (m && m.done && !m.tref) S.m = null;
      S.view = 'home';
      save();
      render();
    },
    back() {
      if (m) m.running = false;
      S.view = m && m.tref ? 'tour' : 'home';
      save();
      render();
    },
    again() {
      newMatch(m.p[0].n, m.p[1].n);
    },
    clock() {
      if (m.done) return;
      if (!m.started) {
        m.started = true;
        wake();
        SND.start();
      }
      resetShot(m);
      m.running = true;
      save();
      render();
    },
    share() {
      shareOpen = true;
      shareMsg = '';
      render();
    },
    async install() {
      if (installEvent) {
        const ev = installEvent;
        installEvent = null; // the event can only be used once
        ev.prompt();
        try {
          await ev.userChoice;
        } catch (err) {}
        render();
      } else {
        installOpen = true;
        render();
      }
    },
    whatsnew() {
      whatsNewFrom = 'all'; // from Settings: show every release
      render();
    },
    closewhatsnew() {
      whatsNewFrom = null;
      S.seenVersion = APP_VERSION;
      save();
      render();
    },
    report() {
      reportOpen = true;
      reportMsg = '';
      render();
      const t = $('#bugtext');
      if (t) t.focus();
    },
    closereport() {
      reportOpen = false;
      reportMsg = '';
      render();
    },
    sendreport() {
      const desc = $('#bugtext').value,
        text = reportText(desc);
      const done = msg => {
        reportMsg = msg;
        render();
        const t = $('#bugtext');
        if (t) t.value = desc; // keep what was typed
      };
      const copy = () =>
        navigator.clipboard
          .writeText(text)
          .then(() => done('Kopioitu – liitä viestiin'))
          .catch(() => done('Jakaminen ei onnistunut tällä laitteella.'));
      // Share sheet on phones; must be called directly from the click.
      if (navigator.share)
        navigator
          .share({ title: 'Snooker Shoot Out', text })
          .then(() => {
            reportOpen = false;
            reportMsg = '';
            render();
          })
          .catch(err => {
            if (!err || err.name !== 'AbortError') copy(); // user cancelled → keep the dialog open
          });
      else copy();
    },
    closeinstall() {
      installOpen = false;
      render();
    },
    closeshare() {
      shareOpen = false;
      render();
    },
    golive() {
      startLive(false);
    },
    stoplive: stopLive,
    copy() {
      const u = v;
      try {
        navigator.clipboard.writeText(u).then(
          () => {
            shareMsg = 'Linkki kopioitu';
            render();
          },
          () => {
            shareMsg = 'Kopiointi estetty – kopioi linkki tekstistä';
            render();
          },
        );
      } catch (e) {
        shareMsg = 'Kopiointi estetty – kopioi linkki tekstistä';
        render();
      }
    },
    live: startLive,
    watch() {
      startWatch($('#wcode').value);
    },
    wsound() {
      wsnd = !wsnd;
      if (wsnd) {
        if (!S.set.snd) {
          S.set.snd = true;
          save();
        }
        SND.start();
      }
      render();
    },
    unwatch() {
      unwatchAll();
      S.view = 'home';
      render();
    },
    card() {
      if (+v !== m.cur) act('miss');
    },
    pot() {
      act('pot', +v);
    },
    redoff: redOff,
    redon: redOn,
    foul() {
      act('foul', +v);
    },
    miss() {
      act('miss');
    },
    undo,
    pause() {
      m.running = !m.running;
      save();
      render();
    },
    cancelviol() {
      resetShot(m);
      save();
      render();
    },
    swap() {
      m.p.reverse();
      save();
      render();
    },
    endask() {
      m.ask = true;
      render();
    },
    noend() {
      m.ask = false;
      render();
    },
    end() {
      m.ask = false;
      endFrame();
    },
    blue() {
      m.winner = +v;
      m.blue = true;
      save();
      render();
    },
    toTour() {
      const x = S.t.rounds[S.t.rounds.length - 1][m.tref.i];
      const flip = m.p[0].n !== x.a;
      x.sa = flip ? m.p[1].s : m.p[0].s;
      x.sb = flip ? m.p[0].s : m.p[1].s;
      x.w = m.p[m.winner].n === x.a ? 0 : 1;
      x.blue = !!m.blue;
      x.st = m.p.map(p => ({ n: p.n, s: p.s, hb: p.hb, fc: p.fc, tv: p.tv }));
      S.m = null;
      S.view = 'tour';
      save();
      render();
    },
    play() {
      const x = S.t.rounds[S.t.rounds.length - 1][+v];
      newMatch(x.a, x.b, { i: +v });
    },
    nextRound() {
      const r = S.t.rounds[S.t.rounds.length - 1],
        w = r.map(x => (x.w === 0 ? x.a : x.b));
      if (w.length === 1) S.t.champ = w[0];
      else S.t.rounds.push(drawRound(w));
      save();
      render();
    },
    mute() {
      S.set.snd = !S.set.snd;
      save();
      render();
    },
    test() {
      // Show the status after the spoken "Viisi" should have started, and again at the end.
      const show = () => {
        const e = $('#ast');
        if (e) e.textContent = audioState();
      };
      setTimeout(show, 1800);
      setTimeout(show, 7000);
      SND.start();
      [5, 4, 3, 2, 1].forEach((x, i) =>
        setTimeout(
          () => {
            SND.tick(x);
            if (x === 5) say('Viisi');
          },
          600 + i * 1000,
        ),
      );
      setTimeout(SND.expire, 5600);
    },
    defaults() {
      Object.assign(S.set, { frame: 10, sc1: 15, sc2: 10, split: 5, reds: 15 });
      save();
      render();
    },
  };
  fx[a] && fx[a]();
});

/** Numeric settings typed into a field (data-set="<key>"), including the volume slider. */
document.addEventListener('change', e => {
  const k = e.target.dataset.set;
  if (!k || e.target.dataset.chk) return;
  setSetting(k, parseInt(e.target.value));
  e.target.value = S.set[k]; // show the clamped value
});

/**
 * Stepper buttons: one step on press, then repeat while held (after 400 ms, every 100 ms).
 * Pointer events drive mouse and touch; a keyboard "click" (no pointer) steps once.
 */
let stepTimer = null,
  lastPointerStep = 0; // time of the last pointer-driven step, to ignore its follow-up click
const stopStepping = () => {
  clearTimeout(stepTimer);
  clearInterval(stepTimer);
  stepTimer = null;
};
const stepOnce = btn => {
  if (btn.disabled) return stopStepping();
  const k = btn.dataset.step;
  setSetting(k, S.set[k] + +btn.dataset.d);
};
document.addEventListener('pointerdown', e => {
  const btn = e.target.closest && e.target.closest('[data-step]');
  if (!btn || btn.disabled) return;
  e.preventDefault(); // keep focus off the button and avoid text selection on long press
  lastPointerStep = Date.now();
  stepOnce(btn);
  stopStepping();
  stepTimer = setTimeout(() => (stepTimer = setInterval(() => stepOnce(btn), 100)), 400);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'blur'])
  window.addEventListener(ev, stopStepping);
document.addEventListener('click', e => {
  const btn = e.target.closest && e.target.closest('[data-step]');
  if (!btn) return;
  // A click right after a pointer press was already handled on pointerdown.
  if (Date.now() - lastPointerStep > 800) stepOnce(btn);
});

/** Remember whether Settings is open (the toggle event does not bubble, so capture it). */
document.addEventListener(
  'toggle',
  e => {
    if (e.target.id === 'settings') settingsOpen = e.target.open;
  },
  true,
);

/** Checkbox settings (data-chk="<key>"). */
document.addEventListener('change', e => {
  const c = e.target.dataset.chk;
  if (!c) return;
  S.set[c] = e.target.checked;
  save();
  if (c === 'snd' && S.set.snd) SND.start();
});

/** Speech voice picker: store the choice for the current language and play a sample. */
document.addEventListener('change', e => {
  if (e.target.id !== 'voicesel') return;
  S.set.voices = S.set.voices || {};
  S.set.voices[S.lang] = e.target.value;
  save();
  say('Viimeinen minuutti');
});

/** Language picker. */
document.addEventListener('change', e => {
  if (e.target.id !== 'langsel') return;
  S.lang = e.target.value;
  save();
  render();
});

/** Resize a stepper value while typing. */
document.addEventListener('input', e => {
  if (e.target.matches && e.target.matches('.sval input')) fitValue(e.target);
});

/** Keep tournament player names while typing (no re-render, so focus stays). */
document.addEventListener('input', e => {
  const i = e.target.dataset.tp;
  if (i === undefined) return;
  S.tplayers[+i] = e.target.value;
  save();
  refreshPlayerInfo();
});

/**
 * Selects the whole name when a name field gets focus, so typing replaces it.
 * Deferred because some browsers (iOS Safari) place the caret after the focus event.
 */
document.addEventListener('focusin', e => {
  const el = e.target;
  if (!el.matches || !el.matches('#n0, #n1, [data-tp], .stpr input') || !el.value) return;
  setTimeout(() => {
    try {
      el.setSelectionRange(0, el.value.length);
    } catch (err) {
      el.select();
    }
  }, 0);
});

/** Enter in a player field moves to the next field, adding one after the last. */
document.addEventListener('keydown', e => {
  const i = e.target.dataset.tp;
  if (i === undefined || e.key !== 'Enter') return;
  e.preventDefault();
  const next = +i + 1;
  if (next >= S.tplayers.length) {
    S.tplayers.push('');
    save();
    focusPlayer(next);
  } else document.querySelector(`[data-tp="${next}"]`).focus();
});

/** Wake locks are released when the app is hidden; re-acquire when it returns. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.m && S.m.running) wake();
});
