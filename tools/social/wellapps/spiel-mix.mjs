// WELLapps: Reel-Format `spiel-mix` — der Werbespot: Szenen aus ALLEN Spielen,
// geschnitten im Takt, mit der Botschaft „eine Seite, viele Spiele“.
//
//   node tools/social/wellapps/post-reel.mjs --format spiel-mix --seed 42 --out /tmp/x
//
// Ablauf:
//   1. Jedes Clip-Spiel (spielzuege.mjs: 2, 3, 4, 5, 6, 7, 9 — nie Anigosha 8) wird
//      kurz live gespielt; aufgenommen wird nur sein ERSTER Schnitt (aufnahme.mjs).
//      Scheitert ein Spiel, fehlt es eben; unter vier Spielen bricht der Spot ab.
//   2. Musik: ein spot-Stueck aus musik/wellapps/ (Josefs Wahl „cooler Groove“, vorher Drop).
//      Gesucht wird der Drop selbst — die Stelle, an der die Lautheit nach einem
//      ruhigeren Stueck am staerksten anspringt —, dazu Tempo und Schlagraster.
//      Die Schnitte liegen genau auf den Schlaegen (je 4 Schlaege ≈ 1,8 s).
//   3. Bild: Spielszenen randlos 9:16 mit kurzem Zoom-Stoss je Schnitt; Texte in
//      Etappen — Hook „1 Seite. Jede Menge Spiele.“, je Schnitt der Spielname,
//      dann „Kostenlos“, „Ohne Download“, „Handy & PC“; danach eine Kachelwand
//      mit den Symbolen aller Spiele der Seite und die Endkarte mit Logo,
//      „Jetzt spielen“ und wellapps.app. ~18 s.
//
// ⚠ Keine Zahl im Bild: Es sind 8 Spiele online, im Spot laufen nur die 7 mit
// Spielskript. „Jede Menge“ statt einer Zahl, die beim naechsten Spiel falsch waere.
// Die Kachelwand zeigt alle Symbole aus spiele.json (das Anigosha-Symbol ist
// freigegeben, nur dessen Titelbild/Screenshot 0 nicht).

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

import { FFMPEG, videoSenke } from '../../reels/encode.mjs';
import {
  F, SEITE, SPIELE, argumente, bildUrl, logoUrl, esc, schriftCss, browser,
  nichtsAbgeschnitten, beiblatt, tags, inSprache,
} from './gemeinsam.mjs';
import { liveBrowser, liveKontext, screencast, fensterAlsVideo } from './aufnahme.mjs';
import { ZUEGE, CLIP_SPIELE } from './spielzuege.mjs';

const B = 1080;
const H = 1920;
const FPS = 30;
const DOMAIN = SEITE.replace(/^https?:\/\//, '');
const MUSIK = join(dirname(fileURLToPath(import.meta.url)), '..', 'musik', 'wellapps');
const MIN_SPIELE = 4;
// Wo im ersten Schnitt eines Spiels die Szene beginnt (s): dort ist schon Bewegung.
const VERSATZ = { 4: 0.25 };
// Hoehe des Namensschilds; beim Quiz weiter unten, sonst verdeckt es die Antworten.
const NAME_Y = { 4: 1560 };

const { seed, out, name } = argumente();
const format = 'spiel-mix';

function zufallAus(s) {
  let a = (s * 2654435761 + 98765) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const zufall = zufallAus(seed);

function ffmpegText(args, { stdout = false } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(FFMPEG, args, { stdio: ['ignore', stdout ? 'pipe' : 'ignore', 'pipe'] });
    let err = '';
    const teile = [];
    p.stderr.on('data', (d) => { err += d; });
    p.stdout?.on('data', (d) => teile.push(d));
    p.on('error', rej);
    p.on('close', (c) => (c === 0 ? res(stdout ? Buffer.concat(teile) : err)
      : rej(new Error(`ffmpeg ${c}:\n${err.slice(-2500)}`))));
  });
}
const frist = (p, ms, was) => Promise.race([p, new Promise((_, rej) => setTimeout(
  () => rej(new Error(`${was}: nach ${ms / 1000} s abgebrochen`)), ms))]);

// --- 1. Musik: Drop, Tempo, Schlagraster ------------------------------------------------
async function musikAnalyse(datei, dauer) {
  const SR = 11025;
  const HOP = 256;
  const fps = SR / HOP;
  const pcm = await ffmpegText(['-v', 'error', '-i', datei, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { stdout: true });
  const x = new Float32Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 4));
  const n = Math.floor(x.length / HOP);
  const en = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < HOP; k++) { const v = x[i * HOP + k]; s += v * v; }
    en[i] = s / HOP;
  }
  const mittel = (a, b) => {
    let s = 0;
    const lo = Math.max(0, Math.round(a * fps)), hi = Math.min(n, Math.round(b * fps));
    for (let i = lo; i < hi; i++) s += en[i];
    return hi > lo ? s / (hi - lo) : 0;
  };
  const laenge = n / fps;
  // Drop: lautes Stueck danach, ruhigeres davor — und der Spot muss hineinpassen.
  let drop = 0, wert = -Infinity;
  for (let t = 4; t + dauer < laenge - 0.5; t += 0.25) {
    const nach = mittel(t, t + dauer);
    const vor = mittel(t - 4, t);
    const w = Math.log(nach + 1e-9) + 0.6 * (Math.log(nach + 1e-9) - Math.log(vor + 1e-9));
    if (w > wert) { wert = w; drop = t; }
  }
  // Tempo und Phase aus dem KICK: Bassband (Tiefpass 150 Hz), feines Raster.
  // (Die Einsaetze des vollen Signals — Hi-Hats, Synth — lieferten je Abschnitt
  // ein anderes Tempo und eine um eine halbe Zaehlzeit verschobene Phase.)
  const vorlauf = 1;
  const lpcm = await ffmpegText(['-v', 'error', '-ss', String(Math.max(0, drop - vorlauf)), '-t', String(dauer + vorlauf),
    '-i', datei, '-af', 'lowpass=f=150,lowpass=f=150', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { stdout: true });
  const y = new Float32Array(lpcm.buffer, lpcm.byteOffset, Math.floor(lpcm.length / 4));
  const H2 = 64;
  const f2 = SR / H2;
  const m = Math.floor(y.length / H2);
  const ke = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (let k = 0; k < H2; k++) { const v = y[i * H2 + k]; s += v * v; }
    ke[i] = s / H2;
  }
  const ko = new Float32Array(m);
  for (let i = 1; i < m; i++) ko[i] = Math.max(0, Math.log(ke[i] + 1e-6) - Math.log(ke[i - 1] + 1e-6));
  const kamm = (P, ph) => {
    let s = 0, c = 0;
    for (let t = ph; t < m / f2; t += P) {
      const i = Math.round(t * f2);
      s += Math.max(ko[i - 1] || 0, ko[i] || 0, ko[i + 1] || 0);
      c++;
    }
    return c ? s / c : 0;
  };
  let bpm = 128, phase = 0, best = -1;
  for (let k = 100; k <= 160; k += 0.1) {
    const P = 60 / k;
    for (let ph = 0; ph < P; ph += 0.004) {
      const w = kamm(P, ph);
      if (w > best) { best = w; bpm = k; phase = ph; }
    }
  }
  const P = 60 / bpm;
  let start = Math.max(0, drop - vorlauf) + phase;
  while (start < drop - P / 2) start += P;
  return { start, bpm: Math.round(bpm * 10) / 10, schlag: P };
}

async function musikWaehlen(dauer) {
  const liste = JSON.parse(readFileSync(join(MUSIK, 'stuecke.json'), 'utf8')).stuecke
    // Seit 07.12.2026 „cooler Groove" (spot-*): Josef fand den Festival-Drop zu uebertrieben.
    // Nur falls die fehlen: Drop-Stuecke.
    .filter((x) => existsSync(join(MUSIK, x.datei)))
    .filter((x, _, alle) => (alle.some((y) => /^spot/.test(y.datei)) ? /^spot/ : /^drop/).test(x.datei));
  if (!liste.length) throw new Error(`kein Drop-Stueck in ${MUSIK}`);
  const st = liste[Math.abs(Number(seed) || 0) % liste.length];
  const datei = join(MUSIK, st.datei);
  return { ...st, pfad: datei, ...(await musikAnalyse(datei, dauer)) };
}

// --- 2. Aufnehmen: von jedem Spiel der erste Schnitt ---------------------------------------
class Genug extends Error {}

async function aufnehmen(tmp) {
  // Reihenfolge per Seed, vorne ein Spiel mit viel Bewegung (Hook).
  const schnell = [9, 7, 2, 6].filter((x) => CLIP_SPIELE.includes(x));
  const erstes = schnell[Math.floor(zufall() * schnell.length)];
  const rest = CLIP_SPIELE.filter((x) => x !== erstes)
    .map((x) => [zufall(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const szenen = [];
  const br = await liveBrowser();
  try {
    for (const id of [erstes, ...rest]) {
      const z = ZUEGE[id];
      let ctx = null;
      try {
        ctx = await liveKontext(br, { dsf: z.dsf, sprache: EN ? 'en' : 'de' });
        if (z.vorher) {
          await ctx.addInitScript((v) => {
            try { for (const [k, w] of Object.entries(v)) localStorage.setItem(k, w); } catch {}
          }, z.vorher);
        }
        const seite = await ctx.newPage();
        const sc = await screencast(seite, { dsf: z.dsf });
        // Nur den ersten Schnitt aufnehmen, danach das Spiel abbrechen.
        const einmal = async (dauer, aktion) => {
          if (sc.schnitte.length) throw new Genug();
          return sc.schnitt(dauer, aktion);
        };
        try {
          await frist(z.spielen({ seite, schnitt: einmal, zufall: zufallAus(seed + id) }), 90_000, `Spiel ${id}`);
        } catch (e) {
          if (!(e instanceof Genug)) throw e;
        }
        await sc.stopp();
        const f = sc.schnitte[0];
        if (!f) throw new Error('kein Schnitt');
        if (f.bilder.length < Math.max(2, Math.ceil((z.minBilder ?? 10) / 3))) {
          throw new Error(`kaum Bewegung (${f.bilder.length} Bilder)`);
        }
        const datei = await fensterAlsVideo(f, join(tmp, `spiel${id}.mp4`));
        szenen.push({ id, datei, dauer: f.e - f.a });
        console.log(`   Spiel ${id}: ${f.bilder.length} Bilder`);
      } catch (e) {
        console.warn(`   ⚠ Spiel ${id} fehlt im Spot (${e.message.split('\n')[0]})`);
      } finally {
        await ctx?.close().catch(() => {});
      }
    }
  } finally {
    await br.close().catch(() => {});
  }
  if (szenen.length < MIN_SPIELE) throw new Error(`nur ${szenen.length} Spiele aufgenommen — zu wenig fuer den Spot`);
  return szenen;
}

// --- 3. Grafik ------------------------------------------------------------------------
const css = `${schriftCss()}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${B}px;height:${H}px;overflow:hidden;background:transparent}
body{font-family:Outfit,sans-serif;color:${F.text};position:relative}
.grund{position:absolute;inset:0;background:${F.grund}}
.glanz{position:absolute;inset:0;background:
  radial-gradient(1000px 900px at 0% 0%,rgba(56,225,255,.22),transparent 60%),
  radial-gradient(1000px 1000px at 100% 100%,rgba(59,130,255,.25),transparent 60%)}
.verlauf{background:linear-gradient(135deg,${F.akzent},${F.blau});-webkit-background-clip:text;color:transparent}
.tafel{position:absolute;left:70px;right:70px;padding:34px 40px;border-radius:44px;text-align:center;
  background:rgba(5,11,24,.84);border:3px solid rgba(120,200,255,.45);box-shadow:0 30px 80px rgba(0,0,0,.5)}
.gross{font-size:128px;font-weight:900;white-space:nowrap}
.name{position:absolute;left:70px;top:1270px;display:flex;align-items:center;gap:22px;padding:16px 34px 16px 16px;
  border-radius:999px;background:linear-gradient(135deg,${F.akzent},${F.blau});box-shadow:0 18px 50px rgba(0,0,0,.5)}
.name img{width:84px;height:84px;border-radius:22px}
.name div{font-size:54px;font-weight:800;color:${F.aufAkzent};white-space:nowrap}
.passt{line-height:1.25}
`;

// Sprache: `--sprache en` (Josef, 07.12.2026: englische Fassung). Texte, Caption UND die
// Aufnahme: Die Spiele laufen dann mit locale en-US und zeigen englische Oberflaechen
// (Josef, 08.12.2026: „Wieso verwendest du die apps nicht einfach auf englisch …?“).
// Die Spielskripte finden ihre Knoepfe sprachunabhaengig (spielzuege.mjs → K).
const _si = process.argv.indexOf('--sprache');
const EN = _si !== -1 && process.argv[_si + 1] === 'en';
const T = EN
  ? { hook: ['1 site.', 'Tons of', 'games.'], etappen: ['Free', 'No download', 'Phone & PC'], kachel: ['All on', 'one site.'],
      zeile: 'Free · No download · Phone &amp; PC', jetzt: 'Play now!', ende: 'Free · No download · No sign-up' }
  : { hook: ['1 Seite.', 'Jede Menge', 'Spiele.'], etappen: ['Kostenlos', 'Ohne Download', 'Handy & PC'], kachel: ['Alles auf', 'einer Seite.'],
      zeile: 'Kostenlos · Ohne Download · Handy &amp; PC', jetzt: 'Jetzt spielen!', ende: 'Kostenlos · Ohne Download · Ohne Anmeldung' };
const ETAPPEN = T.etappen;

function schnittHtml(i, n, s, symbol) {
  const name = `<div class="name" style="top:${NAME_Y[s.id] ?? 1270}px"><img src="${symbol}"><div class="passt">${esc(s.titel)}</div></div>`;
  if (i === 0) {
    return `<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,11,24,.15),rgba(5,11,24,.55) 30%,rgba(5,11,24,.55) 55%,rgba(5,11,24,.1))"></div>
    <div class="tafel" style="top:420px;padding:50px 40px">
      <div class="gross passt">${T.hook[0]}</div>
      <div class="gross passt verlauf" style="font-size:112px;margin-top:10px">${T.hook[1]}</div>
      <div class="gross passt verlauf" style="font-size:112px">${T.hook[2]}</div>
    </div>${name}`;
  }
  const e = ETAPPEN[Math.min(ETAPPEN.length - 1, Math.floor((i - 1) * ETAPPEN.length / Math.max(1, n - 1)))];
  return `<div class="tafel" style="top:300px"><div class="gross passt" style="font-size:${e.length > 11 ? 112 : 128}px">
    ${e === ETAPPEN[0] ? `<span class="verlauf">${e}</span>` : esc(e).replace('&amp;', '<span class="verlauf">&amp;</span>')}</div></div>${name}`;
}

function etappeVon(i, n) {
  return i === 0 ? 'hook' : ETAPPEN[Math.min(ETAPPEN.length - 1, Math.floor((i - 1) * ETAPPEN.length / Math.max(1, n - 1)))];
}

function kachelHtml(symbole) {
  return `<div class="grund"></div><div class="glanz"></div>
  <div class="passt" style="position:absolute;left:60px;right:60px;top:260px;text-align:center;font-size:104px;font-weight:900;white-space:nowrap">${T.kachel[0]}</div>
  <div class="passt verlauf" style="position:absolute;left:60px;right:60px;top:380px;text-align:center;font-size:104px;font-weight:900;white-space:nowrap">${T.kachel[1]}</div>
  <div style="position:absolute;left:130px;right:130px;top:600px;display:grid;grid-template-columns:repeat(3,1fr);gap:46px;justify-items:center">
    ${symbole.map((u, i) => `<img class="kachel" data-i="${i}" src="${u}" style="width:220px;height:220px;border-radius:52px;
      box-shadow:0 20px 50px rgba(0,0,0,.55),0 0 0 3px rgba(120,200,255,.35);opacity:0">`).join('')}
  </div>
  <div class="passt" style="position:absolute;left:60px;right:60px;top:${600 + 3 * 266 + 40}px;text-align:center;font-size:46px;font-weight:700;color:${F.leise};white-space:nowrap">
    ${T.zeile}</div>`;
}

function endeHtml() {
  return `<div class="grund"></div><div class="glanz"></div>
  <div id="ende" style="position:absolute;left:0;right:0;top:400px;display:flex;flex-direction:column;align-items:center;gap:46px;text-align:center">
    <img src="${logoUrl()}" style="width:280px;height:280px;border-radius:64px;box-shadow:0 0 90px rgba(56,225,255,.5)">
    <div style="font-size:104px;font-weight:800">WELL<span class="verlauf">apps</span></div>
    <div class="passt" style="font-size:92px;font-weight:900;white-space:nowrap">${T.jetzt}</div>
    <div id="pille" style="margin-top:20px;padding:30px 64px;border-radius:999px;font-size:72px;font-weight:800;color:${F.aufAkzent};
      background:linear-gradient(135deg,${F.akzent},${F.blau})">${esc(DOMAIN)}</div>
    <div style="font-size:42px;color:${F.leise}">${T.ende}</div>
  </div>`;
}

async function grafik({ szenen, takt, tmp }) {
  const symbole = {};
  for (const s of SPIELE) symbole[s.id] = await bildUrl(`/symbol/${s.id}`);
  const br = await browser();
  const d = {};
  try {
    const seite = await br.newPage({ viewport: { width: B, height: H } });
    const setze = async (html, kennung) => {
      await seite.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${html}`, { waitUntil: 'load' });
      await seite.evaluate(() => document.fonts.ready);
      await nichtsAbgeschnitten(seite, `${format}/${kennung}`);
    };
    d.schnitte = [];
    for (const [i, sz] of szenen.entries()) {
      const s = inSprache(SPIELE.find((x) => x.id === sz.id), EN ? 'en' : 'de');
      await setze(schnittHtml(i, szenen.length, s, symbole[sz.id]), `schnitt ${i}`);
      const p = join(tmp, `text${i}.png`);
      await seite.screenshot({ path: p, omitBackground: true });
      d.schnitte.push(p);
    }
    // Kachelwand: Symbole ploppen nacheinander auf (im Achtel-Raster)
    const bild = async (html, kennung, dauer, zeit) => {
      await setze(html, kennung);
      const ziel = join(tmp, `${kennung}.mp4`);
      const { stdin, fertig } = videoSenke({ fps: FPS, ziel });
      const nB = Math.round(dauer * FPS);
      for (let i = 0; i < nB; i++) {
        await seite.evaluate(zeit, [i / FPS, takt]);
        const jpg = await seite.screenshot({ type: 'jpeg', quality: 92 });
        if (!stdin.write(jpg)) await new Promise((r) => stdin.once('drain', r));
      }
      stdin.end();
      await fertig;
      return ziel;
    };
    d.kachel = await bild(kachelHtml(SPIELE.map((s) => symbole[s.id])), 'kachel', takt.kachel, ([t, k]) => {
      const weich = (x) => x * x * (3 - 2 * x);
      for (const el of document.querySelectorAll('.kachel')) {
        const a = Number(el.dataset.i) * (k.schlag / 4);
        const e = Math.max(0, Math.min(1, (t - a) / 0.18));
        el.style.opacity = String(e);
        el.style.transform = `scale(${0.6 + 0.4 * weich(e) + (e >= 1 ? 0.04 * Math.max(0, 1 - (t - a - 0.18) / 0.2) : 0)})`;
      }
    });
    d.ende = await bild(endeHtml(), 'ende', takt.ende, ([t, k]) => {
      const weich = (x) => x * x * (3 - 2 * x);
      const e = Math.min(1, t / 0.45);
      const el = document.getElementById('ende');
      el.style.transform = `scale(${0.92 + 0.08 * weich(e)})`;
      el.style.opacity = String(0.3 + 0.7 * weich(e));
      // Die Adresse pocht im Takt
      const ph = (t % k.schlag) / k.schlag;
      document.getElementById('pille').style.transform = `scale(${1 + 0.05 * Math.max(0, 1 - ph * 4)})`;
    });
  } finally {
    await br.close();
  }
  return d;
}

// --- 4. Schnitt -----------------------------------------------------------------------
async function schnittVideo({ sz, text, laenge, neueEtappe, ziel }) {
  const nB = Math.round(laenge * FPS);
  const off = Math.max(0, Math.min(VERSATZ[sz.id] ?? 0.5, sz.dauer - laenge));
  const f = [
    `[0:v]fps=${FPS},scale=${B}:${H}:flags=lanczos,setsar=1,`
    // Zoom-Stoss auf dem Schnitt: 7 % groesser, in 0,3 s zurueck
    + `scale=w='2*trunc(${B}*(1+0.07*max(0,1-t/0.3))/2)':h=-2:eval=frame,crop=${B}:${H},setsar=1,format=yuv420p[v]`,
    `[1:v]format=rgba${neueEtappe ? ',fade=t=in:d=0.12:alpha=1' : ''}[o]`,
    `[v][o]overlay=0:0:shortest=1,format=yuv420p,setsar=1[a]`,
  ];
  await ffmpegText(['-y', '-ss', off.toFixed(3), '-i', sz.datei, '-loop', '1', '-framerate', String(FPS), '-i', text,
    '-filter_complex', f.join(';'), '-map', '[a]', '-frames:v', String(nB),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS), ziel]);
  return ziel;
}

async function lautheit(datei, start, dauer) {
  const LN = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  const txt = await ffmpegText(['-hide_banner', '-ss', String(start), '-t', String(dauer), '-i', datei,
    '-af', `${LN}:print_format=json`, '-f', 'null', '-']);
  const m = JSON.parse(txt.slice(txt.lastIndexOf('{'), txt.lastIndexOf('}') + 1));
  return `${LN}:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}`
    + `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`;
}

// --- Lauf ------------------------------------------------------------------------
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'wellapps-mix-'));
const ziel = join(out, `${name}.mp4`);
try {
  // Musik zuerst: Das Tempo bestimmt die Schnittlaenge.
  const vorlaeufig = 7 * 1.8 + 1.8 + 3.6 + 0.5;
  const musik = await musikWaehlen(vorlaeufig);
  // Schlaege je Schnitt: 4, bei langsamer Musik 2 oder 3 — Ziel 1,2–2 s.
  const jeSchnitt = [4, 3, 2].find((b) => b * musik.schlag <= 2.05 && b * musik.schlag >= 1.2) ?? 4;
  const takt = { schlag: musik.schlag, schnitt: jeSchnitt * musik.schlag };
  takt.kachel = takt.schnitt * (takt.schnitt < 1.6 ? 2 : 1.5);
  takt.ende = takt.schnitt * 2;
  console.log(`   Musik ${musik.datei} ab ${musik.start.toFixed(2)} s, ${musik.bpm} bpm, Schnitt ${takt.schnitt.toFixed(2)} s`);

  const szenen = await aufnehmen(tmp);
  const g = await grafik({ szenen, takt, tmp });

  // Schnittgrenzen exakt auf Bildern, die naechst zum Schlag liegen (kein Wegdriften).
  const teile = [];
  let t = 0;
  let vorEtappe = null;
  for (const [i, sz] of szenen.entries()) {
    const a = Math.round(t * FPS), e = Math.round((t + takt.schnitt) * FPS);
    const et = etappeVon(i, szenen.length);
    teile.push(await schnittVideo({
      sz, text: g.schnitte[i], laenge: (e - a) / FPS, neueEtappe: et !== vorEtappe, ziel: join(tmp, `teil${i}.mp4`),
    }));
    vorEtappe = et;
    t += takt.schnitt;
  }
  teile.push(g.kachel, g.ende);
  const gesamt = Math.round(t * FPS) / FPS + takt.kachel + takt.ende;

  const ln = await lautheit(musik.pfad, musik.start, gesamt);
  const args = ['-y'];
  for (const p of teile) args.push('-i', p);
  args.push('-ss', musik.start.toFixed(3), '-t', gesamt.toFixed(3), '-i', musik.pfad);
  const v = teile.map((_, i) => `[${i}:v]fps=${FPS},format=yuv420p,setsar=1,settb=AVTB[v${i}]`);
  const fk = [...v, `${teile.map((_, i) => `[v${i}]`).join('')}concat=n=${teile.length}:v=1:a=0[v]`,
    `[${teile.length}:a]${ln},aresample=48000,afade=t=in:d=0.05,afade=t=out:st=${(gesamt - 1.0).toFixed(3)}:d=1.0[a]`];
  args.push('-filter_complex', fk.join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', gesamt.toFixed(3), '-movflags', '+faststart', ziel);
  await ffmpegText(args);

  const groesse = statSync(ziel).size;
  if (groesse < 500_000) throw new Error(`${ziel} ist nur ${groesse} Byte groß — kein Video.`);

  const gezeigt = szenen.map((sz) => inSprache(SPIELE.find((x) => x.id === sz.id), EN ? 'en' : 'de').titel);
  beiblatt({
    ordner: out, name, format, seed, sprache: EN ? 'en' : 'de',
    caption: EN
      ? '1 site. Tons of games. 🎮\n\n'
        + `${gezeigt.join(', ')} and more. Everything right in your browser: free, no download, `
        + 'no sign-up, on your phone and on PC.\n\nWhich one are you playing first?\n\n'
        + tags('freegames', 'mobilegames', 'gaming').replace('#browserspiele', '#browsergames')
      : '1 Seite. Jede Menge Spiele. 🎮\n\n'
        + `${gezeigt.join(', ')} – und mehr. Alles direkt im Browser: kostenlos, ohne Download, `
        + 'ohne Anmeldung, auf dem Handy und am PC.\n\nWelches spielst du zuerst?\n\n'
        + tags('gratisspiele', 'onlinespiele', 'handyspiele', 'gaming'),
    link: EN ? `Play here: ${DOMAIN}/en/` : `Hier spielen: ${DOMAIN}`,
    herkunft: `spielaufnahme (echte Spielszenen, live gespielt und aufgenommen auf g<id>.${DOMAIN} fuer Spiel `
      + `${szenen.map((x) => x.id).join(', ')} — eigene Plattform; dazu Symbole und Logo von ${DOMAIN}; `
      + 'keine KI-Menschen, kein Plättchen)',
    ton: `eigen (für WELLapps erzeugte Musik, musik/wellapps/${musik.datei} ab ${musik.start.toFixed(1)} s, `
      + `${musik.bpm} bpm, Schnitte im Takt — keine fremde Musik)`,
  });
  console.log(`✓ ${ziel}  (${szenen.length} Spiele, ${gesamt.toFixed(1)} s, ${(groesse / 1e6).toFixed(1)} MB, Ton: ${musik.datei})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
