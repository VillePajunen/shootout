'use strict';
/**
 * audio.js – sound effects, speech announcements, vibration and screen wake lock.
 *
 * Sounds are generated with the Web Audio API (no audio files). iOS needs
 * several workarounds, see unlock().
 */

/** Shared Web Audio context, created on the first user interaction. */
let ac = null;

/**
 * A 0.1 s silent WAV file as a data URI.
 * Playing it on a loop through an <audio> element puts iOS into "playback"
 * mode, so Web Audio beeps are heard even when the phone is in silent mode.
 */
const silentWav = (() => {
  const n = 4410,
    b = new ArrayBuffer(44 + n * 2),
    d = new DataView(b),
    w = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  d.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true);
  d.setUint16(22, 1, true);
  d.setUint32(24, 44100, true);
  d.setUint32(28, 88200, true);
  d.setUint16(32, 2, true);
  d.setUint16(34, 16, true);
  w(36, 'data');
  d.setUint32(40, n * 2, true);
  let s = '';
  new Uint8Array(b).forEach(x => (s += String.fromCharCode(x)));
  return 'data:audio/wav;base64,' + btoa(s);
})();

/** keep: the looping silent <audio> element. spoke: speech synthesis unlocked. */
let keep = null,
  spoke = false;

/**
 * Unlocks audio on mobile browsers. Must run inside a user gesture (tap/click):
 * sets the iOS audio session to playback, starts the silent loop, resumes the
 * AudioContext and primes speech synthesis with an empty utterance.
 */
const unlock = () => {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch (e) {}
  try {
    if (!keep) {
      keep = new Audio(silentWav);
      keep.loop = true;
      keep.setAttribute('playsinline', '');
      keep.volume = 0.01;
    }
    if (keep.paused) keep.play().catch(() => {});
  } catch (e) {}
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    ac = ac || new C();
    if (ac.state !== 'running') ac.resume();
    const b = ac.createBuffer(1, 1, 22050),
      src = ac.createBufferSource();
    src.buffer = b;
    src.connect(ac.destination);
    src.start(0);
  } catch (e) {}
  try {
    if (!spoke && window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
      spoke = true;
    }
  } catch (e) {}
};

/** Human-readable audio status, shown by the "Test sounds" button. */
const audioState = () => {
  const en = S.lang !== 'fi',
    a = ac ? ac.state : en ? 'not created' : 'ei luotu';
  return (
    (en ? 'Sound: ' : 'Ääni: ') +
    (a === 'running' ? (en ? 'working' : 'toimii') : a) +
    (keep && !keep.paused ? (en ? ' · iOS unlock on' : ' · iOS-avaus päällä') : '')
  );
};

/**
 * Plays a single tone.
 * @param {number} f     frequency in Hz
 * @param {number} d     duration in seconds
 * @param {string} type  oscillator wave type
 * @param {number} at    delay from now in seconds (for sequences)
 */
const tone = (f, d, type = 'square', at = 0) => {
  if (!S.set.snd) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    ac = ac || new C();
    if (ac.state !== 'running') ac.resume();
    const t = ac.currentTime + at,
      o = ac.createOscillator(),
      g = ac.createGain(),
      v = (S.set.vol / 100) * 0.5;
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.01);
    g.gain.setValueAtTime(v, t + d - 0.03);
    g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + d + 0.02);
  } catch (e) {}
};

/** Speaks a (Finnish source) phrase in the current language, if voice is enabled. */
/**
 * Speaks a phrase after a delay, so it does not overlap the tone that announces it.
 * @param {string} t   Finnish source phrase
 * @param {number} ms  delay in milliseconds (the length of the preceding tones)
 */
const sayAfter = (t, ms) => setTimeout(() => say(t), ms);

const say = t => {
  if (!S.set.snd || !S.set.voice) return;
  try {
    const u = new SpeechSynthesisUtterance(tx(t));
    u.lang = S.lang === 'fi' ? 'fi-FI' : 'en-GB';
    u.volume = S.set.vol / 100;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch (e) {}
};

/**
 * All sound cues used by the app. Each is a short tone pattern, some with speech.
 * Speech starts only after the tones have finished, so both are audible.
 */
const SND = {
  start() {
    tone(880, 0.15);
    tone(1320, 0.25, 'square', 0.17);
  },
  tick(sec) {
    tone(sec <= 2 ? 1250 : 900, 0.09);
  },
  expire() {
    tone(220, 0.9, 'sawtooth');
    tone(165, 0.9, 'sawtooth');
    sayAfter('Aika', 1000);
  },
  split() {
    tone(660, 0.18);
    tone(880, 0.18, 'square', 0.22);
    sayAfter('Laukaisukello ' + S.set.sc2 + ' sekuntia', 500);
  },
  lastMin() {
    [0, 0.25, 0.5].forEach(a => tone(990, 0.15, 'square', a));
    sayAfter('Viimeinen minuutti', 750);
  },
  end() {
    tone(523, 0.35, 'sawtooth');
    tone(392, 0.35, 'sawtooth', 0.38);
    tone(262, 0.9, 'sawtooth', 0.76);
    sayAfter('Frame päättyi', 1800);
  },
  foul() {
    tone(300, 0.25, 'triangle');
  },
};

/** Vibrates the device (Android only; iOS and desktop ignore it). */
const buzz = ms => {
  try {
    navigator.vibrate && navigator.vibrate(ms);
  } catch (e) {}
};

/** Screen wake lock: keeps the display on during a match where supported. */
let lock = null;
const wake = async () => {
  try {
    lock = await navigator.wakeLock.request('screen');
  } catch (e) {}
};
