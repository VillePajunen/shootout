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

/** HTML for the home screen: language, game/tournament setup, follow, settings. */
function homeView() {
  const s = S.set;
  return `<div class="top"><h1 style="margin:0">Snooker Shoot Out</h1><div class="row" style="flex:0 0 auto;gap:6px"><label class="langsel" data-notr><span class="sr">Kieli / Language</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><select id="langsel" aria-label="Kieli / Language">${LANGS.map(([c, n]) => `<option value="${c}" ${S.lang === c ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button data-a="share" style="flex:none">${live ? 'Jaa · live ' + esc(S.lc) : 'Jaa'}</button></div></div>
  <p id="summary" style="color:var(--mute);margin-top:-4px">${summaryText()}</p>
  <div class="card"><div class="seg" style="margin-bottom:14px"><button class="${S.mode === 'single' ? 'on' : ''}" data-a="mode" data-v="single">Yksittäinen peli</button><button class="${S.mode === 'tour' ? 'on' : ''}" data-a="mode" data-v="tour">Turnaus</button></div>
  ${
    S.mode === 'single'
      ? `<div class="row"><div><label for="n0">Pelaaja 1 (aloittaa)</label><input id="n0" value="${esc(S.names[0])}"></div><div><label for="n1">Pelaaja 2</label><input id="n1" value="${esc(S.names[1])}"></div></div><p class="note">Ratkaise aloittaja lagilla: kumpikin lyö valkoisen baulk-viivalta yläpäätyyn ja takaisin, lähemmäs alavallia jäänyt valitsee.</p><button class="pri" style="width:100%" data-a="startSingle">Aloita peli</button>`
      : `<label for="tn">Pelaajat, yksi per rivi (vähintään 2)</label><textarea id="tn" rows="6" style="width:100%;font:16px Barlow;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)">${esc(S.tnames)}</textarea><p class="note">Pudotuspeli, parit arvotaan joka kierrokselle uudelleen kuten ammattilaisturnauksessa. Pariton määrä → vapaa vuoro.</p><button class="pri" style="width:100%" data-a="startTour">${S.t && !S.t.champ ? 'Aloita uusi turnaus' : 'Arvo 1. kierros'}</button>${S.t && !S.t.champ ? '<button style="width:100%;margin-top:8px" data-a="toTourView">Jatka käynnissä olevaa turnausta</button>' : ''}`
  }
  </div>
  <div class="card"><h2>Seuraa peliä</h2><div class="row" style="align-items:end"><div><label for="wcode">Kirjaajan live-koodi</label><input id="wcode" maxlength="4" autocapitalize="off" autocomplete="off" value="${esc(wcode || '')}"></div><button class="pri" data-a="watch" style="flex:0 0 auto">Seuraa</button></div>${wmsg ? `<p class="note">${esc(wmsg)}</p>` : ''}</div>
  ${S.m && !S.m.done ? '<button style="width:100%;margin-bottom:14px" data-a="resume">Jatka keskeneräistä peliä</button>' : ''}
  <details class="card" id="settings" ${settingsOpen ? 'open' : ''}><summary style="cursor:pointer;font-weight:600;min-height:28px">Asetukset</summary>
  <div class="row" style="margin-top:12px">${[
    ['reds', 'Punaisia (1–15)'],
    ['frame', 'Framen pituus (min)'],
    ['split', 'Lyhyempi kello alkaa (min)'],
    ['sc1', 'Laukaisukello alussa (s)'],
    ['sc2', 'Laukaisukello lopussa (s)'],
  ]
    .map(
      ([k, l]) =>
        `<div><label for="s_${k}">${l}</label><input id="s_${k}" type="number" inputmode="numeric" min="1" value="${s[k]}" data-set="${k}"></div>`,
    )
    .join('')}</div>
  <div class="row" style="margin-top:12px;align-items:end">
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;color:var(--ink)"><input type="checkbox" style="width:22px;min-height:22px" data-chk="snd" ${s.snd ? 'checked' : ''}> Äänet</label>
    <label style="display:flex;gap:8px;align-items:center;min-height:44px;color:var(--ink)"><input type="checkbox" style="width:22px;min-height:22px" data-chk="voice" ${s.voice ? 'checked' : ''}> Puhutut ilmoitukset</label>
    <div><label for="vol" id="volLabel">Äänenvoimakkuus ${s.vol} %</label><input id="vol" type="range" min="10" max="100" step="10" value="${s.vol}" data-set="vol" style="padding:0"></div>
  </div>
  <button style="margin-top:10px" data-a="test">Testaa äänet</button> <span id="ast" class="note"></span>
  <button style="margin-top:10px" data-a="defaults">Palauta viralliset (15 punaista, 10 / 5 / 15 / 10)</button></details>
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
      S.tnames = $('#tn').value;
      const n = [
        ...new Set(
          S.tnames
            .split('\n')
            .map(x => x.trim())
            .filter(Boolean),
        ),
      ];
      if (n.length < 2) {
        $('#tn').focus();
        return;
      }
      S.t = { rounds: [drawRound(n)], champ: null };
      S.view = 'tour';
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
    red2() {
      act('red2');
    },
    redoff: redOff,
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
      setTimeout(() => {
        const e = $('#ast');
        if (e) e.textContent = audioState();
      }, 300);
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

/** Numeric settings (data-set="<key>"). */
document.addEventListener('change', e => {
  const k = e.target.dataset.set;
  if (!k) return;
  if (e.target.dataset.chk) return;
  let n = Math.max(1, parseInt(e.target.value) || 1);
  if (k === 'reds') n = Math.min(15, n);
  if (String(n) !== e.target.value) e.target.value = n; // show the clamped value
  S.set[k] = n;
  save();
  // Update only the texts that depend on settings. A full render() would rebuild the
  // form, closing the Settings section and interrupting the number input's arrows.
  const sum = $('#summary');
  if (sum) sum.textContent = tx(summaryText());
  const vol = $('#volLabel');
  if (vol) vol.textContent = tx('Äänenvoimakkuus ' + S.set.vol + ' %');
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

/** Language picker. */
document.addEventListener('change', e => {
  if (e.target.id !== 'langsel') return;
  S.lang = e.target.value;
  save();
  render();
});

/** Keep the tournament player list while typing. */
document.addEventListener('input', e => {
  if (e.target.id === 'tn') {
    S.tnames = e.target.value;
    save();
  }
});

/** Wake locks are released when the app is hidden; re-acquire when it returns. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.m && S.m.running) wake();
});
