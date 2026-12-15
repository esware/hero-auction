import { CHARACTERS } from '../data/characters.js';
import * as E from './engine.js';

const BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
const KEY = 'heroAuction.v1';
const STAT_LABELS = ['Zeka', 'Kuvvet', 'Hız', 'Dayanıklılık', 'Güç', 'Dövüş'];
const PUB = { marvel: 'MARVEL', dc: 'DC' };

let root;
const ui = {
  screen: 'home',
  modeId: 'crossover',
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

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ game: ui.game, modeId: ui.modeId, count: ui.count, names: ui.names }));
  } catch {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!d) return;
    if (E.MODES.some((m) => m.id === d.modeId)) ui.modeId = d.modeId;
    if (d.count >= E.MIN_PLAYERS && d.count <= E.MAX_PLAYERS) ui.count = d.count;
    if (Array.isArray(d.names)) ui.names = ui.names.map((_, i) => String(d.names[i] || ''));
    // Kayıtlı oyun yalnızca tüm kartları hâlâ veride varsa geri yüklenir.
    const g = d.game;
    if (g && Array.isArray(g.players) && [...g.deck, ...(g.card ? [g.card] : []), ...g.players.flatMap((p) => p.cards)].every((id) => BY_ID.has(id))) ui.game = g;
  } catch {}
}

/* ---------- Parçalar ---------- */
function cardHTML(id, { deal = false, stamp = '' } = {}) {
  const c = BY_ID.get(id);
  return `<article class="card ${c.pub} r-${rarity(c.score)}${deal ? ' deal' : ''}" aria-label="${esc(c.name)}, güç ${fmt(c.score)}">
    <img src="${c.img}" alt="${esc(c.name)}" width="320" height="480" draggable="false">
    <span class="score">${fmt(c.score)}</span>
    <span class="pub">${PUB[c.pub]}</span>
    <div class="card-name"><strong>${esc(c.name)}</strong>${c.real && c.real !== c.name ? `<small>${esc(c.real)}</small>` : ''}</div>
    ${stamp}
  </article>`;
}

function statsHTML(id) {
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

/* ---------- Ekranlar ---------- */
function homeHTML() {
  const resumable = ui.game && ui.game.phase !== 'over';
  const fan = [644, 346, 720, 70, 620].map((id, i) => (BY_ID.has(id) ? `<img class="f${i}" src="${BY_ID.get(id).img}" alt="">` : '')).join('');
  return `<section class="screen home">
    <div class="fan" aria-hidden="true">${fan}</div>
    <h1 class="logo"><span>Kahraman</span>Mezatı</h1>
    <p class="tagline">Kartlar sırayla açılır, teklifler yükselir.<br>En güçlü 5'li desteyi kuran kazanır.</p>
    <div class="home-actions">
      ${resumable ? `<button class="btn primary" data-act="resume">Oyuna Devam Et</button>` : ''}
      <button class="btn ${resumable ? '' : 'primary'}" data-act="setup">Yeni Oyun</button>
      <button class="btn ghost" data-act="help">Nasıl Oynanır?</button>
    </div>
    <p class="fine">${CHARACTERS.length} karakter · 2-5 oyuncu · tek cihaz</p>
  </section>`;
}

function setupHTML() {
  const modes = E.MODES.map((m) => {
    const n = E.poolFor(m.id, CHARACTERS).length;
    return `<button class="mode m-${m.id}${m.id === ui.modeId ? ' on' : ''}" data-act="mode" data-id="${m.id}" aria-pressed="${m.id === ui.modeId}">
      <strong>${m.name}</strong><span>${m.desc}</span><em>${n} kart</em></button>`;
  }).join('');
  const counts = [2, 3, 4, 5].map((n) => `<button class="${n === ui.count ? 'on' : ''}" data-act="count" data-n="${n}" aria-pressed="${n === ui.count}">${n}</button>`).join('');
  const names = Array.from({ length: ui.count }, (_, i) => `<label class="name p${i}"><span>${i + 1}</span>
      <input type="text" maxlength="14" autocomplete="off" autocapitalize="words" enterkeyhint="done" data-name="${i}" placeholder="Oyuncu ${i + 1}" value="${esc(ui.names[i])}"></label>`).join('');
  return `<section class="screen setup">
    <header class="bar"><button class="icon" data-act="home" aria-label="Geri">‹</button><h2>Yeni Oyun</h2><span></span></header>
    <div class="scroll">
      <h3>Oyun modu</h3>
      <div class="modes">${modes}</div>
      <h3>Oyuncu sayısı</h3>
      <div class="seg">${counts}</div>
      <h3>Oyuncular</h3>
      <div class="names">${names}</div>
      <p class="fine">Herkes ${E.START_MONEY} altınla başlar. Aynı cihazı sırayla kullanın.</p>
    </div>
    <footer class="dock"><button class="btn primary" data-act="start">Oyunu Başlat</button></footer>
  </section>`;
}

function playersHTML(s) {
  const a = s.auction;
  return `<div class="players n${s.players.length}">${s.players
    .map((p, i) => {
      const full = p.cards.length >= E.DECK_SIZE;
      let tag = '';
      let cls = `player p${i}`;
      if (full) (tag = 'Dolu'), (cls += ' out');
      else if (a && s.phase === 'bid' && a.leader === i) (tag = 'Lider'), (cls += ' leader');
      else if (a && a.turn === i) (tag = 'Sırada'), (cls += ' turn');
      else if (a && s.phase === 'open' && a.passed.includes(i)) (tag = 'Pas'), (cls += ' out');
      else if (a && s.phase === 'bid' && !a.active.includes(i)) (tag = 'Çekildi'), (cls += ' out');
      else if (s.phase === 'result' && s.last.winner === i) (tag = 'Aldı'), (cls += ' leader');
      const pips = Array.from({ length: E.DECK_SIZE }, (_, k) => `<i class="${k < p.cards.length ? 'on' : ''}"></i>`).join('');
      return `<button class="${cls}" data-act="player" data-i="${i}" aria-label="${esc(p.name)} destesi">
        <span class="p-name">${esc(p.name)}</span>
        ${coin(p.money)}
        <span class="pips">${pips}</span>
        <span class="p-score">${fmt(E.deckScore(s, i))}</span>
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
  const min = s.phase === 'open' ? E.basePrice(s.scores[s.card]) : E.minRaise(s);
  return { min, max: s.players[s.auction.turn].money };
}

function panelHTML(s) {
  if (s.phase === 'result') {
    const done = s.deck.length === 0 || s.players.every((p) => p.cards.length >= E.DECK_SIZE);
    const msg = s.last.burned
      ? `<p class="status"><b>Kimse istemedi.</b> Kart oyundan çıktı.</p>`
      : `<p class="status"><b class="p${s.last.winner} pname">${esc(s.players[s.last.winner].name)}</b> kartı aldı: ${coin(s.last.price)}</p>`;
    return `<div class="panel result">${msg}<button class="btn primary" data-act="next">${done ? 'Sonuçları Gör' : 'Sonraki Kart'}</button></div>`;
  }
  const a = s.auction;
  const p = s.players[a.turn];
  const { min, max } = bounds(s);
  const opening = s.phase === 'open';
  const status = opening
    ? `<p class="status">Sıra <b class="p${a.turn} pname">${esc(p.name)}</b> — ilk fiyatı ver ya da pas geç</p>`
    : `<p class="status">En yüksek ${coin(a.amount)} <b class="p${a.leader} pname">${esc(s.players[a.leader].name)}</b> · sıra <b class="p${a.turn} pname">${esc(p.name)}</b></p>`;
  const chip = (d, label) => `<button class="chip" data-act="step" data-d="${d}" ${ui.amount + d > max ? 'disabled' : ''}>${label}</button>`;
  return `<div class="panel">
    ${status}
    <div class="stepper">
      <button class="round" data-act="step" data-d="-5" ${ui.amount - 5 < min ? 'disabled' : ''} aria-label="5 azalt">−</button>
      <output aria-live="polite"><i class="coin"></i>${ui.amount}</output>
      <button class="round" data-act="step" data-d="5" ${ui.amount + 5 > max ? 'disabled' : ''} aria-label="5 artır">+</button>
    </div>
    <div class="chips">${chip(10, '+10')}${chip(25, '+25')}${chip(50, '+50')}${chip(100, '+100')}
      <button class="chip" data-act="max" ${ui.amount >= max ? 'disabled' : ''}>Hepsi</button></div>
    ${ui.error ? `<p class="error" role="alert">${esc(ui.error)}</p>` : ''}
    <div class="row">
      <button class="btn ghost" data-act="decline">${opening ? 'Pas' : 'Çekil'}</button>
      <button class="btn primary" data-act="confirm">${opening ? 'Teklif Ver' : 'Artır'} · ${ui.amount}</button>
    </div>
  </div>`;
}

function gameHTML() {
  const s = ui.game;
  syncAmount(s);
  const mode = E.MODES.find((m) => m.id === s.modeId);
  const deal = ui.dealt !== s.card;
  ui.dealt = s.card;
  const c = BY_ID.get(s.card);
  const stamp = s.phase === 'result' ? `<span class="stamp ${s.last.burned ? 'burn' : ''}">${s.last.burned ? 'Yandı' : 'Satıldı'}</span>` : '';
  const shown = s.total - s.deck.length;
  const price =
    s.phase === 'bid'
      ? `<div class="price hot"><small>Güncel teklif</small>${coin(s.auction.amount)}</div>`
      : s.phase === 'result' && !s.last.burned
        ? `<div class="price hot"><small>Satış fiyatı</small>${coin(s.last.price)}</div>`
        : `<div class="price"><small>Taban fiyat</small>${coin(E.basePrice(c.score))}</div>`;
  return `<section class="screen game">
    <header class="bar"><button class="icon" data-act="quit" aria-label="Menü">☰</button>
      <h2>${mode.name}</h2><span class="counter">Kart ${shown}/${s.total}</span></header>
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
  const tie = st.length > 1 && st[0].score === st[1].score && st[0].money === st[1].money;
  return `<section class="screen results">
    <div class="scroll">
      <p class="kicker">${tie ? 'Berabere!' : 'Kazanan'}</p>
      <h1 class="winner p${st[0].index} pname">${esc(tie ? st.filter((x) => x.score === st[0].score && x.money === st[0].money).map((x) => x.name).join(' & ') : st[0].name)}</h1>
      <ol class="ranking">${st
        .map(
          (r, k) => `<li class="${k === 0 ? 'first' : ''}">
          <div class="r-head"><span class="rank">${k + 1}</span><b class="p${r.index} pname">${esc(r.name)}</b>
            <span class="r-score">${fmt(r.score)}</span></div>
          <div class="thumbs">${thumbs(r.cards)}</div>
          <div class="r-foot">Kalan ${coin(r.money)} · ${r.cards.length}/${E.DECK_SIZE} kart</div>
        </li>`
        )
        .join('')}</ol>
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
    const rows = p.cards
      .map((id) => {
        const c = BY_ID.get(id);
        const paid = s.log.find((l) => l.card === id)?.price;
        return `<li><img src="${c.img}" alt=""><div><b>${esc(c.name)}</b><small>${PUB[c.pub]}${paid != null ? ` · ${paid} altına alındı` : ''}</small></div><span class="score r-${rarity(c.score)}">${fmt(c.score)}</span></li>`;
      })
      .join('');
    body = `<h3 class="p${sh.index} pname">${esc(p.name)}</h3>
      <p class="sheet-sum">Toplam güç <b>${fmt(E.deckScore(s, sh.index))}</b> · ${coin(p.money)} · ${p.cards.length}/${E.DECK_SIZE} kart</p>
      ${rows ? `<ul class="deck-list">${rows}</ul>` : '<p class="fine">Henüz kartı yok.</p>'}
      <button class="btn" data-act="close">Kapat</button>`;
  } else if (sh.type === 'quit') {
    body = `<h3>Oyun duraklatıldı</h3><p class="fine">Oyun kaydedildi; ana menüden devam edebilirsin.</p>
      <button class="btn primary" data-act="close">Devam Et</button>
      <button class="btn" data-act="home">Ana Menü</button>
      <button class="btn danger" data-act="abandon">Oyunu Sil</button>`;
  } else {
    body = `<h3>Nasıl oynanır?</h3>
      <ol class="help">
        <li>Bir mod seç, 2-5 oyuncunun adını gir. Herkes <b>${E.START_MONEY} altınla</b> başlar.</li>
        <li>Her turda rastgele bir kart açılır. Sırası gelen oyuncu <b>ilk fiyatı verir</b> ya da <b>pas</b> geçer; pas geçerse hak sıradaki oyuncuya geçer.</li>
        <li>Fiyat verildikten sonra rakipler sırayla <b>artırır</b> ya da <b>çekilir</b>. Kimse artırmazsa kart son teklifi verenin olur.</li>
        <li>Kimse istemezse kart yanar. Parana dikkat et: desten 5 kart olmalı!</li>
        <li>Herkesin destesi dolunca ya da kartlar bitince <b>toplam gücü en yüksek</b> deste kazanır. Eşitlikte parası çok olan öndedir.</li>
      </ol>
      <p class="fine">Güç puanları Superhero API (SuperHeroDB) verilerindeki 6 özelliğin ağırlıklı ortalamasıdır; hiçbir karakterin puanı eşit değildir.</p>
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
function newGame() {
  const names = Array.from({ length: ui.count }, (_, i) => ui.names[i].trim() || `Oyuncu ${i + 1}`);
  ui.game = E.createGame({ modeId: ui.modeId, names, pool: E.poolFor(ui.modeId, CHARACTERS) });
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
  mode: (el) => (ui.modeId = el.dataset.id),
  count: (el) => (ui.count = Number(el.dataset.n)),
  start: newGame,
  rematch: newGame,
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
