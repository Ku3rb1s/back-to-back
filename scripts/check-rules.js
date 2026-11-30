#!/usr/bin/env node
/* Back to Back (Encore) – Regel-Prüfung: viele Partien mit zufälligen, auch unsinnigen Zügen; nach JEDEM Zug werden die Regeln geprüft.
   Aufruf: node scripts/check-rules.js [Partien]   → listet Verstöße (Ziel: keine) */
const path = require('path'), fs = require('fs');
const E = require(path.join(__dirname, '..', 'js', 'engine.js'));
const cards = require(path.join(__dirname, '..', 'data', 'cards.json')).cards;
const catDir = path.join(__dirname, '..', 'data', 'cats');
const cats = fs.existsSync(catDir) ? fs.readdirSync(catDir).map(f => require(path.join(catDir, f))) : [];
const N = +process.argv[2] || 2000;
const errs = {}; const bad = (k, info) => { (errs[k] ||= []).length < 3 && errs[k].push(info); };
let R = 12345; const rnd = () => { R = (R * 1103515245 + 12345) & 0x7fffffff; return R / 0x7fffffff; };
const pick = a => a[Math.floor(rnd() * a.length)];
let games = 0, moves = 0;
for (let g = 0; g < N; g++) {
  const rules = { stack: rnd() < .7, drawUntil: rnd() < .3, pauseCounter: rnd() < .4, mashup: rnd() < .4 };
  const level = pick(['easy', 'normal', 'hard']), np = 2 + Math.floor(rnd() * 4);
  const cat = rnd() < .4 && cats.length ? pick(cats) : null;
  const s = E.newGame({ cards: cat ? cat.cards : cards, theme: cat?.id, mode: cat?.mode, level, rules, seed: 1000 + g,
    players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i, bot: i ? pick(['easy', 'normal', 'hard']) : null })) });
  const total = s.draw.length + s.pile.length + s.players.reduce((n, p) => n + p.hand.length, 0);
  const tag = () => `Partie ${g} (${level}, ${np} Spieler, ${cat ? cat.id : 'Mix'}, ${JSON.stringify(rules)})`;
  games++;
  for (let t = 0; t < 1500 && s.winner == null; t++) {
    moves++;
    const pid = s.turn, p = s.players[pid], before = { hand: p.hand.length, pend: s.pendingDraw, skip: s.pendingSkip, top: E.top(s), drew: s.drewThisTurn, dir: s.dir, lastDrawn: s.lastDrawn };
    const r0 = rnd();
    let act = '';
    if (r0 < .55) { const m = E.botMove(s); act = m.type; if (m.type === 'play') E.play(s, pid, m.cardId, m.reason, m.wish); else if (m.type === 'draw') E.draw(s, pid); else E.pass(s, pid); }
    else if (r0 < .8) {   // zufällige Karte mit zufälligem Grund – auch Unsinn
      const c = pick(p.hand); act = 'zufall';
      const r = E.play(s, pid, c.id, pick(['dec', 'genre', 'artist', 'act', 'any', 'wild', 'quatsch']), pick([1950, 1980, 2020, 1234, undefined]));
      if (r.invalid) {   // abgelehnt: darf nichts verändert haben
        if (s.turn !== pid || p.hand.length !== before.hand) bad('abgelehnter Zug hat etwas verändert', tag());
        if (before.pend && !(c.k === 'act' && E.DRAWS[c.type] && s.rules.stack)) {} // ok
        E.draw(s, pid); if (s.turn === pid && s.winner == null) E.pass(s, pid);
      } else {
        if (r.ok && before.pend > 0 && !(c.k === 'act' && E.DRAWS[c.type])) bad('bei offener Strafe etwas anderes als +2/+4 gelegt', tag());
        if (r.ok && before.skip && !(c.k === 'act' && c.type === 'pause')) bad('bei offener Pause etwas anderes als Pause gelegt', tag());
        if (r.ok && before.drew && before.lastDrawn != null && c.id !== before.lastDrawn) bad('nach dem Ziehen eine alte Karte gelegt', tag());
        if (!r.ok && c.k === 'act') bad('Aktionskarte bestraft statt abgelehnt', tag());
        if (r.ok && s.wish != null && (s.wish % 10 || s.wish < 1950 || s.wish > 2020)) bad('ungültiger Remix-Wunsch', tag() + ' wish=' + s.wish);
      }
    } else if (r0 < .9) { act = 'draw'; const d = E.draw(s, pid); if (before.pend && s.winner == null && d.length !== Math.min(before.pend, d.length)) bad('Strafe falsch gezogen', tag()); }
    else { act = 'catch'; const v = pick(s.players); E.catchPlayer(s, v.id); E.callEncore(s, pid); }
    // ---- Prüfungen nach jedem Zug ----
    const now = s.draw.length + s.pile.length + s.players.reduce((n, q) => n + q.hand.length, 0);
    if (now !== total) bad('Kartenzahl stimmt nicht', `${tag()} ${total}→${now} nach ${act}`);
    const ids = [...s.draw, ...s.pile, ...s.players.flatMap(q => q.hand)].map(c => c.id);
    if (new Set(ids).size !== ids.length) bad('Karte doppelt', tag());
    if (!(s.turn >= 0 && s.turn < np)) bad('ungültiger Spieler am Zug', tag());
    if (s.pendingDraw > 0 && !E.DRAWS[E.top(s).type]) bad('Strafe offen, aber oben keine +2/+4', tag());
    if (s.pendingSkip && E.top(s).type !== 'pause') bad('Pause offen, aber oben keine Pause', tag());
    if (s.pendingDraw && !s.rules.stack && before.pend && s.pendingDraw > before.pend) bad('Strafe gestapelt ohne Hausregel', tag());
    if (s.players.some(q => q.hand.length === 0) && s.winner == null) bad('Spieler ohne Karten, aber keine Runde zu Ende', tag());
  }
  if (s.winner == null) bad('Partie hängt (1500 Züge)', tag());
  else {
    const w = s.players[s.winner];
    if (!s.dry && w.hand.length) bad('Sieger hat noch Karten', tag());
    const pts = s.players.reduce((n, q) => q.id === s.winner ? n : n + q.hand.reduce((m, c) => m + E.POINTS(c), 0), 0);
    if (pts !== s.roundPoints) bad('Punkte falsch', tag());
    if (s.dry && s.players.some(q => q.hand.length < w.hand.length)) bad('leerer Stapel: Sieger hat nicht die wenigsten Karten', tag());
    // Zustand muss sich speichern und wiederherstellen lassen (Server/Ruhezustand)
    const back = E.revive(JSON.parse(JSON.stringify(s)));
    if (typeof back.R !== 'function') bad('Wiederherstellen kaputt', tag());
  }
}
const keys = Object.keys(errs);
console.log(`${games} Partien, ${moves} Züge geprüft · ${keys.length ? keys.length + ' Arten von Verstößen' : 'keine Verstöße'}`);
for (const k of keys) console.log(' ✗ ' + k + '\n     ' + errs[k].join('\n     '));
