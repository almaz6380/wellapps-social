// WELLapps: echte Spielszenen aufnehmen (fuer das Reel-Format `spiel-clip`).
//
// Das Spiel laeuft LIVE unter https://g<id>.wellapps.app/ in Chromium, im
// Hochformat (432×768 CSS-Pixel, deviceScaleFactor 2.5 → 1080×1920). Die
// Eingaben kommen aus spielzuege.mjs — je Spiel ein kleines Skript, das
// wirklich spielt (Glaeser umgiessen, Paare abraeumen, Fragen beantworten,
// lenken …).
//
// --- Warum Screencast und nicht recordVideo ------------------------------------
//
// Playwrights `recordVideo` schreibt VP8 mit fester, niedriger Bitrate — bei
// 1080×1920 sieht man Bloecke. Der CDP-Screencast liefert dagegen JPEGs in
// voller Aufloesung, je mit Zeitstempel. Daraus wird hier ein Film mit festen
// 30 fps: Fuer jeden Takt gilt das juengste Bild davor. Ruht der Bildschirm,
// schickt Chromium keine neuen Bilder — dann steht eben das letzte, wie im
// echten Spiel.
//
// --- Schnitte --------------------------------------------------------------------
//
// Aufgenommen wird nicht am Stueck, sondern in Fenstern: `schnitt(dauer, aktion)`
// nimmt `dauer` Sekunden auf und laesst waehrenddessen `aktion(laeuft)` spielen.
// Menues, Ladezeiten und Vorbereitung dazwischen landen nicht im Film.

import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { FFMPEG } from '../../reels/encode.mjs';

export const VIEW = { width: 432, height: 768 };
export const DSF = 2.5;
export const FPS = 30;

/** Browser fuer Live-Seiten. Hinter einem Proxy (lokal) mit dessen Adresse. */
export async function liveBrowser() {
  const { chromium } = await import('playwright');
  const opt = {
    // WebGL (Mountain Ride) braucht im Runner ohne GPU die Software-Ausgabe.
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required'],
  };
  if (process.env.CHROMIUM_PFAD) opt.executablePath = process.env.CHROMIUM_PFAD;
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (proxy) opt.proxy = { server: proxy };
  return chromium.launch(opt);
}

/**
 * Browser-Kontext fuer ein Spiel. `sprache` 'de' (Standard) oder 'en': Die Spiele
 * lesen die Sprache aus navigator.language / Accept-Language (die gesetzte
 * locale) und speichern im frischen Profil noch keine eigene Wahl — mit 'en'
 * zeigen alle Clip-Spiele englische Oberflaechen (Stand 08.12.2026).
 */
export async function liveKontext(br, { touch = false, dsf = DSF, sprache = 'de' } = {}) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const en = sprache === 'en';
  return br.newContext({
    viewport: VIEW, deviceScaleFactor: dsf,
    locale: en ? 'en-US' : 'de-DE', timezoneId: en ? 'Europe/London' : 'Europe/Vienna',
    isMobile: touch, hasTouch: touch,
    // Nur hinter dem Proxy der Arbeitsumgebung noetig (eigene CA); im Runner aus.
    ignoreHTTPSErrors: Boolean(proxy),
    // Ton der Spiele bleibt draussen — die Melodie kommt aus melodie.mjs.
  });
}

/**
 * Startet den Screencast einer Seite. Gibt { schnitt, schnitte, stopp } zurueck.
 * `schnitte` sammelt je Fenster die Bilder [{ t, data }] samt Anfangsbild.
 */
export async function screencast(seite, { dsf = DSF } = {}) {
  let cdp = null;
  let letztes = null; // juengstes Bild ueberhaupt (fuer den Anfang eines Fensters)
  let offen = null; // laufendes Fenster
  const schnitte = [];
  // ⚠ Ein Seitenwechsel auf eine andere Herkunft (about:blank → g2.wellapps.app)
  // tauscht den Renderer-Prozess, und der Screencast schweigt danach. Deshalb
  // startet er erst beim ersten Schnitt und nach jeder Navigation neu.
  seite.on('framenavigated', (f) => { if (f === seite.mainFrame()) cdp = null; });

  async function starten() {
    if (cdp) return;
    const neu = await seite.context().newCDPSession(seite);
    neu.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const bild = { t: metadata.timestamp, data };
      letztes = bild;
      if (offen) offen.bilder.push(bild);
      neu.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await neu.send('Page.startScreencast', {
      format: 'jpeg', quality: 88,
      maxWidth: Math.round(VIEW.width * dsf), maxHeight: Math.round(VIEW.height * dsf),
    });
    cdp = neu;
    // Ein erstes Bild abwarten (ruht die Seite, kommt trotzdem eines).
    const bis = Date.now() + 1500;
    const vorher = letztes;
    while (letztes === vorher && Date.now() < bis) await new Promise((r) => setTimeout(r, 30));
  }

  /** Nimmt `dauer` s auf, waehrend `aktion(laeuft)` spielt. */
  async function schnitt(dauer, aktion = async () => {}) {
    await starten();
    const a = Date.now() / 1000;
    const e = a + dauer;
    offen = { a, e, start: letztes, bilder: [] };
    const laeuft = () => Date.now() / 1000 < e;
    const spiel = Promise.resolve().then(() => aktion(laeuft)).catch((f) => {
      console.warn(`   ⚠ Zug im Schnitt: ${f.message.split('\n')[0]}`);
    });
    while (laeuft()) await new Promise((r) => setTimeout(r, 40));
    const fenster = offen;
    offen = null;
    schnitte.push(fenster);
    await spiel;
    return fenster;
  }

  async function stopp() {
    if (!cdp) return;
    await cdp.send('Page.stopScreencast').catch(() => {});
    await cdp.detach().catch(() => {});
  }
  return { schnitt, schnitte, stopp, bilderSeit: () => letztes };
}

/** Wie viele verschiedene Bilder ein Fenster hat — zu wenige heisst: nichts los. */
export const bewegung = (f) => f.bilder.length;

/**
 * Schreibt ein Fenster als MP4 mit festen 30 fps (Bildgroesse wie aufgenommen).
 */
export function fensterAlsVideo(fenster, ziel) {
  const n = Math.round((fenster.e - fenster.a) * FPS);
  const p = spawn(FFMPEG, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', ziel], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => { err += d; });
  const fertig = new Promise((res, rej) => {
    p.on('error', rej);
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}: ${err.slice(-1500)}`))));
  });
  p.stdin.on('error', () => {});
  return (async () => {
    let j = 0;
    let akt = fenster.start ?? fenster.bilder[0];
    if (!akt) throw new Error('Fenster ohne ein einziges Bild');
    const puffer = new Map();
    for (let i = 0; i < n; i++) {
      const t = fenster.a + i / FPS;
      while (j < fenster.bilder.length && fenster.bilder[j].t <= t) akt = fenster.bilder[j++];
      let b = puffer.get(akt);
      if (!b) { puffer.clear(); b = Buffer.from(akt.data, 'base64'); puffer.set(akt, b); }
      if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once('drain', r));
    }
    p.stdin.end();
    await fertig;
    if (statSync(ziel).size < 20_000) throw new Error(`${ziel} ist leer`);
    return ziel;
  })();
}
