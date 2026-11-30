# Back to Back

Das Kartenspiel mit Songs (früher „Encore“, intern heißt der Ordner noch so): Leg einen Song ab, der zum obersten passt – gleiches Jahrzehnt, gleiches Genre oder gleicher Interpret.
Auf „Normal“ sind Jahr und Genre deiner eigenen Karten verdeckt: Du musst wissen, warum es passt. Falsch → Karte zurück und 2 Strafkarten.
Wer zuerst keine Karten mehr hat, bekommt die Zugabe.

Teil der Jukebox (siehe `../Spiele-Hub`). Prototyp: Solo gegen 1–3 Computer-Gegner, Stufen Leicht und Normal.

## Regeln kurz

- 7 Karten je Spieler, 60 Song-Karten + 20 Aktionskarten (Rewind, Pause, +2, Feature, Remix, Mixtape).
- Aktionskarten passen auf dasselbe Jahrzehnt oder dieselbe Aktion; danach gilt weiter der Song darunter. Remix und Mixtape passen immer.
- Keine passende Karte: eine ziehen, die darf man sofort ablegen. +2 kann man mit +2 weitergeben.
- Hausregeln (wählbar): Strafen weitergeben, ziehen bis eine passt, Pause weitergeben, Mashup +4.
- Bei einer Karte „Zugabe!“ tippen, sonst +2. Ist der Stapel leer, gewinnt, wer die wenigsten Karten hat.

## Lokal

```
node server.js                 # http://localhost:8897/
node scripts/build-cards.js    # Karten aus ../Gold-Record/data neu bauen
node scripts/simulate.js 1000  # Regeln/Gegner prüfen
node scripts/check-lang.js     # Übersetzungen prüfen
```
