// WELLapps (die Spieleplattform https://wellapps.app) — was Bild- und
// Reel-Generator teilen: Spieldaten, Bilder von der Seite, Schrift, Farben,
// Browser und das Beiblatt.
//
// --- Warum der Motor HIER liegt und nicht im Plattform-Repo (07.12.2026) -----
//
// Die Plattform lebt in almaz6380/brainstorm (Ordner plattform/), entwickelt
// wird dort auf einem Feature-Zweig, nicht auf main. Ein Motor muss aber auf
// dem STANDARDZWEIG seines Repos liegen, sonst sieht ihn der Tageslauf nicht
// (CLAUDE.md, Falle 2). Und der Motor braucht aus jenem Repo nichts: Titel- und
// Screenshots holt er frisch von der laufenden Seite, die Texte stehen in
// spiele.json daneben. Deshalb zeigt `pfad` in apps.json auf DIESES Repo — auf
// dem Runner ist das $SOCIAL_WURZEL/wellapps-social, also ohne eigenen Checkout.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

export const HIER = dirname(fileURLToPath(import.meta.url));
export const WURZEL = join(HIER, '..', '..', '..');
export const SEITE = (process.env.WELLAPPS_URL || 'https://wellapps.app').replace(/\/$/, '');

export const DATEN = JSON.parse(readFileSync(join(HIER, 'spiele.json'), 'utf8'));
export const SPIELE = DATEN.spiele;

// Farben der Plattform (plattform/public/static/style.css).
export const F = {
  grund: '#050b18', flaeche: '#0d1830', text: '#eaf2ff', leise: '#8fa3c8',
  akzent: '#38e1ff', blau: '#3b82ff', aufAkzent: '#02101f',
};

export function argumente() {
  const a = process.argv.slice(2);
  const w = (n, s = null) => { const i = a.indexOf(`--${n}`); return i === -1 ? s : a[i + 1]; };
  const format = w('format');
  const seed = Number(w('seed', 1));
  const out = w('out', join(WURZEL, 'out', 'social', 'wellapps-probe'));
  const name = w('name', `wellapps-${format}-de-s${seed}`);
  // `--spiel <id>` nur fuer Vorschauen von Hand; der Tageslauf waehlt ueber den Seed.
  const spielId = w('spiel');
  if (!format) throw new Error('--format fehlt');
  return { format, seed, out, name, spielId };
}

/** Das Spiel zum Seed — oder das ausdruecklich bestellte. */
export function spielFuer(seed, spielId) {
  if (spielId) {
    const s = SPIELE.find((x) => String(x.id) === String(spielId));
    if (!s) throw new Error(`Spiel ${spielId} steht nicht in spiele.json`);
    return s;
  }
  return SPIELE[seed % SPIELE.length];
}

// --- Bilder von der Seite ------------------------------------------------------
//
// ⚠ Echte Bilder, frisch geholt — kein Platzhalter. Antwortet die Seite nicht,
// bricht der Generator ab: Ein Beitrag mit leerem Kasten waere schlimmer als
// keiner. Zwischengespeichert wird nur fuer die Dauer eines Rechners (tmp),
// damit ein Reel nicht dieselben Bilder zwanzigmal holt.
const LAGER = join(tmpdir(), 'wellapps-bilder');

async function hole(pfad) {
  mkdirSync(LAGER, { recursive: true });
  const datei = join(LAGER, createHash('sha1').update(SEITE + pfad).digest('hex'));
  if (existsSync(datei)) return readFileSync(datei);
  const r = await fetch(SEITE + pfad);
  if (!r.ok) throw new Error(`${SEITE}${pfad} antwortet ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length < 1000) throw new Error(`${SEITE}${pfad} ist nur ${b.length} Byte groß`);
  writeFileSync(datei, b);
  return b;
}

function mime(b) {
  if (b.slice(0, 4).toString() === 'RIFF') return 'image/webp';
  if (b[0] === 0x89) return 'image/png';
  return 'image/jpeg';
}

export async function bildUrl(pfad) {
  const b = await hole(pfad);
  return `data:${mime(b)};base64,${b.toString('base64')}`;
}

/** Alle freigegebenen Bilder eines Spiels als data-URLs. */
export async function spielBilder(s) {
  return {
    titelbild: s.titelbild ? await bildUrl(`/thumb/${s.id}`) : null,
    symbol: await bildUrl(`/symbol/${s.id}`),
    screens: await Promise.all(s.screens.map((n) => bildUrl(`/screen/${s.id}/${n}`))),
  };
}

export function logoUrl() {
  return `data:image/png;base64,${readFileSync(join(HIER, 'logo.png')).toString('base64')}`;
}

// --- Seite -----------------------------------------------------------------------
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function schriftCss() {
  const outfit = readFileSync(join(WURZEL, 'tools', 'reels', 'assets', 'outfit.woff2')).toString('base64');
  return `@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${outfit}) format('woff2');font-weight:100 900}`;
}

export async function browser() {
  const { chromium } = await import('playwright');
  return chromium.launch(process.env.CHROMIUM_PFAD ? { executablePath: process.env.CHROMIUM_PFAD } : {});
}

/**
 * Prueft, dass nichts abgeschnitten ist: Jedes Element mit `.passt` muss in
 * seinen Kasten passen, und nichts darf ueber den Bildrand ragen.
 */
export async function nichtsAbgeschnitten(seite, kennung) {
  const fehler = await seite.evaluate(() => {
    const raus = [];
    for (const e of document.querySelectorAll('.passt')) {
      if (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2) {
        raus.push(`zu lang: „${e.textContent.trim().slice(0, 60)}"`);
      }
    }
    const B = window.innerWidth, H = window.innerHeight;
    for (const e of document.querySelectorAll('.imbild')) {
      const r = e.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > B + 1 || r.bottom > H + 1) {
        raus.push(`ragt ueber den Rand: ${e.className}`);
      }
    }
    return raus;
  });
  if (fehler.length) throw new Error(`${kennung}: ${fehler.join('; ')}`);
}

// --- Beiblatt --------------------------------------------------------------------
//
// Dasselbe Format wie die uebrigen Generatoren (Kopf, CAPTION, LINK, VOR DEM
// POSTEN). ⚠ Die Rubrik nach der Caption ist eine GRENZE fuer captionAus(),
// kein Zierrat — ohne sie liefe die Caption bis ans Dateiende.
export function beiblatt({ ordner, name, format, seed, caption, link, herkunft, ton, sprache = 'de' }) {
  const zeilen = [
    name, '='.repeat(name.length), '',
    `Marke: WELLapps   Format: ${format}   Sprache: ${sprache.toUpperCase()}   Seed: ${seed}`,
    '',
    '── CAPTION ZUM KOPIEREN ──────────────────────────────',
    '',
    caption.trim(),
    '',
  ];
  if (link) zeilen.push('── LINK ──────────────────────────────────────────────', '', link, '');
  zeilen.push(
    '── VOR DEM POSTEN ────────────────────────────────────',
    '',
    `- Medienherkunft: ${herkunft}`,
  );
  if (ton) zeilen.push(`- Tonquelle: ${ton}`);
  zeilen.push('');
  writeFileSync(join(ordner, `${name}.txt`), zeilen.join('\n'));
}

export const HERKUNFT_SPIEL = (ids) => 'spielbilder (Titelbild, Symbol und Screenshots der eigenen Plattform, '
  + `geholt von ${SEITE.replace(/^https?:\/\//, '')} fuer Spiel ${ids.join(', ')}; keine KI-Menschen, kein Plättchen)`;

/** Die Hashtag-Zeile: Marke zuerst, dann Nische, dann das Spiel. Gekuerzt wird zentral. */
export const tags = (...extra) => ['#wellapps', '#browserspiele', ...extra.map((t) => `#${t}`)].join(' ');

/** Das Spiel in der gewuenschten Sprache: englisch mit `titel_en`, falls das Spiel einen hat. */
export const inSprache = (s, sprache) => (sprache === 'en' && s.titel_en ? { ...s, titel: s.titel_en } : s);

export const spielName = (s) => (s.untertitel ? `${s.titel} – ${s.untertitel}` : s.titel);
