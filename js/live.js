'use strict';
/**
 * live.js – live following through Firebase Realtime Database, and the share dialog.
 *
 * Data model: games/<4-char code> = { k: device id, t: server time, on: online,
 * st: match snapshot, tr: tournament snapshot }. The database rules
 * (database.rules.json) only allow the device that created a game to change it.
 * Everything received from Firebase is treated as untrusted and escaped.
 */

/** Firebase web config from config.js; live is disabled if missing. */
const CFG = window.FIREBASE_CONFIG || null;

/** Public URL of the app, used in QR codes (APP_URL overrides it in a store build). */
const baseUrl = () => window.APP_URL || location.origin + location.pathname;
// Follower (watch) state
let wsnd = false, // follower has turned sounds on
  wlastSec = null, // last countdown second that beeped
  wlastFl = null; // previous frame clock value, for the last-minute cue
// Firebase connection
let fdb = null, // firebase.database() instance
  srvOff = 0, // server clock offset (ms), so clocks agree across devices
  live = null; // ref games/<code> while this device is broadcasting
// Follower connection and last received data
let wref = null, // ref being followed
  wst = null, // followed match snapshot (+ ts)
  wtr = null, // followed tournament snapshot
  whost = false, // scorer is online
  wstale = false, // no update for 15 s
  wcode = null, // code being followed
  wmsg = ''; // follower error message
// Share dialog
let shareOpen = false,
  shareMsg = '';

/** Random device id, stored with each live game to prove who may update it. */
if (!S.hk) S.hk = Math.random().toString(36).slice(2, 12);

/** Lazily initialises Firebase. Returns the database, or null if live is not configured. */
function fb() {
  if (fdb) return fdb;
  if (!CFG || !CFG.databaseURL || !window.firebase) return null;
  try {
    if (!firebase.apps.length) firebase.initializeApp(CFG);
    fdb = firebase.database();
    fdb.ref('.info/serverTimeOffset').on('value', x => {
      srvOff = x.val() || 0;
    });
  } catch (e) {
    fdb = null;
  }
  return fdb;
}

/** Current time on the Firebase server clock (ms). */
const nowS = () => Date.now() + srvOff;

/** Reads a follow code from the URL hash (#w-abcd), as used in the follow QR code. */
const hashCode = () => {
  const x = /^#w-([a-z0-9]{4})$/.exec(location.hash || '');
  return x ? x[1] : null;
};

/** Removes undefined values, which Firebase rejects. */
const clean = o => JSON.parse(JSON.stringify(o));

/** Limits names to 24 characters to keep live payloads small. */
const cut = v => String(v ?? '').slice(0, 24);

/**
 * Publishes this device's current match and/or tournament to games/<code>.
 * Called on every save() and as a 5-second heartbeat from the clock loop.
 * Followers extrapolate the clocks between updates using the timestamp t.
 */
let lastPush = 0;
function pushLive() {
  if (!live) return;
  const m = S.m;
  let st = null,
    tr = null;
  if (m)
    st = {
      p: m.p.map(p => ({ n: cut(p.n), s: p.s, hb: p.hb })),
      cur: m.cur,
      fl: Math.round(m.frameLeft * 10) / 10,
      sl: Math.round(m.shotLeft * 10) / 10,
      run: m.running && !m.done,
      viol: !!m.viol,
      done: !!m.done,
      win: m.winner,
      reds: m.reds,
      ph: m.ph,
      nx: m.nx,
      brk: m.brk,
      bih: !!m.bih,
      lim: limit(m),
      rem: remain(m),
    };
  if (S.t && (!m || m.tref))
    tr = {
      champ: S.t.champ ? cut(S.t.champ) : null,
      r: S.t.rounds.map(rd =>
        rd.map(x => ({ a: cut(x.a), b: x.b ? cut(x.b) : null, w: x.w, sa: x.sa ?? null, sb: x.sb ?? null })),
      ),
    };
  lastPush = Date.now();
  live.set(clean({ k: S.hk, t: nowS(), on: true, st, tr })).catch(() => {});
}

/** Random 4-character code (no easily confused characters such as 0/o, 1/l/i). */
const genCode = () =>
  Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');

/**
 * Starts broadcasting. Picks a free code (or reuses one that is ours or older
 * than 6 hours), and marks the game offline automatically on disconnect.
 * @param {boolean} resume  reuse S.lc after a reload
 */
async function startLive(resume) {
  const db = fb();
  if (!db) {
    shareMsg =
      'Live ei ole vielä käytössä: Firebase-asetukset puuttuvat tiedostosta config.js (ks. OHJE.md).';
    render();
    return;
  }
  try {
    let c = resume && S.lc ? S.lc : null;
    for (let i = 0; !c && i < 6; i++) {
      const k = genCode();
      const v = (await db.ref('games/' + k).get()).val();
      if (!v || v.k === S.hk || nowS() - (v.t || 0) > 6 * 3600e3) c = k;
    }
    if (!c) throw 0;
    live = db.ref('games/' + c);
    live.child('on').onDisconnect().set(false);
    S.lc = c;
    S.liveOn = true;
    shareMsg = '';
    save();
    render();
  } catch (e) {
    live = null;
    shareMsg = 'Live-yhteys ei onnistunut. Tarkista verkkoyhteys ja yritä uudelleen.';
    render();
  }
}

/** Stops broadcasting and deletes the game from the database. */
async function stopLive() {
  try {
    if (live) {
      live.child('on').onDisconnect().cancel();
      await live.remove();
    }
  } catch (e) {}
  live = null;
  S.liveOn = false;
  S.lc = null;
  save();
  render();
}

/**
 * Follows a live game: subscribes to games/<code> and re-renders on every change.
 * Plays the follower's sound cues on state changes when sounds are on.
 */
function startWatch(code) {
  code = String(code || '')
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9]{4}$/.test(code)) {
    wmsg = 'Anna 4-merkkinen koodi';
    render();
    return;
  }
  const db = fb();
  if (!db) {
    wmsg = 'Live ei ole vielä käytössä: Firebase-asetukset puuttuvat (config.js).';
    render();
    return;
  }
  if (wref) wref.off();
  wcode = code;
  wst = null;
  wtr = null;
  whost = false;
  wmsg = '';
  S.view = 'watch';
  render();
  wref = db.ref('games/' + code);
  wref.on(
    'value',
    x => {
      const v = x.val();
      const prev = wst;
      whost = !!(v && v.on);
      wst = null;
      wtr = null;
      if (v) {
        wst = v.st && typeof v.st === 'object' ? Object.assign({}, v.st, { ts: N(v.t) }) : null;
        if (wsnd && wst && prev) {
          if (wst.viol && !prev.viol) SND.expire();
          if (wst.done && !prev.done) SND.end();
          if (N(wst.lim) < N(prev.lim) && !wst.done) SND.split();
          const scored = N(wst.p?.[0]?.s) + N(wst.p?.[1]?.s) > N(prev.p?.[0]?.s) + N(prev.p?.[1]?.s),
            turned = N(wst.cur) !== N(prev.cur);
          if (!wst.done && !prev.done) {
            if (scored && turned && wst.bih && !prev.bih) {
              SND.foul(); // foul: points to the opponent, who now has ball in hand
              SND.turn(0.3);
            } else if (turned) SND.turn();
            else if (scored) SND.pot();
          }
        }
        if (v.tr && typeof v.tr === 'object') {
          const r = Object.values(v.tr.r || {}).map(rd => Object.values(rd || {}));
          wtr = { champ: v.tr.champ || null, r };
        }
      }
      if (S.view === 'watch') render();
    },
    () => {
      wmsg = 'Seuranta katkesi';
      whost = false;
      if (S.view === 'watch') render();
    },
  );
}

/** Stops following and clears the #w-code from the URL. */
function unwatchAll() {
  if (wref) wref.off();
  wref = null;
  wst = null;
  wtr = null;
  try {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  } catch (e) {}
}

/** Coerces untrusted live data to a finite number (0 otherwise). */
const N = v => (Number.isFinite(+v) ? +v : 0);

/** HTML for the followed tournament bracket. */
function watchTour(t) {
  return `<div class="card"><h2>${t.champ ? 'Turnauksen voittaja: ' + esc(t.champ) : 'Turnaus'}</h2>${t.r
    .slice(0, 20)
    .map(
      (rd, ri) =>
        `<div class="tag">Kierros ${ri + 1}</div>${rd
          .slice(0, 64)
          .map(x => {
            if (!x || typeof x !== 'object') return '';
            const { a, b, w, sa, sb } = x;
            if (!b)
              return `<div class="m"><div class="who"><span class="w">${esc(a)}</span> <span class="note">vapaa vuoro</span></div></div>`;
            const c = i => (w === 0 || w === 1 ? (w === i ? 'w' : 'l') : '');
            return `<div class="m"><div class="who"><div class="${c(0)}">${esc(a)}</div><div class="${c(1)}">${esc(b)}</div></div><div class="r">${w === 0 || w === 1 ? N(sa) + '–' + N(sb) : '<span class="note">kesken</span>'}</div></div>`;
          })
          .join('')}`,
    )
    .reverse()
    .join('')}</div>`;
}

/**
 * Follower clock state, extrapolated from the last update: the scorer sends the
 * clocks with a server timestamp, and the follower counts down from there.
 * Used both when the view is rendered and by the 5 Hz loop, so a re-render after
 * an update shows the right values immediately (no flicker).
 */
function watchClock(w) {
  const el = w.run && !w.viol && whost ? Math.max(0, (nowS() - w.ts) / 1000) : 0,
    sl = Math.max(0, N(w.sl) - el),
    fl = Math.max(0, N(w.fl) - el),
    L = N(w.lim) || 15;
  return {
    sl,
    fl,
    offset: 691 * (1 - (w.viol ? 0 : sl / L)),
    color: sl <= 5 ? 'var(--bad)' : sl <= L / 2 ? 'var(--warn)' : 'var(--ink)',
    sc: w.done ? '–' : Math.ceil(sl),
    fc: fmt(fl),
  };
}

/** HTML for the read-only follower view. */
function watchView() {
  const top = `<div class="top"><button data-a="unwatch">‹ Valikko</button><small>Live · ${esc(wcode)}</small><button data-a="wsound" aria-pressed="${wsnd}" class="${wsnd ? '' : 'pri'}">${wsnd ? 'Äänet päällä' : 'Laita äänet päälle'}</button></div>`;
  if (wmsg) return top + `<div class="card" style="text-align:center"><p>${esc(wmsg)}</p></div>`;
  if (!whost && !wst && !wtr)
    return (
      top +
      `<div class="card" style="text-align:center"><h2>Odotetaan kirjaajaa…</h2><p class="note">Kirjaajalla pitää olla sovellus auki ja live päällä koodilla ${esc(wcode)}.</p></div>`
    );
  let h = top;
  if (!whost || wstale)
    h += `<div class="bih">Kirjaaja ei ole juuri nyt yhteydessä – tilanne voi olla vanha</div>`;
  if (wst) {
    const w = wst,
      p = Array.isArray(w.p) ? w.p.slice(0, 2) : Object.values(w.p || {}).slice(0, 2),
      cur = N(w.cur);
    const next = w.ph === 'red' ? 'punainen' : w.ph === 'color' ? 'väri' : COL[N(w.nx)] || '';
    const c = watchClock(w);
    h += `<div class="clock"><svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="110" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/><circle id="wring" class="ring" cx="120" cy="120" r="110" fill="none" style="stroke:${c.color};stroke-dashoffset:${c.offset}" stroke-width="12" stroke-linecap="round" stroke-dasharray="691"/></svg>
  <div class="in"><div class="sc" id="wsc">${c.sc}</div><div class="fc" id="wfc">${c.fc}</div><div class="lim">laukaisukello ${N(w.lim)} s</div></div></div>
  ${w.viol && !w.done ? '<div class="bih" style="background:var(--bad);color:#fff">Aikarike</div>' : ''}
  ${w.bih && !w.done && p[cur] ? `<div class="bih">Käsipallo: ${esc(p[cur].n)}</div>` : ''}
  ${w.done ? `<div class="bih">${(w.win === 0 || w.win === 1) && p[w.win] ? esc(p[w.win].n) + ' voitti' : 'Tasapeli – sininen pallo ratkaisee'}</div>` : ''}
  <div class="pl">${p.map((x, i) => `<div class="p ${i === cur && !w.done ? 'cur' : ''}"><div class="n">${esc(x.n)}</div><div class="s">${N(x.s)}</div><div class="b">${i === cur && N(w.brk) ? 'Breikki ' + N(w.brk) : N(x.hb) ? 'Paras ' + N(x.hb) : ''}</div></div>`).join('')}</div>
  <div class="info"><span>Punaisia <b>${N(w.reds)}</b></span><span>Pöydällä <b>${N(w.rem)}</b></span><span>Seuraavaksi <b>${esc(next)}</b></span></div>`;
  } else if (wtr)
    h += `<div class="card" style="text-align:center"><p>Ei käynnissä olevaa ottelua. Seuraava alkaa pian.</p></div>`;
  else
    h += `<div class="card" style="text-align:center"><p>Kirjaaja ei ole vielä aloittanut peliä.</p></div>`;
  if (wtr) h += watchTour(wtr);
  return h + `<p class="note" style="text-align:center">Vain katselu. Päivittyy kirjaajan laitteesta.</p>`;
}

/** Link that opens the follower view directly. */
const watchUrl = () => baseUrl() + '#w-' + S.lc;

/** HTML for the share dialog: app QR code and, when live, the follow QR code. */
function shareOv() {
  const box = (title, url, txt) =>
    `<div class="qrbox"><h2>${title}</h2><div class="qr" data-qr="${esc(url)}"></div><p class="note" style="overflow-wrap:anywhere">${esc(url)}</p>${txt}<button data-a="copy" data-v="${esc(url)}">Kopioi linkki</button></div>`;
  return `<div class="ov"><div class="card">
  ${box('Sovelluksen linkki', baseUrl(), '<p class="note">Skannaa ja lisää kotivalikkoon: iPhonessa Safari → Jaa → Lisää Koti-valikkoon, Androidilla Chrome → ⋮ → Lisää aloitusnäytölle.</p>')}
  ${
    live
      ? box(
          S.t && (!S.m || S.m.tref) ? 'Seuraa turnausta' : 'Seuraa peliä',
          watchUrl(),
          `<p class="code">${esc(S.lc)}</p><p class="note">Skannaa tai avaa linkki: seuranta aukeaa suoraan. Koodin voi myös syöttää valikossa.</p><button data-a="stoplive">Lopeta live</button> `,
        )
      : `<div class="qrbox"><h2>Seuraa peliä tai turnausta</h2><p class="note">Aloita live, niin muut voivat seurata tätä laitetta omalla puhelimellaan.</p><button class="pri" data-a="golive">Aloita live</button></div>`
  }
  ${shareMsg ? `<p class="note">${esc(shareMsg)}</p>` : ''}
  <button class="pri" style="width:100%;margin-top:12px" data-a="closeshare">Sulje</button></div></div>`;
}

/** Renders QR codes into every [data-qr] element (qrcode-generator, SVG output). */
function drawQR() {
  document.querySelectorAll('[data-qr]').forEach(el => {
    try {
      const q = qrcode(0, 'M');
      q.addData(el.dataset.qr);
      q.make();
      el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch (e) {
      el.textContent = 'QR-koodi ei latautunut – käytä linkkiä.';
    }
  });
}

/**
 * Follower clock loop (5 Hz): extrapolates the clocks from the last update,
 * detects a stale scorer and plays the countdown and last-minute cues.
 */
setInterval(() => {
  if (S.view !== 'watch' || !wst) return;
  const w = wst;
  const st = nowS() - w.ts > 15000;
  if (st !== wstale) {
    wstale = st;
    render();
    return;
  }
  const c = watchClock(w),
    sl = c.sl,
    fl = c.fl,
    r = $('#wring');
  if (!r) return;
  r.style.strokeDashoffset = String(c.offset);
  r.style.stroke = c.color;
  $('#wsc').textContent = c.sc;
  $('#wfc').textContent = c.fc;
  if (wsnd && w.run && !w.viol && !w.done && whost && !wstale) {
    const sec = Math.ceil(sl);
    if (sec <= 5 && sec > 0 && sec !== wlastSec) {
      wlastSec = sec;
      SND.tick(sec);
      if (sec === 5) say('Viisi');
    }
    if (wlastFl !== null && wlastFl > 60 && fl <= 60 && S.set.frame > 1) SND.lastMin();
  }
  wlastFl = fl;
}, 200);
