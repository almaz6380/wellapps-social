// WELLapps: Reel-Format `spiel-clip` — echte Spielszenen mit eigener Melodie.
//
//   node tools/social/wellapps/post-reel.mjs --format spiel-clip --seed 42 --out /tmp/x
//   … --spiel 6                       bestimmtes Spiel zuerst (nur Vorschau)
//
// Ablauf:
//   1. Ein Spiel wird LIVE gespielt (https://g<id>.wellapps.app/, Hochformat) und in
//      drei kurzen Schnitten aufgenommen — aufnahme.mjs, Eingaben aus spielzuege.mjs.
//      Laedt ein Spiel nicht oder scheitert sein Skript, kommt das naechste dran.
//   2. Schnitt mit ffmpeg: Spielbild im abgerundeten Rahmen auf dem WELLapps-Grund,
//      oben Symbol, Titel und „Kostenlos im Browser“, zu Beginn eine Titelkarte,
//      kurze Blenden zwischen den Schnitten, zum Schluss die Endkarte mit Logo und
//      wellapps.app (wie bei spiel-reel). 9:16, 1080×1920, 30 fps, ~12 s.
//   3. Darunter eine EIGENE Melodie (melodie.mjs, im Code erzeugt — keine fremde
//      Musik, kein Download), auf −14 LUFS angeglichen, ein- und ausgeblendet.
//   4. Daneben das Beiblatt (.txt) mit deutscher Caption und Link.
//
// ⚠ Anigosha (8) kommt nie dran (keine Anime-Figuren) — spielzuege.mjs kennt es nicht.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

import { FFMPEG, videoSenke } from '../../reels/encode.mjs';
import {
  F, SEITE, SPIELE, argumente, bildUrl, logoUrl, esc, schriftCss, browser,
  nichtsAbgeschnitten, beiblatt, tags, spielName, inSprache,
} from './gemeinsam.mjs';
import { liveBrowser, liveKontext, screencast, fensterAlsVideo, VIEW } from './aufnahme.mjs';
import { ZUEGE, CLIP_SPIELE } from './spielzuege.mjs';
import { melodie } from './melodie.mjs';

const B = 1080;
const H = 1920;
const FPS = 30;
const DOMAIN = SEITE.replace(/^https?:\/\//, '');
// Spielfenster (9:16 wie der Handy-Viewport) und Blenden
const GW = 860;
const GH = Math.round(GW * VIEW.height / VIEW.width / 2) * 2; // 1528
const GX = (B - GW) / 2;
const GY = 262;
const BLENDE = 0.2;
const ENDE = 3.2;
const ENDE_BLENDE = 0.4;

const { seed, out, name, spielId } = argumente();
// `--sprache en`: Spiele werden auf Englisch gespielt (locale en-US), Overlay,
// Endkarte und Caption englisch, Link auf wellapps.app/en/spiel/<id>.
// Ohne Angabe Deutsch — so ruft der Tageslauf das Format auf.
const _si = process.argv.indexOf('--sprache');
const SPRACHE = _si !== -1 && process.argv[_si + 1] === 'en' ? 'en' : 'de';
const EN = SPRACHE === 'en';
const T = EN
  ? { frei: 'Free in your browser', mehr: 'and more<br>free to play in your browser', ohne: 'No download · No sign-up' }
  : { frei: 'Kostenlos im Browser', mehr: 'und mehr<br>kostenlos im Browser spielen', ohne: 'Ohne Download · Ohne Anmeldung' };
const format = 'spiel-clip';

function zufallAus(s) {
  let a = (s * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const frist = (p, ms, was) => Promise.race([p, new Promise((_, rej) => setTimeout(
  () => rej(new Error(`${was}: nach ${ms / 1000} s abgebrochen`)), ms))]);

// --- 1. Aufnehmen ------------------------------------------------------------------
async function aufnehmen(id, tmp) {
  const z = ZUEGE[id];
  const br = await liveBrowser();
  try {
    const ctx = await liveKontext(br, { dsf: z.dsf, sprache: SPRACHE });
    if (z.vorher) {
      await ctx.addInitScript((v) => {
        try { for (const [k, w] of Object.entries(v)) localStorage.setItem(k, w); } catch {}
      }, z.vorher);
    }
    const seite = await ctx.newPage();
    const sc = await screencast(seite, { dsf: z.dsf });
    await frist(z.spielen({ seite, schnitt: sc.schnitt, zufall: zufallAus(seed + id) }), 150_000, `Spiel ${id}`);
    await sc.stopp();
    const fenster = sc.schnitte;
    if (fenster.length < 3) throw new Error(`nur ${fenster.length} Schnitte`);
    const bilder = fenster.reduce((s, f) => s + f.bilder.length, 0);
    // Ein Quiz bewegt sich wenig (~4 Bilder/s), ein leerer oder haengender
    // Bildschirm gar nicht. Unter dieser Schwelle ist nichts los.
    if (bilder < (z.minBilder ?? 10)) throw new Error(`kaum Bewegung (${bilder} Bilder in ${fenster.length} Schnitten)`);
    const segmente = [];
    for (const [k, f] of fenster.entries()) {
      segmente.push({ datei: await fensterAlsVideo(f, join(tmp, `schnitt${k}.mp4`)), dauer: f.e - f.a });
    }
    console.log(`   Spiel ${id}: ${fenster.length} Schnitte, ${bilder} Bilder`);
    return segmente;
  } finally {
    await br.close().catch(() => {});
  }
}

// --- 2. Grafik: Grund, Maske, Rahmen, Titelkarte, Endkarte ----------------------------
const css = `${schriftCss()}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${B}px;height:${H}px;overflow:hidden;background:transparent}
body{font-family:Outfit,sans-serif;color:${F.text};position:relative}
.grund{position:absolute;inset:0;background:${F.grund}}
.glanz{position:absolute;inset:0;background:
  radial-gradient(1000px 900px at 0% 0%,rgba(56,225,255,.20),transparent 60%),
  radial-gradient(1000px 1000px at 100% 100%,rgba(59,130,255,.22),transparent 60%)}
.verlauf{background:linear-gradient(135deg,${F.akzent},${F.blau});-webkit-background-clip:text;color:transparent}
.passt{line-height:1.2}
`;

function grundHtml(s, symbol) {
  return `<div class="grund"></div><div class="glanz"></div>
  <div style="position:absolute;left:${GX}px;right:${GX}px;top:62px;height:150px;display:flex;align-items:center;gap:30px">
    <img src="${symbol}" style="width:140px;height:140px;border-radius:34px;flex-shrink:0;box-shadow:0 10px 40px rgba(0,0,0,.5),0 0 30px rgba(56,225,255,.3)">
    <div style="min-width:0;flex:1">
      <div class="passt" style="font-size:${s.titel.length > 12 ? 64 : 72}px;font-weight:800;white-space:nowrap;overflow:hidden">${esc(s.titel)}</div>
      <div class="passt" style="font-size:40px;font-weight:700;color:${F.akzent};white-space:nowrap;overflow:hidden">${T.frei}</div>
    </div>
    <img src="${logoUrl()}" style="width:84px;height:84px;border-radius:22px;flex-shrink:0;opacity:.95">
  </div>
  <div class="passt" style="position:absolute;left:0;right:0;top:${GY + GH + 30}px;text-align:center;font-size:44px;font-weight:700;letter-spacing:.02em">
    ▶ <span class="verlauf">${esc(DOMAIN)}</span></div>`;
}

const maskeHtml = `<div style="position:absolute;left:0;top:0;width:${GW}px;height:${GH}px;background:#000">
  <div style="position:absolute;inset:0;border-radius:54px;background:#fff"></div></div>`;

const dekoHtml = `<div style="position:absolute;left:${GX - 6}px;top:${GY - 6}px;width:${GW + 12}px;height:${GH + 12}px;
  border-radius:60px;border:6px solid rgba(120,200,255,.55);box-shadow:0 0 50px rgba(56,225,255,.35)"></div>`;

function titelHtml(s, symbol) {
  return `<div style="position:absolute;left:${GX + 40}px;right:${GX + 40}px;top:${GY + GH - 470}px;padding:40px 44px;border-radius:44px;
    background:rgba(5,11,24,.86);border:3px solid rgba(120,200,255,.45);box-shadow:0 30px 80px rgba(0,0,0,.55);
    display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center">
    <img src="${symbol}" style="width:120px;height:120px;border-radius:30px">
    <div class="passt" style="width:100%;font-size:${s.titel.length > 12 ? 76 : 86}px;font-weight:800;white-space:nowrap;overflow:hidden">${esc(s.titel)}</div>
    <div style="padding:14px 30px;border-radius:999px;font-size:38px;font-weight:800;color:${F.aufAkzent};
      background:linear-gradient(135deg,${F.akzent},${F.blau})">${T.frei}</div>
  </div>`;
}

function endeHtml(s) {
  return `<div class="grund"></div><div class="glanz"></div>
  <div id="ende" style="position:absolute;left:0;right:0;top:430px;display:flex;flex-direction:column;align-items:center;gap:44px;text-align:center">
    <img src="${logoUrl()}" style="width:260px;height:260px;border-radius:60px;box-shadow:0 0 80px rgba(56,225,255,.45)">
    <div style="font-size:96px;font-weight:800">WELL<span class="verlauf">apps</span></div>
    <div class="passt" style="font-size:52px;font-weight:700;padding:0 80px">${esc(s.titel)} ${T.mehr}</div>
    <div style="font-size:40px;color:${F.leise}">${T.ohne}</div>
    <div id="pille" style="margin-top:30px;padding:28px 56px;border-radius:999px;font-size:62px;font-weight:800;color:${F.aufAkzent};
      background:linear-gradient(135deg,${F.akzent},${F.blau})">${esc(DOMAIN)}</div>
  </div>`;
}

async function grafik(s, tmp) {
  const symbol = await bildUrl(`/symbol/${s.id}`);
  const br = await browser();
  const dateien = {};
  try {
    const seite = await br.newPage({ viewport: { width: B, height: H } });
    const setze = async (html) => {
      await seite.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${html}`, { waitUntil: 'load' });
      await seite.evaluate(() => document.fonts.ready);
    };
    const bild = async (key, html, { transparent = false, clip } = {}) => {
      await setze(html);
      await nichtsAbgeschnitten(seite, `${format}/${key} (Spiel ${s.id})`);
      dateien[key] = join(tmp, `${key}.png`);
      await seite.screenshot({ path: dateien[key], omitBackground: transparent, ...(clip ? { clip } : {}) });
    };
    await bild('grund', grundHtml(s, symbol));
    await bild('maske', maskeHtml, { clip: { x: 0, y: 0, width: GW, height: GH } });
    await bild('deko', dekoHtml, { transparent: true });
    await bild('titel', titelHtml(s, symbol), { transparent: true });

    // Endkarte Bild fuer Bild (wie post-reel.mjs): sanft herein, Adresse pulsiert.
    await setze(endeHtml(s));
    await nichtsAbgeschnitten(seite, `${format}/ende (Spiel ${s.id})`);
    dateien.ende = join(tmp, 'ende.mp4');
    const { stdin, fertig } = videoSenke({ fps: FPS, ziel: dateien.ende });
    const n = Math.round(ENDE * FPS);
    for (let i = 0; i < n; i++) {
      await seite.evaluate((t) => {
        const weich = (x) => x * x * (3 - 2 * x);
        const e = Math.min(1, t / 0.6);
        document.getElementById('ende').style.transform = `scale(${0.94 + 0.06 * weich(e)})`;
        document.getElementById('ende').style.opacity = String(0.4 + 0.6 * weich(e));
        const p = t > 0.8 ? 1 + 0.035 * Math.sin((t - 0.8) * Math.PI * 2 / 1.1) : 1;
        document.getElementById('pille').style.transform = `scale(${p})`;
      }, i / FPS);
      const jpg = await seite.screenshot({ type: 'jpeg', quality: 92 });
      if (!stdin.write(jpg)) await new Promise((r) => stdin.once('drain', r));
    }
    stdin.end();
    await fertig;
  } finally {
    await br.close();
  }
  return dateien;
}

// --- 3. Ton: zwei Durchgaenge loudnorm (linear) — kein Pumpen ---------------------------
// Ein Stueck aus musik/wellapps/ per Seed waehlen und den lautesten Abschnitt als WAV schneiden.
const MUSIK = join(dirname(fileURLToPath(import.meta.url)), '..', 'musik', 'wellapps');
async function musikstueck({ seed, dauer, ziel }) {
  try {
    const liste = JSON.parse(readFileSync(join(MUSIK, 'stuecke.json'), 'utf8')).stuecke
      .filter((x) => !/^spot/.test(x.datei) && existsSync(join(MUSIK, x.datei))); // spot-* nur fuer den Werbespot
    if (!liste.length) return null;
    const st = liste[Math.abs(Number(seed) || 0) % liste.length];
    await ffmpegText(['-hide_banner', '-y', '-ss', String(st.start), '-t', dauer.toFixed(3),
      '-i', join(MUSIK, st.datei), '-ac', '2', '-ar', '48000', ziel]);
    if (!existsSync(ziel) || statSync(ziel).size < 100_000) return null;
    return { datei: st.datei, start: st.start };
  } catch (e) {
    console.warn(`   ⚠ Musik nicht nutzbar (${e.message}) — nehme die eigene Melodie`);
    return null;
  }
}

function ffmpegText(args) {
  return new Promise((res, rej) => {
    const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', rej);
    p.on('close', (c) => (c === 0 ? res(err) : rej(new Error(`ffmpeg ${c}:\n${err.slice(-2500)}`))));
  });
}

async function lautheit(wav) {
  const LN = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  const txt = await ffmpegText(['-hide_banner', '-i', wav, '-af', `${LN}:print_format=json`, '-f', 'null', '-']);
  const m = JSON.parse(txt.slice(txt.lastIndexOf('{'), txt.lastIndexOf('}') + 1));
  return `${LN}:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}`
    + `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`;
}

// --- 4. Schnitt --------------------------------------------------------------------
async function schneiden({ segmente, dateien, wav, ziel }) {
  const k = segmente.length;
  const haupt = segmente.reduce((s, x) => s + x.dauer, 0) - BLENDE * (k - 1);
  const gesamt = haupt + ENDE - ENDE_BLENDE;
  const ln = await lautheit(wav);

  const args = ['-y', '-loop', '1', '-framerate', String(FPS), '-t', haupt.toFixed(3), '-i', dateien.grund];
  for (const s of segmente) args.push('-i', s.datei);
  const iM = k + 1;
  args.push('-loop', '1', '-framerate', String(FPS), '-t', haupt.toFixed(3), '-i', dateien.maske);
  args.push('-loop', '1', '-framerate', String(FPS), '-t', haupt.toFixed(3), '-i', dateien.deko);
  args.push('-loop', '1', '-framerate', String(FPS), '-t', haupt.toFixed(3), '-i', dateien.titel);
  args.push('-i', dateien.ende, '-i', wav);
  const iD = iM + 1, iT = iM + 2, iE = iM + 3, iA = iM + 4;

  const f = [];
  segmente.forEach((s, i) => f.push(`[${i + 1}:v]fps=${FPS},scale=${GW}:${GH}:flags=lanczos,setsar=1,format=yuv420p,settb=AVTB[g${i}]`));
  let vor = 'g0';
  let off = 0;
  for (let i = 1; i < k; i++) {
    off += segmente[i - 1].dauer - BLENDE;
    f.push(`[${vor}][g${i}]xfade=transition=fade:duration=${BLENDE}:offset=${off.toFixed(3)}[x${i}]`);
    vor = `x${i}`;
  }
  f.push(`[${vor}]format=yuva420p[sp]`, `[${iM}:v]format=gray,scale=${GW}:${GH}[mk]`, '[sp][mk]alphamerge[sr]');
  f.push(`[0:v]format=yuv420p,setsar=1[gr]`, `[gr][sr]overlay=${GX}:${GY}:shortest=1[b1]`);
  f.push(`[${iD}:v]format=rgba[dk]`, '[b1][dk]overlay=0:0:shortest=1[b2]');
  f.push(`[${iT}:v]format=rgba,fade=t=in:st=0.25:d=0.35:alpha=1,fade=t=out:st=2.4:d=0.4:alpha=1[ti]`);
  f.push(`[b2][ti]overlay=0:0:shortest=1,format=yuv420p,fps=${FPS},settb=AVTB,setsar=1[hp]`);
  f.push(`[${iE}:v]fps=${FPS},format=yuv420p,settb=AVTB,setsar=1[en]`);
  f.push(`[hp][en]xfade=transition=fade:duration=${ENDE_BLENDE}:offset=${(haupt - ENDE_BLENDE).toFixed(3)}[v]`);
  f.push(`[${iA}:a]${ln},aresample=48000,atrim=0:${gesamt.toFixed(3)},afade=t=in:d=0.3,`
    + `afade=t=out:st=${(gesamt - 1.4).toFixed(3)}:d=1.4[a]`);

  args.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', gesamt.toFixed(3), '-movflags', '+faststart', ziel);
  await ffmpegText(args);
  return gesamt;
}

// --- Lauf ------------------------------------------------------------------------
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'wellapps-clip-'));
const ziel = join(out, `${name}.mp4`);
try {
  const n = CLIP_SPIELE.length;
  const start = spielId ? Math.max(0, CLIP_SPIELE.indexOf(Number(spielId))) : seed % n;
  if (spielId && !CLIP_SPIELE.includes(Number(spielId))) {
    console.warn(`   ⚠ Spiel ${spielId} hat kein Spielskript (Anigosha ist gesperrt) — nehme ${CLIP_SPIELE[start]}`);
  }
  let s = null;
  let segmente = null;
  const fehler = [];
  for (let i = 0; i < n && !segmente; i++) {
    const id = CLIP_SPIELE[(start + i) % n];
    try {
      segmente = await aufnehmen(id, tmp);
      s = inSprache(SPIELE.find((x) => x.id === id), SPRACHE);
    } catch (e) {
      fehler.push(`Spiel ${id}: ${e.message.split('\n')[0]}`);
      console.warn(`   ⚠ Spiel ${id} geht nicht (${e.message.split('\n')[0]}) — nehme das naechste`);
    }
  }
  if (!segmente) throw new Error(`Kein Spiel liess sich aufnehmen:\n  ${fehler.join('\n  ')}`);

  const dateien = await grafik(s, tmp);
  const laenge = segmente.reduce((x, y) => x + y.dauer, 0) + ENDE;
  const wav = join(tmp, 'melodie.wav');
  // Seit 07.12.2026 (Josef: „besseren und cooleren Sound"): erzeugte Musik aus
  // musik/wellapps/ (kie.ai, instrumental). Nur falls die fehlt: eigene Synth-Melodie.
  const ton = (await musikstueck({ seed, dauer: laenge + 0.5, ziel: wav })) ?? melodie({ seed, dauer: laenge + 0.5, ziel: wav });
  const gesamt = await schneiden({ segmente, dateien, wav, ziel });

  // ⚠ ffmpeg kann mit 0 enden und nur einen leeren Container schreiben.
  const groesse = statSync(ziel).size;
  if (groesse < 300_000) throw new Error(`${ziel} ist nur ${groesse} Byte groß — kein Video.`);

  beiblatt({
    ordner: out, name, format, seed, sprache: SPRACHE,
    // ⚠ Englisch ohne Spielbeschreibung: spiele.json hat Satz und Fakten nur auf
    // Deutsch, und erfunden wird nichts.
    caption: EN
      ? `${s.titel} – real gameplay, right in your browser ${s.emoji ?? '🎮'}\n\n`
        + 'Free, no download, no sign-up – on your phone and on PC.\n\nWould you give it a try?\n\n'
        + tags('freegames', 'gameplay', 'mobilegames').replace('#browserspiele', '#browsergames')
      : `${spielName(s)} – so spielt es sich ${s.emoji ?? '🎮'}\n\n${s.satz}\n\n`
      + `${s.fakten.map((x) => `✓ ${x}`).join('\n')}\n\n`
      + 'Echte Spielszenen, direkt im Browser gespielt – kostenlos, ohne Download, ohne Anmeldung. '
      + 'Auf dem Handy und am PC.\n\n'
      + tags(...s.hashtags, 'gameplay'),
    link: EN ? `Play here: ${DOMAIN}/en/spiel/${s.id}` : `Hier spielen: ${DOMAIN}/spiel/${s.id}`,
    herkunft: `spielaufnahme (echte Spielszenen, live gespielt und aufgenommen auf g${s.id}.${DOMAIN} — `
      + `eigene Plattform; dazu Symbol und Logo von ${DOMAIN}; keine KI-Menschen, kein Plättchen)`,
    ton: ton.datei
      ? `eigen (für WELLapps erzeugte Musik, musik/wellapps/${ton.datei} ab ${ton.start} s — keine fremde Musik)`
      : `synth (eigene Melodie aus wellapps/melodie.mjs, Seed ${seed}, ${ton.bpm} bpm — keine fremde Musik)`,
  });
  console.log(`✓ ${ziel}  (${s.titel}, ${gesamt.toFixed(1)} s, ${(groesse / 1e6).toFixed(1)} MB, Ton: ${ton.datei ?? 'Melodie ' + ton.bpm + ' bpm'})`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
