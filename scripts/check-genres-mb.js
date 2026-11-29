#!/usr/bin/env node
/* Encore – Genres gegenprüfen mit MusicBrainz (Genres je Interpret, von der Community abgestimmt).
   Vergleicht mit scripts/genres.js und listet Abweichungen – entschieden wird von Hand in genres.js.
   Aufruf: node scripts/check-genres-mb.js   (Zwischenstand in scripts/.cache/mb-genres.json, ~1 Anfrage/s)
   Bericht: scripts/.cache/genres-report.txt */
const fs = require('fs'), path = require('path');
const { mbJson } = require(path.join(__dirname, '..', '..', 'Gold-Record', 'scripts', 'mb.js'));
const { ARTIST } = require('./genres');
const cards = require('../data/cards.json').cards;
const cacheF = path.join(__dirname, '.cache', 'mb-genres.json');
const cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};
// MusicBrainz-Genre → unsere fünf (ein Genre kann zu mehreren zählen, z. B. „dance-pop“)
const RULES = [
  ['hiphop', /hip hop|hip-hop|rap|trap|drill|g-funk|crunk/],
  ['rnb', /r&b|rhythm and blues|soul|funk|motown|new jack swing/],
  ['dance', /dance|house|techno|edm|electro|eurodance|disco|trance|big beat|drum and bass|dubstep|hi-nrg|electronic/],
  ['rock', /rock|metal|punk|grunge|britpop|emo|shoegaze/],
  ['pop', /pop|ballad|schlager|adult contemporary/],
];
const norm = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
async function lookup(name) {
  const q = `artist:"${name.replace(/"/g, '')}"`;
  const s = await mbJson('https://musicbrainz.org/ws/2/artist?fmt=json&limit=5&query=' + encodeURIComponent(q));
  const a = (s.artists || []).find(x => norm(x.name) === norm(name)) || (s.artists || [])[0];
  if (!a) return { id: null, genres: [] };
  const d = await mbJson(`https://musicbrainz.org/ws/2/artist/${a.id}?fmt=json&inc=genres`);
  return { id: a.id, name: a.name, genres: (d.genres || []).map(g => [g.name, g.count]) };
}
(async () => {
  const artists = [...new Set(cards.map(c => c.a))];
  let n = 0;
  for (const a of artists) {
    if (!(a in cache)) {
      // „A & B“ / „A feat. B“: den ersten Interpreten nehmen
      const main = a.split(/\s+(?:&|feat\.?|ft\.?|x|and)\s+/i)[0];
      try { cache[a] = await lookup(a); if (!cache[a].genres.length && main !== a) cache[a] = await lookup(main); }
      catch (e) { console.log('Fehler', a, e.message); continue; }
      if (++n % 20 === 0) { fs.writeFileSync(cacheF, JSON.stringify(cache)); console.log(n, '/', artists.length); }
    }
  }
  fs.writeFileSync(cacheF, JSON.stringify(cache));
  const out = [], none = [];
  let same = 0;
  for (const a of artists) {
    const g = cache[a]?.genres || [];
    if (!g.length) { none.push(a); continue; }
    const score = {};
    for (const [name, cnt] of g) for (const [k, re] of RULES) if (re.test(name)) score[k] = (score[k] || 0) + Math.max(1, cnt);
    const best = Object.entries(score).sort((x, y) => y[1] - x[1]);
    const mine = ARTIST[a];
    if (best[0] && best[0][0] === mine) { same++; continue; }
    out.push(`${a}: bei uns ${mine} · MusicBrainz ${best.map(([k, v]) => k + ' ' + v).join(', ') || '–'}  [${g.slice().sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0] + ' ' + x[1]).join(', ')}]`);
  }
  const rep = `Gleich: ${same} · Abweichend: ${out.length} · ohne Genre bei MusicBrainz: ${none.length}\n\nAbweichend:\n${out.join('\n')}\n\nOhne Genre:\n${none.join(', ')}\n`;
  fs.writeFileSync(path.join(__dirname, '.cache', 'genres-report.txt'), rep);
  console.log(rep.split('\n')[0]);
})();
