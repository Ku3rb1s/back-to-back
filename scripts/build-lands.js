#!/usr/bin/env node
/* Back to Back (Encore) – Herkunftsland je Interpret (MusicBrainz „country“, ISO-Code wie GB, US, DE) auf alle Karten schreiben.
   Läuft nach build-cards.js und build-cats.js (die Dateien werden ergänzt, nicht neu gebaut). Zwischenstand: scripts/.cache/lands.json
   Je Kategorie: Kommt fast alles aus einem Land (≥ 60 %, z. B. K-Pop, Schlager), zählt „gleiches Land“ dort nicht (land: false).
   Aufruf: node scripts/build-lands.js */
const fs = require('fs'), path = require('path');
// jede Anfrage höchstens 20 s (mb.js wartet sonst ewig, wenn MusicBrainz nicht antwortet – dann wiederholt es von selbst)
const _fetch = globalThis.fetch;
globalThis.fetch = (u, o = {}) => _fetch(u, { ...o, signal: o.signal || AbortSignal.timeout(20000) });
const ROOT = path.join(__dirname, '..');
const { mbJson, normStr } = require(path.join(ROOT, '..', 'Gold-Record', 'scripts', 'mb.js'));
const cacheF = path.join(__dirname, '.cache', 'lands.json');
fs.mkdirSync(path.dirname(cacheF), { recursive: true });
const cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};
const save = () => fs.writeFileSync(cacheF, JSON.stringify(cache));
// Hauptinterpret: „Elton John & Dua Lipa“ → „Elton John“, „X feat. Y“ → „X“
const main = a => String(a || '').split(/\s+(?:feat\.?|ft\.?|featuring|x|&|and|with|vs\.?)\s+|,\s*/i)[0].trim();

const files = [path.join(ROOT, 'data', 'cards.json'), ...fs.readdirSync(path.join(ROOT, 'data', 'cats')).filter(f => f.endsWith('.json')).map(f => path.join(ROOT, 'data', 'cats', f))];
const data = files.map(f => ({ f, d: JSON.parse(fs.readFileSync(f, 'utf8')) }));

async function country(name) {
  const j = await mbJson('https://musicbrainz.org/ws/2/artist?fmt=json&limit=8&query=' + encodeURIComponent(`artist:"${name.replace(/"/g, '')}"`));
  const n = normStr(name);
  const cands = (j.artists || []).filter(a => normStr(a.name) === n || (a.aliases || []).some(x => normStr(x.name) === n));
  const best = (cands.length ? cands : []).sort((a, b) => (b.score || 0) - (a.score || 0))[0];
  return best?.country || '';
}

(async () => {
  const names = [...new Set(data.flatMap(({ d }) => d.cards.map(c => main(c.a))).filter(Boolean))];
  const todo = names.filter(n => !(n in cache));
  console.log(`${names.length} Interpreten, ${todo.length} noch nachzuschlagen`);
  let k = 0;
  for (const n of todo) {
    try { cache[n] = await country(n); } catch (e) { console.log('Fehler', n, e.message); continue; }
    if (++k % 25 === 0) { save(); process.stdout.write(`${k}/${todo.length}\r`); }
  }
  save();
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'cats.json'), 'utf8'));
  for (const { f, d } of data) {
    let n = 0; const by = {};
    for (const c of d.cards) { const l = cache[main(c.a)] || ''; if (l) { c.l = l; n++; by[l] = (by[l] || 0) + 1; } else delete c.l; }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    const share = top ? top[1] / Math.max(1, n) : 1, isCat = !!d.id;
    if (isCat) { d.land = share < .6 && n >= d.cards.length * .6; const e = list.cats.find(c => c.id === d.id); if (e) e.land = d.land; }
    fs.writeFileSync(f, JSON.stringify(d));
    console.log(`${(d.id || 'Mix').padEnd(10)} Land bei ${n}/${d.cards.length} · häufigstes ${top ? top[0] + ' ' + Math.round(share * 100) + ' %' : '–'}${isCat ? ' · Land zählt: ' + (d.land ? 'ja' : 'nein') : ''}`);
  }
  fs.writeFileSync(path.join(ROOT, 'data', 'cats.json'), JSON.stringify(list, null, 1));
  console.log('fertig');
})();
