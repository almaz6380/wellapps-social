#!/usr/bin/env node
// WELLapps: Bildkarten (1080×1350, 4:5) für Facebook und Instagram.
//
//   node tools/social/wellapps/post-bild.mjs --format spiel-des-tages --seed 42 --out /tmp/x
//   … --spiel 7                     bestimmtes Spiel statt Seed (nur Vorschau)
//
// Formate:
//   spiel-des-tages  Titelbild, Symbol, Satz und drei Fakten eines Spiels
//   spiel-einblick   drei echte Screenshots eines Spiels nebeneinander
//   ohne-download    „Kostenlos. Ohne Download. Ohne Anmeldung." + alle Symbole
//   handy-pc         dasselbe Spiel auf Monitor und Handy
//   kategorien       die sechs Kategorien mit ihren Spielen
//   entwickler       70 % der Werbeeinnahmen für Entwickler
//
// ⚠ Echte Spielbilder (siehe gemeinsam.mjs). Jede Zahl im Bild kommt aus
// spiele.json, und dort steht nur, was auf wellapps.app steht.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  F, SPIELE, DATEN, SEITE, argumente, spielFuer, spielBilder, bildUrl, logoUrl, esc, schriftCss,
  browser, nichtsAbgeschnitten, beiblatt, HERKUNFT_SPIEL, tags, spielName,
} from './gemeinsam.mjs';

const B = 1080;
const H = 1350;
const { format, seed, out, name, spielId } = argumente();
const DOMAIN = SEITE.replace(/^https?:\/\//, '');

const css = `${schriftCss()}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${B}px;height:${H}px;overflow:hidden}
body{font-family:Outfit,sans-serif;color:${F.text};background:${F.grund};position:relative}
.glanz{position:absolute;inset:0;background:
  radial-gradient(900px 700px at 0% 0%,rgba(56,225,255,.20),transparent 60%),
  radial-gradient(900px 800px at 100% 100%,rgba(59,130,255,.22),transparent 60%)}
.kopf{position:absolute;left:60px;right:60px;top:52px;height:96px;display:flex;align-items:center;gap:22px}
.kopf img{width:92px;height:92px;border-radius:22px;box-shadow:0 0 30px rgba(56,225,255,.35)}
.kopf .wort{font-size:50px;font-weight:800;letter-spacing:.01em}
.kopf .wort b{color:${F.akzent};font-weight:800}
.pille{margin-left:auto;padding:14px 26px;border-radius:999px;font-size:26px;font-weight:700;
  letter-spacing:.12em;text-transform:uppercase;color:${F.aufAkzent};
  background:linear-gradient(135deg,${F.akzent},${F.blau})}
.fuss{position:absolute;left:60px;right:60px;bottom:52px;height:96px;display:flex;align-items:center;
  justify-content:space-between;padding:0 34px;border-radius:28px;background:rgba(13,24,48,.85);
  border:2px solid rgba(120,200,255,.25)}
.fuss .vorteile{font-size:29px;font-weight:600;color:${F.text}}
.fuss .vorteile i{font-style:normal;color:${F.akzent};margin:0 10px}
.fuss .adresse{font-size:34px;font-weight:800;color:${F.akzent}}
.chips{display:flex;gap:14px;flex-wrap:nowrap}
.chip{padding:12px 22px;border-radius:999px;font-size:27px;font-weight:600;white-space:nowrap;
  background:rgba(56,225,255,.10);border:2px solid rgba(56,225,255,.45);color:${F.text}}
.passt{line-height:1.25;flex-shrink:0}
.telefon{border-radius:46px;border:10px solid #16264a;background:#000;overflow:hidden;
  box-shadow:0 30px 60px rgba(0,0,0,.55),0 0 0 2px rgba(120,200,255,.25)}
.telefon img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
`;

const kopf = (pille) => `<div class="glanz"></div>
<div class="kopf imbild"><img src="${logoUrl()}"><div class="wort">WELL<b>apps</b></div>
${pille ? `<div class="pille">${esc(pille)}</div>` : ''}</div>`;

const fuss = (links = 'Kostenlos<i>·</i>Ohne Download<i>·</i>Ohne Anmeldung') =>
  `<div class="fuss imbild"><div class="vorteile">${links}</div><div class="adresse">${esc(DOMAIN)}</div></div>`;

/** Zwei bis drei Telefone nebeneinander, das mittlere vorn. */
function telefone(screens, { breite = 300, hoehe = 600, links = 0, oben = 0, gesamt = B } = {}) {
  const n = Math.min(3, screens.length);
  const wahl = screens.slice(0, n);
  const abstand = n === 3 ? breite * 0.82 : breite * 0.62;
  const mitte = links + gesamt / 2;
  return wahl.map((src, i) => {
    const versatz = (i - (n - 1) / 2) * abstand;
    const vorn = n === 3 ? i === 1 : i === 1;
    const s = vorn ? 1 : 0.88;
    const dreh = n === 3 ? (i - 1) * 6 : (i === 0 ? -5 : 5);
    return `<div class="telefon imbild" style="position:absolute;width:${breite}px;height:${hoehe}px;
      left:${mitte + versatz - breite / 2}px;top:${oben}px;z-index:${vorn ? 3 : 1};
      transform:rotate(${vorn ? 0 : dreh}deg) scale(${s})"><img src="${src}"></div>`;
  }).join('');
}

// --- Formate ---------------------------------------------------------------------
const FORMATE = {
  async 'spiel-des-tages'() {
    const s = spielFuer(seed, spielId);
    const b = await spielBilder(s);
    // Ohne freigegebenes Titelbild (Anigosha) tragen die Screenshots den Kasten.
    const held = b.titelbild
      ? `<div class="imbild" style="position:absolute;left:80px;top:184px;width:920px;height:640px;border-radius:36px;
          overflow:hidden;box-shadow:0 30px 70px rgba(0,0,0,.6),0 0 0 2px rgba(120,200,255,.3)">
          <img src="${b.titelbild}" style="width:100%;height:100%;object-fit:cover"></div>`
      : `<div class="imbild" style="position:absolute;left:80px;top:184px;width:920px;height:640px;border-radius:36px;
          background:linear-gradient(160deg,#10224a,#071026);box-shadow:0 0 0 2px rgba(120,200,255,.3);overflow:hidden">
          ${telefone(b.screens, { breite: 270, hoehe: 540, oben: 50, gesamt: 920 })}</div>`;
    const html = `${kopf('Spiel des Tages')}${held}
<div class="imbild" style="position:absolute;left:80px;right:80px;top:856px;display:flex;align-items:center;gap:26px">
  <img src="${b.symbol}" style="width:120px;height:120px;border-radius:28px;box-shadow:0 10px 30px rgba(0,0,0,.5)">
  <div style="min-width:0">
    <div class="passt" style="font-size:${s.titel.length > 13 ? 60 : 70}px;font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden">${esc(s.titel)}</div>
    <div style="font-size:30px;color:${F.akzent};font-weight:600;margin-top:8px">${esc(s.untertitel ? `${s.untertitel} · ${s.kategorie}` : s.kategorie)}</div>
  </div>
</div>
<div class="passt imbild" style="position:absolute;left:80px;right:80px;top:1004px;height:88px;font-size:33px;line-height:1.3;color:${F.text};overflow:hidden">${esc(s.satz)}</div>
<div class="chips imbild passt" style="position:absolute;left:80px;right:80px;top:1106px;height:66px;overflow:hidden">${s.fakten.map((f) => `<div class="chip"${s.fakten.join('').length > 44 ? ' style="font-size:23px;padding:12px 18px"' : ''}>${esc(f)}</div>`).join('')}</div>
${fuss()}`;
    return {
      html, ids: [s.id],
      caption: `Spiel des Tages: ${spielName(s)} ${s.emoji ?? ''}\n\n${s.satz}\n\n`
        + `${s.fakten.map((f) => `✓ ${f}`).join('\n')}\n\n`
        + 'Kostenlos im Browser spielen – ohne Download, ohne Anmeldung.\n\n'
        + tags(...s.hashtags),
      link: `Hier spielen: ${DOMAIN}/spiel/${s.id}`,
    };
  },

  async 'spiel-einblick'() {
    const s = spielFuer(seed, spielId);
    const b = await spielBilder(s);
    const html = `${kopf('So sieht’s aus')}
<div class="imbild" style="position:absolute;left:80px;right:80px;top:178px;display:flex;align-items:center;gap:24px">
  <img src="${b.symbol}" style="width:96px;height:96px;border-radius:24px">
  <div class="passt" style="font-size:62px;font-weight:800;white-space:nowrap;overflow:hidden">${esc(s.titel)}</div>
</div>
${telefone(b.screens, { breite: 340, hoehe: 680, oben: 318 })}
<div class="passt imbild" style="position:absolute;left:80px;right:80px;top:1030px;height:88px;font-size:33px;line-height:1.3;text-align:center;overflow:hidden">${esc(s.satz)}</div>
${fuss()}`;
    return {
      html, ids: [s.id],
      caption: `So sieht ${s.titel} aus ${s.emoji ?? ''}\n\n${s.satz}\n\n`
        + `${s.fakten.join(' · ')}\n\nLäuft direkt im Browser – auf dem Handy und am PC, ohne Download.\n\n`
        + tags(...s.hashtags),
      link: `Hier spielen: ${DOMAIN}/spiel/${s.id}`,
    };
  },

  async 'ohne-download'() {
    const symbole = await Promise.all(SPIELE.map((s) => bildUrl(`/symbol/${s.id}`)));
    const zeile = (t) => `<div style="display:flex;align-items:center;gap:26px;font-size:76px;font-weight:800;line-height:1.08">
      <span style="display:inline-flex;width:72px;height:72px;border-radius:20px;align-items:center;justify-content:center;
      background:linear-gradient(135deg,${F.akzent},${F.blau});color:${F.aufAkzent};font-size:50px">✓</span>${t}</div>`;
    const kacheln = SPIELE.map((s, i) => `<div style="display:flex;flex-direction:column;align-items:center;gap:12px;width:200px">
      <img src="${symbole[i]}" style="width:150px;height:150px;border-radius:34px;box-shadow:0 12px 30px rgba(0,0,0,.5)">
      <div class="passt" style="font-size:25px;font-weight:600;color:${F.leise};white-space:nowrap;width:200px;text-align:center;overflow:hidden">${esc(s.titel)}</div></div>`).join('');
    const html = `${kopf()}
<div class="imbild" style="position:absolute;left:90px;top:200px;display:flex;flex-direction:column;gap:22px">
  ${zeile('Kostenlos.')}${zeile('Ohne Download.')}${zeile('Ohne Anmeldung.')}</div>
<div class="imbild" style="position:absolute;left:90px;right:90px;top:520px;font-size:34px;color:${F.leise}">Antippen und sofort spielen – direkt im Browser.</div>
<div class="imbild" style="position:absolute;left:60px;right:60px;top:640px;display:flex;flex-wrap:wrap;justify-content:space-between;row-gap:70px;padding:0 20px">${kacheln}</div>
${fuss('Spiele für Handy und PC')}`;
    return {
      html, ids: SPIELE.map((s) => s.id),
      caption: `Kostenlos. Ohne Download. Ohne Anmeldung. 🎮\n\n`
        + `Auf WELLapps tippst du ein Spiel an und spielst sofort – im Browser, auf dem Handy genauso wie am PC.\n\n`
        + `Dabei: ${SPIELE.map((s) => s.titel).join(', ')}.\n\n`
        + tags('gratisspiele', 'onlinespiele', 'handyspiele'),
    };
  },

  async 'handy-pc'() {
    // Nur Spiele mit freigegebenem Titelbild — der Monitor zeigt es.
    const auswahl = SPIELE.filter((s) => s.titelbild);
    const s = spielId ? spielFuer(seed, spielId) : auswahl[seed % auswahl.length];
    const b = await spielBilder(s);
    const monitor = b.titelbild ?? b.screens[0];
    const html = `${kopf()}
<div class="imbild" style="position:absolute;left:80px;right:80px;top:182px;font-size:72px;font-weight:800;line-height:1.05">Ein Link.<br><span style="background:linear-gradient(135deg,${F.akzent},${F.blau});-webkit-background-clip:text;color:transparent">Handy und PC.</span></div>
<div class="imbild" style="position:absolute;left:70px;top:430px;width:760px">
  <div style="border-radius:26px;border:14px solid #16264a;background:#000;overflow:hidden;height:470px;box-shadow:0 30px 60px rgba(0,0,0,.55),0 0 0 2px rgba(120,200,255,.25)">
    <img src="${monitor}" style="width:100%;height:100%;object-fit:cover"></div>
  <div style="margin:0 auto;width:160px;height:46px;background:#16264a;clip-path:polygon(18% 0,82% 0,100% 100%,0 100%)"></div>
  <div style="margin:0 auto;width:300px;height:14px;border-radius:8px;background:#1d315c"></div>
</div>
<div class="telefon imbild" style="position:absolute;left:720px;top:560px;width:290px;height:580px">
  <img src="${b.screens[0]}"></div>
<div class="imbild" style="position:absolute;left:80px;width:600px;top:1000px;font-size:32px;line-height:1.3;color:${F.leise}">
  <span style="color:${F.text};font-weight:700">${esc(s.titel)}</span> und alle anderen Spiele laufen direkt im Browser.</div>
${fuss()}`;
    return {
      html, ids: [s.id],
      caption: `Ein Link. Handy und PC. 📱💻\n\nAlle Spiele auf WELLapps laufen direkt im Browser – `
        + `nichts installieren, kein Konto anlegen. Im Bild: ${spielName(s)}.\n\n`
        + tags('onlinespiele', 'handyspiele', ...s.hashtags.slice(0, 1)),
      link: `Hier spielen: ${DOMAIN}/spiel/${s.id}`,
    };
  },

  async kategorien() {
    const symbole = Object.fromEntries(await Promise.all(
      SPIELE.map(async (s) => [s.id, await bildUrl(`/symbol/${s.id}`)]),
    ));
    const kacheln = DATEN.kategorien.map((k) => {
      const drin = SPIELE.filter((s) => s.kategorie === k.name);
      return `<div style="background:rgba(13,24,48,.8);border:2px solid rgba(120,200,255,.22);border-radius:30px;padding:24px 28px;height:272px;display:flex;flex-direction:column;gap:18px">
        <div class="passt" style="font-size:40px;font-weight:800;color:${F.akzent};white-space:nowrap;overflow:hidden">${esc(k.name)}</div>
        ${drin.map((s) => `<div style="display:flex;align-items:center;gap:16px">
          <img src="${symbole[s.id]}" style="width:64px;height:64px;border-radius:16px">
          <div class="passt" style="font-size:29px;font-weight:600;white-space:nowrap;overflow:hidden">${esc(s.titel)}</div></div>`).join('')}
      </div>`;
    }).join('');
    const html = `${kopf()}
<div class="imbild" style="position:absolute;left:80px;right:80px;top:180px;font-size:70px;font-weight:800">Was spielst du heute?</div>
<div class="imbild" style="position:absolute;left:60px;right:60px;top:300px;display:grid;grid-template-columns:1fr 1fr;gap:26px">${kacheln}</div>
${fuss()}`;
    return {
      html, ids: SPIELE.map((s) => s.id),
      caption: `Was spielst du heute? 🎮\n\n`
        + DATEN.kategorien.map((k) => `${k.emoji} ${k.name}: ${SPIELE.filter((s) => s.kategorie === k.name).map((s) => s.titel).join(', ')}`).join('\n')
        + '\n\nAlles kostenlos im Browser – ohne Download, ohne Anmeldung.\n\n'
        + tags('gratisspiele', 'onlinespiele', 'gaming'),
    };
  },

  async entwickler() {
    const titel = await Promise.all(SPIELE.filter((s) => s.titelbild).slice(0, 6).map((s) => bildUrl(`/thumb/${s.id}`)));
    const collage = titel.map((t, i) => `<img src="${t}" style="position:absolute;width:380px;height:285px;object-fit:cover;border-radius:24px;
      left:${(i % 3) * 360 - 40}px;top:${Math.floor(i / 3) * 300 + 160}px;transform:rotate(${(i % 2 ? 4 : -4)}deg);opacity:.22">`).join('');
    const schritt = (n, t) => `<div style="flex:1;background:rgba(13,24,48,.85);border:2px solid rgba(120,200,255,.25);border-radius:26px;padding:22px 20px;height:170px">
      <div style="font-size:44px;font-weight:900;color:${F.akzent};line-height:1">${n}</div>
      <div class="passt" style="font-size:29px;font-weight:600;margin-top:12px;height:76px;overflow:hidden">${t}</div></div>`;
    const html = `<div style="position:absolute;inset:0;overflow:hidden">${collage}</div>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,11,24,.2) 0%,rgba(5,11,24,.85) 45%,${F.grund} 70%)"></div>
${kopf('Für Entwickler').replace('<div class="glanz"></div>', '')}
<div class="imbild" style="position:absolute;left:80px;right:80px;top:960px;display:flex;gap:22px">
  ${schritt('1', 'HTML5-Spiel hochladen')}${schritt('2', 'Wir prüfen und stellen es online')}${schritt('3', 'Geld nach Spielzeit')}</div>
<div class="imbild" style="position:absolute;left:80px;right:80px;top:250px;font-size:66px;font-weight:800;line-height:1.08">Du entwickelst<br>Browserspiele?</div>
<div class="imbild" style="position:absolute;left:80px;top:440px;font-size:250px;font-weight:900;line-height:1;
  background:linear-gradient(135deg,${F.akzent},${F.blau});-webkit-background-clip:text;color:transparent">70 %</div>
<div class="imbild" style="position:absolute;left:86px;right:80px;top:710px;font-size:44px;font-weight:700">der Werbeeinnahmen gehen an dich.</div>
<div class="passt imbild" style="position:absolute;left:86px;right:80px;top:800px;height:100px;font-size:34px;line-height:1.35;color:${F.leise};overflow:hidden">
  Lade dein HTML5-Spiel hoch. Wir prüfen es, stellen es online, und die Einnahmen werden nach Spielzeit verteilt.</div>
${fuss('Spiel hochladen auf')}`;
    return {
      html, ids: SPIELE.filter((s) => s.titelbild).slice(0, 6).map((s) => s.id),
      caption: 'Du entwickelst Browserspiele? 👾\n\n'
        + 'Lade dein HTML5-Spiel auf WELLapps hoch. Wir prüfen es, stellen es online, '
        + 'und du bekommst 70 % der Werbeeinnahmen – verteilt nach der Spielzeit deines Spiels.\n\n'
        + tags('gamedev', 'indiegame', 'html5'),
      link: `Spiel hochladen: ${DOMAIN}/hochladen`,
    };
  },
};

// --- Lauf ----------------------------------------------------------------------
if (!FORMATE[format]) {
  console.error(`Unbekanntes Format „${format}". Möglich: ${Object.keys(FORMATE).join(', ')}`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const teil = await FORMATE[format]();

const br = await browser();
try {
  const seite = await br.newPage({ viewport: { width: B, height: H } });
  await seite.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${teil.html}`, { waitUntil: 'load' });
  await seite.evaluate(() => document.fonts.ready);
  await nichtsAbgeschnitten(seite, `${format} (Seed ${seed})`);
  writeFileSync(join(out, `${name}.jpg`), await seite.screenshot({ type: 'jpeg', quality: 92 }));
} finally {
  await br.close();
}

beiblatt({
  ordner: out, name, format, seed, caption: teil.caption, link: teil.link,
  herkunft: HERKUNFT_SPIEL(teil.ids),
});
console.log(`✓ ${join(out, `${name}.jpg`)}`);
