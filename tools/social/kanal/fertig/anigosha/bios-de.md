# Anigosha — Profiltexte (DE)

Erzeugt von `tools/social/kanal/assets.mjs`. Zeichenzahlen maschinell geprueft;
ein zu langer Text laesst den Lauf abbrechen, statt auf der Plattform
abgeschnitten zu werden. Nur die Texte neu: `--nur-texte`.

## TikTok

Bio (69 von 80 Zeichen, Impressum-Zeile passt nicht — Profil-Link nehmen)

    Anime-Quiz für echte Fans 🏆 3 Fragen täglich — wie viele schaffst du?

Profilbild: `anigosha-avatar-1080.png`
Titelbild: **gibt es bei TikTok nicht.** Stattdessen
`anigosha-tiktok-cover-de.png` als Cover fuer den angepinnten Trailer.

## Instagram

Bio (135 von 150 Zeichen, Impressum-Zeile passt nicht — Profil-Link nehmen)

    Das Anime-Quiz für echte Fans 🏆
    804 Fragen · 12 Serien · Duelle gegen echte Gegner
    Gratis im App Store und bei Google Play
    👇 Hier laden

Profilbild: `anigosha-avatar-1080.png`
Titelbild: **gibt es bei Instagram nicht.** Stattdessen die drei Kacheln
`anigosha-ig-grid-1..3-de.png`.

⚠ **Reihenfolge beim Hochladen: 3, dann 2, dann 1.** Instagram sortiert das
Raster neuestes-zuerst von links.

## Facebook

Kurz-Bio (84 von 101 Zeichen, Impressum-Zeile passt nicht — Profil-Link nehmen)

    Das Anime-Quiz für echte Fans — 804 Fragen, 12 Serien und Duelle gegen echte Gegner.

Profilbild: `anigosha-avatar-1080.png`
Titelbild: `anigosha-fb-titelbild-de.png` (1640×856)

⚠ Facebook beschneidet am Rechner anders als am Handy. Alles Wesentliche liegt
in einer mittigen Zone von 1440×560; mit `--raster` nachpruefbar.

## Impressum und Datenschutz (Pflicht, seit 09.12.2026)

Jedes Profil braucht ein Impressum, das mit hoechstens zwei Klicks erreichbar
und als „Impressum" erkennbar ist, und einen Link auf die Datenschutzhinweise
fuer Social-Profile. Passt die Impressum-Zeile nicht in die Bio (siehe
Zeichenzahl oben), uebernimmt das ein eigener Link:

| Kanal | Wo | Eintrag |
|---|---|---|
| Instagram | Profil bearbeiten → Links → Externen Link hinzufuegen | Titel `Impressum`, URL `https://almaz6380.github.io/impressum.html` |
| Instagram | dasselbe, zweiter Link | Titel `Datenschutz`, URL `https://almaz6380.github.io/social-datenschutz.html` |
| TikTok | nur ein Website-Feld | bleibt `anigosha.almaz6380.workers.dev/get`; diese Seite muss Impressum und Datenschutz verlinken |
| Facebook | Seite bearbeiten → Details/Info → Websites | `https://almaz6380.github.io/impressum.html` und `https://almaz6380.github.io/social-datenschutz.html` als eigene Website-Eintraege |
| Facebook | falls die Seite ein Feld „Impressum" anbietet | `https://almaz6380.github.io/impressum.html` |

Bei einem NEUEN Kanal gehoeren beide Links dazu, bevor der erste Beitrag erscheint.

## Was bewusst NICHT drinsteht

- **Keine Download-Badges.** 
- **Kein Preis**, solange „kostenlos" nicht gegen beide Stores geprueft ist.
- **Keine Funktionsliste** im Facebook-Infotext: Ich kenne die App nicht aus
  eigener Anschauung. Was hier steht, beschreibt die Idee — die Funktionen
  gehoeren von jemandem ergaenzt, der sie kennt.
