# CLAUDE.md — WELLapps Social (Social-Automatik für fünf Apps)

## Datenschutz (09.12.2026)

- **Claude liest keine Nutzerkommentare und keine Nachrichten der Social-Kanäle** — weder über
  die Plattform-APIs noch über Metricool oder Screenshots. Wer kommentiert oder schreibt, ist eine
  Person; Claude arbeitet über ein Konto ohne Auftragsverarbeitungsvertrag (Art. 28 DSGVO).
- **Impressum-Link in jeder Bio ist Pflicht.** `tools/social/kanal/assets.mjs` hängt die Zeile
  an jede Bio, in die sie passt, und listet in `bios-*.md` die Profil-Links (Impressum und
  Datenschutzhinweise), wo sie nicht passt. Adressen stehen einmal in `kanal/marken.json` → `_recht`.
  Nur die Texte neu: `node tools/social/kanal/assets.mjs --marke <m> --sprache <de|en> --nur-texte`.
- **Bei jedem neuen Kanal** vor dem ersten Beitrag verlinken:
  Impressum https://almaz6380.github.io/impressum.html und
  Datenschutzhinweise für Social-Profile https://almaz6380.github.io/social-datenschutz.html.
- KI-Beiträge (Medienherkunft `ki-menschen`, `ki-bild`, `ki-figur`) gehen zu TikTok mit
  `is_aigc: true` (Fotos und Direktversand). Videos im Posteingang kennt die API dafür nicht —
  dort kennzeichnet Josef beim Veröffentlichen in der App.

## ⚠⚠ Seit 28.09.2026: NICHTS mehr automatisch

> ✅ **Ausnahme seit 07.12.2026: WELLapps läuft täglich automatisch** (Josef: „danach täglich
> automatisch laufen lassen“). Zeitplan im Tageslauf 05:23 UTC, nur `wellapps` (Variable
> `SOCIAL_ZEITPLAN_APPS` kann das ändern, `SOCIAL_ZEITPLAN=aus` schaltet ab). Alle anderen Apps
> weiter nur von Hand und nur auf sein Wort.

Josef: „Ok dann will ich dass du künftig nichts automatisch ins postfach oder in die
entwürfeapp postest." Deshalb gilt:

- **Kein Zeitplan.** Der `schedule:` in `social-tageslauf.yml` ist entfernt. Der
  Tageslauf startet nur noch von Hand.
- **Kein Lauf ohne sein ausdrückliches Wort.** Ein Tageslauf, Nachlauf oder
  Nachschicken, das in den TikTok-Posteingang oder in die Freigabe-App schreibt,
  startet nur, wenn Josef im Chat genau das verlangt. Kein eigenmächtiger Ersatz
  nach einem Ablehnen, kein „ich schicke das mal nach". Vorschauen im Chat
  (lokal gerendert, per SendUserFile) sind der Weg, etwas zu zeigen.
- Der Lesezeitplan `social-tiktok-stand.yml` (18:00 UTC) bleibt. Er fragt nur
  TikTok nach dem Stand und legt nichts ab.
- Den TikTok-Posteingang kann keine Schnittstelle leeren. Löschen geht nur in der
  TikTok-App.

## ⚠⚠ Seit 30.09.2026: Freigabe und Speicher laufen auf Cloudflare, nicht mehr auf Vercel

Vercel hat am 28.09. den ganzen Hobby-Account pausiert (Blob-Kontingent gesprengt,
Sperre bis 27.10.). Seitdem:

- **Freigabe-Seite:** https://freigabe.almaz6380.workers.dev (Passwort = Secret
  `FREIGABE_PASSWORT`). Code: `freigabe-app/worker/index.js`, Deploy:
  `.github/workflows/freigabe-cloudflare.yml` (läuft bei Push auf `freigabe-app/**`).
  `wellapps-freigabe.vercel.app` ist tot — Kommentare, die sie noch nennen, sind Geschichte.
- **Speicher (ersetzt Vercel Blob):** derselbe Worker. Bilder/Videos in Workers KV,
  Merklisten und Sperren (`*.json`) in D1. Schreiben mit `Bearer BLOB_TOKEN`;
  `tools/social/veroeffentlichen/blob.mjs` hat dieselben Exporte wie vorher.
  **Die alten Merklisten sind weg** — die Liste beginnt leer.
- **TikTok-Bilder:** Die Durchreiche ist `https://freigabe.almaz6380.workers.dev/api/bild/…`;
  der URL-Prefix `https://freigabe.almaz6380.workers.dev/` ist im TikTok-Portal
  verifiziert (01.10.2026, Signaturdatei `freigabe-app/tiktokF94Pt9GwT2KVg8RIdupdGqOD0pSNShEA.txt`).
- ⚠ **TikTok-Fotos kamen am 01.10. als 6-s-Diashow an** (FullRep-Karte,
  `url_ownership_unverified`). **Ursache laut TikTok-Support (Mail vom 20.10.2026):**
  Der Prefix wurde in der App-Revision ergänzt, die gerade **in der App-Prüfung** steht.
  Die Production-Konfiguration — und damit die Verifizierung — gilt erst, wenn diese
  Prüfung abgeschlossen ist. Dass das Portal den Prefix schon als „Verified" zeigt,
  heißt also nichts. Die frühere Vermutung hier („die App-Prüfung spielt keine Rolle",
  weil Fotos über `wellapps-freigabe.vercel.app` bis 28.09. durchgingen) ist damit
  widerlegt: Der alte Prefix stammte aus einer längst freigegebenen Revision.
  **Videos betrifft das nicht** (`FILE_UPLOAD`, keine Adresse), nur Fotos
  (`PULL_FROM_URL`). **Nächster Schritt:** nach der Freigabe der App-Prüfung EIN
  Fotobeitrag ins Postfach (mit Josefs Wort). Kommt wieder die Diashow, will der
  Support: Production Client Key, eine `x-tt-logid` eines fehlgeschlagenen Aufrufs
  (höchstens 3 Tage alt), die vollständige Fehlerantwort und einen Screenshot des
  Prefix unter Production → URL properties — nie Client Secret oder Token.
  Die **Content-Posting-API-Prüfung** ist ein getrennter Vorgang und nur für direktes,
  öffentliches Posten nötig; wir laden bewusst nur in den Posteingang.
- ✅ **Stand 29.10.2026: TikTok-Fotos laufen wieder über `wellapps-freigabe.vercel.app`.**
  TikTok hat die App-Änderung mit dem Cloudflare-Prefix ABGELEHNT („Applications intended
  for personal use or internal company use are not eligible") — damit gilt nur der Prefix
  der alten, freigegebenen Fassung. Vercel ist seit 29.10. wieder erreichbar;
  `DURCHREICHE` in `bildadresse.mjs` zeigt dorthin, die Route `api/bild/[teil].js` liest
  aus dem Worker. ⚠ **Vercels GitHub-Anbindung ist tot** (Build mit `git_info_fail`):
  Änderungen an `freigabe-app/api/` gehen per Datei-Upload über die Vercel-API raus
  (`VERCEL_TOKEN`, `POST /v2/files` + `/v13/deployments` mit `files`, Projekt
  `prj_tHgQAG3OqYmyW1qOPj6jGLV17FaA`, Pfade mit `freigabe-app/`-Präfix, ohne `worker/`).
  Nicht neu bei TikTok einreichen — „für andere Nutzer" wäre gelogen.
  **Am Gerät bestätigt (23.11.2026):** Testbild über `tiktok-foto-diagnose` (FullRep) →
  TikTok `ok`, im Postfach als Foto-Beitrag angekommen (Josef). Keine Diashow mehr.
- Die Regel oben gilt unverändert: kein Lauf ins Postfach oder in die Freigabe ohne
  Josefs ausdrückliches Wort.

## ⚠ TikTok läuft über die SANDBOX-App — neue Konten nur so anbinden (Stand 01.12.2026)

Die ganze Automatik hängt an der **Sandbox** der TikTok-App „WELLapps Social" (im Portal: „WELLapps
Sandbox"), nicht an der Produktion. Die Produktion ist abgelehnt (29.10.2026, „personal use or internal
company use are not eligible") und wird nicht neu eingereicht — siehe oben.

| | Wert |
|---|---|
| Client Key der Sandbox | `sbawfim8jjhnn7axno` — **das Präfix `sb` gehört dazu** |
| Client Key der Produktion | `awdh8o2gg5ub9hug` — für die Anmeldung neuer Konten **unbrauchbar** (TikTok zeigt nur „client_key") |
| Redirect-URI | `https://anigosha.vercel.app/tiktok-fertig` |
| Rechte (scope) | `user.info.basic,video.publish,video.upload` |

Client Keys sind keine Geheimnisse (sie stehen in jeder Anmelde-Adresse). Das **Client Secret** gehört
weiterhin nie in dieses Repo, in ein Protokoll oder in den Chat.

**Ein neues TikTok-Konto anbinden — drei Schritte, in dieser Reihenfolge:**

1. **Konto als Testnutzer eintragen** (macht Josef): developers.tiktok.com → App „WELLapps Social" →
   Umschalter auf **Sandbox** → *Sandbox settings* → *Target users* → *Add account* → TikTok-Benutzername.
   Es kann bis zu einer Stunde dauern, bis das greift. **Ohne diesen Schritt scheitert die Anmeldung mit
   derselben nichtssagenden Meldung wie bei einem falschen Key.**
2. **Anmelde-Adresse öffnen** — in einem privaten Fenster, angemeldet als genau dieses Konto:
   `https://www.tiktok.com/v2/auth/authorize/?client_key=sbawfim8jjhnn7axno&scope=user.info.basic%2Cvideo.publish%2Cvideo.upload&response_type=code&redirect_uri=https%3A%2F%2Fanigosha.vercel.app%2Ftiktok-fertig&state=<beliebig>`
   Die Landeseite zeigt danach den Code.
3. **Code tauschen:** Workflow „TikTok-Zugang holen" (`tiktok-zugang.yml`) mit `app`, `schritt=tausch`,
   `client_key`, `code`. Er schreibt `TIKTOK_REFRESH_TOKEN_<APP>` direkt ins Secret. Neue Konten brauchen
   zuerst einen Eintrag in der `options`-Liste des Workflows.

**Testnutzer der Sandbox (Stand 01.12.2026):** anigosha_app, mahjong_royale1, wellbooked.at,
fullrep_training, swaply.habit.exchange, watten_schnapsen.

**Watten & Schnapsen** (Repo `doppeldeutsch`): `TIKTOK_REFRESH_TOKEN_WATTEN` ist gesetzt, mehr noch
nicht — es fehlen der Eintrag `watten` in `tools/social/apps.json`, der Bildgenerator im App-Repo und die
Facebook-Seite (legt Josef an; Instagram vorerst nicht).

**Was beim Anbinden von Watten drei Anläufe gekostet hat** (damit es beim nächsten Konto einer ist):
- Der Key wurde per Suchmuster aus einem alten Protokoll gezogen — das Muster schnitt das `sb` ab.
- Danach kam der Produktions-Key zum Einsatz (aus einem Bildschirmfoto abgelesen). Er sieht richtig aus und
  führt zur selben Fehlermeldung.
- Das Konto stand noch nicht unter *Target users*.

Daraus: **Keys und Codes immer als Text geben lassen, nie aus Bildern oder alten Protokollen ablesen** — und
bei „client_key" zuerst diese Tabelle und die Testnutzer-Liste prüfen, nicht den Workflow.
Ein „Unternehmenskonto" braucht es dafür nicht; ein gewöhnliches TikTok-Konto reicht (die Umstellung, nach
der man suchen würde, gibt es in der App so nicht mehr).

## WELLapps — die Spieleplattform als sechste „App“ (seit 07.12.2026)

https://wellapps.app (kostenlose Browserspiele; Code in `almaz6380/brainstorm`, Ordner `plattform/`,
entwickelt auf einem Feature-Zweig). Josef hat die Aufnahme freigegeben.

- **Motor liegt HIER**, `tools/social/wellapps/` (`post-bild.mjs`, `post-reel.mjs`, `gemeinsam.mjs`,
  `spiele.json`, `logo.png`). Grund: Ein Motor gehört auf den Standardzweig seines Repos, brainstorm
  entwickelt nicht auf main — und der Motor braucht von dort nichts. `apps.json → wellapps.pfad` zeigt
  deshalb auf `/home/user/wellapps-social` (Runner: `$SOCIAL_WURZEL/wellapps-social`, kein Extra-Checkout).
- **Bilder kommen live von der Seite** (`/thumb/<id>`, `/symbol/<id>`, `/screen/<id>/<n>`); antwortet sie
  nicht, bricht der Generator ab. **Texte und Zahlen** stehen in `spiele.json`, abgeschrieben von den
  Spielseiten — nichts erfunden. Neues Spiel = Eintrag dort. ⚠ Anigosha (Spiel 8): Titelbild und
  Screenshot 0 zeigen Anime-Figuren → gesperrt, nur Symbol + Screenshots 1, 2.
- **Winkel** (`ideen/wellapps.json`): Karten `spiel-des-tages`, `spiel-einblick`, `ohne-download`,
  `handy-pc`, `kategorien`, `entwickler` (70 % der Werbeeinnahmen — steht so auf wellapps.app);
  Reels `spiel-reel`, `spiele-schau` (stumm), `spiel-clip` und `spiel-mix` (mit Musik). Deutsch, Link `Hier spielen: wellapps.app/spiel/<id>`.
  `stores` beide `false` → Store-Satz „Im Browser spielen“, und die Leitplanke verwirft jede Nennung
  von App Store/Google Play/Android/iOS.
- **Noch KEIN Kanal** (`kanaele: []`). Folgen: `posten.mjs` und `zugaenge-pruefen.mjs` überspringen
  WELLapps, `lauf.mjs` nimmt sie bei „alle“ nicht mit (nur mit `--app wellapps`). Die Freigabe-Seite
  zeigt sie auch nicht: Sie liest nur Merklisten, die `posten.mjs` je Kanal ablegt, und kennt in
  `freigabe-app/api/freigabe.js` (`APPS`) nur die fünf. „Nur Freigabe-App ohne Kanal“ gibt es nicht.
- ✅ **Freigeschaltet am 07.12.2026:** Facebook-Seite „WELLapps.app“ (1421649057707827), Instagram @wellapps.app
  (17841454866692521), TikTok über das Konto **watten_schnapsen** (laut Josef das WELLapps-Konto) →
  `TIKTOK_REFRESH_TOKEN_WELLAPPS`. `kanaele` gesetzt, `wellapps` in `APPS` von `freigabe.js`.
- **Facebook-Token erneuern:** Josef legt einen verlängerten Nutzer-Token als Secret `FB_NUTZER_TOKEN` ab,
  dann Workflow „Facebook-Zugang erneuern“ (`facebook-zugang.yml`) — er leitet ALLE Seiten-Token ab und
  schreibt `FB_SEITEN_TOKEN_<APP>`. Danach „Social-Zugaenge pruefen“.
- **Früher (erledigt):**  (1) TikTok-Konto als Sandbox-Testnutzer eintragen, Workflow
  „TikTok-Zugang holen“ mit `app: wellapps` (Option ist schon da) → `TIKTOK_REFRESH_TOKEN_WELLAPPS`.
  (2) Facebook-Seite anlegen, ID nach `apps.json → wellapps.meta.fbSeitenId`, Seiten-Token als
  `FB_SEITEN_TOKEN_WELLAPPS` (danach ALLE Seiten-Token neu ableiten — ein neuer Nutzer-Token tötet die
  alten). (3) Instagram-Profil als Business mit der Seite verknüpfen, ID nach `meta.igKontoId`.
  (4) Erst dann die Kanäle in `kanaele` eintragen und `'wellapps'` in `APPS` von `freigabe.js`
  ergänzen (Push dort deployt den Worker). Die Secret-Zeilen in den Workflows stehen schon.
- **Reel `spiel-clip` (seit 07.12.2026, MIT Ton):** echte Spielszenen statt Screenshots. `post-reel.mjs`
  reicht das Format an `spiel-clip.mjs` weiter: Chromium spielt das Spiel LIVE unter `https://g<id>.wellapps.app/`
  (432×768, deviceScaleFactor 2,5; Eingaben je Spiel in `spielzuege.mjs` — Wassersortier-Löser, Mahjong-Paare,
  Quiz mit der richtigen Antwort aus `/data/de/quiz.json`, Watten-Karten, LoonPop-Gebläse, Mountain Ride und
  Worm Attack per Pfeiltasten), `aufnahme.mjs` nimmt per CDP-Screencast drei Schnitte à ~3,3 s auf, ffmpeg setzt
  sie in den Rahmen (Titel + „Kostenlos im Browser“ oben, Titelkarte am Anfang, Endkarte mit Logo und
  wellapps.app), ~12 s. Ton: **Musik aus `tools/social/musik/wellapps/`** (kie.ai, Josefs Wahl: 808/Hip-Hop und
  Festival-Drop; `stuecke.json` mit Startsekunde, Seed wählt), Beiblatt `Tonquelle: eigen`. Nur wenn die Dateien
  fehlen: Synth-Melodie aus `melodie.mjs` (`Tonquelle: synth`).
  Spiele: 2, 3, 4, 5, 6, 7, 9 — **nie Anigosha (8)**. Lädt ein Spiel nicht oder scheitert sein Skript, nimmt der
  Generator das nächste. Einführungen werden per localStorage übersprungen (Schlüssel aus dem Spiel-Quelltext);
  ändert sich ein Spiel, zuerst `spielzuege.mjs` prüfen. Hinter einem Proxy (Arbeitsumgebung) nutzt der Browser
  `HTTPS_PROXY`. Vorschau: `post-reel.mjs --format spiel-clip --spiel 6 --out /tmp/x` (~30–60 s je Video).
- **Reel `spiel-mix` (seit 07.12.2026, Werbespot, MIT Ton):** `spiel-mix.mjs` (über `post-reel.mjs`). Nimmt von
  jedem Clip-Spiel (2, 3, 4, 5, 6, 7, 9; nie 8) nur den ERSTEN Schnitt aus `spielzuege.mjs` auf; gescheiterte
  Spiele fehlen einfach, unter 4 bricht es ab. Musik: ein `drop-*`-Stück aus `musik/wellapps/` (Seed wählt).
  Der Generator sucht selbst den Drop (stärkster Lautheitssprung), Tempo und Phase aus dem Kick (Tiefpass
  150 Hz, Kammfilter 100–160 bpm). Die Schnitte liegen auf den Schlägen (4 Schläge ≈ 1,8 s), randlos 9:16 mit
  Zoom-Stoß. Ablauf: Hook „1 Seite. Jede Menge Spiele.“ → je Schnitt Spielname, Etappen „Kostenlos“ /
  „Ohne Download“ / „Handy & PC“ → Kachelwand „Alles auf einer Seite.“ mit allen Symbolen aus `spiele.json` →
  Endkarte „Jetzt spielen!“ + wellapps.app. ~18 s, −14 LUFS, `Tonquelle: eigen`. **Keine Spielezahl im Bild**
  (8 online, 7 im Spot). Vorschau: `post-reel.mjs --format spiel-mix --seed 2 --out /tmp/x` (~1,5 min).
- **Englisch (`--sprache en`, seit 08.12.2026)** bei `spiel-clip` und `spiel-mix`: Auch die AUFNAHME ist englisch —
  `liveKontext(…, { sprache: 'en' })` setzt locale en-US, und alle Clip-Spiele richten sich nach der Browsersprache
  (frisches Profil, keine gespeicherte Wahl). Knöpfe sucht `spielzuege.mjs` deshalb über Selektoren oder die
  DE/EN-Muster in `K` (nie über einen einzelnen deutschen Text); das Quiz lädt `/data/<lang der Seite>/quiz.json`.
  Englische Caption ohne Spielbeschreibung (spiele.json hat Satz/Fakten nur deutsch), Link `wellapps.app/en/spiel/<id>`.
  Ohne `--sprache` bleibt alles deutsch — so läuft der Tageslauf.
- **Vorschau lokal:** `node tools/social/wellapps/post-bild.mjs --format spiel-des-tages --spiel 7 --out /tmp/x`
  bzw. `post-reel.mjs --format spiel-reel`. Echter Lauf nur auf Josefs Wort: „Social-Tageslauf“ mit
  `apps: wellapps`, erst `modus: trocken`.

## In einem Satz

Die Automatik erzeugt jeden Morgen für alle fünf Apps (Anigosha, Mahjong Royale,
WELLbooked!, FullRep, Swaply) Videos und Bilder, lädt sie als **Entwurf** zu TikTok
und Facebook, legt sie für Instagram bereit — und **öffentlich wird nichts ohne
einen Menschen.**

**Repository:** https://github.com/almaz6380/wellapps-social (**öffentlich seit 17.09.2026** —
nur so laufen die Actions ohne Minutenkontingent; die drei Regeln dazu stehen unten)
**Herkunft:** bis 08.09.2026 in `almaz6380/anigosha` (dort `tools/social/`,
`freigabe-app/`, `.github/workflows/social-*.yml`; Stand beim Umzug: Commit `aa5a6eb`,
Ledger bis einschließlich Tageslauf vom 08.09.). Die Geschichte davor steht in
anigoshas `CLAUDE.md`, Abschnitt „Social-Automatik".
**Bedienung:** Josef arbeitet meist vom Handy. Jeder echte Lauf (`modus: echt`,
Instagram-Freigabe, Löschen von Entwürfen) braucht vorher ein ausdrückliches „ja" im
Chat. Ergebnisse mit `SendUserFile` direkt im Chat zeigen.

**Die Wahrheit über die Einrichtung** steht in `tools/social/veroeffentlichen/README.md`
(Meta, TikTok, Blob, Secrets — Schritt für Schritt, mit jeder Falle). Diese Datei ist
der Überbau: Stand, Umzug, Ablauf, Fallen.

---

## Warum dieses Repo öffentlich wird — und die drei Regeln dazu (16.09.2026)

GitHub Actions ist auf **öffentlichen** Repos unbegrenzt und kostenlos, auf privaten
nur 2000 Minuten im Monat. Am 16.09.2026 waren sie aufgebraucht: Der geplante
Tageslauf starb nach zwei Sekunden, ohne Läufer und ohne Protokoll — und mit ihm
jeder Build und jede Freigabe bis zum Monatswechsel. Genau dafür ist dieses Repo da.

⚠ **Ein zweites kostenloses GitHub-Konto wäre der naheliegende, falsche Weg** — er
verstößt gegen die Nutzungsbedingungen (eine Person, ein kostenloses Konto), und
GitHub sperrt im Zweifel alle Konten desselben Menschen. Daran hingen die Repos aller
fünf Apps. Der Gedanke wurde geprüft und verworfen; er soll nicht wiederkommen.

**Die drei Regeln, ohne die „öffentlich" unsicher wäre:**

1. **Kein Geheimnis darf je ins Protokoll.** `tiktok-zugang.mjs` druckte den
   Refresh-Token bis zum 16.09. im Klartext, mit der Auflage, danach die Logs zu
   löschen — in einem öffentlichen Repo eine offene Tür. Seit 17.09. schreibt es ihn
   in eine Datei, und der Workflow schiebt sie mit `gh secret set … < datei` ins
   Secret. Der Wert berührt das Protokoll nie.
   ⚠ **Auf GitHubs Secret-Maskierung ist hier kein Verlass:** Der Wert kommt frisch
   von TikTok und ist in dem Moment noch kein Secret.
   ⚠ Umgekehrt gilt: Der **Client Key** ist KEIN Geheimnis (er steht in der Adresse,
   die der Nutzer im Browser öffnet) und kommt deshalb als Workflow-**Eingabe** herein.
   Als Secret wäre er zu `***` geschwärzt — genau daran war die vom `link`-Schritt
   ausgegebene Anmeldeadresse am 16.09. unbrauchbar.
2. **Niemals `pull_request_target` oder `issue_comment` als Auslöser.** Beide laufen
   MIT Secrets gegen fremden Code. Alle Workflows hier haben nur `workflow_dispatch`
   und `schedule` — das ist der sichere Zuschnitt: Fremde können nichts auslösen, und
   Läufe aus Forks bekommen grundsätzlich keine Secrets.
3. **Keine Self-hosted Runner auf diesem Repo.** Dort liefe fremder Code auf eigener
   Hardware.

**Was öffentlich sichtbar wird** (am 16.09. gegen die üblichen Schlüsselmuster
geprüft, null Treffer): der Generator-Code, die Winkel-Logik, die Workflows, die
Facebook-Seiten- und Instagram-IDs in `apps.json` (ohnehin öffentlich), der Ledger,
die Bio-Texte und Kanalbilder (stehen so auf den Profilen) und die **Namen** der
Secrets — nicht deren Werte.

---

## ⚠ Umzug — Stand 08.09.2026, und was noch von Hand zu tun ist

Der Code ist vollständig hier. **Was NICHT mitkommen konnte, sind die Zugangsdaten:
GitHub-Secrets lassen sich nicht auslesen.** Sie sind einbahnig. Jedes einzelne muss
neu beschafft und hier eingetragen werden. Bis dahin läuft die Automatik weiter in
`anigosha` — und **genau deshalb ist der Zeitplan hier noch nicht scharf** (siehe
Schritt 4). Zwei scharfe Zeitpläne hießen doppelte Entwürfe in allen Kanälen und zwei
Ledger, die auseinanderlaufen.

| | Stand |
|---|---|
| `tools/social/` (Orchestrator, Kanäle, Ideen, Ledger, reels-fremd, tiktok-demo, kanal) | ✅ hier, unverändert |
| `tools/reels/` (Reel-Generator, den reels-fremd mitbenutzt) | ✅ hier, **ohne** `fertig/` und `spot/` — die sind Anigoshas Videos und bleiben dort |
| `tools/pruefbrowser.mjs` (Browser-Unterbau für `kanal/tiktok-app-icon.mjs`) | ✅ hier |
| `freigabe-app/` | ✅ hier; `api/freigabe.js` startet den Workflow jetzt in **diesem** Repo |
| sieben Workflows (`social-*.yml`) | ✅ hier; der Tageslauf checkt anigosha jetzt als sechstes Repo mit aus |
| `tiktok-zugang.yml` + `tiktok-zugang.mjs` | ✅ hier, seit 17.09. **umgebaut**: schreibt den Token direkt ins Secret statt ins Protokoll |
| `package.json` mit `@vercel/blob`, `playwright`, `ffmpeg-static` | ✅ neu — die `--no-save`-Falle gibt es in diesem Repo nicht mehr |
| 15 Secrets + `REPOS_TOKEN` | ❌ **neu zu beschaffen** (Schritt 2 und 3) |
| Repository-Variable `SOCIAL_ZEITPLAN` | ❌ erst beim Umschalten setzen (Schritt 4) |
| Standardzweig `main` | ✅ seit 08.09.2026 gesetzt (Schritt 1) |
| Vercel-Projekt für die Freigabe-Seite | ❌ war auch vorher noch nicht angelegt (Schritt 5) |

**Der günstigste Zeitpunkt für die Secrets ist nach TikToks Freigabe** (App Review
eingereicht am 07.09.2026, 18:46): Dann müssen die fünf TikTok-Refresh-Token ohnehin
neu geholt werden, weil Sandbox-Token in der Produktion nicht gelten. Facebook und
Blob kann man davor schon eintragen; sie hängen nicht an TikTok.

### Die Reihenfolge

**1. Standardzweig — ✅ erledigt am 08.09.2026.** `main` trägt den ganzen Inhalt
(PR #1) und ist der Standardzweig. Der Zweig `claude/new-session-cigpk4` ist damit
entbehrlich und kann gelöscht werden.

⚠ Warum das ein eigener Schritt war: GitHub macht den zuerst gepushten Zweig zum
Standard, und das ist eine Einstellung, keine Datei — kein Commit kann sie ändern.
Solange sie falsch stand, hätten zwei Dinge ins Leere gegriffen, ohne einen Fehler
zu zeigen: `freigabe-app/api/freigabe.js` startet den Freigabe-Workflow mit
`ref: 'main'`, und ein Zeitplan läuft **ausschließlich** auf dem Standardzweig.
⚠ Und der Knopf daneben ist eine Falle: Der Bleistift *benennt den Zweig um*,
umgestellt wird mit dem Symbol aus zwei Pfeilen (⇄) daneben.

**2. Die 15 Secrets** (Settings → Secrets and variables → Actions). Namen und
Herkunft, ausführlich in `tools/social/veroeffentlichen/README.md`, Teil D:

| Secret | Anzahl | woher |
|---|---|---|
| `FB_SEITEN_TOKEN_<APP>` | 5 | Graph API Explorer → Token → **verlängern** → `GET /<Seiten-ID>?fields=access_token`. ⚠ Die Prozedur ist schon zweimal gestorben — immer verlängern, auch wenn „in zwei Monaten" dasteht. Ein neuer Nutzer-Token tötet die vorherigen Seiten-Token: **erst alle fünf hier eintragen, dann die alten in anigosha nicht mehr anfassen.** Solange beide Repos laufen sollen, brauchen beide dieselben Werte — oder man trägt sie hier ein und schaltet gleich um |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | 2 | TikTok-App WELLapps Social → die **Sandbox**-Werte (Key mit Präfix `sb…`). ⚠ Hier stand „nach der Freigabe die Produktions-Werte" — die Freigabe kam nicht, siehe Abschnitt „TikTok läuft über die SANDBOX-App" oben |
| `TIKTOK_REFRESH_TOKEN_<APP>` | 5 | Workflow „TikTok-Zugang holen" **in diesem Repo**, je Konto einmal, je Konto ein frisches privates Browserfenster. ⚠ Die Redirect-URI ist weiter `https://anigosha.vercel.app/tiktok-fertig` — die Landeseite liegt in anigosha und ist bei TikTok so eingetragen; das bleibt so |
| `BLOB_TOKEN` | 1 | Vercel → Storage → `social-bilder` → `.env.local`. Derselbe Store wie bisher, derselbe Wert — nur neu eintragen |
| `REPOS_TOKEN` | 1 | siehe Schritt 3 |

`<APP>` ist `ANIGOSHA`, `MAHJONG`, `WELLBOOKED`, `FULLREP` oder `SWAPLY`.
**Nachmessen:** Workflow „Social-Zugaenge pruefen" mit `live_pruefen: true` — bei jedem
Facebook-Token muss „läuft nie ab" stehen.

**3. `REPOS_TOKEN`** — fein granularer Personal Access Token, Repository access „Only
select repositories" mit **allen fünf App-Repos**: `anigosha`, `mahjong-app`,
`wellbooked`, `MyPeak`, `swaply`; Permission nur **Contents: Read**. ⚠ Der alte
`REPOS_TOKEN` in anigosha kannte nur vier Repos — anigosha selbst kam dort über den
eingebauten `GITHUB_TOKEN`. Hier ist anigosha ein fremdes, privates Repo wie die anderen.

**4. Umschalten — an EINEM Tag, in dieser Reihenfolge:**
1. Warten, bis der Tageslauf in anigosha für den Tag durch ist (05:00 UTC).
2. `tools/social/ledger.json` aus anigosha (`main`) hierher kopieren und committen —
   der Ledger dort ist bis zu diesem Morgen weitergewachsen, und ohne ihn wiederholt
   der erste Lauf hier Winkel, die gerade erst liefen.
3. Hier die Repository-Variable **`SOCIAL_ZEITPLAN` = `an`** anlegen (Settings →
   Secrets and variables → Actions → Reiter Variables). Ohne sie tut ein geplanter
   Lauf hier nichts (Job „schalter" überspringt ihn, grün, ohne Meldung).
4. In anigosha: Actions → Social-Tageslauf → „…" → **Disable workflow**. Kein Commit
   nötig, jederzeit umkehrbar.
5. Am nächsten Morgen die Lauf-Liste beider Repos ansehen: hier einer, dort keiner.

Vorher ein Probelauf von Hand: „Social-Tageslauf" mit `apps: anigosha`,
`modus: trocken`. Er rendert wirklich (braucht `REPOS_TOKEN`) und sendet nichts.
Erst dann `modus: echt` — nach Josefs „ja".

**5. Freigabe-Seite in Vercel** — neues Projekt aus **diesem** Repo, Root Directory
`freigabe-app`, drei Umgebungsvariablen; Anleitung `freigabe-app/README.md`. Der
`GITHUB_TOKEN` dort braucht `Actions: Read and write` auf `almaz6380/wellapps-social`.

**6. Aufräumen in anigosha (erst NACH dem Umschalten, eigener Commit dort):**
`tools/social/`, `freigabe-app/`, die fünf Social-Workflows und die 16 Social-Secrets
können dort weg. **Bleiben müssen:** `tools/reels/` samt `fertig/` und `spot/`,
`tools/post-bild.mjs`, `tools/pruefbrowser.mjs` (Anigoshas eigener Motor — der
Tageslauf ruft ihn aus dem anigosha-Checkout auf), `public/tiktok-fertig.html` und
`public/tiktok<token>.txt` (TikTok-Redirect und Domain-Signatur), und der Abschnitt
„Social-Automatik" in dessen `CLAUDE.md` als Geschichte. Anigoshas 21 Release-Secrets
haben mit Social nichts zu tun.

---

## Wie die Kette läuft

```
Zeitplan (05:00 UTC, nur mit SOCIAL_ZEITPLAN=an)
  → Workflow checkt dieses Repo + fünf App-Repos nebeneinander aus (SOCIAL_WURZEL)
  → lauf.mjs wählt je App die Winkel (waehlen.mjs), prüft die Leitplanken (vorflug.mjs)
    und ruft den Motor des jeweiligen App-Repos auf (motoren.mjs) → out/social/<datum>/
  → posten.mjs lädt hoch: Facebook Entwurf, TikTok Posteingang, Instagram nur Datei in den Blob
  → Merkliste + Übersicht in den Blob-Speicher, Ledger zurück ins Repo
  → Freigabe-Seite zeigt sie → du entscheidest.
```

| Kanal | Was die Automatik tut | Was du tust |
|---|---|---|
| TikTok | Video in den Entwurfs-Posteingang der App — und später **nachfragen, was daraus wurde** (siehe unten) | In der TikTok-App auf Veröffentlichen tippen. **Text vorher kopieren** — TikToks Posteingang nimmt keinen an; er steht in der Zusammenfassung jedes Laufs und auf der Freigabe-Seite |
| Facebook | unveröffentlichter Beitrag (`published=false`) | In der Meta Business Suite freigeben |
| Instagram | Datei öffentlich ablegen, mehr nicht | Auf der Freigabe-Seite auf Veröffentlichen tippen. Instagram kennt keine Entwürfe |

Warum die drei ungleich sind: Das ist, was die drei Schnittstellen hergeben.
Instagrams API ist zweistufig und ihr Container verfällt nach 24 Stunden — er darf
deshalb erst im Moment der Freigabe entstehen (`social-freigabe.yml`, `freigeben.mjs`).

**Die Motoren liegen in den App-Repos, nicht hier.** `apps.json` führt sie mit
absoluten Pfaden (`/home/user/<repo>`), so wie sie in einer Cloud-Sitzung und auf
Josefs Rechner nebeneinander liegen; auf dem Runner ersetzt `SOCIAL_WURZEL` nur den
vorderen Teil. Zwei Ausnahmen laufen aus DIESEM Repo: `tools/social/reels-fremd/`
(Reels für Swaply und WELLbooked!, weil dort nur Lesezugriff besteht) und
`tools/social/tiktok-demo/` — beide brauchen `tools/reels/encode.mjs` und die Schrift
`tools/reels/assets/outfit.woff2`, sonst nichts aus dem Generator.

| App | Repo | Ordnername unter SOCIAL_WURZEL | Motor |
|---|---|---|---|
| Anigosha | `almaz6380/anigosha` | `anigosha` | `tools/reels/make-reel.mjs`, `tools/post-bild.mjs` |
| Mahjong Royale | `almaz6380/mahjong-app` | `mahjong-app` | `scripts/reel/` (abgefilmt, braucht `vite preview` auf 5199), `scripts/post-bild.mjs` |
| WELLbooked! | `almaz6380/wellbooked` | `wellbooked` | `docs/social/post-bild.mjs`; Reel von hier (`reels-fremd`) |
| FullRep | `almaz6380/MyPeak` | `mypeak` ⚠ | `scripts/post-reel.mjs`, `scripts/post-bild.mjs` |
| Swaply | `almaz6380/swaply` | `swaply` | `scripts/post-bild.mjs` — ⚠ nur auf `claude/swaply-icon-farben`, siehe unten; Reel von hier |
| WELLapps (Spieleplattform) | dieses Repo | `wellapps-social` | `tools/social/wellapps/post-bild.mjs`, `tools/social/wellapps/post-reel.mjs` — siehe Abschnitt „WELLapps“ |

## Die Werkzeuge (GitHub Actions)

| Workflow | wofür |
|---|---|
| **Social-Tageslauf** | erzeugt und lädt hoch. Täglich (wenn scharf); von Hand mit `apps`, `modus`, `datum`, `kanaele`, `zweige` |
| **Instagram-Freigabe** | `zeigen` listet auf, `veroeffentlichen` stellt öffentlich — endgültig |
| **Facebook-Entwuerfe** | unveröffentlichte Beiträge auflisten und (nur mit ausdrücklichen IDs) löschen |
| **Social-Zugaenge pruefen** | sagt je App, ob der Token zur richtigen Seite gehört und ob er abläuft. Sendet nichts |
| **TikTok-Zugang holen** | tauscht einen OAuth-Code gegen einen Refresh-Token. Protokoll danach löschen |
| **Freie Karte** | eine Bildkarte mit eigenem Text, auf Zuruf. Ausgelöst von der Freigabe-Seite |
| **TikTok-Stand abfragen** | fragt bei TikTok nach, was aus den Entwürfen wurde, und schreibt es in die Merklisten. Liest nur ab, veröffentlicht nichts |

### TikTok gibt jetzt Rückmeldung (20.09.2026)

Josef: *„Kannst du es nicht so machen, dass TikTok eine Rückmeldung gibt?"*

Bis dahin endete unsere Kenntnis beim Hochladen. Der Entwurf lag im Posteingang, Josef
gab ihn in der App frei — oder vergaß es —, und **niemand erfuhr davon**. Auf der
Freigabe-Seite stand dauerhaft „im Posteingang", im Archiv gar nichts. Ein vergessener
Entwurf sah genauso aus wie ein geposteter.

`tools/social/tiktok-stand.mjs` fragt für jede gemerkte `publish_id` bei TikTok nach
(`/v2/post/publish/status/fetch/`) und schreibt die Antwort in die Merkliste. Steht der
Beitrag öffentlich, verschwindet der TikTok-Block auf der Freigabe-Seite von selbst,
und das Archiv zählt ihn.

⚠ **Der alte Fehler, den das erst möglich gemacht hat:** `posten.mjs` warf die
`publish_id` weg, während `tiktok-posten.mjs` (der Knopf auf der Freigabe-Seite) sie
sich längst merkte. Ausgerechnet bei den Beiträgen, die niemand von Hand angestoßen
hat, war hinterher nichts mehr feststellbar. **Alles vor dem 20.09.2026 bleibt für
immer unbekannt** — das Werkzeug zählt diese Beiträge getrennt, statt sie als „nichts
Neues" durchgehen zu lassen.

⚠ **Im Archiv zählt bei TikTok nur, was TikTok SELBST gesagt hat.** Unser eigenes
`veroeffentlicht` heißt dort lediglich „hochgeladen". Die Regel ist selbstbegrenzend:
Ohne Abfragelauf ändert sich im Archiv gar nichts.

✅ **Der offene Punkt ist gemessen (erster Lauf, 20.09.2026).** Die Frage war: Was
antwortet TikTok für einen Entwurf, den ein **Mensch** in der App freigegeben hat? Die
Doku sagt es nicht. Der Lauf schon — Beitrag `wellbooked-anruf-de-s3709-1.jpg`, bei uns
auf `posteingang`:

```
{"publicaly_available_post_id":[…],"status":"PUBLISH_COMPLETE"}
```

Der Stand wechselt also wirklich, und TikTok schickt tatsächlich die **falsch
geschriebene** Feldvariante (`publicaly`, ohne das zweite „l"). Beide Schreibweisen
bleiben im Code — wer nur auf die richtige prüft, misst nichts.

⚠ **Und derselbe Lauf hat einen Fehler aufgedeckt: `JSON.parse` rundet die
Beitrags-ID.** Sie ist 19-stellig, also größer als 2^53; aus ihr wurde
`7687305154307182000`, und die drei Nullen am Ende sind der Rundungsfehler.
Gespeichert hätten wir eine Nummer, die auf **keinen** Beitrag zeigt — und niemandem
wäre es aufgefallen, weil sie wie eine plausible ID aussieht. `standHolen` liest die
Antwort deshalb erst als **Text**, und `genaueIds()` holt die Ziffernfolge unverändert
als Zeichenkette zurück. Passt die Anzahl nicht, wird nichts ersetzt: eine halb
ersetzte Liste wäre schlimmer als die gerundete.

**Merksatz:** Eine ID ist keine Zahl, auch wenn sie aus Ziffern besteht. Facebook und
TikTok führen ihre IDs überall als Strings — das ist kein Stil, sondern der Grund.

⚠ Ungemessen bleibt, **wie lange** TikTok eine `publish_id` überhaupt beantwortet.
Deshalb gilt weiter: Die rohe Antwort geht je Beitrag ins Protokoll, ein unbekannter
Status ändert nichts, und `veroeffentlicht` wird nie zurückgestuft (sonst stünde ein
geposteter Beitrag wieder offen, und TikTok hat gegen Doppelposts keine Sperre).

**Das Ausmaß des alten Fehlers, gezählt statt geschätzt:** Im ersten Lauf hatten
**3 Beiträge eine `publish_id` und 82 keine.** Die 82 stammen von vor dem 20.09.2026
und bleiben für immer unbekannt.

### ⚠ `spam_risk_too_many_pending_share` — TikTok macht zu (22.09.2026)

Am 22.09. hat TikTok **jeden** Upload abgewiesen, in zwei Ausprägungen desselben
Fehlers:

```
400  spam_risk_too_many_pending_share   beim Video-init
403  spam_risk_too_many_pending_share   beim Foto-Posteingang
```

**Die Messreihe — sie schließt das Naheliegende aus:**

| Zeit | Reel | Foto/Karussell |
|---|---|---|
| 10:32 | ✓ Posteingang | ✗ 403 |
| *Josef leert die Posteingänge* | | |
| 10:50 | ✗ 400 | ✗ 403 |
| 12:53 (zwei Stunden später) | ✗ 400 | ✗ 403 |

Es liegt **nicht** am Karussell und nicht am neuen Rezeptformat: Das Reel war
unverändert und ging um 10:32 noch durch. Und es wurde nach dem Leeren
schlechter, nicht besser.

**Was der Abfragelauf desselben Tages gezählt hat** (`SCHREIBEN=nein`, 14 Tage,
alle fünf):

| App | `SEND_TO_USER_INBOX` | `PUBLISH_COMPLETE` |
|---|---|---|
| anigosha | 8 | 3 |
| wellbooked | 7 | 1 |
| mahjong | 6 | 1 |
| swaply | 6 | 1 |
| **fullrep** | **5** | 0 |
| **gesamt** | **32** | **6** |

⚠ **FullRep hat die WENIGSTEN offenen und wird trotzdem abgewiesen.** Das spricht
gegen eine Grenze je Konto. Die beste Erklärung — ausdrücklich eine **Vermutung**,
nicht gemessen: Alle fünf Kanäle hängen an **einem** `TIKTOK_CLIENT_KEY` (App
„WELLapps Social", siehe `veroeffentlichen/geheimnisse.mjs`). Zählt TikTok je
Entwickler-App statt je Konto, sind es 32 auf einem Zähler. Wer das bestätigt
findet, weiß auch die Abhilfe: je Kanal eine eigene Entwickler-App.

⚠ **Zwei Erklärungen sind WIDERLEGT** und stehen hier, damit sie niemand wieder
ausgräbt:

1. *„Warten hilft, die Sperre läuft ab."* Nach zwei Stunden unverändert.
2. *„Da wurden Entwürfe gelöscht, nicht der Posteingang abgearbeitet."* Josef hat
   die Posteingänge geleert. TikTok meldet die Einträge trotzdem weiter als
   `SEND_TO_USER_INBOX` — Löschen in der App räumt die Statusliste offenbar nicht
   mit auf.

⚠ **Bei diesem Fehler NICHT wiederholen.** Jeder Versuch ist ein weiterer
„pending share" auf demselben Client. Am 22.09. sind drei verbraucht worden, und
der dritte hat nichts gebracht außer einem weiteren Eintrag auf dem Zähler.

**Merksatz:** Unsere Merkliste sagt nur, was WIR hochgeladen haben. Was TikTok
davon noch als offen führt, sagt allein der Abfragelauf — und für die Sperre
zählt seine Zahl, nicht unsere. Am 22.09. standen in den Merklisten 94 Beiträge
auf „im Posteingang"; TikTok kannte davon 38, und 32 waren wirklich offen. Wer
die 94 für die Ursache hält, sucht an der falschen Stelle.

### ⚠ Der Zeitplan war acht Tage tot — an EINEM Anführungszeichen (18.09.2026)

Josef sah in der Freigabe-App nichts und fragte nach. Gemessen statt vermutet:
Die Läufe 3 bis 10 (11.–18.09.) sind **alle** rot, jeder nach drei bis acht
Sekunden. In der Meldung des Schalter-Schritts stand:

```
… steht nicht auf „an". Nichts getan.
```

Öffnend `„` (U+201E, für bash harmlos), **schließend ein gewöhnliches `"`** —
das beendet die Zeichenkette mitten im Satz. bash bricht beim **Parsen** ab,
also unabhängig davon, welcher Zweig genommen würde:

```
line 5: unexpected EOF while looking for matching `"'
```

Ein Schritt, der einen Lauf nur überspringen sollte, hat ihn getötet.
`SOCIAL_ZEITPLAN` stand die ganze Zeit richtig auf `an`.

**Zwei Lehren:**

1. **Keine deutschen Anführungszeichen in `run:`-Blöcken.** In YAML-Kommentaren
   und in Markdown gern, in bash nie — das schließende Zeichen ist dort ein
   gewöhnliches `"`. Einfache Anführungszeichen sind in einer
   doppelt-gequoteten bash-Zeichenkette gewöhnliche Zeichen und deshalb sicher.
2. **Ein roter Lauf, den niemand ansieht, ist ein stummer Lauf.** Acht Tage
   ohne einen einzigen Beitrag, und gemerkt hat es niemand, weil die leere
   Freigabe-Seite wie „heute nichts dabei" aussah. Bei leerer Seite **zuerst
   die Lauf-Liste ansehen**, nicht den Blob-Speicher.

Gegenprobe ist ein Skript, das jeden `run:`-Block beider Repos durch `bash -n`
jagt (`${{ … }}` vorher durch einen Platzhalter ersetzt, sonst meldet bash
Fehler, die keine sind): 48 Blöcke, 0 Syntaxfehler. Es wurde **zuerst an einer
Kopie der kaputten Zeile geprüft** — eine Null von einem Prüfer, der nichts
findet, ist nichts wert.

### ⚠ Swaplys Bildbeiträge sind drei Wochen lang verschwunden (18.09.2026)

Aufgefallen bei Josefs Frage „und fullrep?" — beim Nachzählen stimmte etwas
anderes nicht. Gemessen an vier Stichtagen:

| Tag | Ledger sagt | in der Freigabe-Seite |
|---|---|---|
| 05.09. | Reel + Karte | nichts |
| 08.09. | Reel + Karte | nur das Reel |
| 09.09. | Reel + Karte | nur das Reel |
| 18.09. | Reel + Karte | nur das Reel |

**Ursache:** `swaply/scripts/post-bild.mjs` schrieb kein Beiblatt (`.txt`), und
`tagesposten()` in `posten.mjs` findet Beiträge **ausschließlich über deren
.txt-Datei** — der Caption-Text kommt von dort. Ein Bild ohne Beiblatt
existiert für den Versand nicht.

**Das Teuerste war die Stille.** Der Lauf meldete „1 Beitrag" statt „einer
fehlt", und weil in der Liste etwas stand, hat es niemand gemerkt. Ein grüner
Haken, hinter dem die Hälfte fehlt.

Behoben an zwei Stellen, und beide braucht es:

1. **Swaplys Generator schreibt jetzt ein Beiblatt** (Commit `91b203d` auf
   `claude/swaply-icon-farben` — main hat den Generator gar nicht, deshalb
   dort). Die Caption besteht aus dem Aufhänger und genau den Texten, die auf
   der Karte stehen; kein Satz wird frei formuliert.
   ⚠ Die gewürfelten Texte werden dafür **vor** dem HTML gezogen — in genau
   derselben Reihenfolge je Winkel. `waehle` dreht den Würfel weiter; alle
   Werte unbedingt zu ziehen verschöbe die Folge, und jeder alte Seed zeigte
   ein anderes Bild. Gegenprobe: 36 Bilder vorher/nachher, identische
   Prüfsumme.
2. **`posten.mjs` meldet den Verlust laut.** Was der Ledger für heute
   verspricht und nicht ankommt, wird benannt, und der Lauf endet mit 1.
   ⚠ Zwei Fälle, die nicht verwechselt werden dürfen: Datei da ohne Beiblatt =
   echter Verlust (rot); Ordner existiert gar nicht = das Rendern lief auf
   einer anderen Maschine (Hinweis, grün). Sonst stumpft der Alarm ab.

**Alle neun Generatoren am 18.09. nachgeprüft** — Swaply war der einzige ohne
Beiblatt.

**Merksatz:** Der Ledger ist die Wahrheit darüber, was entstanden ist. Was dort
steht und im Versand fehlt, ist unterwegs verloren gegangen — und das darf nie
still passieren.

### Freie Karte — ein Beitrag auf Zuruf (18.09.2026)

Alle Formate zeichnen aus den Daten der jeweiligen App. Für eine Ansage, die
kein Generator kennen kann (neue Version, Hinweis, ein Satz, der unterwegs
einfällt), gab es nichts. Jetzt: `--format freie-karte` in
`anigosha/tools/post-bild.mjs`, bestellt über `lauf.mjs --karte` oder den
Block „Neuen Beitrag bauen" auf der Freigabe-Seite.

**Sie ist bewusst KEIN Winkel der Rotation.** Ein Winkel wird gewürfelt, diese
Karte wird bestellt. Stünde sie in `ideen/anigosha.json`, zöge der Tageslauf
sie irgendwann von selbst — und dann ohne Text, weil der nur von außen kommt.

⚠ **`posten.mjs --seed` ist die ganze Sicherung gegen Doppelte.** Der
Kartenlauf *ergänzt* den Tag, statt ihn zu ersetzen. Ein gewöhnlicher
Versandlauf würde deshalb das Tagespaket von heute Morgen ein zweites Mal in
den Blob schieben und ein zweites Mal vormerken — in der Freigabe-Seite stünde
dann jeder Beitrag doppelt, und beim Instagram-Knopf wüsste niemand mehr,
welcher der echte ist. Dieselbe Sorte Schutz wie `--kanal`, nur auf der
anderen Achse.

⚠ **Die Rubrik „ZUR KONTROLLE" im Beiblatt ist eine GRENZE, kein Text.**
`captionAus()` schneidet die Caption an der nächsten unterstrichenen
Überschrift ab. Sie war bei der freien Karte zuerst weggelassen — es gibt dort
ja weder Lösung noch Erklärung zu kontrollieren. Inhaltlich richtig, technisch
falsch: Die Caption lief bis ans Dateiende und nahm „Store-Satz im Bild: …"
mit. Der Versand brach ab (*„Verräter: Store-Satz im Bild"*) — die Leitplanke
hat genau das getan, wofür sie da ist.

⚠ **Nur Anigosha.** Die Auswahl auf der Freigabe-Seite zeigt deshalb eine
einzige Zeile, und `lauf.mjs --karte` bricht bei den anderen vier mit einer
klaren Meldung ab, statt bis zum Motor durchzulaufen und dort mit „unbekanntes
Format" zu scheitern.

⚠ **Beide Formate liegen seit 18.09. auf Anigoshas `main`.** Vorher checkte der
Workflow einen Feature-Zweig aus — nötig, aber falsch: Der Motor eines Repos
muss auf dessen **Standardzweig** liegen, sonst sieht der Workflow ihn nicht.
Genau daran hing am 05.09. schon Swaply. Lokal ist immer alles da; deshalb
fällt es erst im Lauf auf, nie davor.

### Karte oder Video — und warum das über die Kanäle entscheidet

`--medium bild` (Vorgabe) zeichnet die Karte, `--medium reel` das Video
(`--format ansage` im Reel-Generator). Der Unterschied ist nicht das Aussehen,
sondern die **Reichweite**:

| | Facebook | Instagram | TikTok |
|---|---|---|---|
| Karte (Bild) | ✅ | ✅ | ❌ |
| Reel (Video) | ✅ | ✅ | ✅ |

`posten.mjs:371` überspringt bei jedem Bild TikTok mit „kein Video". Das ist
keine Lücke, sondern die Schnittstelle — TikToks Content-Posting-API kennt auf
unserem Weg keinen Bildbeitrag.

⚠ **Haken und Marke gibt es nur auf der Karte.** Die Reel-Vorlage kennt beide
nicht. Sie werden deshalb an drei Stellen unterdrückt statt stillschweigend
geschluckt: Die Seite blendet die Felder aus, die Vercel-Funktion sendet sie
leer, und `motoren.mjs` reicht beim `ansage`-Format nur Text und Schlusszeile
durch. Ein Feld, das man ausfüllen kann und das dann nichts tut, ist schlimmer
als keines — man sucht den Fehler später im fertigen Video.

Lokal, ohne Zugangsdaten:

```bash
npm install                                   # playwright + ffmpeg-static + @vercel/blob
node tools/social/lauf.mjs --pruefung         # Leitplanken gegen Gegenbeispiele
node tools/social/lauf.mjs --trocken --tage 14 # Redaktionsplan, rendert nichts
node tools/social/posten.mjs --trocken        # was ein Versand tun wuerde, nennt fehlende Werte
node tools/social/test-caption.mjs            # Caption-Regeln
```

**Immer erst `--trocken`.** Ein Trockenlauf legt keine Merkliste ab und verbraucht
keinen Winkel; der Ledger wird nur nach einem echten Lauf zurückgeschrieben.

---

## Was offen ist (Stand 08.09.2026)

- **Umzug abschließen** — Schritte 2 bis 6 oben (Schritt 1 ist erledigt).
- **TikToks Antwort abwarten.** ⚠ Stand 23.09.2026: abgelehnt (Icon auf der
  Website passte nicht, Website war nur eine Login-Seite), behoben (PR #5) und
  am selben Tag neu eingereicht. Details und die Fallen beim Neu-Einreichen:
  `veroeffentlichen/README.md`, Teil B. Kommt die Freigabe: Client Key und Secret der
  Produktion in die Secrets, alle fünf Refresh-Token neu holen (Sandbox-Token gelten
  dort nicht). Details: `veroeffentlichen/README.md`, Teil B.
- **Swaply läuft auf einem Notbehelf-Zweig.** Sein Motor (`scripts/social-daten.mjs`,
  `scripts/post-bild.mjs`) liegt nur auf `claude/swaply-icon-farben`, nicht auf dessen
  `main`. Der Zeitplan gibt den Zweig deshalb ausdrücklich an
  (`zweige: swaply=claude/swaply-icon-farben`, fest im Schritt „Lauf planen") und
  schreibt das jeden Morgen in seine Zusammenfassung. Der Zweig bringt auch eine
  Farbumstellung der App mit — zusammenführen ist keine reine Aufräumarbeit.
- **Der erste Tag mit Inhalt für die Freigabe-Seite ist der 8. September.** Sie liest
  die Merklisten, die ein echter Lauf ablegt. Bis dahin ist sie leer — richtig so.

---

## Fallen, die schon zugeschnappt sind

Jede davon hat mindestens eine halbe Stunde gekostet. Sie stehen hier, damit sie es
nicht noch einmal tun.

1. **Ein grüner Lauf ohne Inhalt.** Ein Lauf, der nichts erzeugt hat, sah wie Erfolg
   aus. Seitdem endet `lauf.mjs --echt` mit 1, wenn kein einziger Beitrag entstand — und
   der Schritt „Gescheitertes melden" färbt den Lauf rot, wenn irgendeine App ausfiel.
   Ein grüner Haken heißt: alles Angeforderte ist passiert.
2. **Der Motor eines Repos muss auf dessen Standardzweig liegen.** Lokal war alles da,
   im Lauf fehlte es („Cannot find module"). Ein `ls` im Arbeitsverzeichnis beweist
   nichts über den Zustand des Repos.

   ⚠ **Diese Falle hat am 05.09. einen Notbehelf bekommen statt einer Behebung
   — und der Notbehelf hat sie dann zwei Wochen lang versteckt.** Am 19.09.
   kam heraus: **drei von fünf Repos** führten ihren Bildgenerator nur auf
   einem `claude/…`-Zweig. Swaply hatte den Notbehelf (`zweige: swaply=…` fest
   im Zeitplan), WELLbooked und Mahjong hatten nichts. Beide lieferten jeden
   Morgen **1 von 2 Beiträgen**, mit einer Zeile unter zehn als einziger Spur:

   ```
   ▣ regulierte-bereiche · de · Seed 3471
     ✗ Error: Cannot find module '…/wellbooked/docs/social/post-bild.mjs'
   ```

   Der Lauf wurde trotzdem grün — nach der damaligen Regel zu Recht: Eine
   gescheiterte App darf die anderen nicht mitreißen, und „8 von 10 Posts
   fertig" ist ja ein Ergebnis. Nur liest das niemand.

   **Behoben, nicht umgangen:** Alle drei Motoren liegen auf ihrem
   Standardzweig, die `zweige`-Zeile ist aus dem Zeitplan raus, und
   `lauf.mjs` färbt den Lauf **rot**, wenn ein Generator fehlt (gemessen:
   Rückgabe 1 mit verbogenem Pfad, 0 im Normalfall). Ein von der Leitplanke
   verworfener Beitrag bleibt grün — das ist Qualitätskontrolle, kein Defekt.

   **Merksatz: Ein Motor auf einem Feature-Zweig ist kein Motor.** Und: Ein
   Notbehelf ohne Datum daran wird zur Einrichtung.

   ⚠ Beim Prüfen eines Zweigs vor dem Merge **drei Punkte nehmen**:
   `git diff main...zweig` sagt, was der Zweig getan hat. `main..zweig` (zwei
   Punkte) mischt hinein, wie weit main davongelaufen ist — bei Swaply sah
   der Zweig damit nach 201 Dateien und −20.107 Zeilen aus und war in
   Wahrheit 15 Dateien groß. Derselbe Zweig hätte beim vollen Merge das
   App-Redesign vom 01.09. um drei Wochen zurückgedreht; übernommen sind
   deshalb nur seine Werkzeuge.

   **2a. Fehlend ist nicht dasselbe wie falsch.** `zugaenge-pruefen.mjs`
   endete bei unvollständigen Zugängen mit 0 — richtig, während der
   Einrichtung ist das der Normalfall. Es tat es aber auch bei einem
   FALSCHEN Wert. Swaplys `igKontoId` war um eine Ziffer verschrieben
   (`…7043·0·2336` statt `…7043·3·2336`), Instagram brach seit Stunden mit
   „Object with ID … does not exist" ab — einer Meldung, die nach einem
   Rechteproblem aussieht und keines war —, und der Prüflauf meldete grün.
   Seit 19.09. sind beide Fälle getrennt: fehlend grün, falsch rot. Und die
   ID wird gegen die Seite selbst geprüft (`instagram_business_account`)
   statt nur ausgedruckt. **Eine ID in einer Konfigurationsdatei ist eine
   Behauptung; die Seite weiß es besser.**
   **2b. „Nicht nachweisbar" und „nicht nachgesehen" sehen im Protokoll
   gleich aus.** Seit dem 05.09. stand hier, TikTok-Fotobeiträge seien
   ungeprüft — mit der Begründung, die Doku rendere im Browser nach und
   Chromium komme aus einer Cloud-Sitzung nicht ins Netz. Am 19.09. probiert:
   `curl -sSL` mit einem Browser-User-Agent holt
   `content-posting-api-reference-photo-post` anstandslos. Ohne `-L` kommt
   eine 302 und damit eine leere Datei — das war die ganze „Sperre". Es gibt
   sie, sie nimmt bis zu 35 Bilder, und sie ist jetzt gebaut.

3. **Sandbox und Produktion sind bei TikTok zwei Datensätze.** Der Reiter sieht aus wie
   eine Ansicht, ist aber eine eigene Konfiguration. Die Produktionsseite war leer und
   musste komplett neu ausgefüllt werden. Das sieht wie Datenverlust aus und ist keiner.
4. **Zwei `npm i --no-save` heben sich auf.** npm räumt bei jeder Installation weg, was
   nicht in `package.json` steht. Beide Pakete gehören in EINEN Aufruf. Gilt in den
   App-Repos weiter; in diesem Repo stehen beide in `package.json`.
5. **Eine gescheiterte App riss früher die anderen mit.** `set -e` beendete die Schleife
   beim ersten Fehlschlag; die übrigen sahen aus, als wären sie ebenfalls kaputt. Jetzt
   läuft jede App für sich, der Versand überspringt die nicht gerenderten.
6. **Facebook-Token sterben still.** Ein Token, der jetzt funktioniert, ist kein
   haltbarer. Im Access Token Debugger den Knopf „Zugriffsschlüssel verlängern"
   drücken — immer, auch wenn dort „in zwei Monaten" steht. Alle fünf Seiten-Token
   starben am 04.09. zweimal zur vollen Stunde, weil der Schritt fehlte.
7. **Ein 502 vom API-Aufruf heißt nicht, dass der Lauf nicht startete.** Vor jedem
   Wiederholen erst die Lauf-Liste ansehen — sonst doppelte Entwürfe.
8. **`--kanal` holt einen einzelnen Kanal nach**, ohne die geglückten zu verdoppeln.
   Ohne den Filter legt ein Nachlauf weitere Facebook-Entwürfe an, und niemand weiß
   mehr, welcher der neue ist.
9. **Die Merkliste im Blob trägt zwei Dinge:** `eintraege` (was Instagram noch offen
   hat — der Vertrag mit `freigeben.mjs`) und `uebersicht` (Anzeige). Wer die Anzeige
   zur Grundlage einer Veröffentlichung macht, riskiert einen doppelten
   Instagram-Beitrag. `freigeben.mjs` muss `uebersicht` beim Zurückschreiben mitreichen.
10. **Der Ledger entscheidet, was zählt, nicht die Dateien auf der Platte.** Wer den
    Tageslauf zweimal startet, hat zwei Sätze im selben Ordner; `posten.mjs` nimmt nur,
    was zu einer Ledger-Zeile von heute passt. `lauf.mjs` ERSETZT die Zeilen des Tages.
11. **Mahjongs Reel wird abgefilmt**, nicht gezeichnet, und braucht die gebaute App
    unter `localhost:5199`. Der Schritt „Mahjong-Vorschau starten" hat
    `continue-on-error`, damit ein misslungener Bau die anderen vier nicht aufhält.
12. **Playwright-Fassung und Chromium-Bauart müssen zusammenpassen.** Die App-Repos
    holen playwright per `--no-save` (neueste), dieses Repo hat seine festgeschrieben.
    Der Workflow ruft deshalb `playwright install chromium` je Repo — bei gleicher
    Fassung ein Leerlauf, bei abweichender kommt die fehlende Bauart dazu. In der
    Cloud-Sitzung liegt ein Chromium unter `/opt/pw-browsers/chromium`
    (`CHROMIUM_PFAD`), 150 MB nachzuladen ist dort unnötig.
13. **Parallele Tagesläufe nahmen einander den Ledger weg (22.09.2026).** Sieben
    Läufe, binnen Sekunden gestartet, alle rot mit `! [rejected] (fetch first)` —
    obwohl jeder seine Beiträge schon versendet hatte. Nur der erste bekam seinen
    Ledger auf main, die anderen verloren ihre Zeilen, und die Rotation hätte deren
    Winkel bald wieder gezogen. Seit 23.09. spielt der Schritt „Ledger
    zurueckschreiben" seine Änderung auf den **neuesten** Stand von main ein
    (`ledger-einspielen.mjs`: was der Lauf entfernt hat, fliegt raus; was er
    hinzugefügt hat, kommt dazu; fremde Zeilen bleiben) und versucht es bis zu
    fünfmal. ⚠ Kein `git pull --rebase` — zwei Läufe hängen an dieselbe Stelle an,
    das ist für git jedes Mal ein Konflikt.

## Der Stand der Kanäle, gemessen (05.–07.09.2026)

- **Facebook und Instagram** für alle fünf Apps fertig (Meta-App **WELLapps**,
  `1808340180592380`). Seiten- und Instagram-IDs sind öffentlich und stehen in
  `apps.json` unter `meta`. Es gibt zwei FullRep-Seiten; bespielt wird „FullRep –
  Fitness, Supplemente und Nutrition" (`1245653821967923`).
- **TikTok** für alle fünf Konten am echten Konto gemessen (Läufe #11 und #13 in
  anigosha), je ein Entwurf im Posteingang — in der **Sandbox** der App **WELLapps
  Social** (Sandbox-Client-Key `sbawfim8jjhnn7axno`). App Review eingereicht
  07.09.2026, 18:46; Demo-Video `tools/social/tiktok-demo/fertig/tiktok-demo.mp4`.
  Alle Feldwerte der Produktionsseite: `veroeffentlichen/README.md`, Teil B.
- **Reel-Generatoren für Swaply und WELLbooked!** (`tools/social/reels-fremd/`) fertig,
  am echten Konto gemessen.
- **Freigabe-Seite** gebaut und geprüft; Vercel-Projekt noch nicht angelegt.

## Konventionen

- Dokumentation und Kommentare auf Deutsch, Fallen mit ⚠ markiert und mit Datum —
  ein Kommentar sagt, *warum* etwas so ist, nicht was der Code tut.
- **Nichts geht ungelesen raus.** Kein Weg in diesem Repo darf etwas ohne
  menschliche Freigabe öffentlich machen. Wer einen Kanal ergänzt, hält das ein.
- **Kein Schlüsselwert im Repo, im Chat oder in einem Protokoll.** Ein Schlüssel im
  Sitzungsprotokoll gilt als verbrannt. `zugaenge-pruefen.mjs` gibt nur Länge und
  die ersten vier Zeichen aus. Fehlt einer: sagen **welcher** und **wo er hin muss**.
- Der Store-Satz wird aus `apps.json` gebaut, nie getippt; Store-Links gehören in die
  Bio, nicht in die Caption (`vorflug.mjs`).
- Anigosha: nur Typografie, nie Bilder erkennbarer Anime-Figuren. Mahjong: nur
  eigener Ton. WELLbooked!: Marke mit `!`, Tonspur leer — außer im Format `clip-reel`
  (eigene KI-Stimme + KI-Musik, Zustimmung der Inhaberin vom 23.09.2026, `ton_erlaubt_formate`
  in `apps.json`; das Beiblatt meldet `- Tonquelle: eigen`). FullRep und Swaply: keine
  Diagnosen, keine Therapieversprechen.
- **AI-Plättchen NUR bei fotorealistischen KI-Menschen** (Josef, 26.09.2026: „ki
  wasserzeichen nur wenn realistische personen sichtbar sind!!! Nicht bei anigosha
  wenn nur der animejunge zu sehen ist"). Kein Plättchen bei Anime (Anigosha-Junge,
  Spot-Bild), Comic (Swaply-Begleiter), gemalten Figuren (Mahjong Opa/Junge/Tempel),
  3D-Puppen (FullRep-Übung) und echten Fotos. Mit Plättchen: WELLbooked!-Clips und
  Kategoriebilder, FullRep-Trainingsbilder, Swaplys Raucherfoto. Das Beiblatt meldet
  `ki-menschen (…)` (Plättchen Pflicht), `ki-figur (…)` (Plättchen verboten) oder
  `ki-bild (…)` (keine Menschen); `vorflug.mjs` prüft beide Richtungen.
- **„Echte Person" heißt Foto, nicht Figur.** Wünscht Josef eine echte Person, wird
  sie fotorealistisch erzeugt (`flux-pro/v1.1-ultra`, `raw: true`) — nicht aus einer
  Comic-Vorlage abgeleitet (Swaply-Raucher, 26.09.2026).
- Videos wandern nicht ins Repo (`out/` ist gitignored); eingecheckt werden Ledger,
  Ideen und Kanal-Assets. Die Motoren sind deterministisch — der Ledger ist ein Bauplan.
- KEIN echter Lauf, kein Deploy, kein Löschen ohne ausdrückliches „ja" von Josef.
