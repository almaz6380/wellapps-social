// WELLapps: Reel-Format `alt-spot` — ein fertiger App-Spot (Mahjong, Anigosha) im WELLapps-Rahmen.
//
//   node tools/social/wellapps/post-reel.mjs --format alt-spot --seed 3 [--spot mahjong-neon] [--sprache en] --out /tmp/x
//
// Josef, 08.12.2026: „verwende ruhig meine alten reels von Anigosha oder mahjong wieder.. und am
// ende kommt das logo von wellapps. und zu beginn eine kurze Startsequenz damit klar wird, dass auf
// wellapps viele apps spielbar sind“.
//
// Ablauf:
//   1. Vorspann (~2,4 s): „1 Seite. Jede Menge Spiele.“, die Symbole ALLER Spiele ploppen auf,
//      dann leuchtet das Symbol des Spiels aus dem Spot auf („Heute: Mahjong Royale“).
//      Ton: ein Stueck aus musik/wellapps/ (spot-*), am Ende ausgeblendet.
//   2. Der alte Spot (tools/social/spots/<name>/fertig) mit seinem eigenen Ton — aber nur bis
//      zu seiner Store-Endkarte („Kostenlos im App Store …“), die passt hier nicht.
//   3. Statt der Store-Endkarte die WELLapps-Endkarte: Logo, „<Spiel> und jede Menge mehr“,
//      wellapps.app. Der Ton des alten Spots laeuft darunter zu Ende.
//
// ⚠ ENDKARTE_AB ist der Zeitpunkt, an dem im alten Spot die Store-Endkarte einblendet
// (xfade-offset der letzten Blende in spots/<name>/schnitt.sh). Wird ein Spot neu geschnitten,
// muss die Zahl hier mit.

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

const HIER = dirname(fileURLToPath(import.meta.url));
const SPOTS_DIR = join(HIER, '..', 'spots');
const MUSIK = join(HIER, '..', 'musik', 'wellapps');
const B = 1080, H = 1920, FPS = 30;
const DOMAIN = SEITE.replace(/^https?:\/\//, '');

const SPOTS = [
  { kennung: 'mahjong', spiel: 5, datei: (l) => `mahjong/fertig/mahjong-spot-${l}.mp4`, endkarteAb: 12.4 },
  { kennung: 'mahjong-neon', spiel: 5, datei: (l) => `mahjong-neon/fertig/mahjong-neon-${l}.mp4`, endkarteAb: 11.6 },
  { kennung: 'mahjong-steinregen', spiel: 5, datei: (l) => `mahjong-steinregen/fertig/mahjong-steinregen-${l}.mp4`, endkarteAb: 10.8 },
  { kennung: 'anigosha', spiel: 8, datei: (l) => `anigosha/fertig/anigosha-spot-${l}.mp4`, endkarteAb: 12.3 },
];

const { seed, out, name } = argumente();
const format = 'alt-spot';
const _a = process.argv;
const wert = (n) => { const i = _a.indexOf(`--${n}`); return i === -1 ? null : _a[i + 1]; };
const EN = wert('sprache') === 'en';
const L = EN ? 'en' : 'de';
const spot = wert('spot') ? SPOTS.find((s) => s.kennung === wert('spot')) : SPOTS[seed % SPOTS.length];
if (!spot) throw new Error(`--spot ${wert('spot')} unbekannt (${SPOTS.map((s) => s.kennung).join(', ')})`);
const spiel = inSprache(SPIELE.find((s) => s.id === spot.spiel), L);

const T = EN
  ? { hook: ['1 site.', 'Tons of games.'], heute: 'Today:', mehr: 'and tons more', jetzt: 'Play now!',
      ende: 'Free · No download · No sign-up' }
  : { hook: ['1 Seite.', 'Jede Menge Spiele.'], heute: 'Heute:', mehr: 'und jede Menge mehr', jetzt: 'Jetzt spielen!',
      ende: 'Kostenlos · Ohne Download · Ohne Anmeldung' };

const VORSPANN = 2.4;   // s
const BLENDE_1 = 0.25;  // Vorspann → Spot
const BLENDE_2 = 0.3;   // Spot → Endkarte

function ffmpegText(args) {
  return new Promise((res, rej) => {
    const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', rej);
    p.on('close', (c) => (c === 0 ? res(err) : rej(new Error(`ffmpeg ${c}:\n${err.slice(-2500)}`))));
  });
}
const dauerVon = async (datei) => {
  const txt = await ffmpegText(['-hide_banner', '-i', datei, '-f', 'null', '-']).catch((e) => String(e));
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(txt);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
};

const css = `${schriftCss()}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${B}px;height:${H}px;overflow:hidden;background:transparent}
body{font-family:Outfit,sans-serif;color:${F.text};position:relative}
.grund{position:absolute;inset:0;background:${F.grund}}
.glanz{position:absolute;inset:0;background:
  radial-gradient(1000px 900px at 0% 0%,rgba(56,225,255,.22),transparent 60%),
  radial-gradient(1000px 1000px at 100% 100%,rgba(59,130,255,.25),transparent 60%)}
.verlauf{background:linear-gradient(135deg,${F.akzent},${F.blau});-webkit-background-clip:text;color:transparent}
.passt{line-height:1.25}
`;

function vorspannHtml(symbole) {
  return `<div class="grund"></div><div class="glanz"></div>
  <div class="passt" style="position:absolute;left:60px;right:60px;top:250px;text-align:center;font-size:120px;font-weight:900;white-space:nowrap">${T.hook[0]}</div>
  <div class="passt verlauf" style="position:absolute;left:40px;right:40px;top:390px;text-align:center;font-size:104px;font-weight:900;white-space:nowrap">${T.hook[1]}</div>
  <div style="position:absolute;left:130px;right:130px;top:620px;display:grid;grid-template-columns:repeat(3,1fr);gap:46px;justify-items:center">
    ${symbole.map((s, i) => `<img class="kachel" data-i="${i}" data-held="${s.held ? 1 : 0}" src="${s.url}" style="width:220px;height:220px;border-radius:52px;
      box-shadow:0 20px 50px rgba(0,0,0,.55),0 0 0 3px rgba(120,200,255,.35);opacity:0">`).join('')}
  </div>
  <div id="heute" class="passt" style="position:absolute;left:40px;right:40px;top:1530px;text-align:center;font-size:76px;font-weight:800;white-space:nowrap;opacity:0">
    ${T.heute} <span class="verlauf">${esc(spiel.titel)}</span></div>`;
}

function endeHtml() {
  return `<div class="grund"></div><div class="glanz"></div>
  <div id="ende" style="position:absolute;left:0;right:0;top:360px;display:flex;flex-direction:column;align-items:center;gap:40px;text-align:center">
    <img src="${logoUrl()}" style="width:280px;height:280px;border-radius:64px;box-shadow:0 0 90px rgba(56,225,255,.5)">
    <div style="font-size:104px;font-weight:800">WELL<span class="verlauf">apps</span></div>
    <div class="passt" style="font-size:64px;font-weight:700;white-space:nowrap;margin-bottom:-30px">${esc(spiel.titel)}</div>
    <div class="passt" style="font-size:56px;font-weight:700;white-space:nowrap;color:${F.leise}">${T.mehr}</div>
    <div class="passt" style="font-size:92px;font-weight:900;white-space:nowrap">${T.jetzt}</div>
    <div id="pille" style="margin-top:10px;padding:30px 64px;border-radius:999px;font-size:72px;font-weight:800;color:${F.aufAkzent};
      background:linear-gradient(135deg,${F.akzent},${F.blau})">${esc(DOMAIN)}</div>
    <div style="font-size:42px;color:${F.leise}">${T.ende}</div>
  </div>`;
}

async function grafik(tmp, endeDauer) {
  const symbole = [];
  for (const s of SPIELE) symbole.push({ url: await bildUrl(`/symbol/${s.id}`), held: s.id === spot.spiel });
  const br = await browser();
  const d = {};
  try {
    const seite = await br.newPage({ viewport: { width: B, height: H } });
    const bild = async (html, kennung, dauer, zeit) => {
      await seite.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${html}`, { waitUntil: 'load' });
      await seite.evaluate(() => document.fonts.ready);
      await nichtsAbgeschnitten(seite, `${format}/${kennung}`);
      const ziel = join(tmp, `${kennung}.mp4`);
      const { stdin, fertig } = videoSenke({ fps: FPS, ziel });
      const n = Math.round(dauer * FPS);
      for (let i = 0; i < n; i++) {
        await seite.evaluate(zeit, i / FPS);
        const jpg = await seite.screenshot({ type: 'jpeg', quality: 92 });
        if (!stdin.write(jpg)) await new Promise((r) => stdin.once('drain', r));
      }
      stdin.end();
      await fertig;
      return ziel;
    };
    d.vorspann = await bild(vorspannHtml(symbole), 'vorspann', VORSPANN, (t) => {
      const weich = (x) => x * x * (3 - 2 * x);
      const k = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
      const hl = k(1.45, 1.75); // ab hier: das Spiel aus dem Spot tritt hervor
      for (const el of document.querySelectorAll('.kachel')) {
        const a = 0.15 + Number(el.dataset.i) * 0.11;
        const e = k(a, a + 0.18);
        const held = el.dataset.held === '1';
        let s = 0.6 + 0.4 * weich(e) + (e >= 1 ? 0.05 * Math.max(0, 1 - (t - a - 0.18) / 0.2) : 0);
        if (held) s += 0.22 * weich(hl);
        el.style.opacity = String(held ? e : e * (1 - 0.65 * weich(hl)));
        el.style.transform = `scale(${s})`;
        el.style.zIndex = held ? '2' : '1';
        if (held) el.style.boxShadow = `0 20px 50px rgba(0,0,0,.55),0 0 ${Math.round(90 * weich(hl))}px rgba(56,225,255,.8),0 0 0 3px rgba(120,200,255,.35)`;
      }
      document.getElementById('heute').style.opacity = String(weich(hl));
    });
    d.ende = await bild(endeHtml(), 'ende', endeDauer, (t) => {
      const weich = (x) => x * x * (3 - 2 * x);
      const e = Math.min(1, t / 0.45);
      const el = document.getElementById('ende');
      el.style.transform = `scale(${0.92 + 0.08 * weich(e)})`;
      el.style.opacity = String(0.3 + 0.7 * weich(e));
      const ph = (t % 0.5) / 0.5;
      document.getElementById('pille').style.transform = `scale(${1 + 0.04 * Math.max(0, 1 - ph * 4)})`;
    });
  } finally {
    await br.close();
  }
  return d;
}

// --- Lauf ------------------------------------------------------------------------
const quelle = join(SPOTS_DIR, spot.datei(L));
if (!existsSync(quelle)) throw new Error(`${quelle} fehlt`);
const stuecke = JSON.parse(readFileSync(join(MUSIK, 'stuecke.json'), 'utf8'));
const liste = (stuecke.stuecke ?? stuecke).filter((s) => /^spot/.test(s.datei));
const musik = liste[seed % liste.length];
if (!musik) throw new Error('kein spot-Stueck in musik/wellapps/stuecke.json');

mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'wellapps-altspot-'));
const ziel = join(out, `${name}.mp4`);
try {
  const spotDauer = await dauerVon(quelle);
  const endeDauer = spotDauer - spot.endkarteAb;
  const g = await grafik(tmp, endeDauer);
  const o1 = VORSPANN - BLENDE_1;              // Spot beginnt
  const o2 = o1 + spot.endkarteAb;              // WELLapps-Endkarte blendet ein
  const gesamt = o1 + spotDauer;
  const f = [
    `[0:v]fps=${FPS},format=yuv420p,setsar=1,settb=AVTB[a]`,
    `[1:v]trim=0:${(spot.endkarteAb + BLENDE_2).toFixed(3)},setpts=PTS-STARTPTS,fps=${FPS},scale=${B}:${H},format=yuv420p,setsar=1,settb=AVTB[b]`,
    `[2:v]fps=${FPS},format=yuv420p,setsar=1,settb=AVTB[c]`,
    `[a]fps=${FPS}[a2]`, `[b]fps=${FPS}[b2]`, `[c]fps=${FPS}[c2]`,
    `[a2][b2]xfade=transition=fade:duration=${BLENDE_1}:offset=${o1.toFixed(3)}[ab]`,
    `[ab][c2]xfade=transition=fade:duration=${BLENDE_2}:offset=${o2.toFixed(3)}[v]`,
    // Ton: Vorspann-Musik (normalisiert, ausgeblendet), dann der alte Spot mit seinem eigenen Ton.
    `[3:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,afade=t=in:d=0.05,afade=t=out:st=${(VORSPANN - 0.4).toFixed(3)}:d=0.4[m]`,
    `[1:a]aresample=48000,adelay=${Math.round(o1 * 1000)}:all=1[s]`,
    `[m][s]amix=inputs=2:duration=longest:normalize=0,afade=t=out:st=${(gesamt - 0.6).toFixed(3)}:d=0.6[au]`,
  ];
  await ffmpegText(['-y', '-i', g.vorspann, '-i', quelle, '-i', g.ende,
    '-ss', String(musik.start ?? 0), '-t', String(VORSPANN), '-i', join(MUSIK, musik.datei),
    '-filter_complex', f.join(';'), '-map', '[v]', '-map', '[au]',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', gesamt.toFixed(3), '-movflags', '+faststart', ziel]);

  const groesse = statSync(ziel).size;
  if (groesse < 500_000) throw new Error(`${ziel} ist nur ${groesse} Byte groß — kein Video.`);

  beiblatt({
    ordner: out, name, format, seed, sprache: L,
    caption: EN
      ? `${spiel.titel} is just one of them. 🎮\n\nOn ${DOMAIN} you play tons of games right in your browser: `
        + 'free, no download, no sign-up, on your phone and on PC.\n\n'
        + tags('freegames', 'mobilegames', 'gaming').replace('#browserspiele', '#browsergames')
      : `${spiel.titel} ist nur eins davon. 🎮\n\nAuf ${DOMAIN} spielst du jede Menge Spiele direkt im Browser: `
        + 'kostenlos, ohne Download, ohne Anmeldung, auf dem Handy und am PC.\n\n'
        + tags('gratisspiele', 'onlinespiele', 'handyspiele', 'gaming'),
    link: EN ? `Play here: ${DOMAIN}/en/` : `Hier spielen: ${DOMAIN}`,
    herkunft: `eigener App-Spot (tools/social/spots/${spot.datei(L)}, ohne dessen Store-Endkarte) im WELLapps-Rahmen: `
      + `Vorspann mit den Symbolen aller Spiele und Endkarte mit Logo von ${DOMAIN}`,
    ton: `Vorspann: eigen (musik/wellapps/${musik.datei} ab ${musik.start ?? 0} s); danach der Ton des Spots selbst`,
  });
  console.log(`✓ ${ziel}  (Spot ${spot.kennung}, ${gesamt.toFixed(1)} s, ${(groesse / 1e6).toFixed(1)} MB)`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
