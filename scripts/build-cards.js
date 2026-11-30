#!/usr/bin/env node
/* Encore – Song-Karten aus den Songlisten von Gold Record bauen (geprüfte Jahre, Genres, Cover, Deezer-IDs).
   Nur bekannte Hits (gleiche Bekanntheit wie Gold Record: Deezer-Rang + Milliarden-Streams + geprüfte Hits),
   nur Songs mit geprüftem Jahr und bekanntem Genre, je Interpret höchstens 4 Karten.
   Aufruf: node scripts/build-cards.js   →   data/cards.json (Mix, 600 bekannteste) – Kategorie-Stapel: scripts/build-cats.js */
const fs = require('fs'), path = require('path');
const GR = path.join(__dirname, '..', '..', 'Gold-Record', 'data');
const read = f => JSON.parse(fs.readFileSync(path.join(GR, f), 'utf8'));

const songs = read('songs.json').songs;               // geprüfte Jahre
const genres = read('genres.json');                    // id → pop/rock/hiphop/dance/rnb/latin/…
const billions = new Set((read('billions.json').tracks || []).filter(t => t.streams).map(t => t.id));
let covers = {}; try { covers = read('covers.json').covers || {}; } catch {}
const GENRES = ['pop', 'rock', 'hiphop', 'dance', 'rnb'];
const { genreOf } = require('./genres');   // geprüfte Genres (Deezer-Album-Genres sind oft falsch)
const unchecked = [];
const newest = songs.reduce((m, s) => Math.max(m, s.y || 0), 0);

const score = s => (s.r || 0) / 1e6 + (billions.has(s.id) ? .35 : 0) + .1 - (!billions.has(s.id) && s.y >= newest - 1 ? .25 : 0);
const key = s => s.a.toLowerCase().replace(/\s*(feat\.?|ft\.?|&|,| x ).*$/, '').trim();

const pool = songs
  .filter(s => !s.ya && s.y >= 1955 && !s.de)
  .map(s => { const r = genreOf(s, genres[s.id]); return { ...s, g: r.g, gok: r.ok }; })
  .filter(s => GENRES.includes(s.g))
  .sort((a, b) => score(b) - score(a) || a.id - b.id);

const perArtist = new Map(), out = [];
for (const s of pool) {
  if (!s.gok) { unchecked.push(`${s.a} – ${s.t} (Deezer: ${s.g})`); continue; }   // nur Karten mit geprüftem Genre
  const k = key(s), n = perArtist.get(k) || 0;
  if (n >= 4) continue;
  perArtist.set(k, n + 1);
  out.push({ i: s.id, t: s.t, a: s.a, y: s.y, g: s.g, c: covers[s.id] || s.c, f: Math.round(score(s) * 1000) / 1000 });
  if (out.length >= 600) break;
}
const dec = {}; for (const c of out) { const d = Math.floor(c.y / 10) * 10; dec[d] = (dec[d] || 0) + 1; }
const gen = {}; for (const c of out) gen[c.g] = (gen[c.g] || 0) + 1;
fs.writeFileSync(path.join(__dirname, '..', 'data', 'cards.json'),
  JSON.stringify({ _hinweis: 'Erzeugt von scripts/build-cards.js aus den Gold-Record-Daten – nicht von Hand ändern', built: new Date().toISOString().slice(0, 10), cards: out }));
if (unchecked.length) console.log(`Ohne geprüftes Genre übersprungen (in scripts/genres.js eintragen):\n  ${unchecked.join('\n  ')}`);
console.log(`${out.length} Karten · Jahrzehnte ${JSON.stringify(dec)} · Genres ${JSON.stringify(gen)}`);
