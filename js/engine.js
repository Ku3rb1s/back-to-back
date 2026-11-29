/* Encore – Spielregeln, Kartenstapel und Computer-Gegner (ohne Anzeige; Konzept: Spiele-Hub/docs/encore-konzept.md)
   Alles hier ist reine Logik mit eigenem Zufall (Startwert) – dieselbe Logik soll später die App (Swift) nachbauen.

   Karte:  { id, k:'song', i (Deezer-ID), t, a, y, g, c, f (Bekanntheit) }  oder  { id, k:'act', type, dec }
   Aktionen: rewind (Richtung dreht), pause (Nächster setzt aus), plus2 (Nächster zieht 2, stapelbar),
             feature (gleich nochmal ablegen), remix (Jahrzehnt wünschen, passt immer), mixtape (passt immer, danach alles erlaubt)
   Passen:  Song auf Song = gleiches Jahrzehnt ODER gleiches Genre ODER gleicher Interpret.
            Normale Aktion (rewind/pause/plus2/feature) trägt ein Jahrzehnt: passt auf dasselbe Jahrzehnt oder dieselbe Aktion.
            Nach einer Aktion gilt weiter der Song darunter.
   Hausregeln (rules, alle wählbar): stack – +2/+4 mit eigener +2/+4 weitergeben (Standard an) · drawUntil – ziehen, bis eine Karte passt
            · pauseCounter – Pause mit eigener Pause weitergeben · mashup – zusätzlich zwei „Mashup +4“ (passt immer, Nächster zieht 4)
   Stapel leer: die Runde endet, wer am wenigsten Karten hat, gewinnt (kein Neumischen – so bleibt eine Runde kurz).
   Wissen:  Auf „Normal“ ist das Jahr der eigenen Song-Karten verdeckt, auf „Schwer“ auch das Genre. Man legt mit einem Grund ab („Jahrzehnt“, „Genre“,
            „Interpret“); stimmt der Grund nicht, kommt die Karte zurück und es gibt 2 Strafkarten. */
const Encore = (() => {
  // ---------- Zufall (mulberry32, wie in On Tour) ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  /** Zufall, der im Spielstand liegt (s.rs) – so lässt sich der Stand als JSON speichern und fortsetzen (Lobby-Raum auf dem Server).
   *  Gleiche Folge wie rng(seed). s.R ist nicht aufzählbar und fehlt darum in JSON.stringify(s); nach JSON.parse: revive(s). */
  function step(s) { let a = s.rs | 0; a = a + 0x6D2B79F5 | 0; s.rs = a; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  function revive(s) { Object.defineProperty(s, 'R', { value: () => step(s), enumerable: false, configurable: true, writable: true }); return s; }
  const shuffle = (arr, R) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const decOf = y => y < 1960 ? 1950 : Math.floor(y / 10) * 10;
  const artistKey = a => String(a || '').toLowerCase().replace(/\s*(feat\.?|ft\.?|&|,| x | and ).*$/, '').trim();
  const ACTIONS = { rewind: 4, pause: 4, plus2: 4, feature: 2, remix: 4, mixtape: 2 };
  const WILD = new Set(['remix', 'mixtape', 'plus4']);
  const DRAWS = { plus2: 2, plus4: 4 };
  const RULES = { stack: true, drawUntil: false, pauseCounter: false, mashup: false };
  const POINTS = c => c.k === 'act' ? 10 : 5;
  const HAND = 7, SONGS = 60;

  // ---------- Stapel ----------
  function buildDeck(cards, R, rules = RULES, theme = null) {
    // gut verteilt: je Jahrzehnt höchstens ein Fünftel, je Interpret höchstens 2 Karten
    const byDec = {}, perArtist = new Map(), songs = [];
    for (const c of shuffle(cards, R)) {
      const d = decOf(c.y), k = artistKey(c.a);
      // Thema (ein Genre): weniger Jahrzehnte im Angebot – darum mehr je Jahrzehnt erlaubt
      if ((byDec[d] || 0) >= (theme ? SONGS / 3 : SONGS / 5) || (perArtist.get(k) || 0) >= 2) continue;
      byDec[d] = (byDec[d] || 0) + 1; perArtist.set(k, (perArtist.get(k) || 0) + 1);
      songs.push({ ...c, k: 'song', dec: d });
      if (songs.length >= SONGS) break;
    }
    const decs = [...new Set(songs.map(s => s.dec))];
    const acts = [];
    for (const [type, n] of Object.entries({ ...ACTIONS, ...(rules.mashup ? { plus4: 2 } : {}) })) for (let i = 0; i < n; i++) acts.push({ k: 'act', type, dec: WILD.has(type) ? null : decs[Math.floor(R() * decs.length)] });
    return shuffle([...songs, ...acts], R).map((c, n) => ({ ...c, id: n + 1 }));
  }

  // ---------- Spielstand ----------
  /** players: [{ name, emoji, bot: null | 'easy'|'normal'|'hard' }] · level: 'easy' (alles sichtbar) | 'normal' (Wissensspiel) */
  /** theme: null (Mix aus cards) oder ein Genre ('pop'|'rock'|'hiphop'|'dance'|'rnb') – dann aus cards + extra nur dieses Genre;
   *  im Thema zählt „gleiches Genre“ nicht (alle Songs haben es), es passen Jahrzehnt und Interpret */
  function newGame({ cards, extra = [], players, level = 'normal', seed = Date.now(), rules = {}, theme = null }) {
    const s = revive({ rs: seed >>> 0 }), R = s.R;
    rules = { ...RULES, ...rules };
    const pool = theme ? [...cards, ...extra].filter(c => c.g === theme) : cards;
    let deck = buildDeck(pool.length >= 30 ? pool : cards, R, rules, pool.length >= 30 ? theme : null);
    if (pool.length < 30) theme = null;
    const ps = players.map((p, i) => ({ ...p, id: i, hand: deck.splice(0, HAND), points: 0, called: false }));
    // erste offene Karte: ein Song (keine Aktion am Anfang)
    let first = deck.findIndex(c => c.k === 'song');
    const pile = [deck.splice(first, 1)[0]];
    return Object.assign(s, { seed, level, rules, theme, players: ps, draw: deck, pile, turn: 0, dir: 1, pendingDraw: 0, pendingSkip: false, wish: null, open: false,
      extra: false, drewThisTurn: false, seen: {}, winner: null, log: [], stats: { right: 0, wrong: 0, played: 0 } });
  }

  const top = s => s.pile[s.pile.length - 1];
  const cur = s => s.players[s.turn];
  const next = (s, from = s.turn, steps = 1) => ((from + s.dir * steps) % s.players.length + s.players.length) % s.players.length;

  /** Was gilt gerade? → { dec, g, a, act } – Wunsch (Remix) und „alles erlaubt“ (Mixtape) haben Vorrang */
  function target(s) {
    if (s.open) return { any: true };
    if (s.wish) return { dec: s.wish };
    // nach einer Aktion gilt weiter der Song darunter (Jahrzehnt, Genre, Interpret) – oder dieselbe Aktion
    const t = top(s), song = [...s.pile].reverse().find(c => c.k === 'song');
    return { dec: song.dec, g: s.theme ? null : song.g, a: artistKey(song.a), act: t.k === 'act' ? t.type : null };
  }

  /** Grund, warum eine Karte passt (wahr): 'dec' | 'genre' | 'artist' | 'act' | 'wild' | 'any' – oder null */
  function reasons(s, c) {
    const T = target(s), out = [];
    // Strafkarten offen: nur mit +2/+4 weitergeben (Hausregel „stack“); Pause offen: nur mit Pause (Hausregel „pauseCounter“)
    if (s.pendingDraw > 0) return s.rules.stack && c.k === 'act' && DRAWS[c.type] ? ['act'] : [];
    if (s.pendingSkip) return c.k === 'act' && c.type === 'pause' ? ['act'] : [];
    if (c.k === 'act') {
      if (WILD.has(c.type)) return ['wild'];
      if (T.any) return ['any'];
      if (T.act && T.act === c.type) out.push('act');
      if (T.dec && decFits(s, c.dec, T.dec)) out.push('dec');
      return out;
    }
    if (T.any) return ['any'];
    if (T.dec && decFits(s, c.dec, T.dec)) out.push('dec');
    if (T.g && c.g === T.g) out.push('genre');
    if (T.a && artistKey(c.a) === T.a) out.push('artist');
    return out;
  }
  const fits = (s, c) => reasons(s, c).length > 0;
  /** gleiches Jahrzehnt – im Thema (ein Genre) zählt auch das Nachbar-Jahrzehnt, sonst passt zu selten etwas */
  const decFits = (s, a, b) => a != null && b != null && (s.theme ? Math.abs(a - b) <= 10 : a === b);

  // ---------- Züge ----------
  /** Karte ablegen. reason = was der Spieler behauptet ('dec'|'genre'|'artist'; bei Aktionen/leicht egal).
   *  → { ok, card, penalty, effects[] } */
  function play(s, pid, cardId, reason, wishDec) {
    const p = s.players[pid];
    const idx = p.hand.findIndex(c => c.id === cardId);
    if (s.winner != null || pid !== s.turn || idx < 0) return { ok: false, invalid: true };
    const c = p.hand[idx], real = reasons(s, c);
    // Song auf „Normal“: der genannte Grund muss stimmen; sonst (und bei Aktionen) genügt, dass sie passt
    const claimOk = c.k === 'song' && s.level !== 'easy' && !real.includes('any') ? real.includes(reason) : real.length > 0;
    s.stats.played++;
    if (!claimOk) {
      if (s.level === 'easy' && c.k === 'song' && real.length === 0) return { ok: false, invalid: true };
      const drawn = drawCards(s, pid, 2);
      (s.seen[pid] ||= {})[c.id] = true;   // die Karte wurde aufgedeckt – ab jetzt weiß man Jahr und Genre
      s.log.push({ pid, card: c, ok: false, reason });
      if (!p.bot) s.stats.wrong++;
      endTurn(s);
      return { ok: false, card: c, penalty: drawn, real };
    }
    p.hand.splice(idx, 1);
    s.pile.push(c);
    s.drewThisTurn = false;
    s.log.push({ pid, card: c, ok: true, reason });
    if (!p.bot && c.k === 'song') s.stats.right++;
    s.wish = null; s.open = false;
    const effects = [];
    if (c.k === 'act') {
      if (c.type === 'rewind') { s.dir *= -1; effects.push('rewind'); }
      if (c.type === 'pause') effects.push('pause');
      if (DRAWS[c.type]) { s.pendingDraw += DRAWS[c.type]; effects.push(c.type); }
      if (c.type === 'remix') { s.wish = wishDec || mostDec(p.hand) || top(s).dec || 1980; effects.push('remix'); }
      if (c.type === 'mixtape') { s.open = true; effects.push('mixtape'); }
      if (c.type === 'feature') effects.push('feature');
    }
    // „Zugabe!“-Pflicht bei einer Karte
    p.called = false;
    if (p.hand.length === 0) { finishRound(s, pid); return { ok: true, card: c, effects, won: true }; }
    if (c.k === 'act' && c.type === 'feature') { s.extra = true; return { ok: true, card: c, effects }; }   // derselbe Spieler nochmal
    s.extra = false;
    // Pause: den Nächsten überspringen (Hausregel „pauseCounter“: er darf sie mit eigener Pause weitergeben); Rewind bei zwei Spielern wirkt wie Pause
    if (c.k === 'act' && c.type === 'pause' && s.rules.pauseCounter) { s.pendingSkip = true; s.turn = next(s); return { ok: true, card: c, effects }; }
    s.pendingSkip = false;
    const skip = c.k === 'act' && (c.type === 'pause' || (c.type === 'rewind' && s.players.length === 2)) ? 2 : 1;
    s.turn = next(s, s.turn, skip);
    return { ok: true, card: c, effects };
  }

  /** Ziehen (keine passende Karte / +2 offen). → gezogene Karten */
  function draw(s, pid) {
    if (pid !== s.turn || s.winner != null) return [];
    if (s.pendingDraw > 0) { const d = drawCards(s, pid, s.pendingDraw); s.pendingDraw = 0; endTurn(s); return d; }
    if (s.pendingSkip) { s.pendingSkip = false; endTurn(s); return []; }   // Pause nicht weitergegeben: aussetzen
    if (s.extra) { s.extra = false; endTurn(s); return []; }   // nach „Feature“ darf man auch aufhören
    if (s.drewThisTurn) return [];
    // Hausregel „drawUntil“: so lange ziehen, bis eine Karte passt (oder der Stapel leer ist)
    const d = [];
    do { const x = drawCards(s, pid, 1); d.push(...x); if (!x.length || s.winner != null) break; } while (s.rules.drawUntil && !fits(s, d[d.length - 1]));
    s.drewThisTurn = true;
    return d;
  }
  /** Nach dem Ziehen nicht ablegen */
  function pass(s, pid) { if (pid === s.turn) { s.drewThisTurn = false; s.extra = false; endTurn(s); } }

  function endTurn(s) { s.drewThisTurn = false; s.extra = false; s.turn = next(s); }

  function drawCards(s, pid, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      if (!s.draw.length) break;
      const c = s.draw.pop(); s.players[pid].hand.push(c); out.push(c);
    }
    s.players[pid].called = false;
    // alle Platten verteilt: Runde endet, wer am wenigsten Karten hat, gewinnt (bei Gleichstand, wer zuerst dran wäre)
    if (!s.draw.length && s.winner == null) {
      const min = Math.min(...s.players.map(p => p.hand.length));
      let w = s.turn; while (s.players[w].hand.length !== min) w = next(s, w);
      finishRound(s, w); s.dry = true;
    }
    return out;
  }

  /** „Zugabe!“ – wer nur noch eine Karte hat, muss rufen. catcher erwischt victim → 2 Karten */
  function callEncore(s, pid) { const p = s.players[pid]; if (p.hand.length === 1) p.called = true; return p.called; }
  function catchPlayer(s, victim) {
    const p = s.players[victim];
    if (p.hand.length !== 1 || p.called) return [];
    p.called = true;   // nur einmal
    return drawCards(s, victim, 2);
  }

  function finishRound(s, pid) {
    s.winner = pid;
    // Punkte = Restkarten der anderen (endet die Runde am leeren Stapel, zählen die eigenen Restkarten nicht)
    const pts = s.players.reduce((n, p) => p.id === pid ? n : n + p.hand.reduce((m, c) => m + POINTS(c), 0), 0);
    s.players[pid].points += pts;
    s.roundPoints = pts;
  }

  function mostDec(hand) {
    const n = {}; for (const c of hand) if (c.k === 'song') n[c.dec] = (n[c.dec] || 0) + 1;
    return +Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }

  // ---------- Computer-Gegner ----------
  // Wie gut kennt ein Gegner einen Song? Große Hits fast sicher, Unbekanntes geraten – je nach Stufe.
  const SKILL = { easy: [.25, .4], normal: [.4, .35], hard: [.65, .3] };   // Grundwissen + Zuschlag für Bekanntheit
  function knows(s, p, c) {
    const [base, fame] = SKILL[p.bot] || SKILL.normal;
    const f = Math.max(0, Math.min(1, ((c.f || 1) - .6) / .9));   // f ≈ 0,6 … 1,5
    // fest je Karte und Gegner (sonst „wüsste“ er es bei jedem Blick anders)
    const r = rng(s.seed + c.id * 31 + p.id * 977)();
    return r < base + fame * f;
  }
  /** Was der Gegner über eine eigene Karte glaubt (Jahrzehnt/Genre – wenn er es nicht weiß, eine ungefähre Schätzung: oft das richtige Jahrzehnt, sonst eins daneben) */
  function belief(s, p, c) {
    if (c.k !== 'song' || s.level === 'easy' || s.seen[p.id]?.[c.id] || knows(s, p, c)) return { ...c, sure: true, sureG: true };
    const r = rng(s.seed + c.id * 7 + p.id * 13);
    const off = r() < .45 ? 0 : r() < .5 ? -10 : 10;
    // „Normal“: nur das Jahr ist verdeckt, das Genre sieht man · „Schwer“: beides verdeckt
    if (s.level !== 'hard') return { ...c, dec: c.dec + off, sure: false, sureG: true };
    const g = r() < .5 ? c.g : ['pop', 'rock', 'hiphop', 'dance', 'rnb'][Math.floor(r() * 5)];
    return { ...c, dec: c.dec + off, g, sure: false, sureG: false };
  }
  /** Zug des Gegners → { type:'play', cardId, reason, wish } | { type:'draw' } | { type:'pass' } */
  function botMove(s) {
    const p = cur(s), T = target(s);
    const nextP = s.players[next(s)];
    const opts = [];
    for (const c of p.hand) {
      const b = belief(s, p, c);
      // was er glaubt, dass passt
      let reason = null;
      if (s.pendingDraw > 0) { if (s.rules.stack && c.k === 'act' && DRAWS[c.type]) reason = 'act'; }
      else if (s.pendingSkip) { if (c.k === 'act' && c.type === 'pause') reason = 'act'; }
      else if (c.k === 'act') reason = WILD.has(c.type) ? 'wild' : T.any ? 'any' : (T.act === c.type ? 'act' : (T.dec && decFits(s, c.dec, T.dec) ? 'dec' : null));
      else if (T.any) reason = 'any';
      else if (T.a && artistKey(c.a) === T.a) reason = 'artist';   // Interpret sieht man immer
      else if (T.dec && decFits(s, b.dec, T.dec)) reason = 'dec';
      else if (T.g && b.g === T.g) reason = 'genre';
      if (!reason) continue;
      // nicht sicher (Jahrzehnt/Genre nur geschätzt): wie ein vorsichtiger Mensch nur manchmal riskieren
      const guess = (reason === 'dec' && !b.sure) || (reason === 'genre' && !b.sureG);
      // Gewichtung: Songs vor Aktionen, Wilde zuletzt; +2 / Pause gern gegen einen Gegner mit wenigen Karten
      let w = c.k === 'song' ? 10 : 6;
      if (c.k === 'act' && WILD.has(c.type)) w = 2;
      if (c.k === 'act' && (DRAWS[c.type] || c.type === 'pause') && nextP.hand.length <= 3) w = 14;
      if (s.pendingDraw > 0 || s.pendingSkip) w = 20;   // Strafe weitergeben statt selbst nehmen
      if (reason === 'artist') w += 3;
      if (guess) w -= 5;
      opts.push({ c, reason, guess, w: w + s.R() * 3 });
    }
    // nicht sicher (nur geschätzt): wie ein vorsichtiger Mensch – erst Sicheres, sonst nur manchmal riskieren (einmal je Zug entschieden)
    const sure = opts.filter(o => !o.guess);
    const pick = sure.length ? sure : (s.R() < (s.drewThisTurn ? .6 : .85) ? opts : []);
    if (pick.length) {
      const o = pick.sort((a, b) => b.w - a.w)[0];
      return { type: 'play', cardId: o.c.id, reason: o.reason, wish: o.c.type === 'remix' ? mostDec(p.hand.filter(x => x.id !== o.c.id)) : undefined };
    }
    if (s.drewThisTurn || s.extra) return { type: 'pass' };
    return { type: 'draw' };
  }

  return { RULES, DRAWS, decFits, newGame, revive, target, reasons, fits, play, draw, pass, callEncore, catchPlayer, botMove, top, cur, next, decOf, artistKey, POINTS, rng };
})();
if (typeof module !== 'undefined') module.exports = Encore;
