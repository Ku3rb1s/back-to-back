/* Encore – „Mit Freunden“: Lobby und Tisch über einen Raum auf dem Server (Spiele-Hub/worker/encore-room.js).
   Der Raum hält Stapel und Hände und prüft die Züge. Hier kommt nur der eigene Stand an (eigene Hand, von den anderen die Anzahl);
   jeder Zug kommt als Ereignis und wird mit denselben Animationen wie im Solo-Spiel gezeigt (js/game.js). */
const Net = (() => {
  const API = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && LS.get('api', null)) || 'https://jukebox-sync.ku3rb1s.workers.dev';
  const S = { on: false, code: null, host: 0, seats: [], opt: null, phase: null };
  let ws = null, retry = 0, retryT = 0, pingT = 0, opened = false, queue = [], running = false, turnT = 0, lastTurn = -1;

  const me = () => { const p = (typeof Profile !== 'undefined' && Profile.get?.()) || {}; return { name: p.name || LS.get('name', ''), emoji: p.emoji || '🙂' }; };
  const isHost = () => S.on && S.host === ME;
  const roomLink = code => `${location.origin}${location.pathname}#raum=${code}`;
  const setHash = code => { try { history.replaceState(null, '', code ? '#raum=' + code : location.pathname + location.search); } catch {} };

  // ---------- Verbindung ----------
  function connect() {
    clearTimeout(retryT);
    const saved = LS.get('room', null);
    const sock = ws = new WebSocket(API.replace(/^http/, 'ws') + '/enc/ws/' + S.code);
    sock.onopen = () => {
      if (sock !== ws) return;
      opened = true; retry = 0;
      sock.send(JSON.stringify({ t: 'hello', ...me(), token: saved?.code === S.code ? saved.token : undefined }));
      clearInterval(pingT); pingT = setInterval(() => { if (sock.readyState === 1) sock.send('{"t":"ping"}'); }, 25000);
    };
    sock.onmessage = e => { if (sock !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
    sock.onclose = () => {
      if (sock !== ws || !S.on) return;
      clearInterval(pingT);
      if (!opened && retry >= 2) { toast(tx('Raum nicht gefunden')); return stop(); }
      // Verbindung weg (Funkloch, Handy gesperrt): neu verbinden – der Raum kennt uns am Token wieder
      retry++; if (retry === 2) toast(tx('Verbindung weg – verbinde neu …'), 2500);
      retryT = setTimeout(connect, Math.min(8000, 400 * 2 ** retry));
    };
  }
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); else if (S.on) { busy = false; G && renderAll(); toast(tx('Keine Verbindung')); } }
  function stop() {
    S.on = false; S.code = null; clearTimeout(retryT); clearInterval(pingT); queue = [];
    const w = ws; ws = null; try { w?.close(); } catch {}
    setHash(null); goHome();
  }

  // ---------- Nachrichten vom Raum ----------
  /** Gleiche Namen im Raum durchnummerieren („Lena“, „Lena 2“) – jeder sieht dieselbe Zuordnung (nach Platz) */
  function uniqueNames(list) {
    if (!Array.isArray(list)) return;
    const seen = {};
    for (const p of list) { if (!p || !p.name) continue; const k = p.name.trim().toLowerCase(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) p.name = `${p.name} ${seen[k]}`; }
  }
  function onMsg(m) {
    if (m.t === 'pong') return;
    uniqueNames(m.seats); uniqueNames(m.view?.players);
    if (m.t === 'welcome') { ME = m.me; LS.set('room', { code: m.code, token: m.token }); setHash(m.code); return; }
    if (m.t === 'err') return onErr(m);
    queue.push(m); pump();
  }
  function onErr(m) {
    const msg = { started: tx('In diesem Raum läuft schon ein Spiel.'), full: tx('Der Raum ist voll.'), gone: tx('Den Raum gibt es nicht mehr.'),
      kicked: tx('Du bist nicht mehr im Raum.'), name: tx('Gib zuerst deinen Namen ein.'), few: tx('Es braucht mindestens zwei Spieler.'),
      cards: tx('Karten konnten nicht geladen werden') }[m.e];
    if (m.e === 'nope') { busy = false; renderAll(); return nope(m.id, tx('Passt nicht')); }
    if (msg) toast(msg, 3200);
    if (['started', 'full', 'gone', 'kicked', 'name'].includes(m.e)) { LS.set('room', null); stop(); if (m.e === 'name') openFriends(S.code); }
  }
  async function pump() {
    if (running) return; running = true;
    try {
      while (queue.length) {
        const m = queue.shift();
        try { await apply(m); } catch (e) { console.error(e); if (m.view) { G = toG(m.view); busy = false; renderAll(); } }
      }
    } finally { running = false; }
  }
  const toG = v => v && ({ ...v, draw: { length: v.drawN }, seen: { [v.me]: v.seen }, log: [],
    players: v.players.map(p => ({ ...p, hand: Array.isArray(p.hand) ? p.hand : Array(p.hand).fill(null), forgot: p.catchable })) });
  const setMatch = mt => { if (mt) match = { ...mt, me: me() }; };

  async function apply(m) {
    if (m.t === 'state') {
      Object.assign(S, { phase: m.phase, host: m.host, seats: m.seats, opt: m.opt }); ME = m.me;
      if (m.phase === 'lobby') return showLobby();
      setMatch(m.match);
      return enterTable(m.view);
    }
    if (!G && m.t !== 'state') return;
    if (m.t === 'upd') {
      S.seats = m.seats; S.host = m.host; setMatch(m.match); G = toG(m.view);
      if ($('#endDlg').open) Net.endButtons(match?.over);   // Gastgeber gewechselt, während das Ergebnis offen ist
      busy = false; renderAll(); return;   // auch die Antwort auf einen nicht angenommenen Zug
    }
    // ein Zug: neuen Stand übernehmen und den Zug genauso zeigen wie im Solo-Spiel
    const ev = m.ev, my = gen;
    if (ev.k === 'play' && ev.pid === ME) {
      const node = $(`#hand .card[data-id="${ev.card.id}"]`), hidden = isHidden(ev.card);
      const from = node ? node.getBoundingClientRect() : (() => { const h = $('#hand').getBoundingClientRect(); return new DOMRect(h.left + h.width / 2 - 40, h.top, 80, 120); })();
      G = toG(m.view); setMatch(m.match);
      await showMyPlay(ev.card, ev, from, hidden, node);
    } else {
      G = toG(m.view); setMatch(m.match);
      if (ev.k === 'play') { busy = true; await animOppPlay(ev.pid, ev.card, ev); }
      else if (ev.k === 'draw') { busy = true; if (ev.pid === ME) { if (await showMyDraw(ev.cards, ev.pend, ev.skip)) return; } else await animOppDraw(ev.pid, ev.cards, ev.pend, ev.skip); }
      else if (ev.k === 'pass') { if (ev.pid !== ME) await animOppPass(ev.pid); else status('&nbsp;'); }
      else if (ev.k === 'encore') { if (ev.pid !== ME) { Sfx.encore(); chipSay(ev.pid, tx('Zugabe!'), 'enc'); } else preCalled = false; renderOpps(); }
      else if (ev.k === 'catch') {
        if (ev.victim === ME) { Sfx.bad(); toast(tx('{name}: „Erwischt!“ – du hast „Zugabe!“ vergessen. +2', { name: G.players[ev.by].name }), 3000); }
        else { Sfx.good(); toast(ev.by === ME ? tx('Erwischt! {name} zieht 2 Karten.', { name: G.players[ev.victim].name }) : tx('{a} erwischt {b}: +2', { a: G.players[ev.by].name, b: G.players[ev.victim].name })); }
        busy = true; await drawAnim(ev.victim, ev.cards);
      } else if (ev.k === 'round') { busy = false; return endRound(); }
    }
    if (my !== gen || ev.k === 'round') return;
    busy = false; renderAll();
    turnStatus();
  }
  /** wer ist dran? – erst nach einer kurzen Pause, damit man sieht, was eben passiert ist */
  function turnStatus() {
    clearTimeout(turnT);
    if (!G || G.winner != null) return;
    const txt = $('#status').textContent.trim();
    const changed = G.turn !== lastTurn; lastTurn = G.turn;
    if (G.turn === ME) { if (!txt || /…$/.test(txt)) status(esc(tx('Du bist dran.'))); if (changed) Sfx.tap(); return; }
    turnT = setTimeout(() => { if (!running && G && G.turn !== ME && G.winner == null && !queue.length) status(esc(tx('{name} ist dran …', { name: G.players[G.turn].name }))); }, 1300);
  }

  // ---------- Tisch ----------
  function enterTable(view) {
    gen++; busy = false; sel = null; newId = null; preCalled = false; clearTimeout(catchTimer);
    G = toG(view);
    if ($('#endDlg').open) $('#endDlg').close();
    document.body.classList.add('playing');
    $('#home').classList.add('hidden'); $('#lobby').classList.add('hidden'); $('#table').classList.remove('hidden'); $('#btnQuit').classList.remove('hidden');
    hidePickers(); renderTop(true); renderAll();
    const start = !G.moves;   // sonst: wieder eingestiegen mitten in der Runde
    status(G.turn === ME ? (start ? tx('Du fängst an – tipp eine Karte an.') : tx('Du bist dran.')) : start ? tx('{name} fängt an.', { name: G.players[G.turn].name }) : tx('{name} ist dran …', { name: G.players[G.turn].name }));
    lastTurn = G.turn;
    Music.play(Encore.top(G));
    if (G.winner != null) endRound();
  }

  // ---------- Lobby ----------
  function showLobby() {
    gen++; G = null; busy = false; Music.stop(); hidePickers();
    if ($('#endDlg').open) $('#endDlg').close();
    document.body.classList.remove('playing');
    $('#home').classList.add('hidden'); $('#table').classList.add('hidden'); $('#lobby').classList.remove('hidden'); $('#btnQuit').classList.add('hidden');
    if ($('#qrBox').dataset.code !== S.code) $('#qrBox').classList.add('hidden');   // anderer Raum: alten QR-Code nicht zeigen
    $('#roomCode').innerHTML = [...S.code].map(c => `<b>${esc(c)}</b>`).join('');
    $('#roomCode').setAttribute('aria-label', tx('Code') + ' ' + [...S.code].join(' '));
    const host = isHost(), hostSeat = S.seats[S.host];
    $('#lobbyN').textContent = `${S.seats.length}/6`;
    // Spieler als Plätze (3 je Reihe): Avatar, Name, Rolle; Gastgeber füllt einen freien Platz mit „+ Computer“
    const COLS = ['#22d3c5', '#ff5fb0', '#a78bfa', '#facc15', '#38bdf8', '#22d3c5'];
    const used = S.seats.length + (host && S.seats.length < 6 ? 1 : 0), shown = Math.min(6, Math.max(3, Math.ceil(used / 3) * 3));
    $('#seats').innerHTML = Array.from({ length: shown }, (_, i) => {
      const s = S.seats[i];
      if (s) return `<div class="seat ${i === ME ? 'me' : ''} ${s.on ? '' : 'off'}" style="--sc:${COLS[i]}">
        <span class="av">${esc(s.emoji)}${i === S.host ? '<span class="crown" aria-hidden="true">♛</span>' : ''}</span>
        <b>${esc(s.name)}</b><small>${esc(i === ME ? tx('du') : s.bot ? tx('Computer') : !s.on ? tx('ohne Verbindung') : i === S.host ? tx('Gastgeber') : '')}</small>
        ${host && i !== ME ? `<button class="seat-x" data-remove="${i}" aria-label="${esc(tx('Entfernen') + ' ' + s.name)}"><svg class="ic"><use href="#i-x"/></svg></button>` : ''}</div>`;
      if (i === S.seats.length && host) return `<button class="seat add" data-bot type="button"><span class="av">+</span><b>${esc(tx('Computer'))}</b><small>${esc(tx('dazunehmen'))}</small></button>`;
      return `<div class="seat free" aria-hidden="true"><span class="av"></span><b>${esc(tx('frei'))}</b><small></small></div>`;
    }).join('');
    // Stufe und Hausregeln: der Gastgeber stellt ein, die anderen sehen eine ruhige Zusammenfassung
    const o = $('#lobbyOpts');
    o.querySelectorAll('[data-level]').forEach(b => { b.classList.toggle('on', b.dataset.level === S.opt.level); b.disabled = !host; });
    const r = { ...Encore.RULES, ...S.opt.rules };
    o.querySelectorAll('[data-rule]').forEach(i => { i.checked = !!r[i.dataset.rule]; i.disabled = !host; });
    const ch = Object.keys(Encore.RULES).filter(k => r[k] !== Encore.RULES[k]).length;
    o.querySelector('.house small').textContent = ch ? tx('{n} geändert', { n: ch }) : tx('Standard');
    $('#lobbyOptsBox').classList.toggle('hidden', !host);
    $('#lobbySum').classList.toggle('hidden', host);
    if (!host) {
      const lv = $(`#segLevel [data-level="${S.opt.level}"]`), lvT = lv ? [...lv.childNodes].map(n => n.textContent.trim()).filter(Boolean).join(' · ') : S.opt.level;
      const on = [...document.querySelectorAll('#house [data-rule]')].filter(i => r[i.dataset.rule]).map(i => i.closest('.hrow').querySelector('b').textContent);
      $('#lobbySum').innerHTML = `<div class="row"><span><small>${esc(tx('Stufe'))}</small><b>${esc(lvT)}</b></span></div>
        <div class="row"><span><small>${esc(tx('Hausregeln'))}</small><b>${esc(ch ? (on.join(' · ') || '–') : tx('Standard'))}</b></span></div>`;
    }
    $('#btnLobbyStart').classList.toggle('hidden', !host);
    $('#btnLobbyStart').disabled = S.seats.length < 2;
    $('#btnLobbyStart').textContent = S.seats.length < 2 ? tx('Spiel starten') : tx('Spiel starten') + ' · ' + tx('{n} Spieler', { n: S.seats.length });
    $('#lobbyWait').classList.toggle('hidden', host && S.seats.length >= 2);
    $('#lobbyWaitT').textContent = host ? tx('Warte auf Mitspieler – oder nimm Computer-Gegner dazu.') : tx('Warte, bis {name} das Spiel startet …', { name: hostSeat?.name || '' });
  }
  // Stufe und Hausregeln einmal aus der Startseite übernehmen (gleiche Knöpfe, schon übersetzt)
  function buildLobbyOpts() {
    const o = $('#lobbyOpts');
    const h = document.createElement('div'); h.className = 'opt-h'; h.textContent = tx('Stufe');
    const seg = $('#segLevel').cloneNode(true); seg.removeAttribute('id');
    const house = $('#house').cloneNode(true); house.removeAttribute('id'); house.querySelector('#houseSum').removeAttribute('id');
    o.append(h, seg, house);
    seg.onclick = e => { const b = e.target.closest('[data-level]'); if (b && isHost()) { Sfx.tap(); send({ t: 'opt', level: b.dataset.level }); } };
    house.onchange = e => { const i = e.target.closest('[data-rule]'); if (i && isHost()) { Sfx.tap(); send({ t: 'opt', rules: { ...Encore.RULES, ...S.opt.rules, [i.dataset.rule]: i.checked } }); } };
  }

  // ---------- Beitreten ----------
  function openFriends(code = '') {
    $('#fName').value = me().name; $('#fCode').value = code || ''; codeCells();
    $('#fAv').textContent = me().emoji;
    $('#friendsDlg').showModal();
    if (!me().name) $('#fName').focus();
  }
  /** Code-Eingabe: 5 Felder zeigen, was im (unsichtbaren) Feld steht */
  function codeCells() {
    const v = $('#fCode').value, focused = document.activeElement === $('#fCode');
    [...$('#friendsDlg .cells').children].forEach((c, i) => { c.textContent = v[i] || ''; c.classList.toggle('cur', focused && i === Math.min(v.length, 4)); });
    $('#btnJoin').disabled = v.length !== 5;
  }
  function saveName() {
    const n = $('#fName').value.replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!n) { $('#fName').focus(); toast(tx('Gib zuerst deinen Namen ein.')); return null; }
    LS.set('name', n);
    if (typeof Profile !== 'undefined' && !Profile.get().name) Profile.set({ name: n });   // noch kein Jukebox-Profil: Namen dort merken
    return n;
  }
  function join(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) { toast(tx('Der Code hat 5 Zeichen.')); return; }
    Sfx.unlock(); Music.unlock();
    if (ws) { const w = ws; ws = null; try { w.close(); } catch {} }
    Object.assign(S, { on: true, code, phase: null }); opened = false; retry = 0; queue = [];
    $('#friendsDlg').open && $('#friendsDlg').close();
    connect();
  }
  async function create() {
    if (!saveName()) return;
    const b = $('#btnCreate'); b.disabled = true;
    try {
      const r = await fetch(API + '/enc/room', { method: 'POST' });
      const j = await r.json();
      if (!r.ok || !j.code) throw new Error(j.error || r.status);
      LS.set('room', null); join(j.code);
    } catch (e) { toast(String(e.message) === 'limit' ? tx('Heute wurden hier zu viele Räume erstellt.') : tx('Keine Verbindung')); }
    finally { b.disabled = false; }
  }

  // QR-Code (qrcode-generator 1.4.4, MIT, Kazuhiko Arase – liegt im Spiel selbst, kein fremder Server)
  let qrLib = null;
  const loadQr = () => qrLib ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'js/qrcode.min.js?v=1';
    s.onload = () => res(window.qrcode); s.onerror = () => { qrLib = null; rej(new Error('qr')); };
    document.head.appendChild(s);
  });

  // ---------- Bedienung ----------
  $('#btnFriends').onclick = () => openFriends();
  $('#friendsDlg').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === $('#friendsDlg')) $('#friendsDlg').close(); });
  $('#btnCreate').onclick = create;
  $('#btnJoin').onclick = () => { if (saveName()) join($('#fCode').value); };
  $('#fCode').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); codeCells(); };
  $('#fCode').onfocus = $('#fCode').onblur = codeCells;
  $('#fCode').onkeydown = e => { if (e.key === 'Enter') $('#btnJoin').click(); };
  $('#btnQr').onclick = async () => {
    const box = $('#qrBox'), open = box.classList.toggle('hidden') === false;
    $('#btnQr').setAttribute('aria-expanded', String(open));
    if (open && box.dataset.code !== S.code) {
      try { const qrcode = await loadQr(); const q = qrcode(0, 'M'); q.addData(roomLink(S.code)); q.make(); $('#qrImg').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); box.dataset.code = S.code; }
      catch { box.classList.add('hidden'); toast(tx('Keine Verbindung')); }
    }
  };
  $('#seats').onclick = e => {
    const b = e.target.closest('[data-remove]'); if (b) return send({ t: 'remove', pid: +b.dataset.remove });
    if (e.target.closest('[data-bot]')) { Sfx.tap(); send({ t: 'bot' }); }
  };
  $('#btnLobbyStart').onclick = () => { Sfx.unlock(); Music.unlock(); send({ t: 'start' }); };
  $('#btnLobbyLeave').onclick = async () => { if (await ask(tx('Du kannst mit dem Code jederzeit wieder beitreten, solange das Spiel nicht läuft.'), tx('Verlassen'), { title: tx('Raum verlassen?') })) leave(); };
  $('#btnShare').onclick = async () => {
    const url = roomLink(S.code), text = tx('Spiel Back to Back mit mir – Raum {code}', { code: S.code });
    try { if (navigator.share) return await navigator.share({ title: 'Back to Back', text, url }); } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast(tx('Link kopiert')); } catch { toast(url, 5000); }
  };
  function leave() { send({ t: 'leave' }); LS.set('room', null); stop(); }

  // Link mit #raum=CODE: beitreten (mit gespeichertem Token = wieder einsteigen, z. B. nach dem Neuladen)
  function fromHash() {
    const m = location.hash.match(/raum=([A-Za-z0-9]{5})/); if (!m) return;
    const code = m[1].toUpperCase();
    if (S.on && S.code === code) return;
    const saved = LS.get('room', null);
    if (saved?.code === code || me().name) join(code); else openFriends(code);
  }
  addEventListener('hashchange', fromHash);
  buildLobbyOpts();
  fromHash();

  return {
    get on() { return S.on; },
    send, leave,
    /** Rundenende im Raum: der Gastgeber entscheidet, wie es weitergeht */
    endButtons(over) {
      const host = isHost();
      $('#endAgain').textContent = host ? (over ? tx('Neues Spiel') : tx('Nächste Runde')) : tx('Warte auf {name} …', { name: S.seats[S.host]?.name || '' });
      $('#endAgain').disabled = !host;
      $('#endHome').textContent = host ? tx('Zur Lobby') : tx('Verlassen');
    },
    endAgain() { if (isHost()) send({ t: 'next' }); },
    async endHome() {
      if (isHost()) return send({ t: 'lobby' });
      $('#endDlg').close(); const my = gen;
      // Abbrechen: Ergebnis nur wieder zeigen, wenn inzwischen keine neue Runde läuft
      if (await ask(tx('Ein Computer-Gegner spielt für dich weiter.'), tx('Verlassen'), { title: tx('Raum verlassen?') })) leave(); else if (my === gen && G?.winner != null) $('#endDlg').showModal();
    },
  };
})();
