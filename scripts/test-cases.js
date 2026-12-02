#!/usr/bin/env node
/* Back to Back (Encore) – Sonderfälle der Regeln als feste Szenen. Aufruf: node scripts/test-cases.js */
const path = require('path');
const E = require(path.join(__dirname, '..', 'js', 'engine.js'));
const cards = require(path.join(__dirname, '..', 'data', 'cards.json')).cards;
let ok = 0, fail = 0;
const t = (name, cond) => { if (cond) ok++; else { fail++; console.log(' ✗ ' + name); } };
let nid = 900;
const song = (y, g, a = 'X' + (nid)) => ({ id: ++nid, k: 'song', t: 'T' + nid, a, y, dec: E.decOf(y), g });
const act = (type, dec = 1980) => ({ id: ++nid, k: 'act', type, dec: ['remix', 'mixtape', 'plus4'].includes(type) ? null : dec });
function game(np = 3, opts = {}) {
  const s = E.newGame({ cards, players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i, bot: null })), level: opts.level || 'easy', rules: opts.rules || {}, seed: 7, theme: opts.theme, mode: opts.mode });
  s.pile = [song(1985, 'pop', 'Top Artist')]; s.turn = 0; s.dir = 1; s.pendingDraw = 0; s.pendingSkip = false; s.wish = null; s.open = false; s.extra = false; s.drewThisTurn = false;
  for (const p of s.players) p.hand = [song(1962, 'rock'), song(1963, 'rock'), song(1964, 'rock')];   // nichts passt
  return s;
}
const give = (s, pid, ...cs) => { s.players[pid].hand.push(...cs); return cs; };

// Passen: Jahrzehnt / Genre / Interpret
{ const s = game(); const [a, b, c, d] = give(s, 0, song(1981, 'rock'), song(1999, 'pop'), song(1970, 'rnb', 'Top Artist'), song(1970, 'rnb'));
  t('gleiches Jahrzehnt passt', E.fits(s, a)); t('gleiches Genre passt', E.fits(s, b)); t('gleicher Interpret passt', E.fits(s, c)); t('nichts gleich: passt nicht', !E.fits(s, d)); }
// Leicht: nicht passender Song wird abgelehnt (keine Strafe)
{ const s = game(); const [x] = give(s, 0, song(1970, 'rnb')); const n = s.players[0].hand.length; const r = E.play(s, 0, x.id, 'dec');
  t('Leicht: falsche Karte abgelehnt', r.invalid && s.players[0].hand.length === n && s.turn === 0); }
// Normal: passt nicht → Karte bleibt, +2, aufgedeckt, nächster dran
{ const s = game(3, { level: 'normal' }); const [x] = give(s, 0, song(1970, 'rnb')); const n = s.players[0].hand.length; const r = E.play(s, 0, x.id, 'auto');
  t('Normal: passt nicht kostet 2 Karten', !r.ok && s.players[0].hand.length === n + 2); t('Normal: Karte danach aufgedeckt', s.seen[0][x.id]); t('Normal: danach der Nächste', s.turn === 1);
  const s2 = game(3, { level: 'normal' }); const [y] = give(s2, 0, song(1999, 'pop')); t('Normal: es zählt jeder Grund, der stimmt (Genre, obwohl Jahrzehnt vermutet)', E.play(s2, 0, y.id, 'dec').ok); }
// offene +2 / Pause: Song (auch passender) wird abgelehnt, Strafe bleibt beim selben Spieler
{ const s = game(3, { level: 'normal' }); const [a] = give(s, 0, act('plus2', 1980)); E.play(s, 0, a.id); const [b] = give(s, 1, song(1985, 'pop'));
  const n = s.players[1].hand.length; const r = E.play(s, 1, b.id, 'auto');
  t('+2 offen: Song abgelehnt', r.invalid && s.players[1].hand.length === n && s.pendingDraw === 2 && s.turn === 1);
  const s2 = game(3, { level: 'normal', rules: { pauseCounter: true } }); const [c] = give(s2, 0, act('pause', 1980)); E.play(s2, 0, c.id); const [d] = give(s2, 1, song(1985, 'pop'));
  t('Pause offen: Song abgelehnt', E.play(s2, 1, d.id, 'auto').invalid && s2.pendingSkip && s2.turn === 1); }
// Aktion, die nicht passt: abgelehnt
{ const s = game(); const [x] = give(s, 0, act('pause', 2010)); t('nicht passende Aktion abgelehnt', E.play(s, 0, x.id).invalid && s.turn === 0); }
// Pause (3 Spieler): der Nächste setzt aus
{ const s = game(); const [x] = give(s, 0, act('pause', 1980)); E.play(s, 0, x.id); t('Pause: Spieler 1 übersprungen', s.turn === 2); }
// Pause weitergeben (Hausregel)
{ const s = game(3, { rules: { pauseCounter: true } }); const [x] = give(s, 0, act('pause', 1980)); const [y] = give(s, 1, act('pause', 2010));
  E.play(s, 0, x.id); t('Pause offen bei Spieler 1', s.turn === 1 && s.pendingSkip);
  t('Spieler 1 kontert mit Pause (anderes Jahrzehnt)', E.play(s, 1, y.id).ok && s.turn === 2 && s.pendingSkip);
  E.draw(s, 2); t('Spieler 2 setzt aus → Spieler 0', s.turn === 0 && !s.pendingSkip); }
// Rewind: Richtung dreht (3 Spieler) · bei 2 Spielern wie Pause
{ const s = game(); const [x] = give(s, 0, act('rewind', 1980)); E.play(s, 0, x.id); t('Rewind: Richtung gedreht, Spieler 2 dran', s.dir === -1 && s.turn === 2);
  const s2 = game(2); const [y] = give(s2, 0, act('rewind', 1980)); E.play(s2, 0, y.id); t('Rewind zu zweit: gleicher Spieler nochmal', s2.turn === 0); }
// +2 stapeln / nicht stapeln
{ const s = game(); const [a] = give(s, 0, act('plus2', 1980)); const [b] = give(s, 1, act('plus2', 2010));
  E.play(s, 0, a.id); t('+2 offen', s.pendingDraw === 2 && s.turn === 1);
  t('+2 weitergeben (anderes Jahrzehnt erlaubt)', E.play(s, 1, b.id).ok && s.pendingDraw === 4 && s.turn === 2);
  const n = s.players[2].hand.length; E.draw(s, 2); t('Spieler 2 zieht 4', s.players[2].hand.length === n + 4 && s.pendingDraw === 0 && s.turn === 0);
  const s2 = game(3, { rules: { stack: false } }); const [c] = give(s2, 0, act('plus2', 1980)); const [d] = give(s2, 1, act('plus2', 1980));
  E.play(s2, 0, c.id); t('ohne Hausregel: +2 nicht weitergeben', E.play(s2, 1, d.id).invalid); }
// Mashup +4: passt immer, Nächster zieht 4, auf +2 stapelbar
{ const s = game(3, { rules: { mashup: true } }); const [a] = give(s, 0, act('plus4')); t('+4 passt immer', E.play(s, 0, a.id).ok && s.pendingDraw === 4);
  const s2 = game(3, { rules: { mashup: true } }); const [b] = give(s2, 0, act('plus2', 1980)); const [c] = give(s2, 1, act('plus4'));
  E.play(s2, 0, b.id); t('+4 auf +2 → 6', E.play(s2, 1, c.id).ok && s2.pendingDraw === 6); }
// Feature: gleich noch eine Karte; aufhören ohne zu ziehen
{ const s = game(); const [a, b] = give(s, 0, act('feature', 1980), song(1988, 'rock')); E.play(s, 0, a.id); t('Feature: selber Spieler nochmal', s.turn === 0 && s.extra);
  const n = s.players[0].hand.length; E.draw(s, 0); t('Feature: aufhören zieht keine Karte', s.turn === 1 && s.players[0].hand.length === n); }
// Remix: Wunsch-Jahrzehnt gilt
{ const s = game(); const [a] = give(s, 0, act('remix')); const [b, c] = give(s, 1, song(1993, 'rock'), song(1985, 'pop'));
  E.play(s, 0, a.id, null, 1990); t('Remix: 90er gewünscht', s.wish === 1990); t('Remix: 90er-Song passt', E.fits(s, b)); t('Remix: 80er-Pop passt nicht mehr', !E.fits(s, c)); }
// Mixtape: danach passt alles
{ const s = game(); const [a] = give(s, 0, act('mixtape')); E.play(s, 0, a.id); t('Mixtape: alles passt', E.fits(s, s.players[1].hand[0])); }
// Nach Aktion gilt der Song darunter
{ const s = game(); const [a] = give(s, 0, act('rewind', 1980)); E.play(s, 0, a.id); const [b] = give(s, 2, song(1999, 'pop')); t('nach Aktion gilt das Genre des Songs darunter', E.fits(s, b)); }
// Jahrzehnt auf der Aktionskarte zählt auch (wie die Farbe bei UNO) – der Song darunter weiter
{ const s = game(); s.pile.push(act('rewind', 2010)); const [a, b, c] = give(s, 0, song(2015, 'dance'), song(1992, 'rnb'), song(1983, 'rnb'));
  t('Aktion 2010er: 2010er-Song passt', E.fits(s, a)); t('Aktion 2010er: 90er-R&B passt nicht', !E.fits(s, b)); t('Aktion 2010er: 80er (Song darunter) passt weiter', E.fits(s, c));
  const [d] = give(s, 0, act('pause', 2010)); t('Aktion 2010er: 2010er-Aktion passt', E.fits(s, d)); }
// Ziehen: nur die gezogene Karte darf danach gelegt werden
{ const s = game(); const [old] = give(s, 0, song(1981, 'rock')); s.draw.push(song(1984, 'rock')); E.draw(s, 0);
  t('nach dem Ziehen: alte Karte abgelehnt', E.play(s, 0, old.id).invalid); t('nach dem Ziehen: neue Karte erlaubt', E.play(s, 0, s.players[0].hand[s.players[0].hand.length - 1].id).ok); }
// Ziehen, bis eine passt
{ const s = game(3, { rules: { drawUntil: true } }); s.draw.push(song(1984, 'rock'), song(1960, 'rnb'), song(1961, 'rnb')); const d = E.draw(s, 0);
  t('ziehen bis eine passt: 3 Karten, letzte passt', d.length === 3 && E.fits(s, d[2])); }
// Zugabe / Erwischt
{ const s = game(); s.players[1].hand = [song(1970, 'rnb')]; t('ohne Zugabe erwischt: +2', E.catchPlayer(s, 1).length === 2);
  const s2 = game(); s2.players[1].hand = [song(1970, 'rnb')]; E.callEncore(s2, 1); t('mit Zugabe: nicht zu erwischen', E.catchPlayer(s2, 1).length === 0); }
// Letzte Karte: Sieg und Punkte
{ const s = game(); s.players[0].hand = [song(1981, 'rock')]; s.players[1].hand = [song(1962, 'rock'), act('pause')]; s.players[2].hand = [song(1963, 'rock')];
  const r = E.play(s, 0, s.players[0].hand[0].id, 'dec'); t('letzte Karte gewinnt', r.won && s.winner === 0); t('Punkte: 5 + 10 + 5', s.roundPoints === 20); }
// Stapel leer: wenigste Karten gewinnt
{ const s = game(); s.draw = [song(1960, 'rnb')]; s.players[1].hand = [song(1962, 'rock')]; E.draw(s, 0); t('leerer Stapel: wenigste Karten gewinnt', s.winner === 1 && s.dry); }
// Kategorien: Nachbar-Jahrzehnt / Jahr ±2 / gleiches Jahr · Genre zählt nicht
{ const cat = cards.slice(0, 60); const mk = mode => { const s = E.newGame({ cards: cat, theme: 'x', mode, players: [{ name: 'a' }, { name: 'b' }], seed: 3 }); s.pile = [song(1985, 'pop', 'Q')]; s.wish = null; s.open = false; s.pendingDraw = 0; s.pendingSkip = false; return s; };
  let s = mk('decade'); t('Kategorie decade: 90er passt auf 80er', E.fits(s, song(1994, 'rock'))); t('Kategorie: Genre zählt nicht', !E.fits(s, song(2015, 'pop')));
  s = mk('year2'); t('Kategorie year2: 1987 passt auf 1985', E.fits(s, song(1987, 'rock'))); t('Kategorie year2: 1988 passt nicht', !E.fits(s, song(1988, 'rock')));
  s = mk('year'); t('Kategorie year: 1985 passt', E.fits(s, song(1985, 'rock'))); t('Kategorie year: 1986 passt nicht', !E.fits(s, song(1986, 'rock'))); }
// Gleiches Land · Hausregel Titelwort
{ const s = game(); s.pile[0].l = 'GB'; const a = song(1960, 'rnb'); a.l = 'GB'; const b = song(1960, 'rnb'); b.l = 'US'; give(s, 0, a, b);
  t('gleiches Land passt', E.reasons(s, a).includes('land')); t('anderes Land passt nicht', !E.fits(s, b));
  const s2 = E.newGame({ cards: cards.slice(0, 60), theme: 'kpop', mode: 'decade', land: false, players: [{ name: 'a' }, { name: 'b' }], seed: 3 }); s2.pile = [song(1985, 'pop', 'Q')]; s2.pile[0].l = 'KR'; s2.wish = null; s2.open = false; s2.pendingDraw = 0; s2.pendingSkip = false;
  const c = song(1960, 'rnb'); c.l = 'KR'; t('Stapel ohne Land-Regel: Land zählt nicht', !E.fits(s2, c));
  const s3 = game(3, { rules: { word: true } }); s3.pile[0].t = 'Crazy in Love'; const d = song(1960, 'rnb'); d.t = 'Love Me Like You Do'; const e = song(1960, 'rnb'); e.t = 'The One and Only';
  t('Titelwort „Love“ passt', E.reasons(s3, d).includes('word')); t('nur Füllwörter passen nicht', !E.fits(s3, e));
  const s4 = game(); s4.pile[0].t = 'Crazy in Love'; t('ohne Hausregel zählt das Titelwort nicht', !E.fits(s4, d)); }
console.log(`${ok} Sonderfälle richtig${fail ? ', ' + fail + ' falsch' : ''}`);
process.exit(fail ? 1 : 0);
