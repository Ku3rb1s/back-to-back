/* Back to Back (intern: Encore) – Anzeige und Ablauf im Browser (Regeln und Computer-Gegner: js/engine.js) */
const APP_VERSION = '0.11.1';
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Gespeichert wird mit „enc.“ vorne – alle Spiele teilen sich den Browser-Speicher von jukeboxquiz.de
const LS = {
  get(k, d) { try { const v = localStorage.getItem('enc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('enc.' + k, JSON.stringify(v)); } catch {} },
};
(() => {   // Farbthema der Jukebox
  let th = 'graphit'; try { th = JSON.parse(localStorage.getItem('mq.theme')) || 'graphit'; } catch {}
  document.documentElement.dataset.theme = th;
  const m = $('meta[name=theme-color]'); if (m) m.content = { graphit: '#0c0c0f', lila: '#0d0a1a', ozean: '#05111a', abend: '#130a0b', wald: '#08110c', oled: '#000000' }[th] || '#0c0c0f';
})();

const opt = { theme: LS.get('theme', ''), level: LS.get('level', 'normal'), opps: LS.get('opps', 2), music: LS.get('music', true), rules: LS.get('rules', {}) };
let ME = 0;   // im Raum („Mit Freunden“) die eigene Platznummer
const online = () => typeof Net !== 'undefined' && Net.on;   // Mit Freunden: Stand kommt vom Raum (js/online.js), Züge gehen dorthin
const BOTS = [['DJ Vinyl', '🎧'], ['Kassettenkind', '📼'], ['Bassline', '🎸']];
const GENRE = { pop: 'Pop', rock: 'Rock', hiphop: 'Hip-Hop', dance: 'Dance', rnb: 'R&B' };
const SHORT = { plus4: 'Mashup' };   // kürzerer Name auf der Karte
const ACT = { rewind: ['⏪', 'Rewind'], pause: ['⏸', 'Pause'], plus2: ['+2', 'Zieh 2'], plus4: ['+4', 'Mashup +4'], feature: ['🎤', 'Feature'], remix: ['🎛', 'Remix'], mixtape: ['📼', 'Mixtape'] };
const DECS = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
/** im Thema zählt auch das Nachbar-Jahrzehnt: „80er–2000er“ */
/** Was zeitlich passt, als Text: „80er“, „80er–2000er“, „1984–1988“ oder „2025“ */
const timeRange = T => G?.mode === 'year' && T.y ? String(T.y) : G?.mode === 'year2' && T.y ? `${T.y - 2}–${T.y + 2}` : decRange(T.dec);
/** Land des Interpreten: Flagge (aus dem Ländercode) und Name in der eingestellten Sprache */
const flag = cc => /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '';
const landName = cc => { try { return new Intl.DisplayNames([typeof LANG !== 'undefined' ? LANG : 'de'], { type: 'region' }).of(cc); } catch { return cc; } };
const landOn = () => G && G.land !== false;
const gName = c => c?.g ? tx(GENRE[c.g] || c.g) : '';
const decRange = d => G?.mode === 'decade' ? `${decName(Math.max(1950, d - 10))}–${decName(Math.min(2020, d + 10))}` : decName(d);
const decName = d => tx('{n}er', { n: d < 2000 ? String(d).slice(2) : d });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const coverUrl = c => !c ? '' : String(c).startsWith('mb:') ? `https://coverartarchive.org/release-group/${String(c).slice(3)}/front-250`
  : `https://e-cdns-images.dzcdn.net/images/cover/${c}/250x250-000000-80-0-0.jpg`;

let match_cat = null;   // Kategorie dieses Spiels (oder null = Mix)
let CARDS = null, G = null, busy = false, sel = null, preCalled = false, catchTimer = 0, match = null, gen = 0;

// ---------- Töne (WebAudio) und Vibration – nur, wenn in der Jukebox an ----------
const Sfx = (() => {
  let ctx = null;
  const ac = () => { if (!Prefs.sfx) return null; ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  function tone(f, t0, dur, vol = .12, type = 'sine', f2) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
  }
  function noise(t0, dur, vol, f1, f2, q = 1.2) {
    const c = ac(); if (!c) return;
    const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + t0;
    s.buffer = b; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f).connect(g).connect(c.destination); s.start(t);
  }
  const vib = p => { if (Prefs.vib && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(p); } catch {} };
  return {
    unlock() { ac(); },
    needle() { noise(0, .05, .25, 3000, 1500, .8); tone(90, 0, .12, .18, 'sine', 50); },
    good() { tone(660, 0, .14, .09); tone(990, .07, .2, .08); vib(12); },
    bad() { noise(0, .28, .35, 2600, 260, 2); noise(.1, .18, .2, 1800, 400, 2); vib(70); },
    draw() { tone(140, 0, .1, .1, 'sine', 70); vib(6); },
    tap() { vib(5); },
    tick() { tone(1800, 0, .018, .025, 'sine'); },
    encore() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .07, .22, .08, 'triangle')); vib([15, 40, 15, 40, 40]); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .09, .35, .08, 'triangle')); vib([20, 50, 20, 50, 60]); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, i * .14, .3, .07, 'triangle')); },
  };
})();

// ---------- Musik: kurzer Deezer-Ausschnitt, wenn ein Song auf dem Teller landet ----------
const Music = (() => {
  const audio = new Audio(); audio.preload = 'auto';
  const urls = new Map(); let token = 0, stopT = 0, fadeT = 0, cur = null, onState = null;
  function silentWav() {   // zum Freischalten auf dem iPhone (muss in einem Tipp passieren)
    const b = new ArrayBuffer(46), v = new DataView(b), w = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 38, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function fadeTo(target, ms, then) {
    clearInterval(fadeT); const from = audio.volume, t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); audio.volume = from + (target - from) * k; if (k >= 1) { clearInterval(fadeT); then?.(); } }, 30);
  }
  async function url(id) {
    if (!urls.has(id)) urls.set(id, DZ.track(id).then(d => d.preview || null).catch(() => null));
    return urls.get(id);
  }
  return {
    unlock() { try { audio.src = silentWav(); audio.play().catch(() => {}); } catch {} },
    async play(c) {
      if (!opt.music || !c || c.k !== 'song') return;
      const my = ++token, u = await url(c.i);
      if (!u || my !== token || !opt.music) return;
      clearTimeout(stopT); audio.src = u; audio.currentTime = 0; audio.volume = 0; cur = c;
      try { await audio.play(); } catch { return; }
      if (my !== token) return;
      fadeTo(.8, 400); onState?.(true);
      stopT = setTimeout(() => { if (my === token) fadeTo(0, 900, () => { audio.pause(); onState?.(false); }); }, 8000);
    },
    stop() { token++; clearTimeout(stopT); fadeTo(0, 250, () => { audio.pause(); onState?.(false); }); },
    /** Plattenteller antippen: laufenden Ausschnitt anhalten – oder den obersten Song (wieder) abspielen */
    toggle(c) {
      if (!audio.paused && audio.volume > .05) { this.stop(); return false; }
      if (!opt.music) { opt.music = true; LS.set('music', true); updMusicBtn(); }
      this.play(c || cur); return true;
    },
    get playing() { return !audio.paused; },
    set onState(f) { onState = f; },
  };
})();

// ---------- Karten ----------
// verdeckt: „Normal“ nur das Jahr, „Schwer“ Jahr und Genre (bis die Karte einmal aufgedeckt wurde)
const isHidden = c => G && G.level !== 'easy' && c.k === 'song' && !G.seen[ME]?.[c.id];
const genreHidden = c => isHidden(c) && G.level === 'hard';
// Symbole der Aktionskarten (Linien wie die übrigen Symbole der Jukebox)
const ICON = {
  rewind: '<path d="M11.5 6 4.5 12l7 6zM20 6l-7 6 7 6z" fill="#fff"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.2"/>',
  feature: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  remix: '<path d="M6 4v16M12 4v16M18 4v16"/><rect x="3.8" y="13" width="4.4" height="3.2" rx="1" fill="#fff"/><rect x="9.8" y="6.5" width="4.4" height="3.2" rx="1" fill="#fff"/><rect x="15.8" y="10.5" width="4.4" height="3.2" rx="1" fill="#fff"/>',
  mixtape: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.2"/><circle cx="8.5" cy="11" r="2"/><circle cx="15.5" cy="11" r="2"/><path d="M10.5 11h3M6.5 18.5l1.4-3h8.2l1.4 3"/>',
};
function cardHTML(c, { hidden = false, back = false, cls = '' } = {}) {
  if (back) return `<div class="card back ${cls}"><div class="bk"><i></i><span class="wm">B2B</span></div></div>`;
  if (c.k === 'act') {
    const name = ACT[c.type][1], wild = !c.dec;
    const plus = Encore.DRAWS[c.type];
    const sym = plus ? `<span class="plus">+${plus}</span>` : `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[c.type]}</svg>`;
    return `<div class="card act ${wild ? 'wild' : ''} ${cls}" data-id="${c.id}" style="${wild ? '' : `--dc:var(--d${c.dec})`}" aria-label="${esc(tx(name))}">
      <div class="ix">${plus ? '+' + plus : `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[c.type]}</svg>`}</div>
      <div class="sym"><span class="rec"><span class="lab">${sym}</span></span></div>
      ${wild ? `<div class="jk">${esc(tx('Joker'))}</div>` : ''}<div class="an">${esc(tx(SHORT[c.type] || name))}</div>
      <div class="band"><b>${wild ? esc(tx('passt immer')) : esc(decName(c.dec))}</b></div></div>`;
  }
  const hideG = hidden && (!G || G.level === 'hard');
  const label = [`${c.t} – ${c.a}`, hidden ? '' : c.y, hideG ? '' : gName(c)].filter(Boolean).join(', ');
  return `<div class="card song ${cls}" data-id="${c.id}" style="${hidden ? '' : `--dc:var(--d${c.dec})`}" aria-label="${esc(label)}">
    <div class="cv"><img src="${coverUrl(c.c)}" alt="" draggable="false" onerror="this.remove()"></div>
    <div class="ti">${esc(c.t)}</div><div class="ar">${esc(c.a)}</div>
    ${hidden ? `<div class="band hid"><b>? ? ? ?</b>${c.g ? `<span class="${hideG ? '' : 'g'}">${hideG ? '?' : esc(gName(c))}</span>` : ''}</div>` : `<div class="band"><b>${c.y}</b>${c.l && landOn() ? `<i class="fl" title="${esc(landName(c.l))}">${flag(c.l)}</i>` : ''}${c.g ? `<span>${esc(gName(c))}</span>` : ''}</div>`}</div>`;
}
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Auf eine Animation warten – nie länger als ihre Dauer (verschwindet das Element vorher, meldet der Browser das Ende nicht) */
const done = (anim, ms) => Promise.race([anim.finished.catch(() => {}), sleep(ms + 120)]);
/** Karte fliegen lassen: im Bogen, mit leichtem Anheben und weichem Abbremsen (nur transform/opacity – läuft flüssig) */
function fly(html, from, to, { dur = 520, r0 = 0, r1 = 0, fade = false, lift = 1.06 } = {}) {
  const f = el(html); f.classList.add('flyer'); document.body.appendChild(f);
  const w = f.offsetWidth, h = f.offsetHeight, a = center(from), b = center(to);
  const s0 = from.width / w, s1 = to.width / w;
  const tf = (p, sc, r) => `translate3d(${p.x - w / 2}px,${p.y - h / 2}px,0) rotate(${r}deg) scale(${sc})`;
  const dist = Math.hypot(b.x - a.x, b.y - a.y), mid = { x: a.x + (b.x - a.x) * .5, y: a.y + (b.y - a.y) * .5 - Math.min(60, dist * .18) };
  const anim = f.animate([
    { transform: tf(a, s0, r0), opacity: fade ? .3 : 1, offset: 0 },
    { transform: tf(mid, Math.max(s0, s1) * lift, (r0 + r1) / 2), opacity: 1, offset: .55 },
    { transform: tf(b, s1, r1), opacity: 1, offset: 1 },
  ], { duration: dur, easing: 'cubic-bezier(.25,.8,.25,1)' });
  return done(anim, dur).then(() => f.remove());
}
/** Karte umdrehen: dreht um die Hochachse, tauscht in der Mitte den Inhalt (eigene „rotate“-Eigenschaft, die Lage der Karte bleibt) */
async function flipTo(node, html, dur = 360) {
  if (node.isConnected) await done(node.animate([{ rotate: 'y 0deg' }, { rotate: 'y 90deg' }], { duration: dur / 2, easing: 'cubic-bezier(.5,0,.9,.6)' }), dur / 2);
  const n = el(html); n.style.cssText = node.style.cssText; n.className += ' ' + [...node.classList].filter(x => ['sel', 'fits-hint', 'foc'].includes(x)).join(' ');
  for (const k of ['h']) if (node.dataset[k] != null) n.dataset[k] = node.dataset[k];
  if (!node.isConnected) return n;
  node.replaceWith(n);
  await done(n.animate([{ rotate: 'y -90deg' }, { rotate: 'y 0deg' }], { duration: dur / 2, easing: 'cubic-bezier(.1,.4,.3,1.25)' }), dur / 2);
  return n;
}
/** Landen auf dem Teller: kurz einsinken */
function settle(node) { node?.animate([{ scale: '1.08' }, { scale: '.97' }, { scale: '1' }], { duration: 380, easing: 'ease-out' }); }

// ---------- Anzeige ----------
function renderOpps() {
  const dir = `<div class="dir ${G.dir < 0 ? 'rev' : ''}" title="${esc(tx('Spielrichtung'))}" aria-label="${esc(tx('Spielrichtung'))}"><svg viewBox="0 0 24 24"><path d="M4 12h15M14 7l5 5-5 5"/></svg></div>`;
  $('#opps').innerHTML = dir + G.players.filter(p => p.id !== ME).map(p => `
    <div class="opp ${G.turn === p.id && G.winner == null ? 'on' : ''} ${p.away ? 'away' : ''}" data-pid="${p.id}" aria-label="${esc(tx('{name}: {n} Karten', { name: p.name, n: p.hand.length }))}"${p.away ? ` title="${esc(tx('Ohne Verbindung – der Computer spielt für {name}', { name: p.name }))}"` : ''}>
      <div class="av">${p.emoji}<span class="cnt">${p.hand.length}</span>${p.hand.length === 1 && p.called ? `<span class="star" title="${esc(tx('Zugabe!'))}">★</span>` : ''}</div>
      <div class="nm">${esc(p.name)}</div>
      ${p.forgot && p.hand.length === 1 && !p.called ? `<button class="catch" data-catch="${p.id}">${esc(tx('Erwischt!'))}</button>` : ''}
    </div>`).join('');
}
/** kurze Sprechblase am Gegner (Pause, +2, Zugabe …) */
function chipSay(pid, text, cls = '') {
  if (pid === ME) return;
  const o = $(`.opp[data-pid="${pid}"]`); if (!o) return;
  // eigene Ebene über dem Tisch – die Gegner-Leiste wird oft neu gezeichnet
  const r = o.getBoundingClientRect(), b = el(`<div class="say ${cls}">${esc(text)}</div>`);
  b.style.left = r.left + r.width / 2 + 'px'; b.style.top = r.bottom + 4 + 'px';
  document.body.appendChild(b); setTimeout(() => b.remove(), 1700);
}
/** Effekte einer Aktionskarte am betroffenen Gegner zeigen */
function showEffects(effects, pid) {
  for (const e of effects || []) {
    if (e === 'pause' && !G.rules.pauseCounter) chipSay(Encore.next(G, pid), tx('setzt aus'), 'warn');
    if (e === 'pause' && G.rules.pauseCounter) chipSay(G.turn, tx('Pause?'), 'warn');
    if (Encore.DRAWS[e]) chipSay(G.turn, '+' + G.pendingDraw, 'warn');
  }
  if ((effects || []).includes('rewind')) { const d = $('#opps .dir'); d?.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
}
function renderTop(anim = false) {
  const t = Encore.top(G), r = ((t.id * 37) % 15) - 7;
  $('#slot').innerHTML = cardHTML(t);
  const c = $('#slot .card'); c.style.setProperty('--r', r + 'deg');
  addPlayOverlay(c, t);
  if (anim) c.animate([{ opacity: 0, scale: '.85', rotate: '-18deg' }, { opacity: 1, scale: '1', rotate: '0deg' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
  return c;
}
const topRot = c => ((c.id * 37) % 15) - 7;
/** Songkarte auf dem Teller: Cover zeigt ▶ bzw. Equalizer – antippen hält den Song an oder spielt ihn */
function addPlayOverlay(card, c) {
  if (!card || c.k !== 'song') return;
  card.querySelector('.cv')?.insertAdjacentHTML('beforeend', `<span class="cvp" aria-hidden="true"><svg class="ic i-play"><use href="#i-play"/></svg><span class="eq"><i></i><i></i><i></i><i></i></span></span>`);
  card.setAttribute('role', 'button'); card.setAttribute('aria-label', tx('{t} – abspielen oder anhalten', { t: c.t }));
}
function renderTarget() {
  const T = Encore.target(G), d = $('#target');
  d.classList.toggle('alert-t', G.pendingDraw > 0 || G.pendingSkip);
  if (G.pendingDraw > 0) { d.innerHTML = esc(G.rules.stack ? tx('+{n} offen – weitergeben oder ziehen', { n: G.pendingDraw }) : tx('+{n} offen – ziehen', { n: G.pendingDraw })); return; }
  if (G.pendingSkip) { d.innerHTML = esc(tx('Pause offen – mit Pause weitergeben oder aussetzen')); return; }
  if (T.any) { d.innerHTML = esc(tx('Mixtape: jetzt passt alles')); return; }
  if (G.wish) { d.innerHTML = `${esc(tx('Remix-Wunsch:'))} <i class="dot" style="--dc:var(--d${G.wish})"></i><b>${esc(decName(G.wish))}</b>`; return; }
  const top = Encore.top(G);
  const parts = [`<i class="dot" style="--dc:var(--d${T.dec})"></i><b>${esc(timeRange(T))}</b>`, ...(T.g ? [`<b>${esc(tx(GENRE[T.g] || T.g))}</b>`] : []),
    `<b>${esc([...G.pile].reverse().find(c => c.k === 'song').a)}</b>`, ...(T.l ? [`<b title="${esc(landName(T.l))}">${flag(T.l)}</b>`] : [])];
  if (top.k === 'act' && top.dec) parts.push(`<b>${esc(tx(ACT[top.type][1]))}</b>`);
  d.innerHTML = `<span class="lbl">${esc(tx('Passt:'))}</span> ${parts.join('<span class="sep">·</span>')}`;
}
// ---------- Hand: Fächer, Durchwischen (Finger/Maus), gewählte Karte groß ----------
let focus = null, drag = null, baseXs = [];
function layoutHand() {
  const hand = $('#hand'), cards = [...hand.children], n = cards.length; if (!n) { $('#selInfo').classList.add('hidden'); $('#status').classList.remove('hidden'); return; }
  const W = hand.clientWidth, cw = cards[0].offsetWidth, ch = cw * 1.5;
  // Platz für die äußeren Karten einrechnen: Drehung um einen Punkt unter der Karte schiebt sie nach außen
  const step = Math.min(3.5, 24 / n), mid = (n - 1) / 2, tilt = Math.sin(step * mid * Math.PI / 180) * ch * 1.15;
  const room = Math.max(0, W - cw - 2 * tilt - 6), sp = n > 1 ? Math.max(6, Math.min(cw * .7, room / (n - 1))) : 0;
  const si = G.turn === ME ? cards.findIndex(c => +c.dataset.id === sel) : -1;
  const f = focus != null ? focus : si >= 0 ? si : null;
  // um die angetippte/überfahrene Karte Platz schaffen, damit man sie ganz sieht – Nachbarn rücken weich zur Seite
  const gap = f == null ? 0 : Math.max(0, cw * .66 - sp);
  baseXs = cards.map((c, i) => (i - mid) * sp);   // Ruhelage – danach wird getroffen, sonst „klebt“ die Auswahl beim Wischen
  let xs = cards.map((c, i) => (i - mid) * sp + (f == null ? 0 : Math.sign(i - f) * gap * Math.min(1, Math.abs(i - f) * .9)));
  const mx = Math.max(...xs.map(Math.abs), 1), lim = room / 2;
  if (mx > lim) xs = xs.map(x => x * lim / mx);
  const carry = drag && drag.carry ? drag : null;   // Karte hängt am Finger/an der Maus
  cards.forEach((c, i) => {
    const k = i - mid, d = f == null ? 9 : Math.abs(i - f), isSel = i === si, isF = i === f;
    let y = Math.abs(k) * Math.abs(k) * .5 * Math.min(1, 8 / n), r = k * step, sc = 1;
    if (focus != null) { y -= Math.max(0, 1 - d / 2.2) * 16; sc = 1 + Math.max(0, 1 - d / 1.6) * .07; if (isF) r *= .4; }
    if (isSel) { y = -20; r = 0; sc = 1.1; }
    if (carry && i === carry.idx) { xs[i] += carry.dx; y += carry.dy; r = Math.max(-12, Math.min(12, carry.dx * .05)); sc = 1.14; }
    c.style.transform = `translate(${xs[i]}px,${y}px) rotate(${r}deg) scale(${sc})`;
    c.style.zIndex = carry && i === carry.idx ? 300 : isSel || isF ? 200 : i + 1;
    c.classList.toggle('carry', !!(carry && i === carry.idx));
    c.classList.toggle('foc', isF);
  });
  // Titel der gewählten Karte gut lesbar über der Hand
  const info = $('#selInfo');
  if (si >= 0) {
    const c = G.players[ME].hand.find(x => x.id === sel);
    info.innerHTML = c.k === 'act' ? `<b>${esc(tx(ACT[c.type][1]))}</b><span>${esc(actHelp(c))}</span>`
      : `<b>${esc(c.t)}</b><span>${[esc(c.a), isHidden(c) ? '' : c.y, genreHidden(c) ? '' : esc(gName(c)), !isHidden(c) && c.l && landOn() ? flag(c.l) : ''].filter(Boolean).join(' · ')}</span>`;
    info.classList.remove('hidden'); $('#status').classList.add('hidden');
  } else { info.classList.add('hidden'); $('#status').classList.remove('hidden'); }
}
const actHelp = c => ({ rewind: tx('Richtung dreht sich'), pause: tx('Der Nächste setzt aus'), plus2: tx('Der Nächste zieht 2'), plus4: tx('Passt immer – der Nächste zieht 4'),
  feature: tx('Gleich noch eine Karte'), remix: tx('Du wünschst ein Jahrzehnt'), mixtape: tx('Danach passt alles') })[c.type];
/** welche Karte liegt unter dem Finger/der Maus? (nach Mitte der Karten – fühlt sich beim Wischen am ruhigsten an) */
function handIndexAt(x) {
  const h = $('#hand').getBoundingClientRect(), cx = x - h.left - h.width / 2;
  let best = 0, bd = Infinity; baseXs.forEach((v, i) => { const d = Math.abs(cx - v); if (d < bd) { bd = d; best = i; } });
  return best;
}
function setFocus(i) { if (i === focus) return; focus = i; if (i != null) Sfx.tick(); layoutHand(); }
function renderHand() {
  const me = G.players[ME], myTurn = G.turn === ME && G.winner == null && !busy, hand = $('#hand');
  const order = c => c.k === 'act' ? 1e5 + (c.dec || 9999) + Object.keys(ACT).indexOf(c.type) : G.level === 'easy' ? c.dec * 10 + Object.keys(GENRE).indexOf(c.g) : 0;
  const shown = me.hand.map((c, i) => [c, i]).sort((a, b) => order(a[0]) - order(b[0]) || a[1] - b[1]).map(x => x[0]);
  // vorhandene Karten wiederverwenden (sonst laden die Cover neu und die Hand flackert bei jedem Zug)
  const old = new Map([...hand.children].map(n => [n.dataset.id + ':' + n.dataset.h, n]));
  const nodes = shown.map(c => {
    const h = isHidden(c) ? 1 : 0, key = c.id + ':' + h;
    let n = old.get(key);
    if (n) old.delete(key);
    else {
      n = el(cardHTML(c, { hidden: !!h })); n.dataset.h = h; n.setAttribute('role', 'button'); n.tabIndex = 0;
      n.style.transform = 'translate(0px,40px) scale(.9)';   // neue Karte gleitet von unten herein
    }
    n.classList.toggle('fits-hint', G.level === 'easy' && myTurn && Encore.fits(G, c) && !(G.drewThisTurn && G.lastDrawn != null && c.id !== G.lastDrawn));
    n.classList.toggle('sel', c.id === sel);
    n.classList.toggle('new', c.id === newId);
    n.classList.remove('nope'); n.style.visibility = '';
    return n;
  });
  for (const n of old.values()) n.remove();
  nodes.forEach((n, i) => { if (hand.children[i] !== n) hand.insertBefore(n, hand.children[i] || null); });
  void hand.offsetWidth;   // Startlage neuer Karten übernehmen, damit sie weich hineingleiten
  hand.classList.toggle('wait', !myTurn);
  if (sel != null && !me.hand.some(c => c.id === sel)) sel = null;
  layoutHand();
}
function renderBar() {
  const me = G.players[ME], myTurn = G.turn === ME && G.winner == null, b = $('#btnDraw');
  const pend = myTurn && (G.pendingDraw > 0 || G.pendingSkip);
  b.textContent = !myTurn ? tx('Ziehen') : G.pendingDraw > 0 ? tx('+{n} ziehen', { n: G.pendingDraw }) : G.pendingSkip ? tx('Aussetzen')
    : G.extra ? tx('Fertig') : G.drewThisTurn ? tx('Behalten') : tx('Ziehen');
  b.disabled = !myTurn || busy;
  b.classList.toggle('warn', pend);
  $('#deck').disabled = !myTurn || busy || G.drewThisTurn || G.extra || G.pendingSkip;
  $('#deck').classList.toggle('can', myTurn && !busy && !G.drewThisTurn && !G.extra && (G.pendingDraw > 0 || (G.level === 'easy' && !me.hand.some(c => Encore.fits(G, c)))));
  $('#deck').classList.toggle('empty', !G.draw.length);
  $('#deckN').textContent = G.draw.length;
  const canPlay = myTurn && !busy && sel != null && me.hand.some(c => c.id === sel);
  $('#btnPlay').classList.toggle('hidden', !canPlay);
  b.classList.toggle('ghost', canPlay && !pend);
  const showEnc = G.winner == null && ((me.hand.length === 2 && myTurn && !preCalled) || (me.hand.length === 1 && !me.called));
  $('#btnEncore').classList.toggle('hidden', !showEnc);
  $('#roundPill').textContent = (G.theme ? catName(G.theme) + ' · ' : '') + tx('Runde {n} · bis {g}', { n: match.round, g: goal() });
  $('#score').textContent = tx('{p} Punkte', { p: match.totals[ME] });
}
function renderAll() { renderOpps(); renderTarget(); renderHand(); renderBar(); }
function status(html) { $('#status').innerHTML = html; }
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), ms);
}
const nameOf = pid => pid === ME ? tx('Du') : G.players[pid].name;
const fx = (eff, pid) => {
  const nx = G.players[G.turn];
  return { rewind: tx('Richtung dreht sich'), pause: tx('{name} setzt aus', { name: nameOf(Encore.next(G, pid)) }),
    plus2: tx('+{n} für {name}', { n: G.pendingDraw, name: nameOf(nx.id) }), plus4: tx('+{n} für {name}', { n: G.pendingDraw, name: nameOf(nx.id) }), remix: tx('Remix-Wunsch: {d}', { d: decName(G.wish) }),
    mixtape: tx('Jetzt passt alles'), feature: tx('Feature: gleich noch eine Karte') }[eff] || '';
};

// ---------- Spiel starten ----------
// Kategorie-Stapel (wie in Needle Drop): Liste data/cats.json, Songs je Kategorie data/cats/<id>.json – nur bei Bedarf geladen
let CATLIST = null; const CATCARDS = {};
const CAT_GROUPS = [['decades', 'Jahrzehnte'], ['intl', 'International'], ['afro', 'Afro'], ['de', 'Deutsch'], ['special', 'Spezial']];
async function loadCatList() {
  if (CATLIST) return CATLIST;
  try { CATLIST = (await (await fetch('data/cats.json?v=1')).json()).cats; } catch { CATLIST = []; }
  return CATLIST;
}
async function loadCat(id) {
  if (!CATCARDS[id]) CATCARDS[id] = fetch(`data/cats/${id}.json?v=1`).then(r => r.json()).catch(() => null);
  return CATCARDS[id];
}
const catOf = id => CATLIST?.find(c => c.id === id);
const catName = id => catOf(id) ? tx(catOf(id).name) : '';
const MODE_INFO = { decade: 'Auch das Nachbar-Jahrzehnt passt.', year2: 'Statt Jahrzehnt: Jahr ±2 passt.', year: 'Statt Jahrzehnt: das gleiche Jahr passt.' };
async function loadCards() {
  if (CARDS) return CARDS;
  const r = await fetch('data/cards.json?v=4'); CARDS = (await r.json()).cards; return CARDS;
}
async function startMatch() {
  Sfx.unlock(); Music.unlock();
  await loadCards();
  match_cat = null;
  if (opt.theme) { await loadCatList(); const d = await loadCat(opt.theme); if (d?.cards?.length >= 30) match_cat = d; else { opt.theme = ''; toast(tx('Karten konnten nicht geladen werden')); } }
  const prof = (typeof Profile !== 'undefined' && Profile.get?.()) || {};
  match = { round: 0, totals: Array(opt.opps + 1).fill(0), names: null, me: { name: prof.name || tx('Du'), emoji: prof.emoji || '🙂' } };
  newRound();
}
function newRound() {
  match.round++;
  const bot = opt.level === 'easy' ? 'easy' : opt.level === 'hard' ? 'hard' : 'normal';
  const spare = ['🎷', '🎺', '🥁'].filter(e => e !== match.me.emoji);   // kein Gegner mit demselben Avatar wie du
  const players = [{ name: match.me.name, emoji: match.me.emoji, bot: null },
    ...BOTS.slice(0, opt.opps).map(([name, emoji], i) => ({ name, emoji: emoji === match.me.emoji ? spare[i] : emoji, bot }))];
  // wie Needle Drop: Leicht nur die bekanntesten 40 % des Stapels, Normal 70 %, Schwer alle (Karten sind nach Bekanntheit sortiert)
  const share = { easy: .4, normal: .7, hard: 1 }[opt.level] || .7, src = match_cat ? match_cat.cards : CARDS;
  const pool = src.slice(0, Math.max(70, Math.round(src.length * share)));
  G = Encore.newGame({ cards: pool, land: match_cat ? match_cat.land !== false : true, theme: match_cat ? match_cat.id : null, mode: match_cat?.mode, players, level: opt.level, rules: opt.rules, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  // Wer anfängt, wechselt je Runde
  G.turn = (match.round - 1) % players.length;
  busy = false; sel = null; newId = null; preCalled = false; clearTimeout(catchTimer); gen++;
  document.body.classList.add('playing'); $('#home').classList.add('hidden'); $('#table').classList.remove('hidden'); $('#btnQuit').classList.remove('hidden');
  hidePickers(); renderTop(true); renderAll();
  status(G.turn === ME ? (match.round === 1 ? tx('Du fängst an – wisch über deine Karten, nach oben schieben legt ab.') : tx('Du fängst an – tipp eine Karte an.')) : tx('{name} fängt an.', { name: G.players[G.turn].name }));
  Music.play(Encore.top(G));
  if (G.turn !== ME) runBots();
}
function goHome() {
  gen++; G = null; busy = false; clearTimeout(catchTimer); Music.stop(); hidePickers();
  document.body.classList.remove('playing'); $('#table').classList.add('hidden'); $('#lobby').classList.add('hidden'); $('#home').classList.remove('hidden'); $('#btnQuit').classList.add('hidden');
  if ($('#endDlg').open) $('#endDlg').close();
  renderHome();
}
/** Startseite: drei echte Karten als Fächer (Remix, ein großer Hit, +2) */
function renderHeroCards() {
  if (!CARDS || $('.hero-cards .card')) return;
  const hit = CARDS.find(c => /michael jackson/i.test(c.a) && /^bad$/i.test(c.t)) || CARDS.find(c => /michael jackson/i.test(c.a)) || CARDS[0];
  $('.hero-cards').innerHTML = [cardHTML({ k: 'act', type: 'remix', dec: null, id: 0 }), cardHTML({ ...hit, k: 'song', dec: Encore.decOf(hit.y), id: 0 }),
    cardHTML({ k: 'act', type: 'plus2', dec: 1980, id: 0 })].join('');
}
function renderHouse() {
  const r = { ...Encore.RULES, ...opt.rules };
  document.querySelectorAll('[data-rule]').forEach(i => i.checked = !!r[i.dataset.rule]);
  const on = Object.keys(Encore.RULES).filter(k => r[k] !== Encore.RULES[k]).length;
  $('#houseSum').textContent = on ? tx('{n} geändert', { n: on }) : tx('Standard');
}
// Stapel-Auswahl wie in Needle Drop: Mix ganz oben, darunter Reiter (Jahrzehnte · Genres · Spezial) und farbige Kacheln mit Symbol
const STACK_TABS = [['decades', 'Jahrzehnte'], ['genres', 'Genres'], ['special', 'Spezial']];
const tabOf = g => g === 'decades' ? 'decades' : g === 'special' ? 'special' : 'genres';
const CAT_ICON = { pop: 'star', rap: 'mic', rnb: 'heart', rock: 'guitar', edm: 'wave', latin: 'sun', kpop: 'bolt', country: 'music', indie: 'palette',
  afrohouse: 'wave', afrobeats: 'trend', derap: 'mic', depop: 'star', film: 'clapper', disney: 'castle', esc: 'globe', christmas: 'snow',
  love: 'heart', party: 'party', musical: 'film', billion: 'diamond' };
const xmasSeason = () => { const d = new Date(); return (d.getMonth() === 10 && d.getDate() >= 25) || d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6); };
const ink = hex => { const n = parseInt(String(hex).slice(1), 16), L = (.2126 * ((n >> 16) & 255) + .7152 * ((n >> 8) & 255) + .0722 * (n & 255)) / 255; return L > .62 ? '#16130a' : '#fff'; };
let stackTab = null;
function renderThemes() {
  const box = $('#stacks'); if (!box) return;
  const cats = CATLIST || [], c = catOf(opt.theme);
  if (!stackTab && CATLIST) stackTab = c ? tabOf(c.group) : (xmasSeason() && cats.some(x => x.id === 'christmas') ? 'special' : 'decades');
  // Spezial: Weihnachten in der Saison zuerst
  const tab = stackTab || 'decades';
  const list = cats.filter(x => tabOf(x.group) === tab).sort((a, b) => tab === 'special' && xmasSeason() ? (b.id === 'christmas') - (a.id === 'christmas') : 0);
  const icon = x => x.group === 'decades' ? `<b>${esc(x.id)}</b>` : `<svg class="ic"><use href="#i-${CAT_ICON[x.id] || 'music'}"/></svg>`;
  const info = c ? [c.sub ? tx(c.sub) : '', tx(MODE_INFO[c.mode] || '')].filter(Boolean).join(' · ') : tx('Alle Genres · gleiches Jahrzehnt, Genre oder Interpret');
  box.innerHTML = `<button class="stack-mix ${!opt.theme ? 'on' : ''}" data-cat="" type="button"><span class="mix-ic"><svg class="ic"><use href="#i-music"/></svg></span>
      <span class="grow"><b>${esc(tx('Mix'))}</b><small>${esc(tx('Alle Genres · gleiches Jahrzehnt, Genre oder Interpret'))}</small></span></button>
    <div class="seg cat-tabs" role="tablist">${STACK_TABS.map(([t, l]) => `<button type="button" data-tab="${t}" class="${t === tab ? 'on' : ''}">${esc(tx(l))}</button>`).join('')}</div>
    <div class="tiles${tab === 'decades' ? ' dec' : ''}">${list.map(x => `<button type="button" class="tile${x.id === opt.theme ? ' on' : ''}" data-cat="${x.id}" style="--c:${x.color};--ci:${ink(x.color)}">
      <span class="tile-ic">${icon(x)}</span><span class="tile-t">${esc(tx(x.name))}</span></button>`).join('')}</div>
    ${c ? `<div class="stack-info"><i style="--c:${c.color}"></i>${esc(info)}</div>` : ''}`;
}
function renderHome() {
  renderHeroCards(); renderHouse(); renderThemes();
  document.querySelectorAll('#segLevel button').forEach(b => b.classList.toggle('on', b.dataset.level === opt.level));
  document.querySelectorAll('#segOpps button').forEach(b => b.classList.toggle('on', +b.dataset.opps === opt.opps));
  updMusicBtn();
}
function updMusicBtn() { $('#setMusic').checked = !!opt.music; }

// ---------- Eigene Züge ----------
function hidePickers() { $('#reasonPick').classList.add('hidden'); $('#decPick').classList.add('hidden'); }
const myTurn = () => G && G.turn === ME && G.winner == null && !busy;
function nope(id, msg) {
  const c = $(`#hand .card[data-id="${id}"]`); c?.classList.remove('nope'); void c?.offsetWidth; c?.classList.add('nope');
  if (msg) toast(msg); Sfx.tap();
}
function onCard(id) {
  if (!myTurn()) { if (G && G.winner == null) nope(id, busy ? null : tx('Warte, bis du dran bist')); return; }
  if (sel !== id) { sel = id; hidePickers(); Sfx.tap(); renderHand(); renderBar(); return; }
  tryPlay(id);
}
function tryPlay(id) {
  const c = G.players[ME].hand.find(x => x.id === id); if (!c) return;
  const real = Encore.reasons(G, c), T = Encore.target(G);
  if (G.pendingDraw > 0 && !(G.rules.stack && c.k === 'act' && Encore.DRAWS[c.type])) return nope(id, G.rules.stack ? tx('Erst die +{n}: weitergeben oder ziehen', { n: G.pendingDraw }) : tx('Erst die +{n} ziehen', { n: G.pendingDraw }));
  if (G.pendingSkip && !(c.k === 'act' && c.type === 'pause')) return nope(id, tx('Erst die Pause: weitergeben oder aussetzen'));
  if (G.drewThisTurn && G.lastDrawn != null && c.id !== G.lastDrawn) return nope(id, tx('Nach dem Ziehen darfst du nur die neue Karte ablegen'));
  // Sichtbares (Aktionen, Leicht, schon aufgedeckte Karten): passt nicht → kein Strafzug, nur Hinweis
  if (!isHidden(c) || T.any) {
    if (!real.length) return nope(id, tx('Passt nicht'));
    if (c.k === 'act' && c.type === 'remix') return pickDecade(id);
    return doPlay(id, real[0]);
  }
  // Was man sieht, gilt ohne Risiko: gleicher Interpret immer, gleiches Genre auf „Normal“
  if (T.a && Encore.artistKey(c.a) === T.a) return doPlay(id, 'artist');
  if (!genreHidden(c) && T.g && c.g === T.g) return doPlay(id, 'genre');
  if (T.w && [...Encore.titleWords(c.t)].some(w => T.w.has(w))) return doPlay(id, 'word');
  pickReason(id, T, c);
}
/** Nur, was man nicht sieht, muss man behaupten: Jahrzehnt (und auf „Schwer“ das Genre) */
function pickReason(id, T, c) {
  const opts = [['dec', G.mode === 'year' ? tx('Gleiches Jahr') : G.mode === 'year2' ? tx('Jahr passt (±2)') : G.mode ? tx('Jahrzehnt passt') : tx('Gleiches Jahrzehnt'), timeRange(T), T.dec]];
  if (T.g && genreHidden(c)) opts.push(['genre', tx('Gleiches Genre'), tx(GENRE[T.g] || T.g)]);
  if (T.l && c.l) opts.push(['land', tx('Gleiches Land'), `${flag(T.l)} ${landName(T.l)}`]);
  $('#reasonTitle').textContent = opts.length > 1 ? tx('Warum passt es?') : tx('Passt das Jahrzehnt?');
  $('#reasonBtns').innerHTML = opts.map(([r, l, v, d]) => `<button data-reason="${r}">${esc(opts.length > 1 ? l : tx('Ja, ablegen'))}<small>${d ? `<i style="--dc:var(--d${d});display:inline-block;margin-right:6px;vertical-align:-1px"></i>` : ''}${esc(v)}</small></button>`).join('');
  $('#reasonCard').textContent = `${c.t} – ${c.a}`;
  $('#reasonPick').dataset.id = id; $('#decPick').classList.add('hidden'); $('#reasonPick').classList.remove('hidden');
}
function pickDecade(id) {
  $('#decBtns').innerHTML = DECS.map(d => `<button data-dec="${d}" style="--dc:var(--d${d})"><i></i>${esc(decName(d))}</button>`).join('');
  $('#decPick').dataset.id = id; $('#reasonPick').classList.add('hidden'); $('#decPick').classList.remove('hidden');
}

async function doPlay(id, reason, wish) {
  hidePickers();
  const me = G.players[ME], c = me.hand.find(x => x.id === id), node = $(`#hand .card[data-id="${id}"]`);
  if (!c || !node) return;
  if (online()) { busy = true; sel = null; newId = null; renderAll(); return Net.send({ t: 'play', id, reason, wish }); }   // der Raum prüft und meldet den Zug zurück
  const from = node.getBoundingClientRect(), hidden = isHidden(c), my = gen;
  const r = Encore.play(G, ME, id, reason, wish);
  if (r.invalid) return nope(id, tx('Passt nicht'));
  await showMyPlay(c, r, from, hidden, node);
  if (my !== gen || r.won) return;
  busy = false; renderAll();
  if (G.players[ME].hand.length === 1 && !G.players[ME].called) armCatch();
  if (G.turn !== ME) runBots();
}
/** Eigene Karte fliegt auf den Teller (Zustand ist schon gespielt) – richtig: umdrehen, falsch: zurück + Strafkarten */
async function showMyPlay(c, r, from, hidden, node) {
  const me = G.players[ME], my = gen;
  busy = true; sel = null; newId = null;
  if (node) node.style.visibility = 'hidden';
  Sfx.needle();
  await fly(cardHTML(c, { hidden }), from, slotRect(), { r1: topRot(c) });
  if (my !== gen) return;
  if (r.ok) {
    let top = renderTop(); settle(top);
    if (hidden) { await sleep(90); top = await flipTo(top, cardHTML(c)); top.style.setProperty('--r', topRot(c) + 'deg'); addPlayOverlay(top, c); }
    land(c); Sfx.good();
    if (preCalled && me.hand.length === 1 && !online()) { Encore.callEncore(G, ME); }
    preCalled = false;
    const what = c.k === 'song' && G.level !== 'easy' ? `<span class="good">${esc(tx('Richtig!'))}</span> ${[c.y, esc(gName(c))].filter(Boolean).join(' · ')}` : '';
    status([what, ...(r.effects || []).map(e => esc(fx(e, ME)))].filter(Boolean).join(' · ') || '&nbsp;');
    renderOpps(); showEffects(r.effects, ME);
    renderHand();
    if (r.won) { if (!online()) endRound(); return; }
  } else {
    // falsch: Karte zeigt sich (dreht sich um), wackelt, fliegt zurück + 2 Strafkarten
    Sfx.bad();
    let wrong = el(cardHTML(c, { hidden, cls: 'bad' })); wrong.style.position = 'absolute'; wrong.style.transform = 'rotate(8deg) translate(10px,6px)';
    $('#slot').appendChild(wrong);
    if (hidden) wrong = await flipTo(wrong, cardHTML(c, { cls: 'bad' }));
    wrong.animate([{ translate: '0 0' }, { translate: '-7px 0' }, { translate: '7px 0' }, { translate: '-4px 0' }, { translate: '0 0' }], { duration: 380, easing: 'ease-in-out' });
    status(`<span class="bad">${esc(tx('Daneben!'))}</span> ${esc([c.t + ': ' + c.y, gName(c)].filter(Boolean).join(' · '))} – ${esc(tx('Karte zurück, 2 Strafkarten'))}`);
    await sleep(1300); if (my !== gen) return;
    const wr = wrong.getBoundingClientRect(); wrong.remove();
    const to = handSlot(c.id);
    await fly(cardHTML(c), wr, to.rect, { dur: 460 });
    to.show();
    await drawAnim(ME, r.penalty);
  }
}
function land(c) {
  if (c.k === 'song') Music.play(c);   // der Teller dreht sich, solange der Song läuft (Music.onState)
}
const slotRect = () => { const s = $('#slot .card') || $('#slot'); return s.getBoundingClientRect(); };
const deckRect = () => $('#deck').getBoundingClientRect();
const chipRect = pid => { const c = $(`.opp[data-pid="${pid}"] .av`); const r = c.getBoundingClientRect(); return new DOMRect(r.left + r.width * .2, r.top, r.width * .6, r.width * .9); };
/** Endlage einer Karte in der Hand (sie wird dafür schon unsichtbar eingefügt) → { rect, show() } */
function handSlot(id) {
  renderHand();
  const n = $(`#hand .card[data-id="${id}"]`);
  if (!n) { const h = $('#hand').getBoundingClientRect(); return { rect: new DOMRect(h.left + h.width / 2 - 40, h.bottom - 120, 80, 120), show() {} }; }
  n.style.visibility = 'hidden'; n.style.transition = 'none'; layoutHand(); const rect = n.getBoundingClientRect(); void n.offsetWidth; n.style.transition = '';
  return { rect, show() { n.style.visibility = ''; n.animate([{ rotate: 'y 90deg', scale: '1.05' }, { rotate: 'y 0deg', scale: '1' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1.2)' }); } };
}

/** gezogene Karten (Zustand ist schon gezogen) vom Stapel fliegen lassen: zu dir genau an ihren Platz, zum Gegner an sein Bild */
async function drawAnim(pid, cards) {
  const my = gen, list = Array.isArray(cards) ? cards : Array.from({ length: cards || 0 });
  for (const c of list) {
    if (my !== gen) return;
    Sfx.draw();
    if (pid === ME && c?.id) {
      const to = handSlot(c.id);
      await fly(cardHTML(null, { back: true }), deckRect(), to.rect, { dur: 480 });
      to.show();
      await sleep(60);
    } else {
      fly(cardHTML(null, { back: true }), deckRect(), chipRect(pid), { dur: 520, lift: 1 }).then(() => { if (my === gen) renderOpps(); });
      await sleep(190);
    }
  }
  await sleep(pid === ME ? 120 : 380);
  if (my !== gen) return;
  renderAll();
}

let newId = null;   // eben gezogene Karte (markiert „Neu“)
async function onDraw() {
  if (!myTurn()) return;
  hidePickers(); sel = null; newId = null;
  const pend = G.pendingDraw, skip = G.pendingSkip, done = !pend && !skip && (G.drewThisTurn || G.extra);
  if (online()) { busy = true; renderAll(); return Net.send({ t: done ? 'pass' : 'draw' }); }
  if (done) { Encore.pass(G, ME); status('&nbsp;'); }
  else {
    busy = true; const d = Encore.draw(G, ME);
    if (await showMyDraw(d, pend, skip)) return;
  }
  busy = false;
  if (G.winner != null) return endRound();
  renderAll();
  if (G.turn !== ME) runBots();
}

/** Eigene gezogene Karten zeigen (Zustand ist schon gezogen) → true, wenn es von selbst weitergeht */
async function showMyDraw(d, pend, skip) {
  const me = G.players[ME];
  if (pend) { status(esc(tx('Du ziehst {n} Karten', { n: pend }))); await drawAnim(ME, d); return false; }
  if (skip) { status(esc(tx('Du setzt aus.'))); return false; }
  await drawAnim(ME, d);
  const last = d[d.length - 1];
  if (!last || G.winner != null) return false;
  newId = sel = last.id;
  const sure = G.level === 'easy' || !isHidden(last);
  if (sure && !Encore.fits(G, last)) {   // nach dem Ziehen zählt nur die neue Karte
    // passt sicher nicht – kurz zeigen, dann geht es von selbst weiter
    status(esc(tx('Passt nicht – weiter geht’s.'))); busy = false; renderAll();
    const my = gen; await sleep(1100);
    if (my === gen && G && G.turn === ME && G.drewThisTurn && !busy) {
      sel = newId = null;
      if (online()) { busy = true; renderAll(); Net.send({ t: 'pass' }); } else { Encore.pass(G, ME); renderAll(); runBots(); }
    }
    return true;
  }
  status(esc(d.length > 1 ? tx('{n} Karten gezogen – die letzte passt. Ablegen oder behalten?', { n: d.length }) : tx('Neue Karte: ablegen oder behalten?')));
  return false;
}

function onEncore() {
  if (!G || G.winner != null) return;
  const me = G.players[ME];
  if (online()) { Net.send({ t: 'encore' }); if (me.hand.length !== 1) preCalled = true; }
  else if (me.hand.length === 1) Encore.callEncore(G, ME); else preCalled = true;
  clearTimeout(catchTimer);
  Sfx.encore(); toast(tx('Zugabe! 🎤'), 1400);
  renderBar();
}
/** Du hast nur noch eine Karte und „Zugabe!“ vergessen: nach 3 s erwischt dich ein Gegner */
function armCatch() {
  clearTimeout(catchTimer); const my = gen;
  if (online()) return;   // im Raum erwischt der Server
  catchTimer = setTimeout(async () => {
    if (my !== gen || !G || G.winner != null) return;
    const me = G.players[ME]; if (me.hand.length !== 1 || me.called) return;
    const d = Encore.catchPlayer(G, ME); if (!d.length) return;
    const who = G.players.find(p => p.id !== ME);
    Sfx.bad(); toast(tx('{name}: „Erwischt!“ – du hast „Zugabe!“ vergessen. +2', { name: who.name }), 3000);
    await drawAnim(ME, d);
    if (G.winner != null) endRound();
  }, G.level === 'hard' ? 2000 : 3000);
}

// ---------- Computer-Gegner ----------
let botsRunning = false;
async function runBots() {
  if (botsRunning || online()) return; botsRunning = true; const my = gen;
  try {
    while (G && my === gen && G.winner == null && G.turn !== ME) {
      renderOpps(); renderBar(); renderHand();
      status(esc(tx('{name} ist dran …', { name: G.players[G.turn].name })));
      await sleep(1150 + G.R() * 550);   // ruhig „überlegen“ – wie ein Mensch, nicht gleichmäßig
      if (my !== gen) return;
      await botStep();
    }
    if (G && my === gen) {
      if (G.winner != null) return endRound();
      renderAll();
      if (!$('#status').textContent.trim() || /…$/.test($('#status').textContent)) status(esc(tx('Du bist dran.')));
    }
  } finally { botsRunning = false; }
}
async function botStep() {
  const pid = G.turn, p = G.players[pid], my = gen;
  if (p.forgot) { p.forgot = false; if (p.hand.length === 1) Encore.callEncore(G, pid); }
  const m = Encore.botMove(G);
  if (m.type === 'play') {
    const c = p.hand.find(x => x.id === m.cardId);
    const r = Encore.play(G, pid, m.cardId, m.reason, m.wish);
    if (r.invalid) { Encore.draw(G, pid); return; }   // darf nicht vorkommen – sicherheitshalber weiter
    await animOppPlay(pid, c, r);
  } else if (m.type === 'draw') {
    const pend = G.pendingDraw, skip = G.pendingSkip;
    await animOppDraw(pid, Encore.draw(G, pid), pend, skip);
  } else {
    Encore.pass(G, pid);
    await animOppPass(pid);
  }
}
/** Zug eines anderen zeigen (Computer-Gegner oder Mitspieler im Raum) – der Zustand ist schon gespielt */
async function animOppPlay(pid, c, r) {
  const p = G.players[pid], my = gen;
  Sfx.needle();
  // verdeckt vom Gegner zum Teller, dort umdrehen
  await fly(cardHTML(null, { back: true }), chipRect(pid), slotRect(), { r1: topRot(c), fade: true, dur: 560 });
  if (my !== gen) return;
  renderOpps();
  if (r.ok) {
    const t = renderTop(); t.style.visibility = 'hidden';
    const back = el(cardHTML(null, { back: true })); back.style.cssText = t.style.cssText; back.style.visibility = ''; back.style.setProperty('--r', topRot(c) + 'deg');
    back.style.position = 'absolute'; $('#slot').appendChild(back);
    await flipTo(back, cardHTML(c)); $('#slot .card:last-child')?.remove(); t.style.visibility = ''; settle(t);
    land(c);
    const what = c.k === 'song' ? `<b>${esc(p.name)}</b>: ${esc(c.t)} – ${esc(c.a)}` : `<b>${esc(p.name)}</b>: ${esc(tx(ACT[c.type][1]))}`;
    status([what, ...(r.effects || []).map(e => esc(fx(e, pid)))].join(' · '));
    renderOpps(); showEffects(r.effects, pid);
    if (p.hand.length === 1 && !online()) {   // Zugabe rufen – manchmal vergessen sie es (im Raum meldet der Server)
      if (G.R() < ({ easy: .25, normal: .15, hard: .05 })[p.bot]) p.forgot = true;
      else { Encore.callEncore(G, pid); Sfx.encore(); chipSay(pid, tx('Zugabe!'), 'enc'); }
    }
    if (r.won) return;
    renderAll(); await sleep(r.effects?.length ? 1100 : 750);   // Karte erst wirken lassen
  } else {
    Sfx.bad();
    let wrong = el(cardHTML(null, { back: true })); wrong.style.position = 'absolute'; wrong.style.transform = 'rotate(-8deg) translate(-10px,6px)';
    $('#slot').appendChild(wrong);
    wrong = await flipTo(wrong, cardHTML(c, { cls: 'bad' }));
    wrong.animate([{ translate: '0 0' }, { translate: '-7px 0' }, { translate: '7px 0' }, { translate: '-4px 0' }, { translate: '0 0' }], { duration: 380 });
    status(`<b>${esc(p.name)}</b> <span class="bad">${esc(tx('lag daneben'))}</span>: ${esc([c.t + ': ' + c.y, gName(c)].filter(Boolean).join(' · '))} · +2`);
    await sleep(1200); if (my !== gen) return;
    const wr = wrong.getBoundingClientRect(); wrong.remove();
    await fly(cardHTML(null, { back: true }), wr, chipRect(pid), { dur: 460, lift: 1 });
    await drawAnim(pid, r.penalty);
  }
}
async function animOppDraw(pid, d, pend, skip) {
  const p = G.players[pid], n = Array.isArray(d) ? d.length : d;
  if (pend) { status(esc(tx('{name} zieht {n} Karten', { name: p.name, n: pend }))); chipSay(pid, '+' + pend, 'warn'); }
  else if (skip) { status(esc(tx('{name} setzt aus', { name: p.name }))); chipSay(pid, tx('setzt aus'), 'warn'); await sleep(700); return; }
  else if (n > 1) status(esc(tx('{name} zieht {n} Karten', { name: p.name, n })));
  await drawAnim(pid, d);
  await sleep(350);
}
async function animOppPass(pid) {
  status(esc(tx('{name} passt', { name: G.players[pid].name })));
  await sleep(600);
}

// ---------- Rundenende ----------
// Spielziel wächst mit der Zahl der Gegner (mehr Gegner = mehr Restkarten je Runde): 1 → 100, 2 → 150, 3 → 200
const goal = () => 50 + 50 * ((match?.totals.length || 2) - 1);
async function endRound() {
  if (!G || G.ended) return; G.ended = true;
  busy = true; clearTimeout(catchTimer); hidePickers();
  const my = gen;
  renderAll(); await sleep(700); if (my !== gen) return;
  const w = G.winner, pts = G.roundPoints || 0;
  if (!online()) { match.totals[w] += pts; match.over = match.totals[w] >= goal(); }   // im Raum zählt der Server
  const iWon = w === ME, over = match.over;
  iWon ? Sfx.win() : Sfx.lose();
  $('#endEmoji').textContent = iWon ? '🏆' : G.players[w].emoji;
  $('#endTitle').textContent = over ? (iWon ? tx('Du gewinnst das Spiel!') : tx('{name} gewinnt das Spiel.', { name: G.players[w].name }))
    : iWon ? tx('Zugabe! Du gewinnst die Runde.') : tx('{name} gewinnt die Runde.', { name: G.players[w].name });
  $('#endAgain').textContent = over ? tx('Neues Spiel') : tx('Nächste Runde');
  $('#endAgain').disabled = false; $('#endHome').textContent = tx('Startseite');
  if (online()) Net.endButtons(over);
  $('#endGoal').textContent = over ? '' : tx('Gespielt wird bis {n} Punkte.', { n: goal() });
  const mine = G.log.filter(l => l.pid === ME && l.card.k === 'song'), right = G.level === 'easy' ? { n: 0 } : online() ? G.right : { r: mine.filter(l => l.ok).length, n: mine.length };
  $('#endText').textContent = [G.dry ? tx('Der Stapel ist leer – die wenigsten Karten gewinnen.') : '', tx('+{n} Punkte aus den Karten der anderen.', { n: pts }),
    right.n ? tx('Richtig eingeordnet: {r} von {n}', right) : ''].filter(Boolean).join(' ');
  $('#endList').innerHTML = G.players.map(p => ({ p, t: match.totals[p.id] })).sort((a, b) => b.t - a.t).map(({ p, t }) =>
    `<div class="${p.id === w ? 'win' : ''}"><span class="em">${p.emoji}</span><span class="who">${esc(p.id === ME ? tx('Du') : p.name)}
      <small>${p.id === w ? esc(tx('+{n} Punkte', { n: pts })) : esc(tx('{n} Karten übrig', { n: p.hand.length }))}</small>
      <i class="goal"><i style="width:${Math.min(100, t / goal() * 100)}%"></i></i></span><b>${t}</b></div>`).join('');
  $('#endDlg').showModal();
}

// ---------- Rückfrage im Stil des Spiels ----------
function ask(text, ok, { title = '' } = {}) {
  return new Promise(res => {
    const d = $('#askDlg');
    $('#askTitle').textContent = title; $('#askTitle').classList.toggle('hidden', !title);
    $('#askText').textContent = text; $('#askOk').textContent = ok; $('#askNo').textContent = tx('Abbrechen');
    const done = v => { d.close(); $('#askOk').onclick = $('#askNo').onclick = null; res(v); };
    $('#askOk').onclick = () => done(true); $('#askNo').onclick = () => done(false);
    d.oncancel = e => { e.preventDefault(); done(false); };
    d.showModal();
  });
}

// ---------- Bedienung ----------
$('#segLevel').onclick = e => { const b = e.target.closest('[data-level]'); if (!b) return; opt.level = b.dataset.level; LS.set('level', opt.level); renderHome(); };
$('#house').onchange = e => { const i = e.target.closest('[data-rule]'); if (!i) return; opt.rules = { ...opt.rules, [i.dataset.rule]: i.checked }; LS.set('rules', opt.rules); Sfx.tap(); renderHouse(); };
$('#stacks').addEventListener('click', e => {
  const tb = e.target.closest('[data-tab]');
  if (tb) { stackTab = tb.dataset.tab; Sfx.tap(); renderThemes(); return; }
  const t = e.target.closest('[data-cat]'); if (!t) return;
  opt.theme = t.dataset.cat; LS.set('theme', opt.theme); Sfx.tap(); renderThemes(); if (opt.theme) loadCat(opt.theme);
});
loadCatList().then(() => { if (opt.theme && !catOf(opt.theme)) { opt.theme = ''; LS.set('theme', ''); } renderThemes(); });
$('#segOpps').onclick = e => { const b = e.target.closest('[data-opps]'); if (!b) return; opt.opps = +b.dataset.opps; LS.set('opps', opt.opps); renderHome(); };
$('#btnStart').onclick = () => startMatch().catch(err => { console.error(err); toast(tx('Karten konnten nicht geladen werden')); });
// Hand: antippen = wählen (nochmal = ablegen), über die Karten wischen/fahren = durchblättern,
// gewählte Karte (oder eine nach oben geschobene) hängt am Finger und wird auf dem Teller abgelegt
(() => {
  const hand = $('#hand'), ids = () => [...hand.children].map(c => +c.dataset.id);
  const overTable = (x, y) => { const r = $('#tt').getBoundingClientRect(), b = $('.board').getBoundingClientRect(); return y < b.bottom - 10 && x > b.left && x < b.right || (x > r.left && x < r.right && y > r.top && y < r.bottom); };
  const dropHint = on => $('#tt').classList.toggle('drop', on);
  hand.addEventListener('pointerdown', e => {
    if (!G || !hand.children.length || e.button > 0) return;
    try { hand.setPointerCapture(e.pointerId); } catch {}
    hand.classList.add('scrub');
    const idx = handIndexAt(e.clientX), selIdx = ids().indexOf(sel);
    // auf der gewählten Karte gedrückt: sie hängt sofort am Finger
    const onSel = selIdx >= 0 && (idx === selIdx || Math.abs(e.clientX - ($('#hand').getBoundingClientRect().left + $('#hand').clientWidth / 2 + baseXs[selIdx])) < $('#hand .card').offsetWidth * .55);
    drag = { x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false, carry: false, idx: onSel ? selIdx : idx, onSel, type: e.pointerType };
    if (!onSel) setFocus(idx); else focus = selIdx;
    layoutHand();
  });
  hand.addEventListener('pointermove', e => {
    if (!G || !hand.children.length) return;
    if (!drag) { if (e.pointerType === 'mouse') setFocus(handIndexAt(e.clientX)); return; }
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) drag.moved = true;
    drag.dx = dx; drag.dy = dy;
    // gewählte Karte ziehen – oder eine Karte deutlich nach oben schieben: sie folgt dem Finger
    if (!drag.carry && drag.moved && (drag.onSel || (dy < -28 && Math.abs(dy) > Math.abs(dx) * 1.2))) {
      drag.carry = true; if (!drag.onSel) drag.idx = focus; drag.x0 = e.clientX - dx; drag.y0 = e.clientY - dy;
    }
    if (drag.carry) { dropHint(overTable(e.clientX, e.clientY)); layoutHand(); }
    else setFocus(handIndexAt(e.clientX));
  });
  const end = e => {
    if (!drag) return;
    const d = drag, id = ids()[d.carry ? d.idx : focus]; drag = null; hand.classList.remove('scrub'); dropHint(false);
    if (e.type === 'pointercancel' || id == null) { focus = null; layoutHand(); return; }
    if (d.carry) {
      focus = null;
      if (overTable(e.clientX, e.clientY) || d.dy < -90) {
        if (myTurn()) { sel = id; tryPlay(id); if (sel != null && !busy) layoutHand(); }
        else { layoutHand(); nope(id, busy ? null : tx('Warte, bis du dran bist')); }
      } else layoutHand();   // zurück in die Hand (gleitet weich zurück)
      return;
    }
    focus = d.type === 'mouse' ? focus : null;
    if (!d.moved) return onCard(id);
    // durchgewischt: die Karte unter dem Finger bleibt gewählt, damit man sie lesen kann
    if (sel !== id) { sel = id; hidePickers(); renderHand(); renderBar(); } else layoutHand();
  };
  hand.addEventListener('pointerup', end);
  hand.addEventListener('pointercancel', end);
  hand.addEventListener('pointerleave', e => { if (!drag && e.pointerType === 'mouse') { focus = null; layoutHand(); } });
})();
$('#hand').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card')) { e.preventDefault(); e.stopPropagation(); onCard(+e.target.dataset.id); } };
$('#btnDraw').onclick = onDraw;
$('#btnPlay').onclick = () => { if (myTurn() && sel != null) tryPlay(sel); };
$('#deck').onclick = onDraw;
$('#btnEncore').onclick = onEncore;
$('#reasonBtns').onclick = e => { const b = e.target.closest('[data-reason]'); if (b) doPlay(+$('#reasonPick').dataset.id, b.dataset.reason); };
$('#decBtns').onclick = e => { const b = e.target.closest('[data-dec]'); if (b) doPlay(+$('#decPick').dataset.id, null, +b.dataset.dec); };
document.querySelectorAll('.picker [data-cancel]').forEach(b => b.onclick = () => { hidePickers(); sel = null; renderHand(); });
$('#opps').onclick = async e => {
  const b = e.target.closest('[data-catch]'); if (!b || !G) return;
  const pid = +b.dataset.catch, p = G.players[pid]; p.forgot = false;
  if (online()) { b.remove(); return Net.send({ t: 'catch', pid }); }
  const d = Encore.catchPlayer(G, pid); if (!d.length) return renderOpps();
  Sfx.good(); toast(tx('Erwischt! {name} zieht 2 Karten.', { name: p.name }));
  await drawAnim(pid, d.length);
};
$('#btnQuit').onclick = async () => {
  if (online()) { if (await ask(tx('Ein Computer-Gegner spielt für dich weiter.'), tx('Verlassen'), { title: tx('Raum verlassen?') })) Net.leave(); return; }
  if (await ask(tx('Die Runde endet, die Punkte gehen verloren.'), tx('Beenden'), { title: tx('Spiel beenden?') })) goHome();
};
$('#endAgain').onclick = () => { if (online()) return Net.endAgain(); $('#endDlg').close(); if (match.over) { match.round = 0; match.totals.fill(0); match.over = false; } newRound(); };
$('#endHome').onclick = () => { if (online()) return Net.endHome(); $('#endDlg').close(); goHome(); };
$('#endDlg').oncancel = e => e.preventDefault();
const openRules = () => $('#rulesDlg').showModal();
$('#rulesDlg [data-close]').onclick = () => $('#rulesDlg').close();
// Einstellungen (Blatt wie in den anderen Spielen)
const sheet = $('#sheetSettings');
$('#btnSettings').onclick = () => { updMusicBtn(); $('#langSel').innerHTML = langOptions(); sheet.showModal(); };
sheet.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === sheet) sheet.close(); });
$('#setRules').onclick = () => { sheet.close(); openRules(); };
$('#setMusic').onchange = e => { opt.music = e.target.checked; LS.set('music', opt.music); if (!opt.music) Music.stop(); };
$('#langSel').onchange = e => { setLang(e.target.value); };
addEventListener('resize', () => { if (G) layoutHand(); });
// Plattenteller antippen: Song anhalten / wieder abspielen
Music.onState = on => { $('#tt').classList.toggle('playing', on); $('#platter').classList.toggle('spin', on); };
$('#slot').onclick = e => { if (!G || !e.target.closest('.card.song')) return; Sfx.tap(); Music.toggle(Encore.top(G)); };
// Tastatur am Computer: ←/→ Karte wählen, Eingabe/Leertaste ablegen, Z ziehen bzw. fertig
addEventListener('keydown', e => {
  if (!G || $('#table').classList.contains('hidden') || document.querySelector('dialog[open]') || e.target.matches?.('input,select,textarea')) return;
  const ids = [...$('#hand').children].map(c => +c.dataset.id); if (!ids.length) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault(); const i = ids.indexOf(sel), n = ids.length;
    sel = ids[i < 0 ? (e.key === 'ArrowLeft' ? n - 1 : 0) : (i + (e.key === 'ArrowLeft' ? n - 1 : 1)) % n];
    focus = null; hidePickers(); Sfx.tick(); renderHand(); renderBar();
  } else if ((e.key === 'Enter' || e.key === ' ') && !e.target.matches?.('button') && sel != null && myTurn()) { e.preventDefault(); tryPlay(sel); }
  else if ((e.key === 'z' || e.key === 'Z') && myTurn()) onDraw();
  else if (e.key === 'Escape') { sel = null; hidePickers(); renderHand(); renderBar(); }
});

translatePage();
renderHome();
loadCards().then(renderHeroCards).catch(() => {});
