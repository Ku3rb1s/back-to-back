/* Encore – Spielregeln, Kartenstapel und Computer-Gegner (ohne Anzeige; Konzept: Spiele-Hub/docs/encore-konzept.md)
   Alles hier ist reine Logik mit eigenem Zufall (Startwert) – dieselbe Logik soll später die App (Swift) nachbauen.

   Karte:  { id, k:'song', i (Deezer-ID), t, a, y, g, c, f (Bekanntheit) }  oder  { id, k:'act', type, dec }
   Aktionen: rewind (Richtung dreht), pause (Nächster setzt aus), plus2 (Nächster zieht 2, stapelbar),
             feature (gleich nochmal ablegen), remix (Jahrzehnt wünschen, passt immer), mixtape (passt immer, danach alles erlaubt)
   Passen:  Song auf Song = gleiches Jahrzehnt ODER gleiches Genre ODER gleicher Interpret.
            Normale Aktion (rewind/pause/plus2/feature) trägt ein Jahrzehnt: passt auf dasselbe Jahrzehnt oder dieselbe Aktion.
            Nach einer Aktion gilt weiter der Song darunter – und dazu das Jahrzehnt der Aktionskarte.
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
  const RULES = { stack: true, drawUntil: false, pauseCounter: false, mashup: false, word: false };
  // Hausregel „word“: gleiches Wort im Titel („Love“, „Night“ …) – kurze Füllwörter zählen nicht
  const STOP = new Set('the and you your for with from that this are was not all but out its his her she him our feat remix edit version mix radio live remastered remaster und der die das den dem ein eine einer mit von ich du wir ihr sie ist auf für nicht noch los las les des une del por que con para une dans pas'.split(' '));
  const titleWords = t => new Set(String(t || '').toLowerCase().replace(/[([].*?[)\]]/g, ' ').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9ß]+/).filter(w => w.length >= 3 && !STOP.has(w)));
  const POINTS = c => c.k === 'act' ? 10 : 5;
  const HAND = 7, SONGS = 60;

  // ---------- Stapel ----------
  function buildDeck(cards, R, rules = RULES, theme = null) {
    // gut verteilt: je Jahrzehnt höchstens ein Fünftel, je Interpret höchstens 2 Karten
    const byDec = {}, perArtist = new Map(), songs = [];
    for (const c of shuffle(cards, R)) {
      const d = decOf(c.y), k = artistKey(c.a);
      // Thema (ein Genre): weniger Jahrzehnte im Angebot – darum mehr je Jahrzehnt erlaubt
      // Mix: je Jahrzehnt höchstens ein Fünftel · Kategorie: Jahrzehnte so, wie sie kommen
      if ((!theme && (byDec[d] || 0) >= SONGS / 5) || (perArtist.get(k) || 0) >= 2) continue;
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
  /** theme: null = Mix (cards mit Genre) · sonst eine Kategorie (cards = ihre Songs, ohne Genre), mode sagt, was beim Jahr passt:
   *  'decade' – gleiches oder Nachbar-Jahrzehnt · 'year2' – Jahr ±2 · 'year' – gleiches Jahr. Genre zählt in Kategorien nicht. */
  /** land: false = „gleiches Land“ zählt in diesem Stapel nicht (z. B. K-Pop – fast alles aus einem Land) */
  function newGame({ cards, players, level = 'normal', seed = Date.now(), rules = {}, theme = null, mode = null, land = true }) {
    const s = revive({ rs: seed >>> 0 }), R = s.R;
    rules = { ...RULES, ...rules };
    if (!theme || cards.length < 30) { theme = null; mode = null; }
    else mode = mode || 'decade';
    let deck = buildDeck(cards, R, rules, theme);
    const ps = players.map((p, i) => ({ ...p, id: i, hand: deck.splice(0, HAND), points: 0, called: false }));
    // erste offene Karte: ein Song (keine Aktion am Anfang)
    let first = deck.findIndex(c => c.k === 'song');
    const pile = [deck.splice(first, 1)[0]];
    return Object.assign(s, { seed, level, rules, theme, mode, land: land !== false, players: ps, draw: deck, pile, turn: 0, dir: 1, pendingDraw: 0, pendingSkip: false, wish: null, open: false,
      extra: false, drewThisTurn: false, seen: {}, winner: null, log: [], stats: { right: 0, wrong: 0, played: 0 } });
  }

  const top = s => s.pile[s.pile.length - 1];
  const cur = s => s.players[s.turn];
  const next = (s, from = s.turn, steps = 1) => ((from + s.dir * steps) % s.players.length + s.players.length) % s.players.length;

  /** Was gilt gerade? → { dec, g, a, act } – Wunsch (Remix) und „alles erlaubt“ (Mixtape) haben Vorrang */
  function target(s) {
    if (s.open) return { any: true };
    if (s.wish) return { dec: s.wish };
    // nach einer Aktion gilt weiter der Song darunter (Jahrzehnt, Genre, Interpret) – dazu das Jahrzehnt auf der Aktion (ad) oder dieselbe Aktion
    const t = top(s), song = [...s.pile].reverse().find(c => c.k === 'song');
    const T = { dec: song.dec, y: song.y, g: s.theme ? null : song.g, a: artistKey(song.a), l: s.land !== false ? song.l || null : null,
      w: s.rules.word ? titleWords(song.t) : null, act: t.k === 'act' ? t.type : null, ad: null };
    if (t.k === 'act' && t.dec && !decFits(s, { dec: t.dec }, T)) T.ad = t.dec;   // nur, wenn es nicht ohnehin passt
    return T;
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
      if (T.dec && decFits(s, c, T)) out.push('dec');
      return out;
    }
    if (T.any) return ['any'];
    if (T.dec && decFits(s, c, T)) out.push('dec');
    if (T.g && c.g === T.g) out.push('genre');
    if (T.a && artistKey(c.a) === T.a) out.push('artist');
    if (T.l && c.l && c.l === T.l) out.push('land');
    if (T.w && [...titleWords(c.t)].some(w => T.w.has(w))) out.push('word');
    return out;
  }
  const fits = (s, c) => reasons(s, c).length > 0;
  /** gleiches Jahrzehnt – im Thema (ein Genre) zählt auch das Nachbar-Jahrzehnt, sonst passt zu selten etwas */
  /** passt die Zeit? c und T mit dec (und y bei Songs) – je nach Kategorie: Jahrzehnt, Nachbar-Jahrzehnt, Jahr ±2 oder gleiches Jahr */
  function decFits(s, c, T) {
    if (c.dec == null || T.dec == null) return false;
    if (T.ad && c.dec === T.ad) return true;   // Jahrzehnt auf der Aktionskarte obendrauf (wie die Farbe bei UNO)
    if (s.mode === 'decade') return Math.abs(c.dec - T.dec) <= 10;
    if (s.mode === 'year2' && c.y && T.y) return Math.abs(c.y - T.y) <= 2;
    if (s.mode === 'year' && c.y && T.y) return c.y === T.y;
    return c.dec === T.dec;   // Mix, Aktionen, Remix-Wunsch
  }

  // ---------- Züge ----------
  /** Karte ablegen. reason = was der Spieler behauptet ('dec'|'genre'|'artist'; bei Aktionen/leicht egal).
   *  → { ok, card, penalty, effects[] } */
  function play(s, pid, cardId, reason, wishDec) {
    const p = s.players[pid];
    const idx = p.hand.findIndex(c => c.id === cardId);
    if (s.winner != null || pid !== s.turn || idx < 0) return { ok: false, invalid: true };
    const c = p.hand[idx], real = reasons(s, c);
    // nach dem Ziehen darf nur die eben gezogene Karte gelegt werden („passt sie, darfst du sie gleich ablegen“)
    if (s.drewThisTurn && s.lastDrawn != null && c.id !== s.lastDrawn) return { ok: false, invalid: true, onlyDrawn: true };
    // Aktionskarten sieht jeder: passt sie nicht, wird sie abgelehnt (keine Strafe – es gibt nichts zu wissen)
    if (c.k === 'act' && !real.length) return { ok: false, invalid: true };
    // offene Strafe (+2/+4/Pause): nur passende Konter-Karte – sonst abgelehnt (die Strafe darf nicht weiterwandern)
    if ((s.pendingDraw > 0 || s.pendingSkip) && !real.length) return { ok: false, invalid: true };
    // es zählt jeder Grund, der stimmt (verdeckt gelegt: passt die Karte, ist es richtig – egal, was man vermutet hat)
    const claimOk = real.length > 0;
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
    s.drewThisTurn = false; s.lastDrawn = null;
    s.log.push({ pid, card: c, ok: true, reason });
    if (!p.bot && c.k === 'song') s.stats.right++;
    s.wish = null; s.open = false;
    const effects = [];
    if (c.k === 'act') {
      if (c.type === 'rewind') { s.dir *= -1; effects.push('rewind'); }
      if (c.type === 'pause') effects.push('pause');
      if (DRAWS[c.type]) { s.pendingDraw += DRAWS[c.type]; effects.push(c.type); }
      // Remix: gewünschtes Jahrzehnt – nur echte Jahrzehnte (vom Server ungeprüft könnte sonst Unsinn kommen)
      const okDec = d => Number.isInteger(d) && d >= 1950 && d <= 2020 && d % 10 === 0;
      if (c.type === 'remix') { s.wish = okDec(wishDec) ? wishDec : (mostDec(p.hand) || [...s.pile].reverse().find(x => x.k === 'song')?.dec || 1980); effects.push('remix'); }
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
    s.drewThisTurn = true; s.lastDrawn = d.length ? d[d.length - 1].id : null;
    return d;
  }
  /** Nach dem Ziehen nicht ablegen */
  function pass(s, pid) { if (pid === s.turn) endTurn(s); }

  function endTurn(s) { s.drewThisTurn = false; s.lastDrawn = null; s.extra = false; s.turn = next(s); }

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
  // Stärke folgt der Stufe: Leicht weiß wenig und übersieht manchmal etwas, Schwer weiß viel und riskiert selten
  const SKILL = { easy: [.3, .3], normal: [.5, .3], hard: [.72, .25] };   // Grundwissen + Zuschlag für Bekanntheit
  const RISK = { easy: .7, normal: .45, hard: .2 };    // wie oft er ohne sicheres Wissen trotzdem legt
  const SLIP = { easy: .2, normal: .05, hard: 0 };     // übersieht eine passende Karte und zieht stattdessen
  function knows(s, p, c) {
    const [base, fame] = SKILL[p.bot] || SKILL.normal;
    const f = Math.max(0, Math.min(1, ((c.f || 1) - .6) / .9));   // f ≈ 0,6 … 1,5
    // fest je Karte und Gegner (sonst „wüsste“ er es bei jedem Blick anders)
    const r = rng(s.seed + c.id * 31 + p.id * 977)();
    return r < base + fame * f;
  }
  /** Was der Gegner über eine eigene Karte glaubt (Jahrzehnt/Genre – wenn er es nicht weiß, eine ungefähre Schätzung: oft das richtige Jahrzehnt, sonst eins daneben) */
  function belief(s, p, c) {   // c wird unten mit geschätztem Land überschrieben
    if (c.k !== 'song' || s.level === 'easy' || s.seen[p.id]?.[c.id] || knows(s, p, c)) return { ...c, sure: true, sureG: true, sureL: true };
    const r = rng(s.seed + c.id * 7 + p.id * 13);
    // Land: oft richtig geraten, sonst eines der häufigen Länder
    const lr = rng(s.seed + c.id * 11 + p.id * 17), l = lr() < .6 ? c.l : ['US', 'GB', 'DE', 'SE', 'CA', 'FR'][Math.floor(lr() * 6)];
    c = { ...c, l, sureL: false };
    // Kategorie mit Jahr-Regel: geschätztes Jahr (oft knapp daneben) · sonst geschätztes Jahrzehnt
    if (s.mode === 'year' || s.mode === 'year2') {
      const y = c.y + (r() < .35 ? 0 : Math.round((r() - .5) * 8));
      return { ...c, y, dec: decOf(y), sure: false, sureG: true };
    }
    const off = r() < .5 ? 0 : r() < .5 ? -10 : 10;
    // „Normal“: nur das Jahr ist verdeckt, das Genre sieht man · „Schwer“: beides verdeckt
    if (s.level !== 'hard' || s.theme) return { ...c, dec: c.dec + off, sure: false, sureG: true };
    const g = r() < .5 ? c.g : ['pop', 'rock', 'hiphop', 'dance', 'rnb'][Math.floor(r() * 5)];
    return { ...c, dec: c.dec + off, g, sure: false, sureG: false };
  }
  /** Zug des Gegners → { type:'play', cardId, reason, wish, guess (nur geschätzt) } | { type:'draw' } | { type:'pass' } */
  function botMove(s) {
    const p = cur(s), T = target(s);
    const nextP = s.players[next(s)];
    const opts = [];
    for (const c of p.hand) {
      if (s.drewThisTurn && s.lastDrawn != null && c.id !== s.lastDrawn) continue;
      const b = belief(s, p, c);
      // was er glaubt, dass passt
      let reason = null;
      if (s.pendingDraw > 0) { if (s.rules.stack && c.k === 'act' && DRAWS[c.type]) reason = 'act'; }
      else if (s.pendingSkip) { if (c.k === 'act' && c.type === 'pause') reason = 'act'; }
      else if (c.k === 'act') reason = WILD.has(c.type) ? 'wild' : T.any ? 'any' : (T.act === c.type ? 'act' : (T.dec && decFits(s, c, T) ? 'dec' : null));
      else if (T.any) reason = 'any';
      else if (T.a && artistKey(c.a) === T.a) reason = 'artist';   // Interpret sieht man immer
      else if (T.w && [...titleWords(c.t)].some(w => T.w.has(w))) reason = 'word';   // Titel sieht man auch
      else if (T.dec && decFits(s, b, T)) reason = 'dec';
      else if (T.g && b.g === T.g) reason = 'genre';
      else if (T.l && b.l === T.l) reason = 'land';
      if (!reason) continue;
      // nicht sicher (Jahrzehnt/Genre nur geschätzt): wie ein vorsichtiger Mensch nur manchmal riskieren
      const guess = (reason === 'dec' && !b.sure) || (reason === 'genre' && !b.sureG) || (reason === 'land' && !b.sureL);
      // Gewichtung: Songs vor Aktionen, Wilde zuletzt; +2 / Pause gern gegen einen Gegner mit wenigen Karten
      let w = c.k === 'song' ? 10 : 6;
      if (c.k === 'act' && WILD.has(c.type)) w = 2;
      if (c.k === 'act' && (DRAWS[c.type] || c.type === 'pause') && nextP.hand.length <= 3) w = 14;
      if (s.pendingDraw > 0 || s.pendingSkip) w = 20;   // Strafe weitergeben statt selbst nehmen
      if (reason === 'artist') w += 3;
      if (guess) w -= 5;
      opts.push({ c, reason, guess, w: w + s.R() * 3 });
    }
    // nicht sicher (nur geschätzt): wie ein Mensch – erst Sicheres, sonst je nach Stufe manchmal riskieren (einmal je Zug entschieden)
    const sure = opts.filter(o => !o.guess);
    const pick = sure.length ? sure : (s.R() < (RISK[p.bot] ?? RISK.normal) ? opts : []);
    // Leicht: übersieht ab und zu eine passende Karte (nicht bei offener Strafe und nicht nach dem Ziehen)
    if (pick.length && !s.pendingDraw && !s.pendingSkip && !s.drewThisTurn && !s.extra && s.R() < (SLIP[p.bot] ?? 0)) return { type: 'draw' };
    if (pick.length) {
      const o = pick.sort((a, b) => b.w - a.w)[0];
      return { type: 'play', cardId: o.c.id, reason: o.reason, wish: o.c.type === 'remix' ? mostDec(p.hand.filter(x => x.id !== o.c.id)) : undefined, guess: o.guess };
    }
    if (s.drewThisTurn || s.extra) return { type: 'pass' };
    return { type: 'draw' };
  }

  return { RULES, DRAWS, decFits, titleWords, newGame, revive, target, reasons, fits, play, draw, pass, callEncore, catchPlayer, botMove, top, cur, next, decOf, artistKey, POINTS, rng };
})();
if (typeof module !== 'undefined') module.exports = Encore;
