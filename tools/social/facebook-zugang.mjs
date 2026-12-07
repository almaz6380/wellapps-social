// Leitet aus EINEM langlebigen Facebook-Nutzer-Token (Secret FB_NUTZER_TOKEN) die
// Seiten-Token ALLER Apps ab und schreibt sie je in eine Datei im Ordner ZIEL.
// Seiten-Token, die aus einem verlängerten Nutzer-Token stammen, laufen nie ab.
// ⚠ Gibt KEINEN Token aus — nur Seitennamen, IDs und die Instagram-Konto-IDs.
import fs from 'node:fs';
import path from 'node:path';

const token = process.env.FB_NUTZER_TOKEN;
const ziel = process.env.ZIEL;
if (!token) { console.error('Secret FB_NUTZER_TOKEN fehlt.'); process.exit(1); }
const apps = JSON.parse(fs.readFileSync('tools/social/apps.json', 'utf8'));
const G = 'https://graph.facebook.com/v21.0';

const dbg = await (await fetch(`${G}/me?fields=id,name&access_token=${encodeURIComponent(token)}`)).json();
if (dbg.error) { console.error('Nutzer-Token ungültig: ' + dbg.error.message); process.exit(1); }
console.log(`Nutzer: ${dbg.name}`);

let url = `${G}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100&access_token=${encodeURIComponent(token)}`;
const seiten = [];
while (url) { const r = await (await fetch(url)).json(); if (r.error) { console.error(r.error.message); process.exit(1); } seiten.push(...r.data); url = r.paging?.next; }
console.log(`\n${seiten.length} Seiten gefunden:`);
for (const s of seiten) console.log(`  ${s.name}  Seiten-ID ${s.id}  Instagram ${s.instagram_business_account ? s.instagram_business_account.username + ' (ID ' + s.instagram_business_account.id + ')' : '–'}`);

fs.mkdirSync(ziel, { recursive: true });
console.log('\nZuordnung:');
let fehlt = 0;
for (const [key, app] of Object.entries(apps)) {
  if (key.startsWith('_') || typeof app !== 'object') continue;
  const id = app.meta?.fbSeitenId;
  let s = id ? seiten.find((x) => x.id === id) : null;
  if (!s && key === 'wellapps') s = seiten.find((x) => x.name.trim().toLowerCase() === 'wellapps');
  if (!s) { console.log(`  ${key}: keine Seite gefunden${id ? ' (ID ' + id + ')' : ''}`); fehlt++; continue; }
  fs.writeFileSync(path.join(ziel, key.toUpperCase()), s.access_token);
  const ig = s.instagram_business_account;
  console.log(`  ${key}: ${s.name} (${s.id})${ig ? ', Instagram ' + ig.username + ' ' + ig.id : ', OHNE Instagram'}`);
}
if (fehlt) console.log(`\n⚠ ${fehlt} App(s) ohne Seite — beim Token-Erstellen alle Seiten anhaken.`);
