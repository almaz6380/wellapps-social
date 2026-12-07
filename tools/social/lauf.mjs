#!/usr/bin/env node
// Tageslauf: waehlt die Posts aus, ruft die Motoren der vier Repos auf,
// prueft, bucht und liefert aus.
//
//   node tools/social/lauf.mjs --trocken            was liefe die naechsten 14 Tage
//   node tools/social/lauf.mjs --trocken --tage 30  laengerer Blick
//   node tools/social/lauf.mjs --pruefung           Vorflug gegen Gegenbeispiele
//   node tools/social/lauf.mjs --app anigosha       nur eine App
//   node tools/social/lauf.mjs --winkel paar         bestimmten Winkel bestellen
//   node tools/social/lauf.mjs --datum 2026-09-01   anderer Tag als heute
//
// Der Trockenlauf rendert nichts. Er beantwortet die einzige Frage, die vor
// dem ersten echten Lauf zaehlt: Wiederholt sich das System? Wer erst nach
// dem Rendern nachsieht, hat 20 Minuten pro Antwort bezahlt.

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ladeApps, ladeLedger, waehlePosts, vorschau, aktivesFestival, mulberry32, saat,
} from './waehlen.mjs';
import { pruefe, berichte, storeSatz, captionAus } from './vorflug.mjs';
import { hashtagsFuer, linkZeile } from './beschreibung.mjs';
import { aufruf, ergebnisse, ausgabeOrt } from './motoren.mjs';
import { baueGalerie } from './galerie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const hat = (n) => argv.includes(`--${n}`);
const wert = (n, s) => { const i = argv.indexOf(`--${n}`); return i === -1 ? s : argv[i + 1]; };

const APPS = ladeApps();
const NUR_APP = wert('app', null);
const HEUTE = wert('datum', new Date().toISOString().slice(0, 10));
const TAGE = Number(wert('tage', 14));
const NUR_VORHANDEN = hat('nur-vorhanden');

const appSchluessel = Object.keys(APPS).filter((k) => !k.startsWith('_'))
  .filter((k) => !NUR_APP || k === NUR_APP);

// ---------------------------------------------------------------- Trockenlauf
function trockenlauf() {
  console.log(`Trockenlauf ab ${HEUTE}, ${TAGE} Tage${NUR_VORHANDEN ? ' (nur gebaute Formate)' : ''}\n`);
  const fest = aktivesFestival(HEUTE);
  if (fest) console.log(`Aktives Mahjong-Festival: ${fest.id}\n`);

  for (const k of appSchluessel) {
    const app = APPS[k];
    const tage = vorschau({ app: k, start: HEUTE, tage: TAGE, anzahl: app.posts_pro_tag, nurVorhanden: NUR_VORHANDEN, sprachen: app.sprachen });
    const gesamt = tage.flatMap((t) => t.posts);

    console.log(`━━ ${app.name}  (${app.nische})`);
    if (!gesamt.length) { console.log('   keine Winkel verfuegbar\n'); continue; }

    for (const t of tage.slice(0, 7)) {
      const zeile = t.posts.map((p) => `${p.medium === 'reel' ? '▶' : '▣'} ${p.winkel} [${p.sprache}]`).join('   ');
      console.log(`   ${t.datum}  ${zeile || '—'}`);
    }
    if (TAGE > 7) console.log(`   … (${TAGE - 7} weitere Tage)`);

    // Die eigentliche Kennzahl: wie oft wiederholt sich ein Winkel?
    const zaehl = {};
    for (const p of gesamt) zaehl[p.winkel] = (zaehl[p.winkel] ?? 0) + 1;
    const verteilung = Object.entries(zaehl).sort((a, b) => b[1] - a[1]);
    const maxWdh = verteilung[0]?.[1] ?? 0;
    const reels = gesamt.filter((p) => p.medium === 'reel').length;
    const gelockert = gesamt.some((p) => p.gelockert);

    console.log(`   ${gesamt.length} Posts · ${verteilung.length} verschiedene Winkel · ` +
      `${reels} Reels / ${gesamt.length - reels} Bilder · haeufigster Winkel ${maxWdh}×` +
      (gelockert ? '  ⚠ Sperre gelockert, Vorrat zu klein' : ''));
    console.log(`   Store-Satz: „${storeSatz(app, app.sprachen[0])}"\n`);
  }
}

// ------------------------------------------------------------- Vorflug-Probe
// Absichtlich falsche Posts. Jeder MUSS abgelehnt werden — sonst ist die
// Leitplanke Dekoration.
function vorflugProbe() {
  const faelle = [
    { name: 'WELLbooked ohne Ausrufezeichen',
      app: 'wellbooked', post: { sprache: 'de' },
      texte: { caption: 'Mit WELLbooked findest du freie Termine.', tonquelle: 'stille' } },

    { name: 'WELLbooked-Video mit Tonspur',
      app: 'wellbooked', post: { sprache: 'de' },
      texte: { caption: 'WELLbooked! findet freie Termine.', tonquelle: 'musikbett' } },

    { name: 'WELLbooked!-Kalender-Reel mit eigenem Ton (nur clip-reel darf)',
      app: 'wellbooked', post: { sprache: 'de', medium: 'reel', format: 'kalender-demo' },
      texte: { caption: 'WELLbooked! organisiert, du arbeitest.', tonquelle: 'eigen' } },

    { name: 'WELLbooked!-Clip-Reel mit FREMDEM Ton',
      app: 'wellbooked', post: { sprache: 'de', medium: 'reel', format: 'clip-reel' },
      texte: { caption: 'WELLbooked! organisiert, du arbeitest.', tonquelle: 'musikbett' } },

    { name: 'Mahjong mit Trending-Sound',
      app: 'mahjong', post: { sprache: 'en' },
      texte: { caption: 'Can you spot the pair?', tonquelle: 'tiktok-trending' } },

    { name: 'Anigosha mit KI-Figurenbild',
      app: 'anigosha', post: { sprache: 'de', medium: 'bild' },
      texte: { caption: 'Nur echte Fans schaffen 3/3', medienherkunft: 'ki-bild' } },

    { name: 'Anigosha mit KI-Figur, die nicht die eigene ist',
      // Die Ausnahme vom 25.09.2026 gilt NUR fuer den eigenen Jungen — eine
      // KI-Figur ohne „eigene Figur" in der Herkunft bleibt verboten.
      app: 'anigosha', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Nur echte Fans schaffen 3/3', medienherkunft: 'ki-menschen (Anime-Held)',
        wasserzeichen: true } },

    { name: 'Anigosha-Junge MIT AI-Plaettchen (er ist Anime, kein realer Mensch)',
      // Josef, 26.09.2026: „Nicht bei anigosha wenn nur der animejunge zu sehen ist."
      app: 'anigosha', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Richtig oder falsch?',
        medienherkunft: 'ki-figur (eigene Anime-Figur „Junge" aus dem Anigosha-Werbespot)',
        wasserzeichen: true } },

    { name: 'Gemalte Figur mit AI-Plaettchen',
      app: 'mahjong', post: { sprache: 'en', medium: 'reel' },
      texte: { caption: 'Every single tile. Gone.', tonquelle: 'eigen',
        medienherkunft: 'ki-figur (gemalte Einblendungen Junge/Opa/Tempel)', wasserzeichen: true } },

    { name: 'Anigosha mit dem eigenen Jungen als „ki-menschen" ohne Plaettchen',
      // Falsch eingeordnet: realistisch ohne Kennzeichnung bleibt rot.
      app: 'anigosha', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Richtig oder falsch?',
        medienherkunft: 'ki-menschen (eigene Figur „Junge" aus dem Anigosha-Werbespot)' } },

    { name: 'WELLbooked!-Kategoriebild ohne Wasserzeichen',
      // ⚠ Dieser Fall fehlte — und genau deshalb ist der Fehler durchgerutscht.
      // Die Probe deckte nur FullRep ab, waehrend WELLbookeds Kategoriebilder
      // seit jeher KI-erzeugt sind und Personen zeigen.
      app: 'wellbooked', post: { sprache: 'de' },
      texte: { caption: 'WELLbooked! zeigt freie Termine in deiner Naehe.',
        tonquelle: 'stille', medienherkunft: 'ki-menschen (kein Wasserzeichen)' } },

    { name: 'KI-erzeugte Menschen ohne Wasserzeichen',
      app: 'fullrep', post: { sprache: 'de' },
      texte: { caption: 'Kraft folgt der Wiederholung.',
        medienherkunft: 'ki-menschen (kein Wasserzeichen)' } },

    { name: 'Store-Link in der Caption',
      app: 'anigosha', post: { sprache: 'de' },
      texte: { caption: 'Hol es dir: https://apps.apple.com/app/id6797757350' } },

    { name: 'WELLapps nennt einen Store (es gibt keine App im Store)',
      app: 'wellapps', post: { sprache: 'de', medium: 'bild' },
      texte: { caption: 'Spiel des Tages: LoonPop. Jetzt auch fuer Android.' } },

    { name: 'Sechs Hashtags (erlaubt sind fuenf)',
      app: 'anigosha', post: { sprache: 'de' },
      texte: { caption: 'Nur echte Fans schaffen 3/3.',
        hashtags: '#anigosha #anime #animequiz #quiz #otaku #weeb' } },
  ];

  const gut = [
    { name: 'FullRep korrekt: ohne Quelle, beide Stores erlaubt',
      app: 'fullrep', post: { sprache: 'de' },
      texte: { caption: 'Kreatin gehoert zu den am besten untersuchten Supplementen. '
        + 'Im App Store und bei Google Play.' } },

    { name: 'WELLbooked! korrekt: Marke mit !, stumm',
      app: 'wellbooked', post: { sprache: 'de' },
      texte: { caption: 'WELLbooked! zeigt freie Termine in deiner Naehe.', tonquelle: 'stille' } },

    { name: 'FullRep-Uebungskarte, reine Technik',
      app: 'fullrep', post: { sprache: 'de' },
      texte: { caption: 'Bankdruecken. Flachbank mit der Langhantel.' } },

    { name: 'KI-Bild MIT Wasserzeichen geht durch',
      app: 'fullrep', post: { sprache: 'de' },
      texte: { caption: 'Kraft folgt der Wiederholung.',
        medienherkunft: 'ki-menschen (Wasserzeichen gesetzt)', wasserzeichen: true } },

    { name: 'WELLbooked!-Kategoriebild MIT Wasserzeichen geht durch',
      app: 'wellbooked', post: { sprache: 'de' },
      texte: { caption: 'WELLbooked! zeigt freie Termine in deiner Naehe.',
        tonquelle: 'stille', medienherkunft: 'ki-menschen (Wasserzeichen gesetzt)',
        wasserzeichen: true } },

    { name: 'WELLbooked!-Clip OHNE Menschen braucht KEIN Plaettchen',
      // Josef, 23.09.2026: „ai wasserzeichen weg wenn keine person sichtbar".
      // Wortlaut wie im Beiblatt aus make-reel.mjs (clip-reel, menschen: false).
      app: 'wellbooked', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'WELLbooked! organisiert, du arbeitest.', tonquelle: 'stille',
        medienherkunft: 'ki-bild (KI-Clip ohne Menschen, kein Plättchen) — aus '
          + 'wellbooked/docs/social/clips/, Herkunft in HERKUNFT.md' } },

    { name: 'WELLbooked!-Clip-Reel mit eigenem Ton (Zustimmung Inhaberin)',
      app: 'wellbooked', post: { sprache: 'de', medium: 'reel', format: 'clip-reel' },
      texte: { caption: 'WELLbooked! organisiert, du arbeitest.', tonquelle: 'eigen',
        medienherkunft: 'ki-menschen (Wasserzeichen gesetzt)', wasserzeichen: true } },

    { name: 'Echtes Foto braucht KEIN Wasserzeichen',
      app: 'fullrep', post: { sprache: 'de' },
      texte: { caption: 'Bankdruecken mit der Langhantel.', medienherkunft: 'echtes Foto' } },

    { name: 'Anigosha korrekt: Typografie, beide Stores',
      app: 'anigosha', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Nur echte One-Piece-Fans schaffen 3/3. Gratis im App Store und bei Google Play.',
        medienherkunft: 'typografie' } },

    { name: 'Anigosha mit dem eigenen Jungen, OHNE AI-Plaettchen',
      // Josef, 25.09.2026: „immer mit dem Jungen" — und 26.09.2026: kein
      // Plaettchen, er ist eine Anime-Figur.
      app: 'anigosha', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Richtig oder falsch? Gratis im App Store und bei Google Play.',
        medienherkunft: 'ki-figur (eigene Anime-Figur „Junge" aus dem Anigosha-Werbespot, kein Plättchen)' } },

    { name: 'Swaply: Comic-Begleiter ohne Plaettchen',
      app: 'swaply', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Wenn der Impuls kommt: Routine tauschen.',
        medienherkunft: 'ki-figur (Swaply-Begleiter, Comic, kein Plättchen)' } },

    { name: 'Swaply: realistisches Raucherfoto MIT Plaettchen',
      app: 'swaply', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Wenn der Impuls kommt: Routine tauschen.',
        medienherkunft: 'ki-menschen (realistisches KI-Foto, Wasserzeichen gesetzt)', wasserzeichen: true } },

    { name: 'Swaply: KI-Filmszene OHNE Plaettchen, KI-Label von Hand',
      // Josef, 27.09.2026: „das ki wasserzeichen ist aber nicht notwendig".
      app: 'swaply', post: { sprache: 'de', medium: 'reel' },
      texte: { caption: 'Tausch statt Verzicht.',
        medienherkunft: 'ki-menschen (realistische KI-Filmszene, kein Wasserzeichen — KI-Label beim Posten setzen)' } },

    { name: 'Genau fuenf Hashtags und der App-Link gehen durch',
      app: 'anigosha', post: { sprache: 'de', medium: 'bild' },
      texte: { caption: 'Nur echte Fans schaffen 3/3.',
        applink: 'Hier laden: anigosha.vercel.app/get',
        hashtags: '#anigosha #anime #animequiz #quiz #otaku',
        medienherkunft: 'typografie' } },

    { name: 'WELLapps korrekt: Browser, Handy und PC, eigener Link',
      app: 'wellapps', post: { sprache: 'de', medium: 'bild' },
      texte: { caption: 'Spiel des Tages: LoonPop. Kostenlos im Browser – ohne Download, ohne Anmeldung, auf dem Handy und am PC.',
        applink: 'Hier spielen: wellapps.app/spiel/6',
        hashtags: '#wellapps #browserspiele #geschicklichkeitsspiel #casualgame #ballon',
        medienherkunft: 'spielbilder (Titelbild, Symbol und Screenshots der eigenen Plattform)' } },

    { name: 'WELLbooked!-Hashtag ohne Ausrufezeichen ist erlaubt',
      // ⚠ In #WELLbooked ist das „!" nicht moeglich. Die Marken-Regel nimmt
      // das Feld `hashtags` deshalb aus — seit die Hashtags wirklich mit
      // rausgehen, muss dieser Fall geprueft sein.
      app: 'wellbooked', post: { sprache: 'de' },
      texte: { caption: 'WELLbooked! zeigt freie Termine in deiner Naehe.',
        tonquelle: 'stille', hashtags: '#WELLbooked #Wellness #Tirol' } },
  ];

  let fehler = 0;
  console.log('Gegenbeispiele — jedes MUSS abgelehnt werden:\n');
  for (const f of faelle) {
    const e = pruefe({ appSchluessel: f.app, app: APPS[f.app], post: f.post, texte: f.texte });
    const ok = !e.bestanden;
    if (!ok) fehler++;
    console.log(`  ${ok ? '✓ abgelehnt ' : '✗ DURCHGELASSEN'}  ${f.name}`);
    if (ok) console.log(`               → ${e.funde.filter((x) => x.hart).map((x) => x.regel).join(', ')}`);
  }

  console.log('\nGute Faelle — jeder MUSS durchgehen:\n');
  for (const f of gut) {
    const e = pruefe({ appSchluessel: f.app, app: APPS[f.app], post: f.post, texte: f.texte });
    if (!e.bestanden) fehler++;
    console.log(berichte(e, f.name));
  }

  console.log(`\n${fehler === 0 ? '✓ Alle Leitplanken greifen.' : `✗ ${fehler} Fehler.`}`);
  return fehler;
}

// ------------------------------------------------------------- Kartenlauf
//
//   node tools/social/lauf.mjs --karte --app anigosha --text "Dein Satz."
//
// Eine freie Karte auf Zuruf. Sie ist KEIN Winkel der Rotation, und das ist
// Absicht: Ein Winkel wird gewuerfelt, diese Karte wird bestellt. Stuende sie
// in ideen/<app>.json, zoege der Tageslauf sie irgendwann von selbst — und
// dann ohne Text, weil der nur von aussen kommen kann.
//
// Was sie mit dem Tageslauf teilt: denselben Motor, dieselbe Leitplanke,
// denselben Ledger. Was sie nicht teilt: Sie ERSETZT den Tag nicht, sondern
// haengt genau eine Zeile an. Deshalb darf danach nur ihr eigener Seed
// gepostet werden (`posten.mjs --seed`), sonst geht das Tagespaket von heute
// Morgen ein zweites Mal raus.
async function kartenlauf() {
  const k = NUR_APP;
  const text = wert('text', null);

  if (!k || !APPS[k]) {
    console.error(`--app fehlt oder ist unbekannt. Moeglich: ${appSchluessel.join(', ')}`);
    process.exit(1);
  }
  if (!text) {
    console.error('--text fehlt. Die freie Karte hat keine Datenquelle, aus der');
    console.error('sich ein fehlender Text ersetzen liesse.');
    process.exit(1);
  }
  // ⚠ Nur Anigoshas Generator kennt `freie-karte`. Ohne diese Probe liefe der
  // Lauf bei den anderen vier bis zum Motor durch und schluege dort mit
  // „unbekanntes Format" fehl — eine Meldung, die nach einem kaputten
  // Werkzeug aussieht statt nach einem, das es fuer diese App noch nicht gibt.
  if (k !== 'anigosha') {
    console.error(`Fuer ${APPS[k].name} ist das Format „freie-karte" noch nicht gebaut.`);
    console.error('Bisher kann es nur Anigosha (tools/post-bild.mjs).');
    process.exit(1);
  }

  // ⚠ Bild oder Video, und das entscheidet mehr als das Aussehen: TikTok nimmt
  // NUR Videos. Eine freie Karte geht deshalb nur auf Facebook und Instagram,
  // ein freies Reel auf alle drei (posten.mjs:371 ueberspringt TikTok bei
  // jedem Bild mit „kein Video").
  const MEDIUM = wert('medium', 'bild');
  if (!['bild', 'reel'].includes(MEDIUM)) {
    console.error(`--medium ${MEDIUM} gibt es nicht. Erlaubt: bild, reel.`);
    process.exit(1);
  }

  const app = APPS[k];
  const sprache = (app.sprachen ?? ['de'])[0];
  // Der Seed identifiziert den Beitrag gegenueber posten.mjs. Er muss deshalb
  // eindeutig sein, auch wenn am selben Tag zwei Karten bestellt werden — aus
  // Datum und App abgeleitet waere er beide Male derselbe.
  const seed = Math.floor(Math.random() * 900000) + 100000;

  // ⚠ Der Winkel heisst bei beiden „freie-karte" — er ist die Kennung im
  // Ledger, und dort zaehlt, dass es eine Bestellung war und kein gewuerfelter
  // Winkel. Das FORMAT unterscheidet sich, weil es den Motor waehlt.
  const format = MEDIUM === 'reel' ? 'ansage' : 'freie-karte';
  const post = {
    winkel: 'freie-karte', format, medium: MEDIUM,
    sprache, seed, schluessel: 'frei',
    frei: {
      text,
      haken: wert('haken', null),
      marke: wert('marke', null),
      cta: wert('cta', null),
    },
    dateiname: `${k}-${format}-${sprache}-s${seed}`,
  };

  app.storeSatz = storeSatz(app, sprache);
  const ort = ausgabeOrt(k, app, HEUTE);
  const plan = aufruf({
    appSchluessel: k, app, post,
    wuerfel: mulberry32(saat(HEUTE, k, 'freie-karte', String(seed))),
    out: ort.fuerMotor,
  });

  console.log(`${MEDIUM === 'reel' ? 'Freies Reel' : 'Freie Karte'} fuer ${app.name}`
    + ` · ${sprache} · Seed ${seed}\n`);
  console.log(`   „${text}"\n`);

  for (const s of plan.schritte) {
    execFileSync(s.cmd, s.args, {
      cwd: s.cwd, stdio: 'inherit',
      env: { ...process.env, ...browserUmgebung() },
    });
  }

  const dateien = ergebnisse(ort.abs, post.dateiname, seed);
  const captionDatei = dateien.find((f) => f.endsWith('.txt'));
  if (!captionDatei) {
    console.error('\n✗ Der Generator hat keine Caption-Datei hinterlassen.');
    process.exit(1);
  }
  const beiblatt = readFileSync(captionDatei, 'utf8');

  // ⚠ Dieselbe Leitplanke wie im Tageslauf, und hier ist sie WICHTIGER:
  // Im Tageslauf kommt der Text aus geprueften Daten, hier tippt ihn ein
  // Mensch am Handy. Eine Karte, die hier durchfaellt, wird nicht abgelegt.
  const pruefung = pruefe({
    appSchluessel: k, app, post,
    texte: {
      caption: captionAus(beiblatt),
      // Getrennt, aus demselben Grund wie im Tageslauf oben: die Regel
      // „Marke mit Ausrufezeichen" nimmt das Feld `hashtags` aus.
      hashtags: hashtagsFuer(beiblatt).map((t) => `#${t}`).join(' '),
      applink: linkZeile(app, post.sprache, beiblatt),
      medienherkunft: 'typografie',
    },
  });
  if (!pruefung.bestanden) {
    console.error(berichte(pruefung, 'freie-karte'));
    process.exit(1);
  }

  // Ein Nachlauf ERGAENZT den Tag. Die Zeilen von heute Morgen bleiben stehen
  // — sonst waeren die Beitraege des Tages fuer posten.mjs nicht mehr da.
  const ledger = ladeLedger();
  ledger.zeilen.push({
    app: k, datum: HEUTE, winkel: 'freie-karte', medium: MEDIUM,
    schluessel: 'frei', inhalt: `seed${seed}`, sprache,
  });
  writeFileSync(join(HIER, 'ledger.json'), JSON.stringify(ledger, null, 2) + '\n');

  console.log(`\n✓ ${dateien.map((f) => f.split('/').pop()).join(', ')}`);
  console.log(`\nNaechster Schritt — NUR diesen Beitrag ablegen:`);
  console.log(`   node tools/social/posten.mjs --echt --app ${k} --seed ${seed}`);
  // Der Workflow liest den Seed hier heraus, statt ihn noch einmal zu wuerfeln.
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `seed=${seed}\n`);
  }
}

// ------------------------------------------------------------------- Einstieg
if (hat('pruefung')) {
  process.exit(vorflugProbe() === 0 ? 0 : 1);
} else if (hat('karte')) {
  await kartenlauf();
} else if (hat('trocken')) {
  trockenlauf();
} else {
  const bericht = await tageslauf();

  // ⚠ Ein echter Lauf, bei dem KEIN Beitrag entstanden ist, ist ein
  // Fehlschlag und muss sich auch so verhalten. Vorher endete er mit 0 —
  // der erste Lauf im Workflow meldete deshalb „erfolgreich", obwohl beide
  // Renderaufrufe an einem fehlenden Paket gescheitert waren. Ein gruener
  // Haken, hinter dem nichts steht, ist schlimmer als ein roter.
  if (hat('echt') && bericht.length
      && !bericht.some((b) => b.dateien?.length && !b.verworfen && !b.fehler)) {
    console.error('\n✗ Kein einziger Beitrag ist entstanden.');
    process.exit(1);
  }
}

// --------------------------------------------------- Vorschau-Server (Mahjong)
// ⚠ Mahjongs Reels und Bildposts fotografieren die LAUFENDE App ab; ohne
// `vite preview` bricht jeder Aufruf mit ERR_CONNECTION_REFUSED ab. Beim ersten
// unbeaufsichtigten Lauf war genau das der Grund fuer zwei fehlende Posts.
// Einen laufenden Server vorauszusetzen ist im Zeitplanbetrieb keine Annahme,
// die man treffen darf — also startet der Lauf ihn selbst und raeumt ihn weg.
async function erreichbar(url) {
  try {
    const a = new AbortController();
    const t = setTimeout(() => a.abort(), 1500);
    const r = await fetch(url, { signal: a.signal });
    clearTimeout(t);
    return r.ok;
  } catch { return false; }
}

async function starteVorschau(app) {
  const url = 'http://127.0.0.1:5199/';
  if (await erreichbar(url)) return null;   // laeuft schon, nichts zu tun

  console.log('   Vorschau-Server wird gestartet …');
  // Der Bau muss vorher durch sein, sonst liefert preview einen leeren dist-Ordner.
  execFileSync('npm', ['run', 'build'], { cwd: app.pfad, stdio: 'ignore' });
  const kind = spawn('npx', ['vite', 'preview', '--port', '5199', '--host', '127.0.0.1'],
    { cwd: app.pfad, stdio: 'ignore', detached: false });

  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (await erreichbar(url)) return kind;
  }
  kind.kill();
  throw new Error('Vorschau-Server kam nicht hoch (20 s gewartet)');
}

// ⚠ CHROMIUM_PFAD nur setzen, wenn dort auch wirklich ein Browser liegt.
//
// Vorher stand hier ein festes `?? '/opt/pw-browsers/chromium'`. Das ist der
// Pfad im Abbild der Cloud-Sitzung und dort goldrichtig — auf einem
// GitHub-Runner gibt es ihn nicht. Ein gesetzter, aber falscher Pfad ist
// schlimmer als gar keiner: Playwright nimmt ihn als `executablePath` und
// scheitert, statt seinen eigenen, frisch installierten Browser zu finden.
function browserUmgebung() {
  const gesetzt = process.env.CHROMIUM_PFAD;
  if (gesetzt) return { CHROMIUM_PFAD: gesetzt };
  const imAbbild = '/opt/pw-browsers/chromium';
  return existsSync(imAbbild) ? { CHROMIUM_PFAD: imAbbild } : {};
}

// ------------------------------------------------------------------ Tageslauf
async function tageslauf() {
  const ledger = ladeLedger();
  const echt = hat('echt');

  // ⚠ Einen Tag, der schon im Ledger steht, ZUERST rauswerfen — sonst haengt
  // ein zweiter Lauf desselben Tages seine Zeilen einfach an.
  //
  // Das ist beim Entwickeln am 30.08.2026 passiert: drei Laeufe, 6 statt 2
  // Zeilen je App. Zwei Folgen, beide unangenehm:
  //   1. posten.mjs haette den Tag dreifach in die Kanaele geladen.
  //   2. waehlen.mjs zaehlt die letzten Verwendungen je Winkel. Ein
  //      dreifach gezaehlter Winkel gilt als frischer benutzt, als er ist —
  //      die Rotation verrutscht still und faellt niemandem auf.
  //
  // Ein Tageslauf ist ein ERSETZEN, kein Anhaengen: Was heute gilt, ist das,
  // was der letzte Lauf von heute erzeugt hat.
  //
  // ⚠ AUSSER bei einem Nachlauf (`--variante N`). Der entsteht, wenn Josef
  // einen Beitrag abgelehnt hat und einen anderen will — dann sollen die
  // Winkel von heute GESPERRT bleiben, sonst zieht der Nachlauf als Erstes
  // wieder den, der eben abgelehnt wurde. Ein Nachlauf ergaenzt, er ersetzt
  // nicht.
  //
  // ⚠⚠ BESTELLTE BEITRAEGE (`schluessel: 'frei'`) BLEIBEN STEHEN.
  //
  // Am 18.09.2026 selbst hineingelaufen: vormittags eine freie Karte gebaut
  // (Seed 120391, lag fertig in der Merkliste), danach den Tageslauf
  // angestossen — und der hat ihre Ledger-Zeile mit weggeraeumt. Die Karte
  // selbst blieb liegen, aber `posten.mjs` postet nur, was im Ledger steht;
  // ein spaeterer Versandlauf haette sie nicht mehr gefunden.
  //
  // Der Grund fuer das Ersetzen gilt fuer sie naemlich nicht: Es soll
  // verhindern, dass ein zweiter Lauf desselben Tages seine GEWUERFELTEN
  // Winkel anhaengt und die Rotation verrutscht. Eine bestellte Karte wurde
  // nie gewuerfelt — sie kann die Rotation gar nicht verschieben, und sie
  // entsteht per Definition ausserhalb des Tageslaufs.
  const VARIANTE = Number(wert('variante', 0)) || 0;
  // ⚠ Einen bestimmten Winkel bestellen statt wuerfeln. Nur fuer den Fall
  // „mach mir nochmal den Beitrag mit X" — die Rotation bleibt sonst, wie sie
  // ist. Mehrere kommagetrennt; bei mehreren Apps gilt die Liste fuer jede,
  // und ein Winkel, den eine App nicht kennt, bricht ihren Lauf ab.
  const NUR_WINKEL = (wert('winkel', '') || '')
    .split(',').map((x) => x.trim()).filter(Boolean);
  if (echt && !VARIANTE) {
    const vorher = ledger.zeilen.length;
    ledger.zeilen = ledger.zeilen.filter(
      (z) => !(z.datum === HEUTE && appSchluessel.includes(z.app) && z.schluessel !== 'frei'),
    );
    const weg = vorher - ledger.zeilen.length;
    if (weg) console.log(`(${weg} Ledger-Zeile(n) von heute ersetzt — es gab schon einen Lauf)\n`);
    const bestellt = ledger.zeilen.filter(
      (z) => z.datum === HEUTE && appSchluessel.includes(z.app) && z.schluessel === 'frei',
    ).length;
    if (bestellt) console.log(`(${bestellt} bestellte(r) Beitrag/Beitraege von heute bleiben stehen)\n`);
  }
  if (VARIANTE) console.log(`Nachlauf, Variante ${VARIANTE} — die Winkel von heute bleiben gesperrt.\n`);
  // Jede App rendert in ihr eigenes out/social/<datum> — siehe die Erklaerung
  // zu ausgabeOrt() in motoren.mjs.
  const bericht = [];

  console.log(`${echt ? 'Tageslauf' : 'Vorschau (ohne --echt wird nichts gerendert)'} fuer ${HEUTE}\n`);

  let vorschau = null;
  for (const k of appSchluessel) {
    const app = APPS[k];
    // ⚠ Eine App OHNE Kanal laeuft bei „alle" nicht mit (07.12.2026, WELLapps).
    // Sie haette nirgends hin gekonnt — posten.mjs ueberspringt sie —, aber
    // trotzdem gerendert, Winkel im Ledger verbraucht und mit jedem Ausfall der
    // Seite den ganzen Lauf rot gefaerbt. Mit `--app <name>` laeuft sie, damit
    // sich ein Probelauf ohne Konten machen laesst.
    if (!NUR_APP && !app.kanaele?.length) {
      console.log(`━━ ${app.name}\n   uebersprungen — in apps.json steht noch kein Kanal `
        + `(nur mit --app ${k})\n`);
      continue;
    }
    if (echt && k === 'mahjong') {
      try { vorschau = await starteVorschau(app); }
      catch (e) { console.log(`   ✗ ${e.message}`); }
    }
    const posts = waehlePosts({
      app: k, heute: HEUTE, ledger, variante: VARIANTE,
      // ⚠ Die Sprache kommt aus apps.json, nicht mehr aus dem Winkel.
      sprachen: app.sprachen,
      anzahl: Number(wert('anzahl', app.posts_pro_tag)),
      nurVorhanden: NUR_VORHANDEN || echt,
      nurWinkel: NUR_WINKEL.length ? NUR_WINKEL : null,
    });
    console.log(`━━ ${app.name}`);
    // ⚠ Ein bestellter Winkel, der wegfaellt, wird GENANNT (21.09.2026).
    //
    // Am 21.09. waren zwei Winkel bestellt, einer kam — und das Protokoll
    // sagte nur „1 von 1 Posts fertig". Der Grund war voellig in Ordnung
    // (`status: "neu"` plus `nurVorhanden` bei jedem echten Lauf), aber er
    // stand nirgends, und der Lauf war gruen. Eine Bestellung ist die
    // Handlung eines Menschen; sie halb auszufuehren, ohne es zu sagen, ist
    // ein stiller Fehlschlag.
    for (const { id, grund } of posts.weggefallen ?? []) {
      console.log(`   ⚠ bestellt, aber nicht dabei: ${id} — ${grund}`);
    }
    if (!posts.length) { console.log('   nichts verfuegbar\n'); continue; }

    for (const post of posts) {
      post.dateiname = `${k}-${post.winkel}-${post.sprache}-s${post.seed}`;
      app.storeSatz = storeSatz(app, post.sprache);
      const wuerfel = mulberry32(saat(HEUTE, k, post.winkel, 'motor'));
      const ort = ausgabeOrt(k, app, HEUTE);
      const plan = aufruf({ appSchluessel: k, app, post, wuerfel, out: ort.fuerMotor });

      console.log(`   ${post.medium === 'reel' ? '▶' : '▣'} ${post.winkel} · ${post.sprache} · Seed ${post.seed}`);
      for (const s of plan.schritte) {
        console.log(`     $ ${s.args.filter((a) => !a.startsWith('/')).join(' ')}`);
      }

      if (!echt) { bericht.push({ app: k, post, dateien: [] }); continue; }

      try {
        for (const s of plan.schritte) {
          execFileSync(s.cmd, s.args, {
            cwd: s.cwd, stdio: 'pipe',
            env: { ...process.env, ...browserUmgebung() },
          });
        }
      } catch (e) {
        // ⚠ Die LETZTEN Zeilen eines Node-Stacks sind „Node.js v22" und
        // Klammern. Beim ersten Serverausfall stand als ganze Fehlermeldung
        // „✗ }" da — der eigentliche Grund (ERR_CONNECTION_REFUSED) lag
        // mittendrin. Deshalb die erste Zeile suchen, die wie ein Grund
        // aussieht.
        //
        // ⚠ Und die erste Zeile, die „Error" ENTHAELT, ist auch nicht der
        // Grund: Node druckt vor der Meldung die schuldige QUELLZEILE. Im
        // Workflow stand deshalb als ganze Diagnose „const err = new
        // Error(message);" — richtig zitiert, vollkommen nutzlos. Zuerst
        // also die Kopfzeile einer Ausnahme suchen („TypeError: …",
        // „Error [ERR_MODULE_NOT_FOUND]: …"), die steht am Zeilenanfang.
        const roh = (e.stderr?.toString() || e.message).trim().split('\n');
        const kopfzeile = /^(?:[A-Z][\w$]*Error|Error)(?: \[[^\]]+\])?: /;
        const grund = roh.find((z) => kopfzeile.test(z.trim()))
          ?? roh.find((z) => /error:|✗|refused|ENOENT|not found|Cannot find/i.test(z))
          ?? roh.find((z) => z.trim() && !/^\s*[{}^)]/.test(z))
          ?? roh[0];
        console.log(`     ✗ ${grund.slice(0, 220)}`);
        bericht.push({ app: k, post, fehler: grund, dateien: [] });
        continue;
      }

      const dateien = ergebnisse(ort.abs, post.dateiname, post.seed);
      const captionDatei = dateien.find((f) => f.endsWith('.txt'));
      const beiblatt = captionDatei ? readFileSync(captionDatei, 'utf8') : '';
      // Geprueft wird, was gepostet wird — nicht die Anleitung drumherum.
      const caption = captionAus(beiblatt);

      // ⚠ Die Hashtags gehen als EIGENES Feld in die Pruefung, nicht als Teil
      // der Caption. Die Regel „Marke mit Ausrufezeichen" nimmt das Feld
      // `hashtags` naemlich ausdruecklich aus — in #WELLbooked ist das
      // Ausrufezeichen nicht moeglich. Steckten sie in `caption`, verwuerfe
      // die Leitplanke jeden WELLbooked!-Beitrag.
      //
      // Und es sind genau die fuenf, die beschreibung.mjs anhaengt, nicht
      // die laengere Liste aus dem Beiblatt. Geprueft wird, was rausgeht.
      const hashtags = hashtagsFuer(beiblatt).map((t) => `#${t}`).join(' ');

      // Leitplanke auf dem FERTIGEN Text, nicht auf der Absicht. Ein Post,
      // der hier durchfaellt, wird nicht ausgeliefert.
      const pruefung = pruefe({
        appSchluessel: k, app, post,
        texte: {
          caption,
          hashtags,
          applink: linkZeile(app, post.sprache, beiblatt),
          // Steht die Tonquelle im Beiblatt („- Tonquelle: eigen …"), gilt
          // sie — die WELLbooked!-Clip-Reels haben seit 23.09.2026 Ton. Sonst
          // die bisherige Annahme je App.
          tonquelle: beiblatt.match(/^- Tonquelle:\s*([a-z-]+)/m)?.[1]
            ?? (post.medium === 'reel'
              ? (k === 'mahjong' ? 'synth' : k === 'wellbooked' ? 'stille' : 'eigen')
              : undefined),
          // Die Herkunft steht im Beiblatt („Medienherkunft: …"). Sie dort
          // zu lesen ist verlaesslicher, als sie hier zu erraten.
          medienherkunft: (beiblatt.match(/^- Medienherkunft:\s*(.+)$/m)?.[1]
            ?? (k === 'anigosha' ? 'typografie' : undefined)),
          wasserzeichen: /Wasserzeichen gesetzt/.test(beiblatt) || undefined,
        },
      });

      if (!pruefung.bestanden) {
        console.log(berichte(pruefung, post.winkel).split('\n').slice(1).join('\n'));
        bericht.push({ app: k, post, dateien, verworfen: pruefung.funde });
        continue;
      }

      console.log(`     ✓ ${dateien.map((f) => f.split('/').pop()).join(', ')}`);
      bericht.push({ app: k, post, dateien });
      ledger.zeilen.push({
        app: k, datum: HEUTE, winkel: post.winkel, medium: post.medium,
        schluessel: post.schluessel, inhalt: `seed${post.seed}`, sprache: post.sprache,
      });
    }
    console.log();
  }

  // Der selbst gestartete Server wird auch selbst beendet — ein Zeitplan, der
  // Prozesse hinterlaesst, sammelt sie ueber Wochen an.
  if (vorschau) vorschau.kill();

  if (echt) {
    writeFileSync(join(HIER, 'ledger.json'), JSON.stringify(ledger, null, 2) + '\n');
    const gut = bericht.filter((b) => b.dateien.length && !b.verworfen && !b.fehler);
    console.log(`${gut.length} von ${bericht.length} Posts fertig`);
    for (const b of gut) console.log(`   ${b.dateien.find((f) => !f.endsWith('.txt')) ?? b.dateien[0]}`);
    const schlecht = bericht.filter((b) => b.verworfen || b.fehler);
    if (schlecht.length) {
      console.log(`⚠ ${schlecht.length} verworfen oder fehlgeschlagen — siehe oben.`);
    }

    // ⚠ Ein FEHLENDER MOTOR ist kein gewoehnlicher Fehlschlag.
    //
    // Am 19.09.2026 lieferten WELLbooked und Mahjong seit Tagen nur 1 von 2
    // Beitraegen. Im Protokoll stand je eine Zeile:
    //
    //   ✗ Error: Cannot find module '…/wellbooked/docs/social/post-bild.mjs'
    //
    // Der Lauf wurde trotzdem gruen — nach der bisherigen Regel zu Recht: Eine
    // gescheiterte App darf die anderen nicht mitreissen, und „8 von 10 Posts
    // fertig" ist ja ein Ergebnis. Nur liest das niemand, und so hat der
    // Zeitplan wochenlang stillschweigend zwei Beitraege am Tag verloren.
    //
    // Ursache war jedes Mal dieselbe: Der Generator lag nur auf einem
    // Feature-Zweig, und der Tageslauf checkt den Standardzweig aus. Lokal war
    // alles da — genau deshalb faellt es nur hier auf.
    //
    // ⚠ Ein von der Leitplanke VERWORFENER Beitrag faerbt weiterhin NICHT rot.
    // Das ist gewollte Qualitaetskontrolle und kein Defekt. Rot wird nur, was
    // gar nicht erst laufen konnte.
    const ohneMotor = bericht.filter(
      (b) => b.fehler && /Cannot find module|ERR_MODULE_NOT_FOUND|ENOENT/i.test(b.fehler),
    );
    if (ohneMotor.length) {
      console.error(`\n✗ ${ohneMotor.length} Beitrag/Beitraege konnten gar nicht erst laufen — `
        + 'der Generator fehlt:');
      for (const b of ohneMotor) {
        console.error(`   • ${b.app} · ${b.post.winkel}: ${b.fehler.slice(0, 160)}`);
      }
      console.error('  Liegt der Motor auf dem STANDARDZWEIG des Repos? Der Tageslauf');
      console.error('  checkt nur den aus. Ein Motor auf einem Feature-Zweig ist keiner.');
      // ⚠ exitCode statt exit(): Die Galerie und der Ledger unten sollen noch
      // geschrieben werden. Was durchkam, soll durchkommen — dieselbe Regel
      // wie in posten.mjs, nur faerbt der Lauf sich am Ende trotzdem rot.
      process.exitCode = 1;
    }

    const galerie = join(HIER, '..', '..', 'out', 'social', `galerie-${HEUTE}.html`);
    mkdirSync(dirname(galerie), { recursive: true });
    writeFileSync(galerie, baueGalerie({
      datum: HEUTE, apps: APPS, bericht,
      tmp: join(HIER, '..', '..', 'out', 'social', '.standbilder'),
    }));
    console.log(`\nGalerie: ${galerie}`);
  }
  return bericht;
}
