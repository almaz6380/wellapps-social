// Impressum und Datenschutzhinweise auf den Facebook-Seiten hinterlegen.
//
//   MODUS=zeigen APPS=alle node tools/social/fb-impressum.mjs
//   MODUS=setzen APPS=alle node tools/social/fb-impressum.mjs
//
// Warum (10.12.2026): Jede geschaeftliche Seite braucht ein erkennbares
// Impressum (MedienG/ECG, in DE § 5 DDG) und einen Link auf die
// Datenschutzhinweise fuer Social-Profile. Bei Facebook-Seiten ist man mit
// Meta gemeinsam verantwortlich (EuGH C-210/16, Art. 26 DSGVO), daher
// Informationspflicht nach Art. 13.
//
// Gesetzt werden zwei Felder der Seite:
//   website    bestehende Adressen bleiben (alte Vercel-Adressen werden
//              ersetzt), die beiden Links kommen dazu
//   impressum  das eigene Impressum-Feld der Seite (fuer DE/AT gedacht)
// Instagram und TikTok haben dafuer keine Schnittstelle — dort von Hand.

import { zugaenge } from './veroeffentlichen/geheimnisse.mjs';
import apps from './apps.json' with { type: 'json' };
import marken from './kanal/marken.json' with { type: 'json' };

const GRAPH = 'https://graph.facebook.com/v21.0';
const IMPRESSUM = marken._recht.impressum;
const DATENSCHUTZ = marken._recht.socialDatenschutz;

const MODUS = (process.env.MODUS || 'zeigen').trim();
const wahl = (process.env.APPS || 'alle').trim();
const APPS = wahl === 'alle'
  ? Object.keys(apps).filter((k) => !k.startsWith('_') && apps[k].kanaele?.includes('facebook'))
  : wahl.split(',').map((s) => s.trim()).filter(Boolean);

if (!['zeigen', 'setzen'].includes(MODUS)) {
  console.error(`Unbekannter Modus „${MODUS}" — erlaubt sind zeigen und setzen.`);
  process.exit(1);
}

// Alte Vercel-Adressen (vor dem Umzug im Oktober 2026) zeigen einen veralteten
// Stand; sie werden durch die gepflegte Adresse ersetzt.
const ERSATZ = {
  'https://anigosha.vercel.app/get': 'https://anigosha.almaz6380.workers.dev/get',
  'https://mahjongroyale.vercel.app/links': 'https://mahjong.almaz6380.workers.dev/links',
  'https://fullrep.vercel.app/get': 'https://fullrep.pages.dev/get',
  'https://getswaply.vercel.app/': 'https://swaply.almaz6380.workers.dev/get',
};

const IMPRESSUM_TEXT =
  `Impressum: ${IMPRESSUM}\nDatenschutzhinweise für Social-Media-Profile: ${DATENSCHUTZ}`;

async function graph(pfad, token, form) {
  const url = `${GRAPH}/${pfad}`;
  const antwort = form
    ? await fetch(url, { method: 'POST', body: new URLSearchParams({ ...form, access_token: token }) })
    : await fetch(`${url}${url.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`);
  const daten = await antwort.json();
  if (!antwort.ok) throw new Error(`${antwort.status}: ${daten.error?.message ?? JSON.stringify(daten)}`);
  return daten;
}

// Facebook liefert mehrere Websites als eine Zeichenkette, getrennt durch
// Leerzeichen oder Zeilenumbrueche.
const adressen = (s) => (s || '').split(/\s+/).map((x) => x.trim()).filter(Boolean);

let fehler = 0;
for (const app of APPS) {
  const z = zugaenge(app);
  console.log(`━━ ${app} · Seite ${z.fbSeitenId}`);
  if (!z.fbToken || !z.fbSeitenId) {
    console.log('   ✗ kein Token oder keine Seiten-ID — uebersprungen');
    fehler++;
    continue;
  }
  try {
    const vorher = await graph(`${z.fbSeitenId}?fields=name,website,impressum`, z.fbToken);
    console.log(`   Name:      ${vorher.name}`);
    console.log(`   Website:   ${vorher.website ?? '(leer)'}`);
    console.log(`   Impressum: ${(vorher.impressum ?? '(leer)').replace(/\n/g, ' ⏎ ')}`);

    const alt = adressen(vorher.website);
    const neu = [...new Set(alt.map((u) => ERSATZ[u] ?? u))];
    for (const u of [IMPRESSUM, DATENSCHUTZ]) if (!neu.includes(u)) neu.push(u);
    const websiteNoetig = neu.join(' ') !== alt.join(' ');
    const impressumNoetig = (vorher.impressum ?? '').trim() !== IMPRESSUM_TEXT;

    if (MODUS === 'zeigen') {
      if (websiteNoetig) console.log(`   → neue Website: ${neu.join(' ')}`);
      console.log(`   → wuerde setzen: ${[websiteNoetig && 'website', impressumNoetig && 'impressum'].filter(Boolean).join(', ') || 'nichts (schon richtig)'}`);
      continue;
    }

    if (websiteNoetig) {
      try {
        await graph(z.fbSeitenId, z.fbToken, { website: neu.join(' ') });
        console.log('   ✓ website gesetzt');
      } catch (e) { console.log(`   ✗ website: ${e.message}`); fehler++; }
    }
    if (impressumNoetig) {
      try {
        await graph(z.fbSeitenId, z.fbToken, { impressum: IMPRESSUM_TEXT });
        console.log('   ✓ impressum gesetzt');
      } catch (e) { console.log(`   ✗ impressum: ${e.message}`); fehler++; }
    }

    const nachher = await graph(`${z.fbSeitenId}?fields=website,impressum`, z.fbToken);
    console.log(`   Nachher Website:   ${nachher.website ?? '(leer)'}`);
    console.log(`   Nachher Impressum: ${(nachher.impressum ?? '(leer)').replace(/\n/g, ' ⏎ ')}`);
  } catch (e) {
    console.log(`   ✗ ${e.message}`);
    fehler++;
  }
}
process.exit(fehler ? 1 : 0);
