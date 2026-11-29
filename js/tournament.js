'use strict';
/**
 * tournament.js – knockout tournament with a fresh random draw every round,
 * as in the professional Shoot Out.
 *
 * Tournament state (S.t): { rounds: [[match, …], …], champ: name | null }
 */

/** Returns a shuffled copy of an array (Fisher–Yates). */
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Draws a random knockout round. With an odd number of players the last one
 * gets a bye (b = null, w = 0, i.e. advances automatically).
 * Match fields: a, b player names; w winner index (0/1) or null;
 * sa, sb final scores; blue decided by blue ball; st per-player stats.
 */
function drawRound(names) {
  const s = shuffle(names),
    r = [];
  for (let i = 0; i < s.length; i += 2) {
    r.push(s[i + 1] === undefined ? { a: s[i], b: null, w: 0 } : { a: s[i], b: s[i + 1], w: null });
  }
  return r;
}

/** Round title by number of players left. */
const roundName = n =>
  n === 2 ? 'Finaali' : n <= 4 ? 'Välierät' : n <= 8 ? 'Puolivälierät' : n + ' pelaajan kierros';

/**
 * HTML for the tournament screen: current and past rounds, a button to draw
 * the next round when all matches are finished, and aggregated statistics.
 */
function tourView() {
  const t = S.t,
    r = t.rounds[t.rounds.length - 1],
    allDone = r.every(x => x.w !== null);
  const cnt = r.reduce((n, x) => n + (x.b ? 2 : 1), 0);
  let h = `<div class="top"><button data-a="home">‹ Valikko</button><small>Satunnainen arvonta</small><button data-a="share">${live ? 'Jaa · live ' + esc(S.lc) : 'Jaa'}</button></div><h1>${t.champ ? 'Turnaus päättyi' : roundName(cnt)}</h1>`;
  if (t.champ) h += `<div class="card champ">🏆 ${esc(t.champ)}</div>`;
  h += t.rounds
    .map(
      (rd, ri) =>
        `<div class="card"><h2>${ri === t.rounds.length - 1 && !t.champ ? 'Nykyinen kierros' : 'Kierros ' + (ri + 1)}</h2>${rd
          .map((x, mi) => {
            if (!x.b)
              return `<div class="m"><div class="who"><span class="w">${esc(x.a)}</span> <span class="note">vapaa vuoro</span></div></div>`;
            const cls = i => (x.w === null ? '' : x.w === i ? 'w' : 'l');
            return `<div class="m"><div class="who"><div class="${cls(0)}">${esc(x.a)}</div><div class="${cls(1)}">${esc(x.b)}</div></div>${x.w !== null ? `<div class="r">${x.sa}–${x.sb}${x.blue ? ' (sin.)' : ''}</div>` : ri === t.rounds.length - 1 ? `<button class="pri" data-a="play" data-v="${mi}">Pelaa</button>` : ''}</div>`;
          })
          .join('')}</div>`,
    )
    .reverse()
    .join('');
  const ag = {};
  t.rounds.flat().forEach(x => {
    (x.st || []).forEach((p, i) => {
      const a = (ag[p.n] = ag[p.n] || { n: p.n, g: 0, w: 0, s: 0, hb: 0, fc: 0, tv: 0 });
      a.g++;
      a.w += x.w === i ? 1 : 0;
      a.s += p.s;
      a.hb = Math.max(a.hb, p.hb);
      a.fc += p.fc;
      a.tv += p.tv;
    });
  });
  const L = Object.values(ag).sort((a, b) => b.hb - a.hb || b.w - a.w);
  if (L.length) {
    const top = L[0];
    h += `<div class="card"><h2>Tilastot</h2>${top.hb ? `<p>Turnauksen paras breikki: <b>${top.hb}</b> – ${esc(top.n)}</p>` : ''}<div class="scroll"><table class="st"><thead><tr><th>Pelaaja</th><th>Ott.</th><th>Voit.</th><th>Pisteet</th><th>Paras</th><th>Virheet</th><th>Aikar.</th></tr></thead><tbody>${L.map(a => `<tr><td>${esc(a.n)}</td><td>${a.g}</td><td>${a.w}</td><td>${a.s}</td><td>${a.hb}</td><td>${a.fc}</td><td>${a.tv}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  if (allDone && !t.champ)
    h = h.replace(
      '</h1>',
      '</h1><button class="pri" style="width:100%;margin-bottom:14px" data-a="nextRound">' +
        (r.length === 1 ? 'Julista voittaja' : 'Arvo seuraava kierros') +
        '</button>',
    );
  return h;
}
