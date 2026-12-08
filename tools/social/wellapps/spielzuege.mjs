// WELLapps: je Spiel ein kleines Skript, das WIRKLICH spielt — fuer `spiel-clip`.
//
// Jedes Spiel bekommt { seite, schnitt, warte, zufall } und nimmt mit
// `schnitt(dauer, aktion)` 3–4 kurze Fenster auf. `aktion(laeuft)` spielt,
// solange `laeuft()` wahr ist. Was zwischen den Schnitten passiert (Menues,
// Level-Ende, Ladezeit), kommt nicht in den Film.
//
// ⚠ Jedes Skript faengt mit einem FRISCHEN Browser-Profil an (erstes Level,
// keine Fortschritte). Einfuehrungen, die ein neuer Spieler sieht, werden per
// localStorage als „schon gesehen“ markiert — so wie nach dem ersten Spielen.
// Die Schluessel stammen aus dem Quelltext der Spiele (Stand 07.12.2026).
//
// ⚠ Anigosha (Spiel 8) fehlt mit Absicht: keine Anime-Figuren (apps.json →
// wellapps.regeln.verbotene_medien).
//
// Aendert sich ein Spiel (andere Knoepfe, andere Klassen), scheitert hier sein
// Skript — der Generator nimmt dann das naechste Spiel, statt abzubrechen.

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Klickt den ersten sichtbaren Treffer, ohne zu werfen. `selektor` ist ein
 * CSS-Selektor oder ein RegExp fuer den Text eines Knopfs.
 */
async function tippe(seite, selektor, { timeout = 2500 } = {}) {
  try {
    await knopf(seite, selektor).click({ timeout });
    return true;
  } catch { return false; }
}

// ⚠ SPRACHE: Die Spiele richten sich nach der Browsersprache (navigator.language);
// mit `liveKontext(…, { sprache: 'en' })` zeigen alle sechs Clip-Spiele englische
// Oberflaechen (geprueft 08.12.2026). Knoepfe deshalb NIE ueber einen einzelnen
// deutschen Text suchen — ueber Selektoren oder diese Muster mit DE und EN.
const K = {
  spielen: /^\s*(Spielen|Play)\b/i,
  start: /Spiel starten|Start game/i,
  skip: /Überspringen|Skip/i,
  weiter: /Weiter|Nächst|Next|Continue/i,
  mischen: /Mischen|Shuffle/i,
  ersteLuft: /Erste Luft|First Breath/i,
  nochmal: /Nochmal|Weiter|Revanche|Again|Retry|Rematch|Continue|Next/i,
};
const knopf = (seite, sel) => (sel instanceof RegExp
  ? seite.locator('button').filter({ hasText: sel }).first()
  : seite.locator(sel).first());

// --- 2 FixTheMix: Wassersortieren mit Loeser ----------------------------------------
// Liest die Glaeser aus dem DOM (Schichten = Kinder von .saft-saeule, Farbe =
// Hintergrund-Verlauf), sucht per Breitensuche die kuerzeste Loesung und
// giesst Zug fuer Zug. Nach jedem Zug wird neu gelesen — robust gegen Animationen.
async function glaeserLesen(seite) {
  return seite.evaluate(() => [...document.querySelectorAll('button.glas')].map((g) => {
    const schichten = [...g.querySelectorAll('.saft-saeule > div')]
      .map((d) => ({ r: d.getBoundingClientRect(), f: getComputedStyle(d).backgroundImage }))
      .filter((x) => x.r.height > 16 && x.f.startsWith('linear-gradient'))
      // Farbe = die letzte Verlaufsebene (die Saftfarbe); die Ebenen davor sind
      // Glanz und Einheiten-Striche und haengen von der Schichthoehe ab.
      .map((x) => ({ ...x, f: (x.f.match(/linear-gradient\(rgb[^)]*\)/g) ?? [x.f]).pop() }))
      .sort((a, b) => b.r.top - a.r.top);
    return schichten.map((x) => ({ h: x.r.height, f: x.f }));
  }));
}

function sortierLoesung(roh) {
  const alle = roh.flat();
  if (!alle.length) return null;
  const einheit = Math.min(...alle.map((x) => x.h));
  const farben = [...new Set(alle.map((x) => x.f))];
  const glaeser = roh.map((g) => g.flatMap((x) => Array(Math.max(1, Math.round(x.h / einheit)))
    .fill(farben.indexOf(x.f))));
  const menge = farben.map((_, c) => glaeser.flat().filter((x) => x === c).length);
  const kap = Math.max(...menge);
  const key = (s) => s.map((g) => g.join('')).join('|');
  const fertig = (s) => s.every((g) => !g.length || (g.length === kap && g.every((x) => x === g[0])));
  const start = glaeser;
  const gesehen = new Set([key(start)]);
  let rand = [{ s: start, zuege: [] }];
  for (let tiefe = 0; tiefe < 40 && rand.length; tiefe++) {
    const neu = [];
    for (const { s, zuege } of rand) {
      if (fertig(s)) return zuege;
      for (let i = 0; i < s.length; i++) {
        const a = s[i];
        if (!a.length) continue;
        const top = a[a.length - 1];
        let lauf = 0;
        while (lauf < a.length && a[a.length - 1 - lauf] === top) lauf++;
        if (lauf === a.length && a.length === kap) continue; // schon fertig
        for (let j = 0; j < s.length; j++) {
          if (i === j) continue;
          const b = s[j];
          if (b.length >= kap || (b.length && b[b.length - 1] !== top)) continue;
          if (!b.length && lauf === a.length) continue; // sinnlos: ganzes Glas ins leere
          const m = Math.min(lauf, kap - b.length);
          const t = s.map((g) => g.slice());
          for (let k = 0; k < m; k++) t[j].push(t[i].pop());
          const kk = key(t);
          if (gesehen.has(kk)) continue;
          gesehen.add(kk);
          neu.push({ s: t, zuege: [...zuege, [i, j]] });
        }
      }
      if (gesehen.size > 150_000) return null;
    }
    rand = neu;
  }
  return null;
}

async function fixthemixZuege(seite, laeuft) {
  while (laeuft()) {
    const roh = await glaeserLesen(seite);
    const plan = sortierLoesung(roh);
    if (process.env.ZUEGE_DEBUG) console.log('glaeser', JSON.stringify(roh.map((g) => g.map((x) => Math.round(x.h)))), 'plan', JSON.stringify(plan));
    if (!plan || !plan.length) {
      // geloest (oder unloesbar gelesen): weiter zum naechsten Level
      const weiter = await tippe(seite, K.weiter, { timeout: 800 });
      await pause(weiter ? 900 : 300);
      continue;
    }
    const [i, j] = plan[0];
    const glas = seite.locator('button.glas');
    await glas.nth(i).click({ timeout: 2000 });
    await pause(180);
    await glas.nth(j).click({ timeout: 2000 });
    await pause(650);
  }
}

// --- 5 Mahjong Royale: freie gleiche Paare abraeumen ----------------------------------
async function mahjongPaar(seite) {
  return seite.evaluate(() => {
    const gruppe = (l) => (/^flower/.test(l) ? 'flower' : /^season/.test(l) ? 'season' : l);
    const frei = [...document.querySelectorAll('button.tile')]
      .map((t, i) => ({ i, l: t.getAttribute('aria-label') || '', t }))
      .filter((x) => x.l && !x.t.classList.contains('blocked') && x.t.getClientRects().length);
    const nach = {};
    for (const x of frei) (nach[gruppe(x.l)] ??= []).push(x.i);
    const paare = Object.values(nach).filter((v) => v.length >= 2);
    return paare.length ? paare[0].slice(0, 2) : null;
  });
}

async function mahjongZuege(seite, laeuft) {
  while (laeuft()) {
    const paar = await mahjongPaar(seite);
    if (!paar) {
      if (!await tippe(seite, K.weiter, { timeout: 600 })) {
        await tippe(seite, K.mischen, { timeout: 600 });
      }
      await pause(500);
      continue;
    }
    const steine = seite.locator('button.tile');
    await steine.nth(paar[0]).click({ timeout: 2000 });
    await pause(260);
    await steine.nth(paar[1]).click({ timeout: 2000 });
    await pause(520);
  }
}

// --- 4 Weltgeschichte: Quiz, meist richtig beantwortet ------------------------------------
// Die richtige Antwort steht in /data/<sprache>/quiz.json (gleiche Herkunft). Die Seite
// mischt die Antworten — deshalb wird ueber den TEXT der Antwort gesucht, nicht
// ueber ihren Platz.
async function quizZuege(seite, laeuft, zufall, fehlerQuote = 0.12) {
  while (laeuft()) {
    const frage = await seite.evaluate(async () => {
      window.__quiz ??= await (await fetch(`/data/${(document.documentElement.lang || 'de').slice(0, 2)}/quiz.json`)).json();
      const text = document.querySelector('.quiz-question')?.textContent?.trim();
      const knoepfe = [...document.querySelectorAll('.quiz-choice')];
      const offen = knoepfe.length > 0 && !document.querySelector('.quiz-choice.correct, .quiz-choice.wrong');
      const q = window.__quiz.find((x) => x.question.trim() === text);
      const richtig = q ? q.choices[q.answer].trim() : null;
      const i = knoepfe.findIndex((b) => b.querySelector('span:last-child')?.textContent.trim() === richtig);
      return { offen, i, n: knoepfe.length };
    });
    if (frage.offen) {
      await pause(900); // lesen lassen
      if (!laeuft()) break;
      // ab und zu daneben — echt gespielt, nicht vorgefuehrt
      const i = frage.i < 0 || zufall() < fehlerQuote ? Math.floor(zufall() * frage.n) : frage.i;
      await seite.locator('.quiz-choice').nth(i).click({ timeout: 2000 });
      await pause(1500);
    } else {
      await tippe(seite, '#quiz-next', { timeout: 1500 });
      await pause(500);
    }
  }
}

// --- 3 Doppeldeutsch: Watten zu zweit gegen den Computer ---------------------------------
async function wattenZuege(seite, laeuft, zufall) {
  while (laeuft()) {
    const karten = seite.locator('.karte:not(.gesperrt)');
    const n = await karten.count().catch(() => 0);
    // Spielbare Karten in der eigenen Hand liegen unten.
    const spielbar = [];
    for (let i = 0; i < n; i++) {
      const b = await karten.nth(i).boundingBox().catch(() => null);
      if (b && b.y > 500) spielbar.push(i);
    }
    if (spielbar.length) {
      await pause(350);
      await karten.nth(spielbar[Math.floor(zufall() * spielbar.length)]).click({ timeout: 1500 }).catch(() => {});
      await pause(700);
      continue;
    }
    // Ansagen (Schlag, Trumpf) und Zwischenstaende: den ersten Vorschlag nehmen.
    const knopf = await seite.evaluate(() => {
      const aus = /Menü|Tipp|Regeln|Statistik|Erfolge|Einstellungen|Überspringen|Menu|Hint|Rules|Statistics|Awards|Settings|Skip|^$/;
      const b = [...document.querySelectorAll('button')].filter((x) => x.getClientRects().length
        && !x.disabled && !aus.test(x.innerText.trim()) && x.getBoundingClientRect().top > 250);
      return b.length ? b[0].innerText.trim() : null;
    });
    if (knopf) {
      await pause(400);
      await seite.locator('button', { hasText: knopf }).first().click({ timeout: 1500 }).catch(() => {});
      await pause(600);
    } else {
      await pause(250);
    }
  }
}

// --- Spiele mit Steuerung (Leinwand): Tasten nach Plan --------------------------------
async function tasten(seite, laeuft, zufall, { links = 'ArrowLeft', rechts = 'ArrowRight', extra = [] } = {}) {
  while (laeuft()) {
    const r = zufall();
    const taste = r < 0.4 ? links : r < 0.8 ? rechts : (extra.length ? extra[Math.floor(zufall() * extra.length)] : null);
    if (taste) {
      await seite.keyboard.down(taste);
      await pause(180 + zufall() * 420);
      await seite.keyboard.up(taste);
    }
    await pause(250 + zufall() * 500);
  }
}

// Worm Attack: Die Pfeiltasten geben eine RICHTUNG vor (Winkel aus der
// Tastenkombination), kein Drehen. Zufaellig gedrueckt faehrt der Wurm in einer
// Sekunde in die Wand. Deshalb zieht er Kreise im Uhrzeigersinn um die Mitte —
// er startet links mit Blick nach oben — und sammelt dabei die Punkte ein.
const KREIS = [['ArrowUp'], ['ArrowUp', 'ArrowRight'], ['ArrowRight'], ['ArrowRight', 'ArrowDown'],
  ['ArrowDown'], ['ArrowDown', 'ArrowLeft'], ['ArrowLeft'], ['ArrowLeft', 'ArrowUp']];
async function wurmKreise(seite, laeuft, zufall, takt = 330) {
  let i = 0;
  while (laeuft()) {
    const tasten = KREIS[i++ % KREIS.length];
    for (const t of tasten) await seite.keyboard.down(t);
    if (zufall() < 0.12) await seite.keyboard.press('Space'); // Sprint
    await pause(takt + zufall() * 60);
    for (const t of tasten) await seite.keyboard.up(t);
  }
}

// --- Die Spiele ----------------------------------------------------------------------
export const ZUEGE = {
  2: {
    async spielen({ seite, schnitt }) {
      await seite.goto('https://g2.wellapps.app/', { waitUntil: 'load', timeout: 30_000 });
      await knopf(seite, K.spielen).click({ timeout: 10_000 });
      await seite.locator('button.glas').first().waitFor({ timeout: 10_000 });
      await pause(800);
      await schnitt(3.4, (l) => fixthemixZuege(seite, l));
      await schnitt(3.2, (l) => fixthemixZuege(seite, l));
      await schnitt(3.2, (l) => fixthemixZuege(seite, l));
    },
  },
  3: {
    async spielen({ seite, schnitt, zufall }) {
      await seite.goto('https://g3.wellapps.app/', { waitUntil: 'load', timeout: 30_000 });
      // Voreinstellung: Tiroler Watten zu viert, Partner gegenueber, mittlerer Computer.
      await knopf(seite, K.start).click({ timeout: 10_000 });
      await tippe(seite, K.skip, { timeout: 4000 });
      await pause(1200);
      // erste Ansage nicht im Bild — der Film beginnt mit Karten auf dem Tisch
      await wattenZuege(seite, (() => { const e = Date.now() + 2500; return () => Date.now() < e; })(), zufall);
      await schnitt(3.4, (l) => wattenZuege(seite, l, zufall));
      await schnitt(3.2, (l) => wattenZuege(seite, l, zufall));
      await schnitt(3.2, (l) => wattenZuege(seite, l, zufall));
    },
  },
  4: {
    // Ein Quiz ist eine ruhige Seite: Chromium schickt nur bei Aenderungen ein
    // Bild (Antwort faerbt sich, naechste Frage) — 4 bis 15 je Schnitt sind normal.
    minBilder: 5,
    async spielen({ seite, schnitt, zufall }) {
      await seite.goto('https://g4.wellapps.app/#/quiz/gemischt', { waitUntil: 'load', timeout: 30_000 });
      await seite.locator('.quiz-choice').first().waitFor({ timeout: 15_000 });
      // Fragen-Datei (~0,6 MB) VOR dem ersten Schnitt laden, sonst steht er still.
      // Sprache der Seite (de/en) bestimmt die Datei — dieselbe, die das Spiel selbst laedt.
      await seite.evaluate(async () => {
        window.__quiz ??= await (await fetch(`/data/${(document.documentElement.lang || 'de').slice(0, 2)}/quiz.json`)).json();
      });
      await pause(400);
      await schnitt(3.6, (l) => quizZuege(seite, l, zufall, 0)); // Auftakt immer richtig
      await schnitt(3.4, (l) => quizZuege(seite, l, zufall));
      await schnitt(3.4, (l) => quizZuege(seite, l, zufall));
    },
  },
  5: {
    async spielen({ seite, schnitt }) {
      await seite.goto('https://g5.wellapps.app/', { waitUntil: 'load', timeout: 30_000 });
      await seite.locator('button.play-btn').first().click({ timeout: 10_000 });
      await seite.locator('button.tile').first().waitFor({ timeout: 10_000 });
      await pause(900);
      await schnitt(3.4, (l) => mahjongZuege(seite, l));
      await schnitt(3.2, (l) => mahjongZuege(seite, l));
      await schnitt(3.2, (l) => mahjongZuege(seite, l));
    },
  },
  6: {
    async spielen({ seite, schnitt }) {
      await seite.goto('https://g6.wellapps.app/', { waitUntil: 'load', timeout: 30_000 });
      const flug = async (plan) => {
        // Gebläse halten und kippen: [x, ms]
        await seite.mouse.move(216, 740);
        await seite.mouse.down();
        for (const [x, ms] of plan) {
          await seite.mouse.move(x, 740, { steps: 6 });
          await pause(ms);
        }
        await seite.mouse.up();
      };
      const start = async () => {
        await knopf(seite, K.ersteLuft).click({ timeout: 10_000 });
        await pause(1500);
      };
      await start();
      await schnitt(3.6, () => flug([[216, 1800], [300, 1500]]));
      await schnitt(3.0, () => flug([[300, 200], [216, 2600]]));
      await pause(1500);
      // Neuer Anlauf fuer den dritten Schnitt (gleich ob geplatzt oder geschafft)
      await tippe(seite, K.nochmal, { timeout: 3000 });
      await pause(1500);
      await schnitt(3.2, () => flug([[216, 1700], [300, 1300]]));
    },
  },
  7: {
    // 3D in Software (kein Grafikchip im Runner): kleinere Aufloesung und die
    // „Auto-niedrig“-Stufe des Spiels (Modelle bleiben, Schatten/Aufloesung sinken),
    // sonst kommen nur ~4 Bilder je Sekunde.
    dsf: 1.25,
    vorher: { 'mountain-ride-tutorialDone': 'true', 'mountain-ride-autoLow': 'true' },
    async spielen({ seite, schnitt, zufall }) {
      await seite.goto('https://g7.wellapps.app/', { waitUntil: 'load', timeout: 40_000 });
      await tippe(seite, '#bonusClaim', { timeout: 5000 });
      await seite.locator('#startBtn').click({ timeout: 15_000 });
      await pause(3500); // Anfahrt — es wird schneller
      // Nach einem Sturz neu starten, damit der naechste Schnitt wieder Fahrt zeigt.
      const weiter = async () => {
        await pause(1200);
        if (await tippe(seite, K.nochmal, { timeout: 600 })) await pause(3000);
      };
      await schnitt(3.4, (l) => tasten(seite, l, zufall, { extra: ['ArrowUp'] }));
      await weiter();
      await schnitt(3.2, (l) => tasten(seite, l, zufall, { extra: ['ArrowUp'] }));
      await weiter();
      await schnitt(3.2, (l) => tasten(seite, l, zufall, { extra: ['ArrowUp'] }));
    },
  },
  9: {
    vorher: { sd_tut: 'true' },
    async spielen({ seite, schnitt, zufall }) {
      await seite.goto('https://g9.wellapps.app/', { waitUntil: 'load', timeout: 30_000 });
      await tippe(seite, '#giftTake', { timeout: 4000 });
      await seite.locator('#soloBtn').click({ timeout: 10_000 });
      await pause(1800);
      const runde = (l) => wurmKreise(seite, l, zufall);
      await schnitt(3.4, runde);
      await schnitt(3.2, runde);
      await pause(600);
      await tippe(seite, K.nochmal, { timeout: 1000 });
      await schnitt(3.2, runde);
    },
  },
};

/** Reihenfolge, in der der Seed die Spiele durchgeht (ohne 8 Anigosha). */
// ⚠ Ohne Mountain Ride (7): Das 3D-Spiel ruckelt in der Aufnahme ohne Grafikchip
// sichtbar (Josef, 07.12.2026: „buggt ein bisschen, sieht nicht flüssig aus").
export const CLIP_SPIELE = Object.keys(ZUEGE).map(Number).filter((id) => id !== 7);
