'use strict';
/**
 * match.js – single-frame Shoot Out match: rules, scoring, clocks and the match view.
 *
 * Rules implemented (WPBSA Shoot Out): one frame of 10 minutes, a 15 s shot
 * clock that drops to 10 s after 5 minutes, ball in hand after every foul,
 * at least 5 penalty points for a shot clock violation, and a blue ball
 * shoot-out on a draw. All times and the number of reds are configurable.
 */

// ---------------------------------------------------------------------------
// Match state

// ---------------------------------------------------------------------------

/**
 * Starts a new single-frame match and opens the match view.
 *
 * Match fields (S.m):
 *   p          two players: { n name, s score, hb highest break, fc fouls,
 *              fp foul points given away, pots, tv shot clock violations }
 *   cur        index of the player at the table (0/1)
 *   frameLeft  seconds left in the frame
 *   shotLeft   seconds left on the shot clock
 *   started    the clock has been started
 *   running    clocks are running (false = paused)
 *   bih        player at the table has ball in hand
 *   brk        current break
 *   reds       reds left on the table
 *   ph         phase: 'red' (red is on), 'color' (any colour after a red),
 *              'seq' (colours in order after the last red)
 *   nx         next colour value in the 'seq' phase (2 = yellow … 7 = black)
 *   hist       undo stack (JSON snapshots of scores and phase)
 *   done       frame finished; winner = 0/1, or null for a draw
 *   blue       draw was decided by a blue ball shoot-out
 *   tref       { i: match index } when the match belongs to the current tournament round
 *   viol       shot clock has expired and the violation is waiting for a decision
 *   ask        "end frame?" confirmation is open
 *   lastBeep   last countdown second that beeped (prevents double beeps)
 *
 * @param {string} a     player 1 (breaks off)
 * @param {string} b     player 2
 * @param {object} tref  tournament reference, or undefined for a single game
 */
function newMatch(a, b, tref) {
  const P = n => ({ n, s: 0, hb: 0, fc: 0, fp: 0, pots: 0, tv: 0 });
  S.m = {
    p: [P(a), P(b)],
    cur: 0,
    frameLeft: S.set.frame * 60,
    shotLeft: S.set.sc1,
    started: false,
    running: false,
    bih: false,
    brk: 0,
    reds: S.set.reds,
    ph: 'red',
    nx: 2,
    hist: [],
    done: false,
    winner: null,
    tref: tref ?? null,
    viol: false,
    lastBeep: null,
  };
  S.view = 'match';
  save();
  render();
}

/** Current shot clock limit: sc1 before the split point, sc2 after it. */
const limit = m => (S.set.frame * 60 - m.frameLeft < S.set.split * 60 ? S.set.sc1 : S.set.sc2);

/** Pushes an undo snapshot of everything a scoring action can change. */
const snap = m =>
  m.hist.push(
    JSON.stringify({ p: m.p, cur: m.cur, bih: m.bih, brk: m.brk, reds: m.reds, ph: m.ph, nx: m.nx }),
  );

/**
 * Is a pot of value v legal in the current phase? (strict red–colour sequence)
 * After a red, a colour is on; another red can only mean a second red potted on
 * the same shot, so the red button stays active for that.
 */
const allowed = (m, v) =>
  m.ph === 'red' ? v === 1 : m.ph === 'color' ? v > 1 || (v === 1 && m.reds > 0) : v === m.nx;

/** Ball names by value (Finnish source strings; translated at render). */
const COL = ['', 'punainen', 'keltainen', 'vihreä', 'ruskea', 'sininen', 'pinkki', 'musta'];

/**
 * Points still available on the table: 8 per red (red + black), plus the
 * colour owed after a potted red, plus the remaining colours in sequence.
 */
const remain = m => {
  let c = 0;
  for (let v = m.ph === 'seq' ? m.nx : 2; v <= 7; v++) c += v;
  return m.reds * 8 + (m.ph === 'color' ? 7 : 0) + c;
};

/**
 * Ends the 'colour' phase (after a colour is potted, missed or fouled):
 * back to reds if any are left, otherwise start the colour sequence at yellow.
 */
const afterColour = m => {
  if (m.ph === 'color') {
    m.ph = m.reds > 0 ? 'red' : 'seq';
    m.nx = 2;
  }
};

/** Restarts the shot clock and clears a pending violation. */
function resetShot(m) {
  m.shotLeft = limit(m);
  m.viol = false;
  m.lastBeep = null;
}

/**
 * Applies one scoring action to the current match.
 *   'pot'   v points potted by the player at the table (must be legal)
 *   'miss'  no pot, turn passes to the opponent
 *   'foul'  v penalty points to the opponent, who gets ball in hand
 * Scoring is only possible after the frame has been started. Every action records an undo snapshot,
 * advances the ball sequence and resets the shot clock.
 * Potting the black in the colour sequence ends the frame.
 */
function act(type, v) {
  const m = S.m;
  if (m.done || !m.started) return; // scoring is locked until the frame is started
  if (type === 'pot' && !allowed(m, v)) return;
  if (!m.started) {
    m.started = true;
    m.running = true;
    wake();
    SND.start();
  }
  snap(m);
  const o = 1 - m.cur;
  if (type === 'pot') {
    m.p[m.cur].s += v;
    m.brk += v;
    m.bih = false;
    m.p[m.cur].pots++;
    m.p[m.cur].hb = Math.max(m.p[m.cur].hb, m.brk);
    if (m.ph === 'red') {
      m.reds--;
      m.ph = 'color';
    } else if (m.ph === 'color' && v === 1) {
      m.reds--; // another red on the same shot; a colour is still on
    } else if (m.ph === 'color') afterColour(m);
    else m.nx++;
  }
  if (type === 'miss') {
    afterColour(m);
    m.cur = o;
    m.brk = 0;
    m.bih = false;
  }
  if (type === 'foul') {
    SND.foul();
    const f = m.p[m.cur];
    f.fc++;
    f.fp += v;
    if (m.viol) f.tv++;
    afterColour(m);
    m.p[o].s += v;
    m.cur = o;
    m.brk = 0;
    m.bih = true;
  }
  resetShot(m);
  m.running = true;
  if (m.ph === 'seq' && m.nx > 7) {
    endFrame();
    return;
  }
  // Audible confirmation that the shot clock restarted: a quiet tick after a pot,
  // a double click when the turn passes (after the foul sound for a foul).
  if (type === 'pot') SND.pot();
  else if (type === 'miss') SND.turn();
  else if (type === 'foul') SND.turn(0.3);
  save();
  render();
}

/** Can a red be removed without scoring (reds counter −)? */
const canRedOff = m => m.started && !m.done && m.reds > 0 && m.ph !== 'seq';

/** Can a removed red be put back (reds counter +)? Not once the colour sequence is under way. */
const canRedOn = m => m.started && !m.done && m.reds < S.set.reds && (m.ph !== 'seq' || m.nx === 2);

/** Reds counter −: a red left the table without scoring (e.g. potted in a foul). */
function redOff() {
  const m = S.m;
  if (!canRedOff(m)) return;
  snap(m);
  m.reds--;
  if (m.reds === 0 && m.ph === 'red') {
    m.ph = 'seq';
    m.nx = 2;
  }
  save();
  render();
}

/** Reds counter +: corrects the count by putting a red back. */
function redOn() {
  const m = S.m;
  if (!canRedOn(m)) return;
  snap(m);
  m.reds++;
  if (m.ph === 'seq') m.ph = 'red'; // a red is on again
  save();
  render();
}

/** Reverts the last scoring action. Clocks are not rewound. */
function undo() {
  const m = S.m;
  const h = m.hist.pop();
  if (!h) return;
  Object.assign(m, JSON.parse(h));
  resetShot(m);
  save();
  render();
}

/** Finishes the frame and decides the winner (null = draw → blue ball shoot-out). */
function endFrame() {
  const m = S.m;
  m.done = true;
  m.running = false;
  const [a, b] = m.p;
  m.winner = a.s > b.s ? 0 : b.s > a.s ? 1 : null;
  SND.end();
  buzz([300, 100, 300]);
  save();
  render();
}

// ---------------------------------------------------------------------------
// Clock loop (10 Hz)
//
// Uses real elapsed time (performance.now) so the clocks stay accurate even if
// the browser throttles timers. Fires the split, last-minute and countdown cues,
// flags shot clock violations and ends the frame when time runs out.

// ---------------------------------------------------------------------------
let last = performance.now();
setInterval(() => {
  const now = performance.now(),
    dt = (now - last) / 1000;
  last = now;
  const m = S.m;
  if (S.view !== 'match' || !m || !m.running || m.done) return;
  const before = S.set.frame * 60 - m.frameLeft;
  m.frameLeft -= dt;
  if (before < S.set.split * 60 && S.set.frame * 60 - m.frameLeft >= S.set.split * 60) {
    SND.split();
    toast('Laukaisukello nyt ' + S.set.sc2 + ' s');
  }
  if (m.frameLeft + dt > 60 && m.frameLeft <= 60 && S.set.frame > 1) {
    SND.lastMin();
    toast('Viimeinen minuutti');
  }
  if (!m.viol) {
    m.shotLeft -= dt;
    const sec = Math.ceil(m.shotLeft);
    if (sec <= 5 && sec > 0 && m.lastBeep !== sec) {
      m.lastBeep = sec;
      SND.tick(sec);
      if (sec === 5) say('Viisi');
    }
    if (m.shotLeft <= 0) {
      m.shotLeft = 0;
      m.viol = true;
      SND.expire();
      buzz(500);
      render();
    }
  }
  if (m.frameLeft <= 0) {
    m.frameLeft = 0;
    endFrame();
    return;
  }
  tick();
}, 100);

/** Updates the clock display. Saves every ~2 s and sends a live heartbeat every 5 s. */
let saveT = 0;
function tick() {
  const m = S.m,
    L = limit(m),
    r = $('#ring');
  if (!r) return;
  const f = m.viol ? 0 : m.shotLeft / L;
  r.style.strokeDashoffset = String(691 * (1 - f));
  r.style.stroke = m.shotLeft <= 5 ? 'var(--bad)' : m.shotLeft <= L / 2 ? 'var(--warn)' : 'var(--ink)';
  if (m.started) $('#sc').textContent = Math.ceil(m.shotLeft); // before the start it shows "Aloita frame"
  $('#fc').textContent = fmt(m.frameLeft);
  $('#lim').textContent = tx('laukaisukello ' + L + ' s');
  if (++saveT % 20 === 0) save();
  else if (Date.now() - lastPush > 5000) pushLive();
}

/** Shows a short message under the clock for 3 seconds. */
let tt;
function toast(t) {
  const e = $('#toast');
  if (!e) return;
  e.textContent = tx(t);
  e.hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => (e.hidden = true), 3000);
}

// ---------------------------------------------------------------------------
// Match view

// ---------------------------------------------------------------------------

/** HTML for the scoring screen. */
function matchView() {
  const m = S.m,
    L = limit(m),
    rem = remain(m),
    diff = Math.abs(m.p[0].s - m.p[1].s),
    lo = m.p[0].s < m.p[1].s ? 0 : 1,
    need = diff > rem;
  const pl = m.p
    .map(
      (p, i) =>
        `<button class="p ${i === m.cur && !m.done ? 'cur' : ''}" data-a="card" data-v="${i}" ${m.done || !m.started ? 'disabled' : ''} aria-label="${i === m.cur ? esc(p.n) + ' lyö' : 'Vuoro pelaajalle ' + esc(p.n)}"><div class="n">${esc(p.n)}</div><div class="s">${p.s}</div><div class="b">${i === m.cur && m.brk ? 'Breikki ' + m.brk : p.hb ? 'Paras ' + p.hb : ''}</div><div class="hint">${i === m.cur ? 'Lyö nyt' : 'Napauta: vuoro tälle'}</div></button>`,
    )
    .join('');
  // Scoring is locked until the frame has been started with the "Aloita frame" button.
  const dis = m.done || !m.started ? 'disabled' : '';
  return `<div class="top"><button data-a="back">‹ ${S.m.tref ? 'Turnaus' : 'Valikko'}</button><small>${m.started ? (m.running ? 'Käynnissä' : 'Tauko') : 'Valmis'}</small><button data-a="share">${live ? 'Jaa · live ' + esc(S.lc) : 'Jaa'}</button><button data-a="mute" aria-pressed="${S.set.snd}">${S.set.snd ? 'Ääni päällä' : 'Mykistetty'}</button></div>
  <div class="clock${m.started ? '' : ' idle'}" data-a="clock" role="button" aria-label="${m.started ? 'Nollaa laukaisukello' : 'Aloita frame'}">
    <svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="110" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/><circle id="ring" class="ring" cx="120" cy="120" r="110" fill="none" stroke="var(--ink)" stroke-width="12" stroke-linecap="round" stroke-dasharray="691" stroke-dashoffset="0"/></svg>
    <div class="in"><div class="sc${m.started ? '' : ' start'}" id="sc">${m.started ? Math.ceil(m.shotLeft) : 'Aloita frame'}</div><div class="fc" id="fc">${fmt(m.frameLeft)}</div><div class="lim" id="lim">laukaisukello ${L} s</div></div>
  </div>
  <div id="toast" class="bih" hidden></div>
  ${m.bih && !m.done ? `<div class="bih">Käsipallo: ${esc(m.p[m.cur].n)}</div>` : ''}
  <div class="pl">${pl}</div>
  <div class="info"><span class="redc">Punaisia <button class="mini" data-a="redoff" aria-label="Poista punainen ilman pisteitä" ${canRedOff(m) ? '' : 'disabled'}>−</button><b>${m.reds}</b><button class="mini" data-a="redon" aria-label="Palauta punainen" ${canRedOn(m) ? '' : 'disabled'}>+</button></span><span>Pöydällä <b>${rem}</b></span><span>Ero <b>${diff}</b></span></div>
  ${need ? `<div class="note" style="text-align:center;margin:-4px 0 8px">${esc(m.p[lo].n)} tarvitsee snookereita</div>` : ''}
  <div class="tag">Seuraavaksi: <b>${m.ph === 'red' ? 'punainen' : m.ph === 'color' ? 'väri' : COL[m.nx]}</b> (${esc(m.p[m.cur].n)})</div>
  <div class="balls">${BALLS.map(([v, c, t]) => `<button class="ball" ${dis || (allowed(m, v) ? '' : 'disabled')} style="background:${c};color:${t}" data-a="pot" data-v="${v}" aria-label="${v} pistettä">${v}</button>`).join('')}</div>
  <div class="tag">Virhe – pisteet ja käsipallo vastustajalle</div>
  <div class="fouls">${[4, 5, 6, 7].map(v => `<button ${dis} data-a="foul" data-v="${v}">+${v}</button>`).join('')}</div>
  <div class="acts">
    <button ${dis} data-a="miss">Ohi / vaihto</button>
    <button ${dis || (!m.started ? 'disabled' : '')} data-a="pause">${m.running ? 'Tauko' : 'Jatka'}</button>
    <button ${m.hist.length ? '' : 'disabled'} data-a="undo">Kumoa</button>
  </div>
  <div class="row" style="margin-top:10px"><button ${dis} data-a="endask">Päätä frame</button><button data-a="swap" ${m.started ? 'disabled' : ''}>Vaihda aloittaja</button></div>
  <p class="note">Paina Aloita frame aloituslyönnin hetkellä. Sen jälkeen kellon napautus nollaa laukaisukellon (esim. pallon siivous). Pussitus, ohi ja virhe nollaavat sen automaattisesti. Vuoron voi vaihtaa myös napauttamalla vastustajan korttia. Jokaisessa lyönnissä pallon on osuttava valliin tai mentävä pussiin, muuten virhe.</p>
  <p class="note" style="text-align:center"><button class="link" data-a="report">Ilmoita viasta</button></p>`;
}

/** Rows of the end-of-frame statistics table: [label, player field]. */
const statRows = [
  ['Paras breikki', 'hb'],
  ['Pussitukset', 'pots'],
  ['Virheet', 'fc'],
  ['Virhepisteet vastustajalle', 'fp'],
  ['Aikarikkeet', 'tv'],
];
const statTable = m =>
  `<table class="st"><thead><tr><th></th>${m.p.map(p => `<th>${esc(p.n)}</th>`).join('')}</tr></thead><tbody>${statRows.map(([l, k]) => `<tr><td>${l}</td>${m.p.map(p => `<td>${p[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/**
 * HTML for the modal layer: share dialog, shot clock violation, end-frame
 * confirmation, or the result (with blue ball shoot-out for a draw).
 */
function overlay() {
  if (shareOpen) return shareOv();
  if (installOpen) return installOv();
  if (reportOpen) return reportOv();
  if (whatsNewFrom && S.view === 'home') return whatsNewOv();
  const m = S.m;
  if (S.view !== 'match' || !m) return '';
  if (m.viol && !m.done)
    return `<div class="ov"><div class="card flash"><h2>Aikarike</h2><p>${esc(m.p[m.cur].n)} ylitti laukaisukellon. Vähintään 5 pistettä tai pelattavan pallon arvo vastustajalle.</p><div class="fouls">${[5, 6, 7].map(v => `<button data-a="foul" data-v="${v}">+${v}</button>`).join('')}<button data-a="cancelviol">Ei rikettä</button></div></div></div>`;
  if (m.ask)
    return `<div class="ov"><div class="card"><h2>Päätetäänkö frame?</h2><p>Esim. kaikki pallot pussitettu tai luovutus.</p><div class="row"><button data-a="noend">Peruuta</button><button class="pri" data-a="end">Päätä</button></div></div></div>`;
  if (m.done) {
    const [a, b] = m.p;
    if (m.winner === null)
      return `<div class="ov"><div class="card"><h2>Tasapeli ${a.s}–${b.s}</h2>${statTable(m)}<p>Sininen pallo ratkaisee: kumpikin lyö sinisen D:stä vuorotellen. Kuka voitti?</p><div class="row">${m.p.map((p, i) => `<button class="pri" data-a="blue" data-v="${i}">${esc(p.n)}</button>`).join('')}</div></div></div>`;
    return `<div class="ov"><div class="card"><h2>${esc(m.p[m.winner].n)} voitti</h2><p class="champ" style="padding:6px 0">${a.s} – ${b.s}</p>${m.blue ? '<p class="note">Ratkaistu sinisellä pallolla</p>' : ''}${statTable(m)}<div class="row">${m.tref ? '<button class="pri" data-a="toTour">Tallenna turnaukseen</button>' : '<button data-a="again">Uusi peli</button><button class="pri" data-a="home">Valikko</button>'}</div></div></div>`;
  }
  return '';
}
