// WELLapps: eine eigene, kleine Melodie — im Code erzeugt, nicht geladen.
//
//   import { melodie } from './melodie.mjs';
//   melodie({ seed: 3, dauer: 12.5, ziel: '/tmp/m.wav' });
//
//   node tools/social/wellapps/melodie.mjs --seed 3 --dauer 12 --out /tmp/m.wav   (zum Anhoeren)
//
// --- Warum selbst gemacht ------------------------------------------------------------
//
// Fremde Musik hat in einem kommerziellen Beitrag nichts zu suchen (dieselbe Regel
// wie bei Mahjong: Chart- und Trending-Sounds sind nur fuer private Posts
// lizenziert). Ein Musikdienst kostet und klingt jedes Mal anders. Diese paar
// Zeilen Synthesizer sind dagegen eigen, kostenlos und reproduzierbar: gleicher
// Seed, gleiche Melodie. Tonquelle im Beiblatt: `synth`.
//
// --- Was erklingt ----------------------------------------------------------------
//
// Fröhlicher Vier-Takt-Loop in Dur, 112–128 Schlaege/min:
//   Lead     Pulswelle mit Vibrato und Echo — die Melodie, aus der Dur-Pentatonik,
//            auf betonten Zaehlzeiten immer ein Akkordton (darum klingt sie „richtig“)
//   Akkorde  weiche Saegezahn-Arpeggien (gefiltert)
//   Bass     Grundton in Achteln, Oktavsprung
//   Beat     Kick auf jedem Schlag, Klatscher auf 2 und 4, Hi-Hat auf den Offbeats
// Der Seed waehlt Tonart, Tempo, Akkordfolge, Rhythmus und Melodie — es gibt also
// viele Varianten, aber jede ist wiederholbar. Pegel: Spitze −1 dBFS; die
// Lautheit gleicht der Reel-Generator mit ffmpeg (loudnorm) an.

import { writeFileSync } from 'node:fs';

const RATE = 44100;

/** Kleiner, reproduzierbarer Zufall (mulberry32). */
function wuerfel(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Akkordfolgen in Stufen der Dur-Tonleiter (0 = I, 4 = V, 5 = vi, 3 = IV)
const FOLGEN = [[0, 4, 5, 3], [5, 3, 0, 4], [0, 3, 5, 4], [0, 5, 3, 4], [3, 4, 0, 0]];
const DUR = [0, 2, 4, 5, 7, 9, 11];
const PENTA = [0, 2, 4, 7, 9];
// Rhythmen der Melodie je Takt: 8 Achtel, 1 = Ton, 0 = Pause, 2 = gehalten
const RHYTHMEN = [
  [1, 0, 1, 1, 0, 1, 1, 0], [1, 1, 0, 1, 1, 0, 1, 2], [1, 2, 1, 0, 1, 1, 1, 0],
  [1, 0, 1, 2, 1, 0, 1, 1], [1, 1, 1, 0, 1, 2, 0, 1],
];

function stufeAkkord(grund, stufe) {
  // Dreiklang aus der Tonleiter: Stufe, Terz, Quinte (als MIDI-Noten)
  return [0, 2, 4].map((k) => {
    const i = stufe + k;
    return grund + DUR[i % 7] + 12 * Math.floor(i / 7);
  });
}

export function partitur(seed) {
  const z = wuerfel(seed + 17);
  const grund = 57 + [0, 2, 3, 5, 7][Math.floor(z() * 5)]; // A, H, C, D, E (Dur)
  const bpm = 112 + Math.floor(z() * 5) * 4;
  const folge = FOLGEN[Math.floor(z() * FOLGEN.length)];
  const rh = [0, 1].map(() => RHYTHMEN[Math.floor(z() * RHYTHMEN.length)]);
  // Melodie: Motiv fuer zwei Takte, im 3./4. Takt abgewandelt wiederholt.
  const tonvorrat = [];
  for (let o = 0; o < 2; o++) for (const p of PENTA) tonvorrat.push(grund + 12 + 12 * o + p);
  let pos = 2 + Math.floor(z() * 3);
  const motiv = [];
  for (let takt = 0; takt < 4; takt++) {
    const akk = stufeAkkord(grund + 12, folge[takt]).flatMap((n) => [n, n + 12]);
    const r = rh[takt % 2];
    for (let s = 0; s < 8; s++) {
      if (r[s] !== 1) { motiv.push(r[s] === 2 ? 'halt' : null); continue; }
      if (takt >= 2 && takt % 2 === 0 && s < 4 && motiv[s] && motiv[s] !== 'halt' && z() < 0.7) {
        motiv.push(motiv[s]); // Wiederholung — das macht es eingaengig
        continue;
      }
      pos = Math.max(0, Math.min(tonvorrat.length - 1, pos + [-2, -1, -1, 1, 1, 2][Math.floor(z() * 6)]));
      let n = tonvorrat[pos];
      if (s % 4 === 0) {
        // betonte Zeit: naechster Akkordton
        n = akk.reduce((b, a) => (Math.abs(a - n) < Math.abs(b - n) ? a : b), akk[0]);
      }
      motiv.push(n);
    }
  }
  // Schluss des Loops auf dem Grundton
  motiv[31] = null;
  motiv[28] = grund + 12;
  motiv[29] = 'halt';
  motiv[30] = 'halt';
  return { grund, bpm, folge, motiv };
}

export function melodie({ seed = 1, dauer = 12, ziel }) {
  const { grund, bpm, folge, motiv } = partitur(seed);
  const n = Math.ceil(dauer * RATE);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const schlag = 60 / bpm;
  const achtel = schlag / 2;
  const takt = schlag * 4;
  const rausch = wuerfel(seed + 99);

  const add = (buf, i0, wert) => { if (i0 >= 0 && i0 < n) buf[i0] += wert; };
  const stereo = (i, w, pan = 0) => { add(L, i, w * (1 - pan) * 0.5 * 2 ** 0.5); add(R, i, w * (1 + pan) * 0.5 * 2 ** 0.5); };

  // --- Instrumente ---
  function lead(t0, laenge, f) {
    const a = 0.01, rel = 0.08;
    const len = Math.floor((laenge + rel) * RATE);
    const i0 = Math.floor(t0 * RATE);
    let ph = 0;
    for (let k = 0; k < len; k++) {
      const t = k / RATE;
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / 0.15);
      ph += (f * vib) / RATE;
      const x = ph % 1;
      const puls = x < 0.3 ? 1 : -1; // Pulswelle 30 %
      const tri = 4 * Math.abs(x - 0.5) - 1;
      const env = t < a ? t / a : t < laenge ? 0.75 + 0.25 * Math.exp(-(t - a) * 6) : 0.75 * Math.exp(-(t - laenge) / rel * 3);
      const w = (0.55 * puls + 0.45 * tri) * env * 0.2;
      stereo(i0 + k, w, -0.1);
      // Echo (punktierte Achtel) rechts, leiser
      stereo(i0 + k + Math.floor(achtel * 1.5 * RATE), w * 0.32, 0.6);
      stereo(i0 + k + Math.floor(achtel * 3 * RATE), w * 0.14, -0.5);
    }
  }
  function pluck(t0, f, pan) {
    const len = Math.floor(0.35 * RATE);
    const i0 = Math.floor(t0 * RATE);
    let ph = 0, lp = 0;
    for (let k = 0; k < len; k++) {
      const t = k / RATE;
      ph += f / RATE;
      const saw = 2 * (ph % 1) - 1;
      const cut = 0.04 + 0.25 * Math.exp(-t * 18);
      lp += cut * (saw - lp);
      stereo(i0 + k, lp * Math.exp(-t * 9) * 0.10, pan);
    }
  }
  function bass(t0, laenge, f) {
    const len = Math.floor(laenge * RATE);
    const i0 = Math.floor(t0 * RATE);
    let ph = 0;
    for (let k = 0; k < len; k++) {
      const t = k / RATE;
      ph += f / RATE;
      const x = ph % 1;
      const w = Math.sin(2 * Math.PI * x) * 0.8 + (4 * Math.abs(x - 0.5) - 1) * 0.35;
      const env = Math.min(1, t / 0.005) * Math.exp(-t * 4) * Math.min(1, (laenge - t) / 0.02);
      stereo(i0 + k, w * env * 0.30, 0);
    }
  }
  function kick(t0) {
    const len = Math.floor(0.32 * RATE);
    const i0 = Math.floor(t0 * RATE);
    let ph = 0;
    for (let k = 0; k < len; k++) {
      const t = k / RATE;
      ph += (48 + 110 * Math.exp(-t * 28)) / RATE;
      stereo(i0 + k, Math.sin(2 * Math.PI * ph) * Math.exp(-t * 9) * 0.42, 0);
    }
  }
  function klatsch(t0) {
    const len = Math.floor(0.2 * RATE);
    const i0 = Math.floor(t0 * RATE);
    let bp1 = 0, bp2 = 0;
    for (let k = 0; k < len; k++) {
      const t = k / RATE;
      const r = rausch() * 2 - 1;
      // einfacher Bandpass um ~1,5 kHz
      bp1 += 0.35 * (r - bp1);
      bp2 += 0.35 * (bp1 - bp2);
      const w = (bp1 - bp2) * 2.2;
      const env = (t < 0.012 ? 1 : 0.6) * Math.exp(-t * 22);
      stereo(i0 + k, w * env * 0.30, 0.1);
    }
  }
  function hihat(t0, laut = 1) {
    const len = Math.floor(0.05 * RATE);
    const i0 = Math.floor(t0 * RATE);
    let vor = 0;
    for (let k = 0; k < len; k++) {
      const t = k / RATE;
      const r = rausch() * 2 - 1;
      const hp = r - vor; // Hochpass
      vor = r;
      stereo(i0 + k, hp * Math.exp(-t * 70) * 0.07 * laut, 0.3);
    }
  }

  // --- Ablauf ---
  const takte = Math.ceil(dauer / takt) + 1;
  for (let b = 0; b < takte; b++) {
    const t = b * takt;
    const stufe = folge[b % 4];
    const akk = stufeAkkord(grund, stufe);
    // Beat (Takt 1 ohne Klatscher: weicher Einstieg)
    for (let s = 0; s < 4; s++) {
      kick(t + s * schlag);
      if (b > 0 && (s === 1 || s === 3)) klatsch(t + s * schlag);
      hihat(t + s * schlag + achtel, 1);
      if (b > 0) hihat(t + s * schlag + achtel * 1.5, 0.45);
    }
    // Bass: Achtel, Grundton mit Oktavsprung
    const bf = hz(akk[0] - 24);
    for (let s = 0; s < 8; s++) bass(t + s * achtel, achtel * 0.9, s % 2 ? bf * 2 : bf);
    // Akkord-Arpeggio in Sechzehnteln
    const arp = [...akk, akk[1] + 12];
    for (let s = 0; s < 16; s++) pluck(t + s * achtel / 2, hz(arp[s % 4] + 12), s % 2 ? 0.35 : -0.35);
    // Melodie (ab Takt 1 — Takt 0 ist nur Groove, dann setzt die Hook ein)
    for (let s = 0; s < 8; s++) {
      const note = motiv[(b % 4) * 8 + s];
      if (note == null || note === 'halt') continue;
      let len = 1;
      while (len < 4 && motiv[((b % 4) * 8 + s + len) % 32] === 'halt') len++;
      lead(t + s * achtel, achtel * len * 0.92, hz(note));
    }
  }

  // --- Mischen: sanft begrenzen, auf −1 dBFS normalisieren ---
  let spitze = 0;
  for (let i = 0; i < n; i++) {
    L[i] = Math.tanh(L[i] * 1.2);
    R[i] = Math.tanh(R[i] * 1.2);
    spitze = Math.max(spitze, Math.abs(L[i]), Math.abs(R[i]));
  }
  const g = spitze > 0 ? 10 ** (-1 / 20) / spitze : 1;
  const daten = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    daten.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), i * 4);
    daten.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), i * 4 + 2);
  }
  const kopf = Buffer.alloc(44);
  kopf.write('RIFF', 0); kopf.writeUInt32LE(36 + daten.length, 4); kopf.write('WAVE', 8);
  kopf.write('fmt ', 12); kopf.writeUInt32LE(16, 16); kopf.writeUInt16LE(1, 20); kopf.writeUInt16LE(2, 22);
  kopf.writeUInt32LE(RATE, 24); kopf.writeUInt32LE(RATE * 4, 28); kopf.writeUInt16LE(4, 32); kopf.writeUInt16LE(16, 34);
  kopf.write('data', 36); kopf.writeUInt32LE(daten.length, 40);
  writeFileSync(ziel, Buffer.concat([kopf, daten]));
  return { ziel, bpm, grund };
}

// Direkt aufgerufen: eine Melodie zum Anhoeren schreiben.
if (import.meta.url === `file://${process.argv[1]}`) {
  const w = (k, s) => { const i = process.argv.indexOf(`--${k}`); return i === -1 ? s : process.argv[i + 1]; };
  const r = melodie({ seed: Number(w('seed', 1)), dauer: Number(w('dauer', 12)), ziel: w('out', 'melodie.wav') });
  console.log(`✓ ${r.ziel}  (${r.bpm} bpm)`);
}
