import { CHARACTERS } from '../data/characters.js';
import * as E from './engine.js';

const BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
const KEY = 'heroAuction.v3';
const STAT_LABELS = ['Zeka', 'Kuvvet', 'Hız', 'Dayanıklılık', 'Güç', 'Dövüş'];
const PUB = { marvel: 'MARVEL', dc: 'DC' };
const SOURCE_URL = 'https://akabab.github.io/superhero-api/';
const SOURCE_DB = 'https://www.superherodb.com/';

let root;
const ui = {
  screen: 'home',
  universes: ['marvel', 'dc'],
  hidden: true,
  count: 2,
  names: ['', '', '', '', ''],
  game: null,
  amount: 0,
  amountKey: '',
  dealt: null, // animasyonu oynatılmış kart
  sheet: null, // {type:'player', index} | {type:'quit'} | {type:'help'}
  error: '',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => n.toFixed(1);
const rarity = (score) => (score >= 85 ? 'legend' : score >= 70 ? 'epic' : score >= 50 ? 'rare' : 'common');
const coin = (n) => `<span class="money"><i class="coin"></i>${n}</span>`;
const uniName = (id) => E.UNIVERSES.find((u) => u.id === id)?.name ?? id;
const pool = () => E.poolFor(ui.universes, CHARACTERS);
// Güçler görünür mü? (gizli modda yalnızca sonuç ekranında)
const revealed = () => ui.screen === 'results' || !ui.game?.hidden;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ game: ui.game, universes: ui.universes, hidden: ui.hidden, count: ui.count, names: ui.names }));
  } catch {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!d) return;
    const known = E.UNIVERSES.map((u) => u.id);
    if (Array.isArray(d.universes)) {
      const u = d.universes.filter((x) => known.includes(x));
      if (u.length) ui.universes = u;
    }
    if (typeof d.hidden === 'boolean') ui.hidden = d.hidden;
    if (d.count >= E.MIN_PLAYERS && d.count <= E.MAX_PLAYERS) ui.count = d.count;
    if (Array.isArray(d.names)) ui.names = ui.names.map((_, i) => String(d.names[i] || ''));
    // Kayıtlı oyun yalnızca tüm kartları hâlâ veride varsa geri yüklenir.
    const g = d.game;
    if (g && Array.isArray(g.players) && Array.isArray(g.universes) && [...g.deck, ...(g.card ? [g.card] : []), ...g.players.flatMap((p) => p.cards)].every((id) => BY_ID.has(id))) ui.game = g;
  } catch {}
}

/* ---------- Parçalar ---------- */
function cardHTML(id, { deal = false, stamp = '' } = {}) {
  const c = BY_ID.get(id);
  const show = revealed();
  return `<article class="card ${c.pub}${show ? ` r-${rarity(c.score)}` : ''}${deal ? ' deal' : ''}" aria-label="${esc(c.name)}${show ? `, güç ${fmt(c.score)}` : ''}">
    <img src="${c.img}" alt="${esc(c.name)}" width="320" height="480" draggable="false">
    <span class="score${show ? '' : ' secret'}">${show ? fmt(c.score) : '?'}</span>
    <span class="pub">${PUB[c.pub]}</span>
    <div class="card-name"><strong>${esc(c.name)}</strong>${c.real && c.real !== c.name ? `<small>${esc(c.real)}</small>` : ''}</div>
    ${stamp}
  </article>`;
}

function statsHTML(id) {
  if (!revealed()) return `<div class="mystery"><b>?</b><span>Güç gizli</span><small>Ne kadar güçlü olduğunu sen tahmin et. Puanlar oyun sonunda açıklanır.</small></div>`;
  const c = BY_ID.get(id);
  return `<ul class="stats">${c.stats
    .map((v, i) => `<li><span>${STAT_LABELS[i]}</span><b>${v}</b><i style="--v:${v}%"></i></li>`)
    .join('')}</ul>`;
}

function thumbs(cards) {
  return Array.from({ length: E.DECK_SIZE }, (_, k) => {
    const c = BY_ID.get(cards[k]);
    return c ? `<span class="thumb ${c.pub}"><img src="${c.img}" alt="${esc(c.name)}" loading="lazy"><em>${fmt(c.score)}</em></span>` : '<span class="thumb empty"></span>';
  }).join('');
}

const sourceHTML = () =>
  `Güç verisi: <a href="${SOURCE_URL}" target="_blank" rel="noopener">Superhero API</a> · <a href="${SOURCE_DB}" target="_blank" rel="noopener">SuperHeroDB</a>`;

/* ---------- Ekranlar ---------- */
function homeHTML() {
  const resumable = ui.game && ui.game.phase !== 'over';
  const fan = [644, 346, 720, 70, 620].map((id, i) => (BY_ID.has(id) ? `<img class="f${i}" src="${BY_ID.get(id).img}" alt="">` : '')).join('');
  return `<section class="screen home">
    <div class="fan" aria-hidden="true">${fan}</div>
    <h1 class="logo"><span>Kahraman</span>Mezatı</h1>
    <p class="tagline">Kim daha güçlü? Bilgine güven, teklifini ver.<br>En güçlü 5'li desteyi kuran kazanır.</p>
    <div class="home-actions">
      ${resumable ? `<button class="btn primary" data-act="resume">Oyuna Devam Et</button>` : ''}
      <button class="btn ${resumable ? '' : 'primary'}" data-act="setup">Yeni Oyun</button>
      <button class="btn ghost" data-act="help">Nasıl Oynanır?</button>
    </div>
    <p class="fine">${CHARACTERS.length} karakter · 2-5 oyuncu · tek cihaz<br>${sourceHTML()}</p>
  </section>`;
}

function setupHTML() {
  const unis = E.UNIVERSES.map((u) => {
    const n = E.poolFor([u.id], CHARACTERS).length;
    const on = ui.universes.includes(u.id);
    return `<button class="mode s-${u.side}${on ? ' on' : ''}" data-act="universe" data-id="${u.id}" aria-pressed="${on}">
      <strong>${u.name}</strong><span>${u.desc}</span><em>${n} kart</em><i class="check" aria-hidden="true"></i></button>`;
  }).join('');
  const counts = [2, 3, 4, 5].map((n) => `<button class="${n === ui.count ? 'on' : ''}" data-act="count" data-n="${n}" aria-pressed="${n === ui.count}">${n}</button>`).join('');
  const names = Array.from({ length: ui.count }, (_, i) => `<label class="name p${i}"><span>${i + 1}</span>
      <input type="text" maxlength="14" autocomplete="off" autocapitalize="words" enterkeyhint="done" data-name="${i}" placeholder="Oyuncu ${i + 1}" value="${esc(ui.names[i])}"></label>`).join('');
  const size = pool().length;
  const need = ui.count * E.DECK_SIZE;
  const ok = size >= need;
  return `<section class="screen setup">
    <header class="bar"><button class="icon" data-act="home" aria-label="Geri">‹</button><h2>Yeni Oyun</h2><span></span></header>
    <div class="scroll">
      <h3>Evrenler <small>istediklerini karıştır</small></h3>
      <div class="modes">${unis}</div>
      <p class="pool ${ok ? '' : 'bad'}">${ok ? `Havuz: <b>${size}</b> farklı karakter` : `Havuzda ${size} kart var; ${ui.count} oyuncu için en az ${need} gerekli. Evren ekle.`}</p>
      <h3>Güç puanları</h3>
      <div class="seg two">
        <button class="${ui.hidden ? 'on' : ''}" data-act="hidden" data-v="1" aria-pressed="${ui.hidden}">Gizli</button>
        <button class="${ui.hidden ? '' : 'on'}" data-act="hidden" data-v="0" aria-pressed="${!ui.hidden}">Açık</button>
      </div>
      <p class="fine left">${ui.hidden ? 'Bilgi yarışı: güçler oyun sonunda açıklanır.' : 'Güç puanı ve özellikler kartın üzerinde görünür.'}</p>
      <h3>Oyuncu sayısı</h3>
      <div class="seg">${counts}</div>
      <h3>Oyuncular</h3>
      <div class="names">${names}</div>
      <p class="fine">Herkes ${E.START_MONEY} altınla başlar. Aynı cihazı sırayla kullanın.</p>
    </div>
    <footer class="dock"><button class="btn primary" data-act="start" ${ok ? '' : 'disabled'}>Oyunu Başlat</button></footer>
  </section>`;
}

function playersHTML(s) {
  const a = s.auction;
  const show = revealed();
  return `<div class="players n${s.players.length}">${s.players
    .map((p, i) => {
      const full = p.cards.length >= E.DECK_SIZE;
      let tag = '';
      let cls = `player p${i}`;
      if (full) (tag = 'Dolu'), (cls += ' out');
      else if (a && s.phase === 'bid' && a.leader === i) (tag = 'Lider'), (cls += ' leader');
      else if (a && a.turn === i) (tag = 'Sırada'), (cls += ' turn');
      else if (a && a.owner === i && p.money < E.BASE_PRICE) (tag = 'Parasız'), (cls += ' broke');
      else if (a && s.phase === 'open' && a.owner === i) (tag = 'Bıraktı'), (cls += ' broke');
      else if (a && s.phase === 'open' && a.passed.includes(i)) (tag = 'Pas'), (cls += ' out');
      else if (a && s.phase === 'bid' && !a.active.includes(i)) (tag = 'Çekildi'), (cls += ' out');
      else if (s.phase === 'result' && s.last.winner === i) (tag = 'Aldı'), (cls += ' leader');
      const pips = Array.from({ length: E.DECK_SIZE }, (_, k) => `<i class="${k < p.cards.length ? 'on' : ''}"></i>`).join('');
      return `<button class="${cls}" data-act="player" data-i="${i}" aria-label="${esc(p.name)} destesi">
        <span class="p-name">${esc(p.name)}</span>
        ${coin(p.money)}
        <span class="pips">${pips}</span>
        <span class="p-score">${show ? fmt(E.deckScore(s, i)) : `${p.cards.length}/${E.DECK_SIZE}`}</span>
        <span class="p-tag">${tag}</span>
      </button>`;
    })
    .join('')}</div>`;
}

function syncAmount(s) {
  const a = s.auction;
  if (!a) return;
  const key = [s.card, s.phase, a.turn, a.amount].join(':');
  if (key === ui.amountKey) return;
  ui.amountKey = key;
  ui.amount = bounds(s).min;
  ui.error = '';
}
function bounds(s) {
  const min = s.phase === 'open' ? E.BASE_PRICE : E.minRaise(s);
  return { min, max: s.players[s.auction.turn].money };
}

function panelHTML(s) {
  const who = (i) => `<b class="p${i} pname">${esc(s.players[i].name)}</b>`;
  if (s.phase === 'result') {
    const done = s.deck.length === 0 || s.players.every((p) => p.cards.length >= E.DECK_SIZE);
    const msg = s.last.forced
      ? `<p class="status">Kimse istemedi: kart ${s.last.price ? coin(s.last.price) + ' karşılığında' : '<b>bedavaya</b>'} ${who(s.last.winner)} destesine girdi.</p>`
      : `<p class="status">${who(s.last.winner)} kartı aldı: ${coin(s.last.price)}</p>`;
    return `<div class="panel result">${msg}<button class="btn primary" data-act="next">${done ? 'Sonuçları Gör' : 'Sonraki Kart'}</button></div>`;
  }
  const a = s.auction;
  const { min, max } = bounds(s);
  const opening = s.phase === 'open';
  const status = opening
    ? a.turn === a.owner
      ? `<p class="status">Sıra ${who(a.turn)} — fiyat ver ya da rakibe bırak.<br><small>Kimse almazsa kart ${coin(E.BASE_PRICE)} karşılığında sana kalır.</small></p>`
      : `<p class="status">Sıra ${who(a.turn)} — almak ister misin?<br><small>Kimse almazsa kart ${s.players[a.owner].money >= E.BASE_PRICE ? coin(E.BASE_PRICE) + ' karşılığında' : 'bedavaya'} ${who(a.owner)} destesine girer.</small></p>`
    : `<p class="status">En yüksek ${coin(a.amount)} ${who(a.leader)} · sıra ${who(a.turn)}</p>`;
  const chip = (d) => `<button class="chip" data-act="step" data-d="${d}" ${ui.amount + d > max ? 'disabled' : ''}>+${d}</button>`;
  return `<div class="panel">
    ${status}
    <div class="stepper">
      <button class="round" data-act="step" data-d="-1" ${ui.amount - 1 < min ? 'disabled' : ''} aria-label="1 azalt">−</button>
      <output aria-live="polite"><i class="coin"></i>${ui.amount}</output>
      <button class="round" data-act="step" data-d="1" ${ui.amount + 1 > max ? 'disabled' : ''} aria-label="1 artır">+</button>
    </div>
    <div class="chips">${chip(2)}${chip(5)}${chip(10)}${chip(20)}
      <button class="chip" data-act="max" ${ui.amount >= max ? 'disabled' : ''}>Hepsi</button></div>
    ${ui.error ? `<p class="error" role="alert">${esc(ui.error)}</p>` : ''}
    <div class="row">
      <button class="btn ghost" data-act="decline">${!opening ? 'Çekil' : a.turn === a.owner ? 'Bırak' : 'Pas'}</button>
      <button class="btn primary" data-act="confirm">${opening ? 'Teklif Ver' : 'Artır'} · ${ui.amount}</button>
    </div>
  </div>`;
}

function gameHTML() {
  const s = ui.game;
  syncAmount(s);
  const deal = ui.dealt !== s.card;
  ui.dealt = s.card;
  const r = s.phase === 'result' ? s.last : null;
  const stamp = r ? `<span class="stamp ${r.forced ? 'forced' : ''}">${r.forced ? 'Mecburi' : 'Satıldı'}</span>` : '';
  const shown = s.total - s.deck.length;
  const price =
    s.phase === 'bid'
      ? `<div class="price hot"><small>Güncel teklif</small>${coin(s.auction.amount)}</div>`
      : r
        ? `<div class="price hot"><small>${r.forced ? (r.price ? 'Mecburi alım' : 'Bedava') : 'Satış fiyatı'}</small>${coin(r.price)}</div>`
        : `<div class="price"><small>Taban fiyat</small>${coin(E.BASE_PRICE)}</div>`;
  return `<section class="screen game">
    <header class="bar"><button class="icon" data-act="quit" aria-label="Menü">☰</button>
      <h2>${esc(s.universes.map(uniName).join(' + '))}</h2><span class="counter">Kart ${shown}/${s.total}</span></header>
    ${playersHTML(s)}
    <div class="table">
      ${cardHTML(s.card, { deal, stamp })}
      <aside class="side">${statsHTML(s.card)}${price}</aside>
    </div>
    ${panelHTML(s)}
  </section>`;
}

function resultsHTML() {
  const s = ui.game;
  const st = E.standings(s);
  const top = st.filter((x) => x.score === st[0].score && x.money === st[0].money);
  return `<section class="screen results">
    <div class="scroll">
      <p class="kicker">${top.length > 1 ? 'Berabere!' : 'Kazanan'}</p>
      <h1 class="winner p${st[0].index} pname">${esc(top.map((x) => x.name).join(' & '))}</h1>
      <ol class="ranking">${st
        .map(
          (r, k) => `<li class="${k === 0 ? 'first' : ''}">
          <button class="r-head" data-act="player" data-i="${r.index}" aria-label="${esc(r.name)} destesi"><span class="rank">${k + 1}</span><b class="p${r.index} pname">${esc(r.name)}</b>
            <span class="r-score">${fmt(r.score)}</span></button>
          <div class="thumbs">${thumbs(r.cards)}</div>
          <div class="r-foot">Kalan ${coin(r.money)} · ${r.cards.length}/${E.DECK_SIZE} kart · detay için isme dokun</div>
        </li>`
        )
        .join('')}</ol>
      <p class="fine src">${sourceHTML()}</p>
    </div>
    <footer class="dock row"><button class="btn ghost" data-act="home">Ana Menü</button><button class="btn primary" data-act="rematch">Tekrar Oyna</button></footer>
  </section>`;
}

function sheetHTML() {
  const sh = ui.sheet;
  if (!sh) return '';
  let body = '';
  if (sh.type === 'player') {
    const s = ui.game;
    const p = s.players[sh.index];
    const show = revealed();
    const rows = p.cards
      .map((id) => {
        const c = BY_ID.get(id);
        const l = s.log.find((x) => x.card === id);
        const paid = l ? (l.forced ? `mecburi, ${l.price ? l.price + ' altın' : 'bedava'}` : `${l.price} altına alındı`) : '';
        const detail = show ? `<small class="mini">${c.stats.map((v, i) => `${STAT_LABELS[i].slice(0, 3)} ${v}`).join(' · ')}</small>` : '';
        return `<li><img src="${c.img}" alt=""><div><b>${esc(c.name)}</b><small>${PUB[c.pub]}${paid ? ` · ${paid}` : ''}</small>${detail}</div><span class="score ${show ? `r-${rarity(c.score)}` : 'secret'}">${show ? fmt(c.score) : '?'}</span></li>`;
      })
      .join('');
    body = `<h3 class="p${sh.index} pname">${esc(p.name)}</h3>
      <p class="sheet-sum">${show ? `Toplam güç <b>${fmt(E.deckScore(s, sh.index))}</b> · ` : ''}${coin(p.money)} · ${p.cards.length}/${E.DECK_SIZE} kart</p>
      ${rows ? `<ul class="deck-list">${rows}</ul>` : '<p class="fine">Henüz kartı yok.</p>'}
      <button class="btn" data-act="close">Kapat</button>`;
  } else if (sh.type === 'quit') {
    const h = ui.game.hidden;
    body = `<h3>Oyun duraklatıldı</h3><p class="fine">Oyun kaydedildi; ana menüden devam edebilirsin.</p>
      <button class="btn primary" data-act="close">Devam Et</button>
      <button class="btn" data-act="reveal">${h ? 'Güçleri Göster' : 'Güçleri Gizle'}</button>
      <button class="btn" data-act="home">Ana Menü</button>
      <button class="btn danger" data-act="abandon">Oyunu Sil</button>`;
  } else {
    body = `<h3>Nasıl oynanır?</h3>
      <ol class="help">
        <li>Evrenleri seç (istediğin kadarını karıştırabilirsin), 2-5 oyuncunun adını gir. Herkes <b>${E.START_MONEY} altınla</b> başlar.</li>
        <li>Her turda rastgele bir kart açılır. <b>Güç puanı gizlidir</b>: kimin ne kadar güçlü olduğunu bilmek sana kalmış.</li>
        <li>Sırası gelen oyuncu <b>ilk fiyatı verir</b> (en az ${E.BASE_PRICE}) ya da kartı <b>rakiplere bırakır</b>.</li>
        <li>Fiyat verildikten sonra rakipler sırayla <b>artırır</b> ya da <b>çekilir</b>. Son teklifi veren kartı alır.</li>
        <li><b>Mecburi kart:</b> kart asla yanmaz. Rakipler de istemezse kart sıra sahibine kalır: parası varsa ${E.BASE_PRICE} altına, parası bittiyse bedavaya. İstemediğin kartı rakibine yıkmaya, istediğini ucuza kapatmaya çalış.</li>
        <li>Herkesin destesi 5 kart olunca ya da kartlar bitince güçler açıklanır; <b>toplam gücü en yüksek</b> deste kazanır. Eşitlikte parası çok olan öndedir.</li>
      </ol>
      <p class="fine left"><b>Güçler nereden?</b> Puanlar <a href="${SOURCE_URL}" target="_blank" rel="noopener">Superhero API</a> veri setinden gelir (kaynağı <a href="${SOURCE_DB}" target="_blank" rel="noopener">SuperHeroDB</a>). Her karakterin 6 özelliği var; genel güç bunların ağırlıklı ortalaması: zeka %12, kuvvet %18, hız %14, dayanıklılık %18, güç %22, dövüş %16. Hiçbir karakterin puanı eşit değildir.</p>
      <button class="btn primary" data-act="close">Anladım</button>`;
  }
  return `<div class="backdrop" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true">${body}</div>`;
}

function render() {
  const html = { home: homeHTML, setup: setupHTML, game: gameHTML, results: resultsHTML }[ui.screen]();
  // Yeniden çizimde kaydırma konumunu koru (aynı ekrandaysak).
  const prev = root.querySelector('.scroll');
  const keep = prev && root.firstElementChild?.classList.contains(ui.screen) ? prev.scrollTop : 0;
  root.innerHTML = html + sheetHTML();
  const next = root.querySelector('.scroll');
  if (next && keep) next.scrollTop = keep;
}

/* ---------- Olaylar ---------- */
function newGame(universes = ui.universes, hidden = ui.hidden) {
  const names = Array.from({ length: ui.count }, (_, i) => ui.names[i].trim() || `Oyuncu ${i + 1}`);
  const p = E.poolFor(universes, CHARACTERS);
  if (p.length < names.length * E.DECK_SIZE) return void (ui.screen = 'setup');
  ui.game = E.createGame({ universes: [...universes], names, pool: p, hidden });
  ui.dealt = null;
  ui.amountKey = '';
  ui.screen = 'game';
}

const actions = {
  home: () => ((ui.screen = 'home'), (ui.sheet = null)),
  setup: () => (ui.screen = 'setup'),
  resume: () => ((ui.screen = 'game'), (ui.dealt = ui.game.card)),
  help: () => (ui.sheet = { type: 'help' }),
  close: () => (ui.sheet = null),
  quit: () => (ui.sheet = { type: 'quit' }),
  abandon: () => ((ui.game = null), (ui.sheet = null), (ui.screen = 'home')),
  reveal: () => ((ui.game.hidden = !ui.game.hidden), (ui.sheet = null)),
  universe: (el) => {
    const id = el.dataset.id;
    ui.universes = ui.universes.includes(id) ? ui.universes.filter((x) => x !== id) : E.UNIVERSES.map((u) => u.id).filter((x) => x === id || ui.universes.includes(x));
  },
  hidden: (el) => (ui.hidden = el.dataset.v === '1'),
  count: (el) => (ui.count = Number(el.dataset.n)),
  start: () => newGame(),
  // Rövanş: aynı oyuncular, aynı evrenler ve başlangıçtaki gizlilik ayarı.
  rematch: () => ((ui.count = ui.game.players.length), newGame(ui.game.universes, ui.hidden)),
  player: (el) => (ui.sheet = { type: 'player', index: Number(el.dataset.i) }),
  step: (el) => {
    const { min, max } = bounds(ui.game);
    ui.amount = Math.max(min, Math.min(max, ui.amount + Number(el.dataset.d)));
    ui.error = '';
  },
  max: () => ((ui.amount = bounds(ui.game).max), (ui.error = '')),
  confirm: () => {
    try {
      ui.game.phase === 'open' ? E.open(ui.game, ui.amount) : E.raise(ui.game, ui.amount);
    } catch (e) {
      ui.error = e.message;
    }
  },
  decline: () => (ui.game.phase === 'open' ? E.pass(ui.game) : E.fold(ui.game)),
  next: () => {
    E.nextCard(ui.game);
    if (ui.game.phase === 'over') ui.screen = 'results';
  },
};

export function start(el) {
  root = el;
  load();
  root.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-act]');
    if (!t || t.disabled) return;
    actions[t.dataset.act]?.(t);
    save();
    render();
  });
  root.addEventListener('input', (ev) => {
    const i = ev.target.dataset?.name;
    if (i != null) (ui.names[Number(i)] = ev.target.value), save();
  });
  root.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && ui.sheet) (ui.sheet = null), render();
    if (ev.key === 'Enter' && ev.target.dataset?.name != null) ev.target.blur();
  });
  render();
}
