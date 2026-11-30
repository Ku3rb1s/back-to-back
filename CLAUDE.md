# Back to Back (Ordner und Code-Namen: Encore)

@../Spiele-Hub/JUKEBOX.md

## Dieses Spiel

Angezeigter Name „Back to Back“, Adresse jukeboxquiz.de/back-to-back/, Repo Ku3rb1s/back-to-back. Intern bleibt „Encore“: Ordner, `Encore`-Objekt in `js/engine.js`, Speicher-Kürzel `enc.`, Server-Pfade `/enc/` im Worker.

Ablege-Kartenspiel mit Song-Karten gegen 1–3 Computer-Gegner (Prototyp, Schritt 1 aus `Spiele-Hub/docs/encore-konzept.md`).
Lokal: `node server.js` → http://localhost:8897/ · Speicher-Kürzel `enc.` · noch nicht in `apps.json` und ohne GitHub-Repo.

- `js/engine.js` – Regeln, Stapel, Computer-Gegner. Reine Logik mit eigenem Zufall (Startwert), läuft auch in Node.
  Die App (Swift) soll sie später 1:1 nachbauen – Regeln nur hier ändern und danach die Simulation laufen lassen.
- `js/game.js` – Anzeige, Animationen, Töne (nur mit `Prefs.sfx`/`Prefs.vib`), Deezer-Ausschnitte.
- `js/online.js` – „Mit Freunden“: Lobby und Tisch über einen Raum im Worker `jukebox-sync` (`Spiele-Hub/worker/encore-room.js`,
  ein Durable Object je Raum). Der Raum rechnet mit derselben `js/engine.js` (beim `npx wrangler deploy` eingebunden) – Regeln geändert?
  Dann den Worker neu hochladen. Der Spielstand muss JSON-fähig bleiben (Zufall liegt in `s.rs`, nach `JSON.parse` → `Encore.revive(s)`).
  Lokal testen: im Ordner `Spiele-Hub/worker` `npx wrangler dev --port 8787 --var ENC_DEV:1 --var ENC_CARDS:http://localhost:8897/data/cards.json`,
  im Browser `localStorage['enc.api'] = '"http://127.0.0.1:8787"'`; zweiter Spieler über die andere Adresse (127.0.0.1 statt localhost, eigener Speicher).
- `data/cards.json` – erzeugt von `node scripts/build-cards.js` aus den Gold-Record-Daten (nicht von Hand ändern).
- Simulation: `node scripts/simulate.js [Partien]` – Ziel: 0 hängende Spiele, Fehlerquote der Gegner auf „Normal“ etwa 10–20 %.
