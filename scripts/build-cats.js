#!/usr/bin/env node
/* Encore – Kategorie-Stapel wie die Kategorien von Needle Drop (plus Afro House, Afrobeats).
   Quelle der Songs: Needle Drop (../Musik-Quiz/data/cats/*.json – Titel, Interpret, Bekanntheit) bzw. Deezer-Redaktions-Playlists.
   Jahr je Song: geprüftes Jahr aus Gold Record → schon bekanntes MusicBrainz-Jahr (Gold Record, Older or Newer) → MusicBrainz-Anfrage → Jahr des Deezer-Albums.
   Bei neuen Songs (Deezer-Jahr ab 2019) genügt Deezer. Cover: Original-Cover aus Gold Record, sonst Deezer.
   Nur von einem Rechner in Deutschland bauen (Deezer-IDs sind je Land verschieden).
   Aufruf: node scripts/build-cats.js [id …]   →   data/cats/<id>.json und data/cats.json (Liste)
   Zwischenstand: scripts/.cache/cats-cache.json (abbrechen und neu starten geht) */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), ND = path.join(ROOT, '..', 'Musik-Quiz', 'data', 'cats'), GR = path.join(ROOT, '..', 'Gold-Record', 'data');
const { originalYear } = require(path.join(ROOT, '..', 'Gold-Record', 'scripts', 'mb.js'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJ = f => JSON.parse(fs.readFileSync(f, 'utf8'));

// Gruppen und Kategorien (Namen/Beschreibungen werden im Spiel mit tx() übersetzt)
const P = id => ({ playlist: id });
const B = { static: 'billions' };
const CATS = [
  ['decades', '60s', '60er', '', '#d4a017', [P(620264073), P(8962730322), P(8462280522), P(1437011185)]],
  ['decades', '70s', '70er', '', '#e08a1e'], ['decades', '80s', '80er', '', '#e043f5'], ['decades', '90s', '90er', '', '#7c4dff'],
  ['decades', '00s', '2000er', '', '#3b82f6'], ['decades', '10s', '2010er', '', '#10b981'], ['decades', '20s', '2020er', '', '#8ace00'],
  ['intl', 'pop', 'Pop', 'Chart-Pop von früher bis heute', '#ff6eb4'], ['intl', 'rap', 'Hip-Hop & Rap', 'US-Rap von den 90ern bis heute', '#f5b301'],
  ['intl', 'rnb', 'R&B', 'Klassiker aus den 90ern und 2000ern', '#a855f7'], ['intl', 'rock', 'Rock', 'Klassiker und große Hymnen', '#e11d1d'],
  ['intl', 'edm', 'EDM', 'Avicii, Guetta, Calvin Harris & Dance-Klassiker', '#5b5cf6'], ['intl', 'latin', 'Latin', 'Reggaeton und Latin-Hits', '#ff7a1a'],
  ['intl', 'kpop', 'K-Pop', 'BTS, BLACKPINK, Stray Kids & Co.', '#ff4fd8', [P(4096400722), P(10738561582), P(7482846624), P(12244134951)]],
  ['intl', 'country', 'Country', 'Von Dolly Parton bis Morgan Wallen', '#c58b4b', [P(1294431447), P(1130102843), P(1290569037)]],
  ['intl', 'indie', 'Indie', 'Arctic Monkeys, The Killers & Co.', '#4fb3a9', [P(2558779444), P(9372936102), P(2296059482)]],
  ['afro', 'afrohouse', 'Afro House', 'Tanzflächen-Hits mit Afro-Groove', '#d9772b', [P(12673058961)]],
  ['afro', 'afrobeats', 'Afrobeats', 'Burna Boy, Wizkid, Rema & Co.', '#22a06b', [P(3153080842), P(10759580842), P(13711170221), P(1440614715)]],
  ['de', 'derap', 'Deutschrap', 'Von den Klassikern bis heute', '#c81e4a'], ['de', 'depop', 'Deutsch-Pop', 'Deutschsprachige Pop-Hits', '#38bdf8'],
  ['special', 'film', 'Film & Serien', 'Soundtracks und Titelsongs', '#d62d3a'], ['special', 'disney', 'Disney', 'Die großen Disney-Songs im Original', '#2f6bff'],
  ['special', 'esc', 'Eurovision', 'Sieger und Fan-Lieblinge', '#9b5cf6'],
  ['special', 'christmas', 'Weihnachten', 'Last Christmas, All I Want for Christmas …', '#d9343b', [P(8454338222), P(1055602641), P(3773392382)]],
  ['special', 'love', 'Love Songs', 'Die großen Balladen', '#e0607e', [P(1311397405), P(8663763702), P(8403360702), P(8403350722), P(8777319042)]],
  ['special', 'party', 'Party-Hits', 'Was jede Party zum Kochen bringt', '#f59e0b', [P(2097558104), P(1977689462), P(13693477641), P(740966875)]],
  ['special', 'musical', 'Musicals', 'Broadway, Wicked, König der Löwen …', '#b45cff', [P(2311630002), P(13291055443), P(13353785503)]],
  ['special', 'billion', 'Billionärs Club', 'Über 1 Mrd. Spotify-Streams', '#e5a50a', [B]],
];
const PER_CAT = 200, PER_ARTIST = 4;   // im Spiel je Stufe: Leicht die bekanntesten 40 %, Normal 70 %, Schwer alle

const cacheF = path.join(__dirname, '.cache', 'cats-cache.json');
fs.mkdirSync(path.dirname(cacheF), { recursive: true });
const cache = fs.existsSync(cacheF) ? readJ(cacheF) : {};
const save = () => fs.writeFileSync(cacheF, JSON.stringify(cache));

// geprüfte Jahre und Original-Cover aus Gold Record
const grSongs = new Map(readJ(path.join(GR, 'songs.json')).songs.filter(s => !s.ya).map(s => [s.id, s]));
let grCovers = {}; try { grCovers = readJ(path.join(GR, 'covers.json')).covers || {}; } catch {}
// schon nachgeschlagene Originaljahre (MusicBrainz) aus Gold Record und Older or Newer – spart Anfragen
const mbKnown = {};
for (const f of [path.join(GR, 'mb-more.json'), path.join(GR, 'years.json'), path.join(ROOT, '..', 'Older-or-Newer', 'data', 'mb-years.json')]) {
  try { const d = readJ(f); for (const [k, v] of Object.entries(d.years || d)) if (v >= 1950 && !mbKnown[k]) mbKnown[k] = v; } catch {}
}

let lastDz = 0;
async function dz(p) {
  for (let i = 0; i < 6; i++) {
    const wait = lastDz + 120 - Date.now(); if (wait > 0) await sleep(wait); lastDz = Date.now();
    try {
      const d = await (await fetch('https://api.deezer.com' + p)).json();
      if (d?.error?.code === 4) { await sleep(5000); continue; }
      return d;
    } catch { await sleep(2000); }
  }
  return { error: 'x' };
}
async function playlistTracks(id) {
  const out = [];
  for (let index = 0; index < 600; index += 100) {
    const d = await dz(`/playlist/${id}/tracks?index=${index}&limit=100`);
    for (const t of d.data || []) out.push({ id: t.id, title: t.title, artist: t.artist?.name, rank: t.rank });
    if (!d.next) break;
  }
  return out;
}
const akey = a => String(a || '').toLowerCase().replace(/\s*(feat\.?|ft\.?|&|,| x | and ).*$/, '').trim();
const clean = t => String(t || '').replace(/\s*[([](feat\.?|ft\.|with|radio edit|remaster(ed)?|\d{4} remaster(ed)?|single version|from)[^)\]]*[)\]]/gi, '').replace(/\s+-\s+(radio edit|remaster(ed)?.*|single version)$/i, '').trim();

async function resolve(t) {
  if (cache[t.id]) return cache[t.id];
  const gr = grSongs.get(t.id);
  const d = await dz(`/track/${t.id}`);
  if (d.error || !d.id || !d.readable) return (cache[t.id] = { bad: true });
  const dzYear = parseInt(d.release_date || d.album?.release_date) || 0;
  let y = 0, src = '';
  if (gr) { y = gr.y; src = 'gr'; }
  else if (mbKnown[t.id] && (!dzYear || mbKnown[t.id] <= dzYear)) { y = mbKnown[t.id]; src = 'mb'; }
  else if (dzYear >= 2019) { y = dzYear; src = 'dz'; }
  else {
    try { const r = await originalYear(d.title, d.artist?.name || t.artist); if (r.year >= 1950 && (!dzYear || r.year <= dzYear)) { y = r.year; src = 'mb'; } } catch {}
    if (!y && dzYear) { y = dzYear; src = 'dz?'; }
  }
  const c = grCovers[t.id] || gr?.c || d.album?.md5_image || '';
  // voller Titel: Versionen wie „(… Remix)“ bleiben stehen (sonst stünde ein neuer Remix mit altem Titel da)
  return (cache[t.id] = { y, src, c, t: clean(d.title || d.title_short), a: d.artist?.name || t.artist });
}

(async () => {
  const only = process.argv.slice(2);
  const list = [];
  for (const [group, id, name, sub, color, src] of CATS) {
    if (only.length && !only.includes(id)) { const old = path.join(ROOT, 'data', 'cats', id + '.json'); if (fs.existsSync(old)) { const o = readJ(old); list.push({ id, group, name, sub, color, mode: o.mode, n: o.cards.length }); } continue; }
    let tracks = [];
    if (src) for (const s of src) {
      if (s.static === 'billions') tracks.push(...readJ(path.join(ND, '..', 'billions.json')).tracks.map(t => ({ ...t, rank: t.streams })));   // Needle Drop: Milliarden-Streams
      else tracks.push(...await playlistTracks(s.playlist));
    }
    else tracks = readJ(path.join(ND, id + '.json')).tracks;
    // bekannteste zuerst, je Interpret höchstens PER_ARTIST, doppelte Titel raus
    const seen = new Set(), per = new Map(), pick = [];
    for (const t of tracks.sort((a, b) => (b.rank || 0) - (a.rank || 0))) {
      const k = akey(t.artist), tk = k + '|' + clean(t.title).toLowerCase();
      if (seen.has(t.id) || seen.has(tk) || (per.get(k) || 0) >= PER_ARTIST) continue;
      seen.add(t.id); seen.add(tk); per.set(k, (per.get(k) || 0) + 1); pick.push(t);
      if (pick.length >= PER_CAT + 25) break;   // Reserve für Songs ohne Jahr/gesperrte
    }
    const cards = [], dec0 = { '60s': 1960, '70s': 1970, '80s': 1980, '90s': 1990, '00s': 2000, '10s': 2010, '20s': 2020 }[id];
    let n = 0;
    for (const t of pick) {
      const r = await resolve(t);
      if (++n % 25 === 0) { save(); process.stdout.write(`${id} ${n}/${pick.length}\r`); }
      if (r.bad || !r.y || r.y < 1950) continue;
      if (dec0 && (r.y < dec0 || r.y > dec0 + 9)) continue;   // Jahrzehnt-Stapel: nur Songs aus diesem Jahrzehnt (Remaster, Neuauflagen raus)
      cards.push({ i: t.id, t: r.t, a: r.a, y: r.y, c: r.c, f: Math.round((t.rank || 0) / 1e3) / 1e3, ...(r.src === 'dz?' ? { u: 1 } : {}) });
      if (cards.length >= PER_CAT) break;
    }
    save();
    const ys = cards.map(c => c.y).sort((a, b) => a - b), span = ys.length ? ys[Math.floor(ys.length * .9)] - ys[Math.floor(ys.length * .1)] : 0;
    // breite Kategorien: Nachbar-Jahrzehnt passt · Jahrzehnt-Stapel u. Ä.: Jahr ±2 · ganz aktuelle (Afro House …): gleiches Jahr
    const mode = span > 15 ? 'decade' : span > 5 ? 'year2' : 'year';
    fs.mkdirSync(path.join(ROOT, 'data', 'cats'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'data', 'cats', id + '.json'), JSON.stringify({ _hinweis: 'Erzeugt von scripts/build-cats.js – nicht von Hand ändern', built: new Date().toISOString().slice(0, 10), id, mode, cards }));
    const srcN = cards.reduce((o, c) => { const s = cache[c.i]?.src || '?'; o[s] = (o[s] || 0) + 1; return o; }, {});
    console.log(`${id.padEnd(10)} ${String(cards.length).padStart(3)} Karten · ${ys[0]}–${ys[ys.length - 1]} · ${mode} · Jahre ${JSON.stringify(srcN)}`);
    list.push({ id, group, name, sub, color, mode, n: cards.length });
  }
  const order = CATS.map(c => c[1]);
  list.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  fs.writeFileSync(path.join(ROOT, 'data', 'cats.json'), JSON.stringify({ _hinweis: 'Erzeugt von scripts/build-cats.js', built: new Date().toISOString().slice(0, 10), cats: list }, null, 1));
  console.log('fertig');
})();
