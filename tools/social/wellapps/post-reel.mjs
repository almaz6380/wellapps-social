#!/usr/bin/env node
// WELLapps: Reels (1080×1920, 30 fps, stumm) für TikTok, Instagram und Facebook.
//
//   node tools/social/wellapps/post-reel.mjs --format spiel-reel --seed 42 --out /tmp/x
//   … --spiel 7                     bestimmtes Spiel statt Seed (nur Vorschau)
//
// Formate:
//   spiel-reel    ein Spiel: Symbol und Titel, dann seine echten Screenshots im
//                 Handy mit je einem Fakt, zum Schluss die Adresse (~15 s)
//   spiele-schau  alle Spiele im Schnelldurchlauf, je Titelbild und Kategorie,
//                 dann „Kostenlos. Ohne Download." und die Adresse (~16 s)
//   spiel-clip    ECHTE Spielszenen: ein Spiel wird live gespielt und in drei
//                 Schnitten aufgenommen, darunter eine eigene Melodie (~12 s,
//                 MIT Ton) — eigener Generator, siehe spiel-clip.mjs
//   spiel-mix     Werbespot: Szenen aus allen Spielen im Takt eines Drops,
//                 „1 Seite. Jede Menge Spiele.“ (~18 s, MIT Ton) — spiel-mix.mjs
//   alt-spot      alter App-Spot (Mahjong/Anigosha) mit WELLapps-Vorspann und
//                 -Endkarte (~17 s, MIT Ton) — alt-spot.mjs
//
// ⚠ Stumm (`-an`). Fremde Musik hat in einem kommerziellen Beitrag nichts zu
// suchen (dieselbe Regel wie bei Mahjong). Ton legt Josef, wenn er will, in der
// TikTok-App selbst darunter. Ausnahme: `spiel-clip` mit EIGENER, im Code
// erzeugter Melodie (melodie.mjs).
//
// Gezeichnet wird Bild für Bild: Die Seite bekommt die Zeit `t` gesetzt, ein
// Screenshot geht als JPEG an ffmpeg. Kein CSS-Timer — so ist jedes Bild
// reproduzierbar und hängt nicht an der Rechenleistung.

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { videoSenke } from '../../reels/encode.mjs';
import {
  F, SPIELE, SEITE, argumente, spielFuer, spielBilder, bildUrl, logoUrl, esc, schriftCss,
  browser, nichtsAbgeschnitten, beiblatt, HERKUNFT_SPIEL, tags, spielName,
} from './gemeinsam.mjs';

const B = 1080;
const H = 1920;
const FPS = 30;
const { format, seed, out, name, spielId } = argumente();

// `spiel-clip` nimmt live auf und hat Ton — ein ganz anderer Ablauf, eigene Datei.
// Der Tageslauf ruft fuer jedes Reel dieses Skript (motoren.mjs), deshalb hier.
if (format === 'spiel-clip') {
  await import('./spiel-clip.mjs');
  process.exit(0);
}
// `spiel-mix`: der Werbespot aus Szenen ALLER Spiele, im Takt geschnitten.
if (format === 'spiel-mix') {
  await import('./spiel-mix.mjs');
  process.exit(0);
}
// `alt-spot`: ein fertiger App-Spot (Mahjong, Anigosha) mit WELLapps-Vorspann und -Endkarte.
if (format === 'alt-spot') {
  await import('./alt-spot.mjs');
  process.exit(0);
}
const DOMAIN = SEITE.replace(/^https?:\/\//, '');

const css = `${schriftCss()}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${B}px;height:${H}px;overflow:hidden}
body{font-family:Outfit,sans-serif;color:${F.text};background:${F.grund};position:relative}
.glanz{position:absolute;inset:0;background:
  radial-gradient(1000px 900px at 0% 0%,rgba(56,225,255,.20),transparent 60%),
  radial-gradient(1000px 1000px at 100% 100%,rgba(59,130,255,.22),transparent 60%)}
.szene{position:absolute;inset:0;opacity:0}
.kopf{position:absolute;left:70px;right:70px;top:110px;height:100px;display:flex;align-items:center;gap:24px}
.kopf img{width:96px;height:96px;border-radius:24px;box-shadow:0 0 30px rgba(56,225,255,.35)}
.kopf .wort{font-size:54px;font-weight:800}
.kopf .wort b{color:${F.akzent}}
.pille{display:inline-block;padding:16px 30px;border-radius:999px;font-size:32px;font-weight:700;letter-spacing:.12em;
  text-transform:uppercase;color:${F.aufAkzent};background:linear-gradient(135deg,${F.akzent},${F.blau})}
.verlauf{background:linear-gradient(135deg,${F.akzent},${F.blau});-webkit-background-clip:text;color:transparent}
.telefon{position:absolute;border-radius:60px;border:14px solid #16264a;background:#000;overflow:hidden;
  box-shadow:0 40px 80px rgba(0,0,0,.6),0 0 0 3px rgba(120,200,255,.3)}
.telefon img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top;opacity:0}
.fakt{position:absolute;left:70px;right:70px;text-align:center;font-size:60px;font-weight:800;line-height:1.15;opacity:0}
.passt{line-height:1.3}
`;

const kopf = `<div class="kopf"><img src="${logoUrl()}"><div class="wort">WELL<b>apps</b></div></div>`;

/** Schlusskarte — bei beiden Formaten gleich. */
const schluss = (zeile) => `<div class="szene" id="schluss">
  <div style="position:absolute;left:0;right:0;top:470px;display:flex;flex-direction:column;align-items:center;gap:44px;text-align:center">
    <img src="${logoUrl()}" style="width:260px;height:260px;border-radius:60px;box-shadow:0 0 80px rgba(56,225,255,.45)">
    <div style="font-size:96px;font-weight:800">WELL<span class="verlauf">apps</span></div>
    <div class="passt" style="font-size:52px;font-weight:700;padding:0 80px">${zeile}</div>
    <div style="font-size:40px;color:${F.leise}">Ohne Download · Ohne Anmeldung</div>
    <div style="margin-top:30px;padding:28px 56px;border-radius:999px;font-size:62px;font-weight:800;color:${F.aufAkzent};
      background:linear-gradient(135deg,${F.akzent},${F.blau})">${esc(DOMAIN)}</div>
  </div></div>`;

// --- Formate -----------------------------------------------------------------------
// Jedes Format liefert HTML, die Dauer und eine Funktion `zeit`, die IM BROWSER
// laeuft (als Quelltext) und alle Elemente fuer den Zeitpunkt t setzt.
const FORMATE = {
  async 'spiel-reel'() {
    const s = spielFuer(seed, spielId);
    const b = await spielBilder(s);
    const screens = b.screens.slice(0, 3);
    const fakten = s.fakten.slice(0, screens.length);
    const html = `<div class="glanz"></div>
<div class="szene" id="intro">${kopf}
  <div style="position:absolute;left:0;right:0;top:470px;display:flex;flex-direction:column;align-items:center;gap:46px;text-align:center">
    <div class="pille">Spiel des Tages</div>
    <img id="symbol" src="${b.symbol}" style="width:400px;height:400px;border-radius:90px;box-shadow:0 30px 80px rgba(0,0,0,.6)">
    <div class="passt" style="font-size:${s.titel.length > 12 ? 104 : 120}px;font-weight:800;white-space:nowrap">${esc(s.titel)}</div>
    <div style="font-size:46px;font-weight:600;color:${F.akzent}">${esc(s.untertitel ?? s.kategorie)}</div>
  </div></div>
<div class="szene" id="spiel">${kopf}
  <div class="pille" style="position:absolute;right:70px;top:132px;letter-spacing:.06em;text-transform:none">${esc(s.titel)}</div>
  <div class="telefon" id="tel" style="left:${(B - 640) / 2}px;top:290px;width:640px;height:1240px">
    ${screens.map((src, i) => `<img id="sc${i}" src="${src}">`).join('')}</div>
  ${fakten.map((f, i) => `<div class="fakt passt" id="fk${i}" style="top:1600px">${esc(f)}</div>`).join('')}
</div>
${schluss(`${esc(s.titel)} kostenlos im Browser spielen`)}`;
    const T = { intro: 2.6, je: 2.8, schluss: 3.4 };
    const dauer = T.intro + T.je * screens.length + T.schluss;
    return {
      html, dauer, ids: [s.id],
      daten: { T, n: screens.length },
      zeit: `(t, d) => {
        const {T, n} = d;
        const ein = (a, l = .4) => Math.max(0, Math.min(1, (t - a) / l));
        const aus = (e, l = .4) => Math.max(0, Math.min(1, (e - t) / l));
        const weich = (x) => x * x * (3 - 2 * x);
        const intro = document.getElementById('intro');
        const iA = Math.min(ein(0, .35), aus(T.intro, .35));
        intro.style.opacity = iA;
        document.getElementById('symbol').style.transform = 'scale(' + (0.7 + 0.3 * weich(ein(0, .7))) + ')';
        const s0 = T.intro, s1 = T.intro + T.je * n;
        const sp = document.getElementById('spiel');
        sp.style.opacity = Math.min(ein(s0 - .2, .4), aus(s1, .35));
        const tel = document.getElementById('tel');
        tel.style.transform = 'translateY(' + (1 - weich(ein(s0 - .2, .6))) * 300 + 'px)';
        for (let i = 0; i < n; i++) {
          const a = s0 + i * T.je, e = a + T.je;
          const img = document.getElementById('sc' + i);
          // Spaetere Bilder liegen oben und blenden nur ein — kein Schwarz dazwischen.
          img.style.opacity = i === 0 ? 1 : ein(a - .15, .3);
          // langsamer Schwenk nach unten, damit das Bild lebt
          img.style.objectPosition = 'center ' + Math.round(100 * Math.max(0, Math.min(1, (t - a) / T.je)) * 0.35) + '%';
          const fk = document.getElementById('fk' + i);
          const fa = Math.min(ein(a + .1, .3), aus(e - .1, .3));
          fk.style.opacity = fa;
          fk.style.transform = 'translateY(' + (1 - weich(ein(a + .1, .4))) * 40 + 'px)';
        }
        const sch = document.getElementById('schluss');
        sch.style.opacity = ein(s1 - .05, .4);
        sch.style.transform = 'scale(' + (0.96 + 0.04 * weich(ein(s1, .6))) + ')';
      }`,
      caption: `${spielName(s)} – kostenlos im Browser ${s.emoji ?? ''}\n\n${s.satz}\n\n`
        + `${s.fakten.map((f) => `✓ ${f}`).join('\n')}\n\n`
        + 'Ohne Download, ohne Anmeldung – auf dem Handy und am PC.\n\n'
        + tags(...s.hashtags),
      link: `Hier spielen: ${DOMAIN}/spiel/${s.id}`,
    };
  },

  async 'spiele-schau'() {
    // Ohne freigegebenes Titelbild nimmt das Spiel seinen ersten freigegebenen
    // Screenshot — als Handy, nicht gestreckt.
    const karten = await Promise.all(SPIELE.map(async (s) => ({
      s,
      titel: s.titelbild ? await bildUrl(`/thumb/${s.id}`) : null,
      screen: s.titelbild ? null : await bildUrl(`/screen/${s.id}/${s.screens[0]}`),
      symbol: await bildUrl(`/symbol/${s.id}`),
    })));
    const html = `<div class="glanz"></div>
<div class="szene" id="intro">${kopf}
  <div style="position:absolute;left:70px;right:70px;top:600px;font-size:124px;font-weight:900;line-height:1.1">
    <div class="passt" style="white-space:nowrap;overflow:hidden">${SPIELE.length} Spiele.</div>
    <div class="passt verlauf" style="white-space:nowrap;overflow:hidden">0 Downloads.</div></div>
  <div class="passt" style="position:absolute;left:76px;right:70px;top:960px;font-size:50px;color:${F.leise};white-space:nowrap;overflow:hidden">Alles läuft direkt im Browser.</div>
</div>
${karten.map((k, i) => `<div class="szene" id="k${i}">${kopf}
  <div style="position:absolute;left:70px;right:70px;top:400px;height:705px;border-radius:50px;overflow:hidden;
    box-shadow:0 40px 90px rgba(0,0,0,.6),0 0 0 3px rgba(120,200,255,.3);background:linear-gradient(160deg,#10224a,#071026)">
    ${k.titel
    ? `<img src="${k.titel}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(30px) brightness(.6);transform:scale(1.2)">
       <img class="bild" src="${k.titel}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain">`
    : `<div class="bild" style="position:absolute;left:310px;top:35px;width:320px;height:635px;border-radius:40px;border:10px solid #16264a;overflow:hidden">
        <img src="${k.screen}" style="width:100%;height:100%;object-fit:cover;object-position:top"></div>`}
  </div>
  <div style="position:absolute;left:70px;right:70px;top:1170px;display:flex;align-items:center;gap:34px">
    <img src="${k.symbol}" style="width:170px;height:170px;border-radius:40px;flex-shrink:0">
    <div style="min-width:0">
      <div class="passt" style="font-size:${k.s.titel.length > 12 ? 78 : 88}px;font-weight:800;white-space:nowrap;overflow:hidden">${esc(k.s.titel)}</div>
      <div style="font-size:44px;font-weight:600;color:${F.akzent};margin-top:6px">${esc(k.s.kategorie)}</div>
    </div>
  </div>
  <div style="position:absolute;left:70px;right:70px;top:1390px;font-size:40px;color:${F.leise}">${i + 1} / ${SPIELE.length}</div>
</div>`).join('')}
${schluss('Kostenlos spielen auf Handy und PC')}`;
    const T = { intro: 2.4, je: 1.45, schluss: 3.4 };
    const dauer = T.intro + T.je * SPIELE.length + T.schluss;
    return {
      html, dauer, ids: SPIELE.map((s) => s.id),
      daten: { T, n: SPIELE.length },
      zeit: `(t, d) => {
        const {T, n} = d;
        const ein = (a, l = .3) => Math.max(0, Math.min(1, (t - a) / l));
        const aus = (e, l = .3) => Math.max(0, Math.min(1, (e - t) / l));
        const weich = (x) => x * x * (3 - 2 * x);
        const intro = document.getElementById('intro');
        intro.style.opacity = Math.min(ein(0, .3), aus(T.intro, .25));
        intro.style.transform = 'scale(' + (1.04 - 0.04 * weich(ein(0, .8))) + ')';
        for (let i = 0; i < n; i++) {
          const a = T.intro + i * T.je, e = a + T.je;
          const k = document.getElementById('k' + i);
          k.style.opacity = Math.min(ein(a - .1, .2), aus(e + .05, .2));
          const bild = k.querySelector('.bild');
          bild.style.transform = 'scale(' + (1.0 + 0.06 * Math.max(0, Math.min(1, (t - a) / T.je))) + ')';
        }
        const s1 = T.intro + T.je * n;
        const sch = document.getElementById('schluss');
        sch.style.opacity = ein(s1, .35);
        sch.style.transform = 'scale(' + (0.96 + 0.04 * weich(ein(s1, .6))) + ')';
      }`,
      caption: `${SPIELE.length} Spiele. 0 Downloads. 🎮\n\n`
        + `${SPIELE.map((s) => s.titel).join(', ')} – alles kostenlos im Browser, `
        + 'auf dem Handy und am PC, ohne Anmeldung.\n\nWelches spielst du zuerst?\n\n'
        + tags('gratisspiele', 'onlinespiele', 'handyspiele'),
    };
  },
};

// --- Lauf ------------------------------------------------------------------------
if (!FORMATE[format]) {
  console.error(`Unbekanntes Format „${format}". Möglich: ${Object.keys(FORMATE).join(', ')}`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const teil = await FORMATE[format]();
const ziel = join(out, `${name}.mp4`);
const bilder = Math.round(teil.dauer * FPS);

const br = await browser();
try {
  const seite = await br.newPage({ viewport: { width: B, height: H } });
  await seite.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${teil.html}`, { waitUntil: 'load' });
  await seite.evaluate(() => document.fonts.ready);
  await seite.evaluate(([f, d]) => { window.__zeit = eval(f); window.__d = d; }, [teil.zeit, teil.daten]);
  // Alles einmal sichtbar machen und pruefen, dass nichts abgeschnitten ist.
  await seite.evaluate(() => document.querySelectorAll('.szene,.fakt').forEach((e) => { e.style.opacity = 1; }));
  await nichtsAbgeschnitten(seite, `${format} (Seed ${seed})`);

  const { stdin, fertig } = videoSenke({ fps: FPS, ziel });
  for (let i = 0; i < bilder; i++) {
    await seite.evaluate((t) => window.__zeit(t, window.__d), i / FPS);
    const jpg = await seite.screenshot({ type: 'jpeg', quality: 90 });
    if (!stdin.write(jpg)) await new Promise((r) => stdin.once('drain', r));
  }
  stdin.end();
  await fertig;
} finally {
  await br.close();
}

// ⚠ ffmpeg kann mit 0 enden und nur einen leeren Container schreiben (siehe
// kalender-reel.mjs). Fünfzehn Sekunden 1080p sind nie unter 200 KB.
const groesse = statSync(ziel).size;
if (groesse < 200_000) throw new Error(`${ziel} ist nur ${groesse} Byte groß — kein Video.`);

beiblatt({
  ordner: out, name, format, seed, caption: teil.caption, link: teil.link,
  herkunft: HERKUNFT_SPIEL(teil.ids), ton: 'stille',
});
console.log(`✓ ${ziel}  (${teil.dauer.toFixed(1)} s, ${(groesse / 1e6).toFixed(1)} MB)`);
