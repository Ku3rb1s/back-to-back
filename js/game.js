/* Encore – Anzeige und Ablauf im Browser (Regeln und Computer-Gegner: js/engine.js) */
const APP_VERSION = '0.5.0';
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

const opt = { level: LS.get('level', 'normal'), opps: LS.get('opps', 2), music: LS.get('music', true) };
const ME = 0;
const BOTS = [['DJ Vinyl', '🎧'], ['Kassettenkind', '📼'], ['Bassline', '🎸']];
const GENRE = { pop: 'Pop', rock: 'Rock', hiphop: 'Hip-Hop', dance: 'Dance', rnb: 'R&B' };
const ACT = { rewind: ['⏪', 'Rewind'], pause: ['⏸', 'Pause'], plus2: ['+2', 'Zieh 2'], feature: ['🎤', 'Feature'], remix: ['🎛', 'Remix'], mixtape: ['📼', 'Mixtape'] };
const DECS = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
const decName = d => tx('{n}er', { n: d < 2000 ? String(d).slice(2) : d });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const coverUrl = c => !c ? '' : String(c).startsWith('mb:') ? `https://coverartarchive.org/release-group/${String(c).slice(3)}/front-250`
  : `https://e-cdns-images.dzcdn.net/images/cover/${c}/250x250-000000-80-0-0.jpg`;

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
  const urls = new Map(); let token = 0, stopT = 0, fadeT = 0;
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
      clearTimeout(stopT); audio.src = u; audio.currentTime = 0; audio.volume = 0;
      try { await audio.play(); } catch { return; }
      if (my !== token) return;
      fadeTo(.8, 400);
      stopT = setTimeout(() => { if (my === token) fadeTo(0, 900, () => audio.pause()); }, 8000);
    },
    stop() { token++; clearTimeout(stopT); fadeTo(0, 250, () => audio.pause()); },
  };
})();

// ---------- Karten ----------
const isHidden = c => G && G.level !== 'easy' && c.k === 'song' && !G.seen[ME]?.[c.id];
// Symbole der Aktionskarten (Linien wie die übrigen Symbole der Jukebox)
const ICON = {
  rewind: '<path d="M11.5 6 4.5 12l7 6zM20 6l-7 6 7 6z" fill="#fff"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.2"/>',
  feature: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  remix: '<path d="M6 4v16M12 4v16M18 4v16"/><rect x="3.8" y="13" width="4.4" height="3.2" rx="1" fill="#fff"/><rect x="9.8" y="6.5" width="4.4" height="3.2" rx="1" fill="#fff"/><rect x="15.8" y="10.5" width="4.4" height="3.2" rx="1" fill="#fff"/>',
  mixtape: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.2"/><circle cx="8.5" cy="11" r="2"/><circle cx="15.5" cy="11" r="2"/><path d="M10.5 11h3M6.5 18.5l1.4-3h8.2l1.4 3"/>',
};
function cardHTML(c, { hidden = false, back = false, cls = '' } = {}) {
  if (back) return `<div class="card back ${cls}"><div class="bk"><i></i></div></div>`;
  if (c.k === 'act') {
    const name = ACT[c.type][1], wild = !c.dec;
    const sym = c.type === 'plus2' ? '<span class="plus">+2</span>' : `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[c.type]}</svg>`;
    return `<div class="card act ${wild ? 'wild' : ''} ${cls}" data-id="${c.id}" style="${wild ? '' : `--dc:var(--d${c.dec})`}" aria-label="${esc(tx(name))}">
      <div class="ix">${c.type === 'plus2' ? '+2' : `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[c.type]}</svg>`}</div>
      <div class="sym">${sym}</div><div class="an">${esc(tx(name))}</div>
      <div class="band"><b>${wild ? esc(tx('passt immer')) : esc(decName(c.dec))}</b></div></div>`;
  }
  const label = hidden ? `${c.t} – ${c.a}` : `${c.t} – ${c.a}, ${c.y}, ${tx(GENRE[c.g] || c.g)}`;
  return `<div class="card song ${cls}" data-id="${c.id}" style="${hidden ? '' : `--dc:var(--d${c.dec})`}" aria-label="${esc(label)}">
    <div class="cv"><img src="${coverUrl(c.c)}" alt="" draggable="false" onerror="this.remove()"></div>
    <div class="ti">${esc(c.t)}</div><div class="ar">${esc(c.a)}</div>
    ${hidden ? '<div class="band hid"><b>? ? ? ?</b><span>?</span></div>' : `<div class="band"><b>${c.y}</b><span>${esc(tx(GENRE[c.g] || c.g))}</span></div>`}</div>`;
}
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Karte fliegen lassen (von Rechteck zu Rechteck, mit Schwung und leichter Drehung) */
function fly(html, from, to, { dur = 460, spin = 0, scaleTo = 1, flip = false } = {}) {
  const f = el(html); f.classList.add('flyer'); document.body.appendChild(f);
  const w = f.offsetWidth, h = f.offsetHeight, a = center(from), b = center(to);
  const s0 = from.width / w, s1 = to.width ? to.width / w * scaleTo : scaleTo;
  const tf = (p, s, r, ry = 0) => `translate(${p.x - w / 2}px,${p.y - h / 2}px) scale(${s}) rotate(${r}deg) rotateY(${ry}deg)`;
  const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 40 };
  const anim = f.animate([
    { transform: tf(a, s0, 0, flip ? 180 : 0) },
    { transform: tf(mid, (s0 + s1) / 2 * 1.08, spin / 2, flip ? 90 : 0), offset: .5 },
    { transform: tf(b, s1, spin, 0) },
  ], { duration: dur, easing: 'cubic-bezier(.3,.7,.3,1)' });
  return anim.finished.catch(() => {}).then(() => f.remove());
}
/** Karte umdrehen (rotateY), dabei Inhalt tauschen */
async function flipTo(node, html) {
  await node.animate([{ transform: getComputedStyle(node).transform === 'none' ? 'none' : getComputedStyle(node).transform }, { transform: 'rotateY(90deg)' }], { duration: 170, easing: 'ease-in' }).finished.catch(() => {});
  const n = el(html); node.replaceWith(n);
  await n.animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0)' }], { duration: 220, easing: 'cubic-bezier(.3,1.4,.5,1)' }).finished.catch(() => {});
  return n;
}

// ---------- Anzeige ----------
const miniFan = n => `<span class="fan">${Array.from({ length: Math.min(n, 8) }, (_, i) => `<i style="--i:${i - (Math.min(n, 8) - 1) / 2}"></i>`).join('')}</span>`;
function renderOpps() {
  const dir = `<div class="dir ${G.dir < 0 ? 'rev' : ''}" title="${esc(tx('Spielrichtung'))}" aria-label="${esc(tx('Spielrichtung'))}"><svg viewBox="0 0 24 24"><path d="M4 12h15M14 7l5 5-5 5"/></svg></div>`;
  $('#opps').classList.toggle('n3', G.players.length > 3);
  $('#opps').innerHTML = dir + G.players.filter(p => p.id !== ME).map(p => `
    <div class="opp ${G.turn === p.id && G.winner == null ? 'on' : ''}" data-pid="${p.id}" aria-label="${esc(tx('{name}: {n} Karten', { name: p.name, n: p.hand.length }))}">
      <div class="av">${p.emoji}</div><div><div class="nm">${esc(p.name)}</div>
      <div class="cnt">${miniFan(p.hand.length)}<span>${p.hand.length}</span></div></div>
      ${p.hand.length === 1 && p.called ? `<div class="star" title="${esc(tx('Zugabe!'))}">★</div>` : ''}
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
    if (e === 'pause') chipSay(Encore.next(G, pid), tx('setzt aus'), 'warn');
    if (e === 'plus2') chipSay(G.turn, '+' + G.pendingDraw, 'warn');
  }
  if ((effects || []).includes('rewind')) { const d = $('#opps .dir'); d?.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
}
function renderTop(anim = false) {
  const t = Encore.top(G), r = ((t.id * 37) % 15) - 7;
  $('#slot').innerHTML = cardHTML(t);
  const c = $('#slot .card'); c.style.setProperty('--r', r + 'deg');
  if (anim) c.animate([{ transform: `rotate(${r - 200}deg) scale(1.15)` }, { transform: `rotate(${r}deg) scale(1)` }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1)' });
}
function renderTarget() {
  const T = Encore.target(G), d = $('#target');
  d.classList.toggle('alert-t', G.pendingDraw > 0);
  if (G.pendingDraw > 0) { d.innerHTML = esc(tx('+{n} offen – mit +2 kontern oder ziehen', { n: G.pendingDraw })); return; }
  if (T.any) { d.innerHTML = esc(tx('Mixtape: jetzt passt alles')); return; }
  if (G.wish) { d.innerHTML = `${esc(tx('Remix-Wunsch:'))} <span class="chip dec" style="--dc:var(--d${G.wish})">${esc(decName(G.wish))}</span>`; return; }
  const top = Encore.top(G);
  const parts = [`<span class="chip dec" style="--dc:var(--d${T.dec})">${esc(decName(T.dec))}</span>`, `<span class="chip">${esc(tx(GENRE[T.g] || T.g))}</span>`,
    `<span class="chip">${esc([...G.pile].reverse().find(c => c.k === 'song').a)}</span>`];
  if (top.k === 'act' && top.dec) parts.push(`<span class="chip">${esc(tx(ACT[top.type][1]))}</span>`);
  d.innerHTML = `${esc(tx('Passt:'))} ${parts.join(' ')}`;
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
  const flickY = drag && drag.flick ? Math.min(0, drag.dy) : 0;
  cards.forEach((c, i) => {
    const k = i - mid, d = f == null ? 9 : Math.abs(i - f), isSel = i === si, isF = i === f;
    let y = Math.abs(k) * Math.abs(k) * .5 * Math.min(1, 8 / n), r = k * step, sc = 1;
    if (focus != null) { y -= Math.max(0, 1 - d / 2.2) * 16; sc = 1 + Math.max(0, 1 - d / 1.6) * .07; if (isF) r *= .4; }
    if (isSel) { y = -20; r = 0; sc = 1.1; }
    if (isF && flickY) { y += flickY * .85; r = 0; sc = Math.max(sc, 1.12); }
    c.style.transform = `translate(${xs[i]}px,${y}px) rotate(${r}deg) scale(${sc})`;
    c.style.zIndex = isSel || isF ? 200 : i + 1;
    c.classList.toggle('foc', isF);
  });
  // Titel der gewählten Karte gut lesbar über der Hand
  const info = $('#selInfo');
  if (si >= 0) {
    const c = G.players[ME].hand.find(x => x.id === sel);
    info.innerHTML = c.k === 'act' ? `<b>${esc(tx(ACT[c.type][1]))}</b><span>${esc(actHelp(c))}</span>`
      : `<b>${esc(c.t)}</b><span>${esc(c.a)}${isHidden(c) ? '' : ` · ${c.y} · ${esc(tx(GENRE[c.g] || c.g))}`}</span>`;
    info.classList.remove('hidden'); $('#status').classList.add('hidden');
  } else { info.classList.add('hidden'); $('#status').classList.remove('hidden'); }
}
const actHelp = c => ({ rewind: tx('Richtung dreht sich'), pause: tx('Der Nächste setzt aus'), plus2: tx('Der Nächste zieht 2'),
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
    n.classList.toggle('fits-hint', G.level === 'easy' && myTurn && Encore.fits(G, c));
    n.classList.toggle('sel', c.id === sel);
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
  const me = G.players[ME], myTurn = G.turn === ME && G.winner == null;
  const b = $('#btnDraw');
  b.textContent = G.pendingDraw > 0 && myTurn ? tx('{n} Karten ziehen', { n: G.pendingDraw }) : (myTurn && (G.drewThisTurn || G.extra)) ? tx('Fertig') : tx('Ziehen');
  b.disabled = !myTurn || busy;
  $('#deck').disabled = !myTurn || busy || G.drewThisTurn || G.extra;
  $('#deck').classList.toggle('can', myTurn && !busy && !G.drewThisTurn && !G.extra && (G.pendingDraw > 0 || (G.level === 'easy' && !me.hand.some(c => Encore.fits(G, c)))));
  $('#deck').classList.toggle('empty', !G.draw.length);
  $('#deckN').textContent = G.draw.length;
  const canPlay = myTurn && !busy && sel != null && me.hand.some(c => c.id === sel);
  $('#btnPlay').classList.toggle('hidden', !canPlay);
  b.classList.toggle('ghost', canPlay);
  const showEnc = G.winner == null && ((me.hand.length === 2 && myTurn && !preCalled) || (me.hand.length === 1 && !me.called));
  $('#btnEncore').classList.toggle('hidden', !showEnc);
  $('#pts').textContent = match.round > 1 || match.totals.some(Boolean) ? tx('Runde {n} · du hast {p} von {g} Punkten', { n: match.round, p: match.totals[ME], g: GOAL }) : '';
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
    plus2: tx('+{n} für {name}', { n: G.pendingDraw, name: nameOf(nx.id) }), remix: tx('Remix-Wunsch: {d}', { d: decName(G.wish) }),
    mixtape: tx('Jetzt passt alles'), feature: tx('Feature: gleich noch eine Karte') }[eff] || '';
};

// ---------- Spiel starten ----------
async function loadCards() {
  if (CARDS) return CARDS;
  const r = await fetch('data/cards.json?v=3'); CARDS = (await r.json()).cards; return CARDS;
}
async function startMatch() {
  Sfx.unlock(); Music.unlock();
  await loadCards();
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
  G = Encore.newGame({ cards: CARDS, players, level: opt.level, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
  // Wer anfängt, wechselt je Runde
  G.turn = (match.round - 1) % players.length;
  busy = false; sel = null; preCalled = false; clearTimeout(catchTimer); gen++;
  document.body.classList.add('playing'); $('#home').classList.add('hidden'); $('#table').classList.remove('hidden'); $('#btnQuit').classList.remove('hidden');
  hidePickers(); renderTop(true); renderAll();
  status(G.turn === ME ? (match.round === 1 ? tx('Du fängst an – wisch über deine Karten, nach oben schieben legt ab.') : tx('Du fängst an – tipp eine Karte an.')) : tx('{name} fängt an.', { name: G.players[G.turn].name }));
  Music.play(Encore.top(G));
  if (G.turn !== ME) runBots();
}
function goHome() {
  gen++; G = null; busy = false; clearTimeout(catchTimer); Music.stop(); hidePickers();
  document.body.classList.remove('playing'); $('#table').classList.add('hidden'); $('#home').classList.remove('hidden'); $('#btnQuit').classList.add('hidden');
  renderHome();
}
/** Startseite: drei echte Karten als Fächer (Remix, ein großer Hit, +2) */
function renderHeroCards() {
  if (!CARDS || $('.hero-cards .card')) return;
  const hit = CARDS.find(c => /bohemian rhapsody/i.test(c.t)) || CARDS[0];
  $('.hero-cards').innerHTML = [cardHTML({ k: 'act', type: 'remix', dec: null, id: 0 }), cardHTML({ ...hit, k: 'song', dec: Encore.decOf(hit.y), id: 0 }),
    cardHTML({ k: 'act', type: 'plus2', dec: 1980, id: 0 })].join('');
}
function renderHome() {
  renderHeroCards();
  document.querySelectorAll('#segLevel button').forEach(b => b.classList.toggle('on', b.dataset.level === opt.level));
  document.querySelectorAll('#segOpps button').forEach(b => b.classList.toggle('on', +b.dataset.opps === opt.opps));
  updMusicBtn();
}
function updMusicBtn() { $('#btnMusic use').setAttribute('href', opt.music ? '#i-vol' : '#i-mute'); }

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
  if (G.pendingDraw > 0 && !(c.k === 'act' && c.type === 'plus2')) return nope(id, tx('Erst die +{n}: mit +2 kontern oder ziehen', { n: G.pendingDraw }));
  // Sichtbares (Aktionen, Leicht, schon aufgedeckte Karten): passt nicht → kein Strafzug, nur Hinweis
  if (!isHidden(c) || T.any) {
    if (!real.length) return nope(id, tx('Passt nicht'));
    if (c.k === 'act' && c.type === 'remix') return pickDecade(id);
    return doPlay(id, real[0]);
  }
  pickReason(id, T);
}
function pickReason(id, T) {
  const art = [...G.pile].reverse().find(c => c.k === 'song').a;
  const opts = [['dec', tx('Gleiches Jahrzehnt'), decName(T.dec), T.dec]];
  if (T.g) opts.push(['genre', tx('Gleiches Genre'), tx(GENRE[T.g] || T.g)]);
  if (T.a) opts.push(['artist', tx('Gleicher Interpret'), art]);
  $('#reasonBtns').innerHTML = opts.map(([r, l, v, d]) => `<button data-reason="${r}">${esc(l)}<small>${d ? `<i style="--dc:var(--d${d});display:inline-block;margin-right:6px;vertical-align:-1px"></i>` : ''}${esc(v)}</small></button>`).join('');
  const c = G.players[ME].hand.find(x => x.id === id); $('#reasonCard').textContent = `${c.t} – ${c.a}`;
  $('#reasonPick').dataset.id = id; $('#decPick').classList.add('hidden'); $('#reasonPick').classList.remove('hidden');
}
function pickDecade(id) {
  $('#decBtns').innerHTML = DECS.map(d => `<button data-dec="${d}" style="--dc:var(--d${d})"><i></i>${esc(decName(d))}</button>`).join('');
  $('#decPick').dataset.id = id; $('#reasonPick').classList.add('hidden'); $('#decPick').classList.remove('hidden');
}

async function doPlay(id, reason, wish) {
  hidePickers();
  const me = G.players[ME], c = me.hand.find(x => x.id === id), node = $(`#hand .card[data-id="${id}"]`);
  const from = node.getBoundingClientRect(), hidden = isHidden(c), my = gen;
  const r = Encore.play(G, ME, id, reason, wish);
  if (r.invalid) return nope(id, tx('Passt nicht'));
  busy = true; sel = null;
  node.style.visibility = 'hidden';
  Sfx.needle();
  await fly(cardHTML(c, { hidden }), from, slotRect(), { spin: -200 });
  if (my !== gen) return;
  if (r.ok) {
    renderTop();
    if (hidden) { await sleep(120); await flipTo($('#slot .card'), cardHTML(c)); $('#slot .card').style.setProperty('--r', (((c.id * 37) % 15) - 7) + 'deg'); }
    land(c); Sfx.good();
    if (preCalled && me.hand.length === 1) { Encore.callEncore(G, ME); }
    preCalled = false;
    const what = c.k === 'song' && G.level !== 'easy' ? `<span class="good">${esc(tx('Richtig!'))}</span> ${esc(c.y)} · ${esc(tx(GENRE[c.g]))}` : '';
    status([what, ...(r.effects || []).map(e => esc(fx(e, ME)))].filter(Boolean).join(' · ') || '&nbsp;');
    renderOpps(); showEffects(r.effects, ME);
    if (r.won) return endRound();
  } else {
    // falsch: Karte zeigt sich kurz, kommt zurück + 2 Strafkarten
    Sfx.bad();
    const wrong = el(cardHTML(c, { cls: 'bad' })); wrong.style.position = 'absolute'; wrong.style.transform = 'rotate(8deg) translate(10px,6px)';
    $('#slot').appendChild(wrong);
    if (hidden) { wrong.style.cssText += ';'; }
    status(`<span class="bad">${esc(tx('Daneben!'))}</span> ${esc(tx('{t}: {y} · {g}', { t: c.t, y: c.y, g: tx(GENRE[c.g]) }))} – ${esc(tx('Karte zurück, 2 Strafkarten'))}`);
    await sleep(1300); if (my !== gen) return;
    const wr = wrong.getBoundingClientRect(); wrong.remove();
    await fly(cardHTML(c), wr, handRect(), { dur: 380 });
    renderHand();
    await drawAnim(ME, r.penalty.length);
  }
  if (my !== gen) return;
  busy = false; renderAll();
  if (G.players[ME].hand.length === 1 && !G.players[ME].called) armCatch();
  if (G.turn !== ME) runBots();
}
function land(c) {
  const p = $('#platter'); p.classList.add('spin'); clearTimeout(land.t);
  if (c.k === 'song') { Music.play(c); land.t = setTimeout(() => p.classList.remove('spin'), 8500); }
  else land.t = setTimeout(() => p.classList.remove('spin'), 1500);
}
const slotRect = () => { const s = $('#slot .card') || $('#slot'); return s.getBoundingClientRect(); };
const handRect = () => { const h = $('#hand').getBoundingClientRect(), cw = $('#hand .card')?.offsetWidth || 90; return new DOMRect(h.left + h.width / 2 - cw / 2, h.bottom - cw * 1.5, cw, cw * 1.5); };
const deckRect = () => $('#deck').getBoundingClientRect();
const chipRect = pid => { const c = $(`.opp[data-pid="${pid}"] .av`); const r = c.getBoundingClientRect(); return new DOMRect(r.left, r.top, r.width * .8, r.width * 1.1); };

/** n Karten vom Stapel zu Spieler pid fliegen lassen (Zustand ist schon gezogen) */
async function drawAnim(pid, n) {
  const my = gen;
  for (let i = 0; i < n; i++) {
    Sfx.draw();
    const to = pid === ME ? handRect() : chipRect(pid);
    fly(cardHTML(null, { back: true }), deckRect(), to, { dur: 380 });
    await sleep(140);
  }
  await sleep(260);
  if (my !== gen) return;
  renderAll();
}

async function onDraw() {
  if (!myTurn()) return;
  hidePickers(); sel = null;
  const me = G.players[ME];
  if (G.pendingDraw > 0) {
    busy = true; const n = G.pendingDraw; Encore.draw(G, ME);
    status(esc(tx('Du ziehst {n} Karten', { n })));
    await drawAnim(ME, n);
  } else if (G.drewThisTurn || G.extra) {
    Encore.pass(G, ME); status('&nbsp;');
  } else {
    busy = true; const before = me.hand.length; Encore.draw(G, ME);
    await drawAnim(ME, me.hand.length - before);
    if (G.winner == null) status(esc(tx('Passt die neue Karte? Dann leg sie ab – sonst „Fertig“.')));
    const last = me.hand[me.hand.length - 1]; if (last) { sel = last.id; }
  }
  busy = false;
  if (G.winner != null) return endRound();
  renderAll();
  if (G.turn !== ME) runBots();
}

function onEncore() {
  if (!G || G.winner != null) return;
  const me = G.players[ME];
  if (me.hand.length === 1) Encore.callEncore(G, ME); else preCalled = true;
  clearTimeout(catchTimer);
  Sfx.encore(); toast(tx('Zugabe! 🎤'), 1400);
  renderBar();
}
/** Du hast nur noch eine Karte und „Zugabe!“ vergessen: nach 3 s erwischt dich ein Gegner */
function armCatch() {
  clearTimeout(catchTimer); const my = gen;
  catchTimer = setTimeout(async () => {
    if (my !== gen || !G || G.winner != null) return;
    const me = G.players[ME]; if (me.hand.length !== 1 || me.called) return;
    const d = Encore.catchPlayer(G, ME); if (!d.length) return;
    const who = G.players.find(p => p.id !== ME);
    Sfx.bad(); toast(tx('{name}: „Erwischt!“ – du hast „Zugabe!“ vergessen. +2', { name: who.name }), 3000);
    await drawAnim(ME, d.length);
    if (G.winner != null) endRound();
  }, G.level === 'hard' ? 2000 : 3000);
}

// ---------- Computer-Gegner ----------
let botsRunning = false;
async function runBots() {
  if (botsRunning) return; botsRunning = true; const my = gen;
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
    Sfx.needle();
    await fly(cardHTML(c), chipRect(pid), slotRect(), { spin: 200, flip: true });
    if (my !== gen) return;
    if (r.ok) {
      renderTop(); land(c);
      const what = c.k === 'song' ? `<b>${esc(p.name)}</b>: ${esc(c.t)} – ${esc(c.a)}` : `<b>${esc(p.name)}</b>: ${esc(tx(ACT[c.type][1]))}`;
      status([what, ...(r.effects || []).map(e => esc(fx(e, pid)))].join(' · '));
      renderOpps(); showEffects(r.effects, pid);
      if (p.hand.length === 1) {   // Zugabe rufen – manchmal vergessen sie es
        if (G.R() < ({ easy: .25, normal: .15, hard: .05 })[p.bot]) p.forgot = true;
        else { Encore.callEncore(G, pid); Sfx.encore(); chipSay(pid, tx('Zugabe!'), 'enc'); }
      }
      if (r.won) return;
      renderAll(); await sleep(r.effects?.length ? 1100 : 750);   // Karte erst wirken lassen
    } else {
      Sfx.bad();
      const wrong = el(cardHTML(c, { cls: 'bad' })); wrong.style.position = 'absolute'; wrong.style.transform = 'rotate(-8deg) translate(-10px,6px)';
      $('#slot').appendChild(wrong);
      status(`<b>${esc(p.name)}</b> <span class="bad">${esc(tx('lag daneben'))}</span>: ${esc(tx('{t}: {y} · {g}', { t: c.t, y: c.y, g: tx(GENRE[c.g]) }))} · +2`);
      await sleep(1100); if (my !== gen) return;
      const wr = wrong.getBoundingClientRect(); wrong.remove();
      await fly(cardHTML(null, { back: true }), wr, chipRect(pid), { dur: 360 });
      await drawAnim(pid, r.penalty.length);
    }
  } else if (m.type === 'draw') {
    const before = p.hand.length, pend = G.pendingDraw;
    Encore.draw(G, pid);
    if (pend) { status(esc(tx('{name} zieht {n} Karten', { name: p.name, n: pend }))); chipSay(pid, '+' + pend, 'warn'); }
    await drawAnim(pid, p.hand.length - before);
    await sleep(350);
  } else {
    Encore.pass(G, pid);
    status(esc(tx('{name} passt', { name: p.name })));
    await sleep(600);
  }
}

// ---------- Rundenende ----------
const GOAL = 100;   // Spiel bis 100 Punkte (Konzept)
async function endRound() {
  if (!G || G.ended) return; G.ended = true;
  busy = true; clearTimeout(catchTimer); hidePickers();
  const my = gen;
  renderAll(); await sleep(700); if (my !== gen) return;
  const w = G.winner, pts = G.roundPoints || 0;
  match.totals[w] += pts;
  const iWon = w === ME, over = match.totals[w] >= GOAL;
  match.over = over;
  iWon ? Sfx.win() : Sfx.lose();
  $('#endEmoji').textContent = iWon ? '🏆' : G.players[w].emoji;
  $('#endTitle').textContent = over ? (iWon ? tx('Du gewinnst das Spiel!') : tx('{name} gewinnt das Spiel.', { name: G.players[w].name }))
    : iWon ? tx('Zugabe! Du gewinnst die Runde.') : tx('{name} gewinnt die Runde.', { name: G.players[w].name });
  $('#endAgain').textContent = over ? tx('Neues Spiel') : tx('Nächste Runde');
  $('#endGoal').textContent = over ? '' : tx('Gespielt wird bis {n} Punkte.', { n: GOAL });
  const right = G.log.filter(l => l.pid === ME && l.card.k === 'song' && G.level !== 'easy');
  $('#endText').textContent = [G.dry ? tx('Der Stapel ist leer – die wenigsten Karten gewinnen.') : '', tx('+{n} Punkte aus den Karten der anderen.', { n: pts }),
    right.length ? tx('Richtig eingeordnet: {r} von {n}', { r: right.filter(l => l.ok).length, n: right.length }) : ''].filter(Boolean).join(' ');
  $('#endList').innerHTML = G.players.map(p => ({ p, t: match.totals[p.id] })).sort((a, b) => b.t - a.t).map(({ p, t }) =>
    `<div class="${p.id === w ? 'win' : ''}"><span class="em">${p.emoji}</span><span class="who">${esc(p.id === ME ? tx('Du') : p.name)}
      <small>${p.id === w ? esc(tx('+{n} Punkte', { n: pts })) : esc(tx('{n} Karten übrig', { n: p.hand.length }))}</small>
      <i class="goal"><i style="width:${Math.min(100, t / GOAL * 100)}%"></i></i></span><b>${t}</b></div>`).join('');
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
$('#segOpps').onclick = e => { const b = e.target.closest('[data-opps]'); if (!b) return; opt.opps = +b.dataset.opps; LS.set('opps', opt.opps); renderHome(); };
$('#btnStart').onclick = () => startMatch().catch(err => { console.error(err); toast(tx('Karten konnten nicht geladen werden')); });
// Hand: antippen = wählen (nochmal = ablegen), über die Karten wischen/fahren = durchblättern, nach oben wischen = ablegen
(() => {
  const hand = $('#hand'), ids = () => [...hand.children].map(c => +c.dataset.id);
  hand.addEventListener('pointerdown', e => {
    if (!G || !hand.children.length || e.button > 0) return;
    try { hand.setPointerCapture(e.pointerId); } catch {}
    hand.classList.add("scrub");
    drag = { x0: e.clientX, y0: e.clientY, dy: 0, moved: false, flick: false, type: e.pointerType };
    setFocus(handIndexAt(e.clientX)); layoutHand();
  });
  hand.addEventListener('pointermove', e => {
    if (!G || !hand.children.length) return;
    if (!drag) { if (e.pointerType === 'mouse') setFocus(handIndexAt(e.clientX)); return; }
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) drag.moved = true;
    drag.dy = dy;
    // deutlich nach oben gezogen: Karte folgt dem Finger (Ablegen beim Loslassen)
    drag.flick = dy < -28 && Math.abs(dy) > Math.abs(dx) * 1.2;
    if (!drag.flick) setFocus(handIndexAt(e.clientX)); else layoutHand();
  });
  const end = e => {
    if (!drag) return;
    const d = drag, id = ids()[focus]; drag = null; hand.classList.remove('scrub');
    if (e.type === 'pointercancel' || id == null) { focus = null; layoutHand(); return; }
    if (d.flick && d.dy < -70) { focus = null; if (myTurn()) { sel = id; renderHand(); tryPlay(id); } else { layoutHand(); nope(id, busy ? null : tx('Warte, bis du dran bist')); } return; }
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
  const d = Encore.catchPlayer(G, pid); if (!d.length) return renderOpps();
  Sfx.good(); toast(tx('Erwischt! {name} zieht 2 Karten.', { name: p.name }));
  await drawAnim(pid, d.length);
};
$('#btnQuit').onclick = async () => { if (await ask(tx('Die Runde endet, die Punkte gehen verloren.'), tx('Beenden'), { title: tx('Spiel beenden?') })) goHome(); };
$('#endAgain').onclick = () => { $('#endDlg').close(); if (match.over) { match.round = 0; match.totals.fill(0); match.over = false; } newRound(); };
$('#endHome').onclick = () => { $('#endDlg').close(); goHome(); };
$('#endDlg').oncancel = e => e.preventDefault();
const openRules = () => $('#rulesDlg').showModal();
$('#btnRules').onclick = openRules;
$('#rulesDlg [data-close]').onclick = () => $('#rulesDlg').close();
$('#btnMusic').onclick = () => { opt.music = !opt.music; LS.set('music', opt.music); updMusicBtn(); if (!opt.music) Music.stop(); else if (G) Music.play([...G.pile].reverse().find(c => c.k === 'song')); };
addEventListener('resize', () => { if (G) layoutHand(); });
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
