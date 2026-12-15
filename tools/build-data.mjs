// Superhero API verisinden kart verisini üretir ve görselleri indirir.
// Kullanım: node tools/build-data.mjs [--no-images]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MARVEL, DC, MCU, DCEU, XMEN_FILM, SPIDER_FILM, BATMAN_FILM, ARROWVERSE, EXCLUDE } from './curation.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'tools', 'all.cache.json');
const API = 'https://akabab.github.io/superhero-api/api/all.json';
const STATS = ['intelligence', 'strength', 'speed', 'durability', 'power', 'combat'];
// Genel güç puanı ağırlıkları (toplam 1)
const W = { intelligence: 0.12, strength: 0.18, speed: 0.14, durability: 0.18, power: 0.22, combat: 0.16 };

let all;
if (fs.existsSync(CACHE)) all = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
else {
  all = await (await fetch(API)).json();
  fs.writeFileSync(CACHE, JSON.stringify(all));
}

const problems = [];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function resolve(spec, publisher) {
  const [left, display] = spec.split('=');
  const [name, id] = left.split('#');
  const hits = all.filter((h) => h.name === name && (!id || h.id === Number(id)));
  if (hits.length === 0) return problems.push(`BULUNAMADI: ${spec}`), null;
  if (hits.length > 1) return problems.push(`BELİRSİZ (id ver): ${spec} -> ${hits.map((h) => h.id)}`), null;
  const h = hits[0];
  if (!STATS.every((k) => typeof h.powerstats[k] === 'number' && h.powerstats[k] > 0))
    return problems.push(`STAT EKSİK: ${spec}`), null;
  if (!h.images?.md) return problems.push(`GÖRSEL YOK: ${spec}`), null;
  return { h, apiName: name, name: display || name, publisher };
}

const seen = new Set();
const entries = [];
for (const [list, pub] of [[MARVEL, 'marvel'], [DC, 'dc']]) {
  for (const spec of list) {
    const r = resolve(spec, pub);
    if (!r || seen.has(r.h.id)) continue;
    seen.add(r.h.id);
    r.curated = true;
    entries.push(r);
  }
}
// Küratörlü listelerin dışında kalan, verisi tam tüm Marvel/DC karakterleri de eklenir.
const usedNames = new Set(entries.map((e) => e.publisher + ':' + e.name));
for (const h of all) {
  const pub = { 'Marvel Comics': 'marvel', 'DC Comics': 'dc' }[h.biography.publisher];
  if (!pub || seen.has(h.id) || EXCLUDE.includes(h.name)) continue;
  if (!STATS.every((k) => typeof h.powerstats[k] === 'number' && h.powerstats[k] > 0) || !h.images?.md) continue;
  let name = h.name;
  if (usedNames.has(pub + ':' + name)) name = `${h.name} (${(h.biography.fullName || '#' + h.id).split(' ')[0]})`;
  usedNames.add(pub + ':' + name);
  seen.add(h.id);
  entries.push({ h, apiName: h.name, name, publisher: pub, curated: false });
}

// Puan: ağırlıklı ortalama, bir ondalık; eşitlikler deterministik olarak ayrılır.
for (const e of entries) {
  e.raw = STATS.reduce((s, k) => s + e.h.powerstats[k] * W[k], 0);
  e.sum = STATS.reduce((s, k) => s + e.h.powerstats[k], 0);
}
entries.sort((a, b) => b.raw - a.raw || b.sum - a.sum || a.h.id - b.h.id);
const used = new Set();
let shifted = 0;
for (const e of entries) {
  let t = Math.round(e.raw * 10);
  if (used.has(t)) shifted++;
  while (used.has(t)) t--;
  used.add(t);
  e.score = t / 10;
}

const tagLists = { mcu: [MCU, 'marvel'], xmen: [XMEN_FILM, 'marvel'], spider: [SPIDER_FILM, 'marvel'], dceu: [DCEU, 'dc'], batman: [BATMAN_FILM, 'dc'], arrow: [ARROWVERSE, 'dc'] };
const tagsOf = new Map(entries.map((e) => [e, [e.publisher]]));
for (const [tag, [list, pub]] of Object.entries(tagLists)) {
  for (const n of list) {
    // Aynı isimli birden çok kayıt varsa küratörlü (asıl) olan etiketlenir.
    const hits = entries.filter((e) => e.publisher === pub && e.apiName === n);
    const pick = hits.find((e) => e.curated) || hits[0];
    if (!pick) problems.push(`${tag.toUpperCase()} listesinde ama havuzda yok: ${n}`);
    else tagsOf.get(pick).push(tag);
  }
}
let chars = entries.map((e) => ({
  id: e.h.id,
  name: e.name,
  real: e.h.biography.fullName || '',
  pub: e.publisher,
  tags: tagsOf.get(e),
  score: e.score,
  stats: STATS.map((k) => e.h.powerstats[k]),
  img: `img/cards/${e.h.id}-${slug(e.name)}.jpg`,
  src: e.h.images.md,
}));

// Doğrulama: eşit puan yok, 0-100 aralığı
const scores = chars.map((c) => c.score);
if (new Set(scores).size !== scores.length) throw new Error('Eşit puanlı karakter var!');
if (scores.some((s) => s <= 0 || s > 100)) throw new Error('Puan aralık dışı!');

// Görseller: ham hali tools/raw-img'e iner (yeniden denemeli), sonra Python ile küçültülür.
const RAW = path.join(ROOT, 'tools', 'raw-img');
fs.mkdirSync(RAW, { recursive: true });
const rawOf = (c) => path.join(RAW, path.basename(c.img));
async function download(c) {
  const out = rawOf(c);
  if (fs.existsSync(out) && fs.statSync(out).size > 1000) return;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(c.src);
      if (!res.ok) throw new Error(res.status);
      fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (e) {
      if (i === 3) problems.push(`GÖRSEL İNDİRİLEMEDİ: ${c.name} (${e.message})`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
const queue = [...chars];
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await download(queue.shift()); }));

// Yer tutucu ("görsel yok") resimleri ele: birden fazla karakterde birebir aynı dosya.
const byHash = new Map();
for (const c of chars) {
  if (!fs.existsSync(rawOf(c))) { c.drop = true; continue; }
  const hsh = crypto.createHash('md5').update(fs.readFileSync(rawOf(c))).digest('hex');
  byHash.set(hsh, [...(byHash.get(hsh) || []), c]);
}
for (const group of byHash.values())
  if (group.length > 1) for (const c of group) { c.drop = true; problems.push(`YER TUTUCU GÖRSEL, çıkarıldı: ${c.name}`); }
chars = chars.filter((c) => !c.drop);
execFileSync('python', [path.join(ROOT, 'tools', 'optimize-images.py'), ...chars.map((c) => path.basename(c.img))], { stdio: 'inherit' });

const out = chars.map(({ src, ...c }) => c);
fs.writeFileSync(
  path.join(ROOT, 'data', 'characters.js'),
  `// OTOMATİK ÜRETİLDİ: node tools/build-data.mjs — elle düzenleme.\n// Kaynak: Superhero API (akabab.github.io/superhero-api). stats: [zeka, kuvvet, hız, dayanıklılık, güç, dövüş]\nexport const CHARACTERS = ${JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{')};\n`
);

const count = (t) => chars.filter((c) => c.tags.includes(t)).length;
console.log(`toplam ${chars.length} | ` + ['marvel', 'dc', ...Object.keys(tagLists)].map((t) => `${t} ${count(t)}`).join(' | '));
console.log(`eşitlik nedeniyle kaydırılan: ${shifted} | en yüksek: ${chars[0].name} ${chars[0].score} | en düşük: ${chars.at(-1).name} ${chars.at(-1).score}`);
console.log(problems.length ? 'SORUNLAR:\n' + problems.join('\n') : 'sorun yok');
