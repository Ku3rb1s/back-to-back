#!/usr/bin/env node
/* Encore – Regeln und Computer-Gegner prüfen: viele Partien nur mit Gegnern (abwechselnd Leicht/Normal, 2–4 Spieler).
   Aufruf: node scripts/simulate.js [Partien]  → hängende Spiele (Ziel 0), Züge, Fehlerquote der Gegner auf „Normal“ */
const path = require('path');
const E = require(path.join(__dirname, '..', 'js', 'engine.js'));
const cards = require(path.join(__dirname, '..', 'data', 'cards.json')).cards;
const N = +process.argv[2] || 200;
const byKey = {}; let stuck = 0, turnsArr = [], wrong = { easy: 0, normal: 0 }, tries = { easy: 0, normal: 0 }, dry = 0, invalid = 0, dumped = false;
for (let g = 0; g < N; g++) {
  const level = g % 2 ? 'normal' : 'easy';
  const np = 2 + g % 3;
  const players = ['easy', 'normal', 'hard', 'normal'].slice(0, np).map((b, i) => ({ name: 'B' + i, emoji: '🎧', bot: b }));
  const s = E.newGame({ cards, players, level, seed: 1000 + g });
  let t = 0; const hist = [];
  while (s.winner == null && t < 2000) {
    t++;
    const p = E.cur(s), m = E.botMove(s);
    hist.push(`${p.id} h${p.hand.length} ${m.type}${m.cardId ? ' ' + m.cardId + ':' + m.reason : ''} dr${s.draw.length} pi${s.pile.length} pd${s.pendingDraw} w${s.wish} o${s.open} x${s.extra} d${s.drewThisTurn}`);
    if (m.type === 'play') {
      const r = E.play(s, p.id, m.cardId, m.reason, m.wish);
      if (r.invalid) { invalid++; E.draw(s, p.id); }
      else if (r.card && r.card.k === 'song') { tries[level]++; if (!r.ok) wrong[level]++; }
    } else if (m.type === 'draw') E.draw(s, p.id); else E.pass(s, p.id);
    for (const q of s.players) if (q.hand.length === 1 && !q.called) E.callEncore(s, q.id);
  }
  if (s.winner == null) { stuck++; if (!dumped) { dumped = true; console.log('STUCK seed', 1000 + g, level, np); console.log(hist.slice(-30).join('\n')); console.log(s.players.map(p => p.hand.map(c => c.k === 'song' ? c.dec + c.g : c.type + c.dec).join(','))); } }
  else { turnsArr.push(t); (byKey[level+np] ||= []).push(t); if (s.dry) dry++; }
}
turnsArr.sort((a, b) => a - b);
console.log({ stuck, dry, invalid, medianTurns: turnsArr[turnsArr.length >> 1], p90: turnsArr[Math.floor(turnsArr.length*.9)], max: turnsArr.at(-1), wrongEasy: (100 * wrong.easy / tries.easy).toFixed(1), wrongNormal: (100 * wrong.normal / tries.normal).toFixed(1) });
for (const k in byKey) { const a = byKey[k].sort((x,y)=>x-y); console.log(k, a[a.length>>1], a[Math.floor(a.length*.9)]); }
