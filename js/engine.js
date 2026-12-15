// Saf oyun mantığı — DOM yok. Durum düz JSON'dur (localStorage'a yazılabilir).
export const DECK_SIZE = 5;
export const START_MONEY = 1000;
export const MIN_RAISE = 5;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;

export const MODES = [
  { id: 'marvel', name: 'Marvel', desc: 'Tüm Marvel evreni', tags: ['marvel'] },
  { id: 'dc', name: 'DC', desc: 'Tüm DC evreni', tags: ['dc'] },
  { id: 'crossover', name: 'Crossover', desc: 'Marvel ve DC karışık', tags: ['marvel', 'dc'] },
  { id: 'mcu', name: 'MCU', desc: 'Marvel Sinematik Evreni', tags: ['mcu'] },
  { id: 'dceu', name: 'DCEU', desc: 'DC Genişletilmiş Evreni filmleri', tags: ['dceu'] },
  { id: 'xmen', name: 'X-Men Filmleri', desc: 'Fox X-Men film evreni', tags: ['xmen'] },
];

export const poolFor = (modeId, characters) => {
  const mode = MODES.find((m) => m.id === modeId);
  return characters.filter((c) => c.tags.some((t) => mode.tags.includes(t)));
};

// Açılış (taban) fiyatı: puana bağlı, 5'in katı.
export const basePrice = (score) => Math.max(5, Math.round((score * 1.5) / 5) * 5);

function shuffle(arr, rnd) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** cards: {id, score} listesi (seçilen modun havuzu). */
export function createGame({ modeId, names, pool, rnd = Math.random }) {
  const n = names.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error('Oyuncu sayısı 2-5 olmalı');
  if (pool.length < n * DECK_SIZE) throw new Error('Havuzda yeterli kart yok');
  const size = Math.min(pool.length, n * (DECK_SIZE + 3));
  const scores = {};
  const deck = shuffle(pool, rnd).slice(0, size).map((c) => ((scores[c.id] = c.score), c.id));
  const s = {
    modeId,
    players: names.map((name) => ({ name, money: START_MONEY, cards: [], spent: 0 })),
    scores,
    deck, // sıradaki kart sonda değil başta: deck[0]
    total: size,
    starter: -1,
    phase: 'reveal',
    card: null,
    auction: null,
    last: null, // son kartın sonucu {card, winner, price} | {card, burned:true}
    log: [],
  };
  nextCard(s);
  return s;
}

const needsCards = (p) => p.cards.length < DECK_SIZE;
export const canOpen = (s, i) => needsCards(s.players[i]) && s.players[i].money >= basePrice(s.scores[s.card]);
export const minRaise = (s) => s.auction.amount + MIN_RAISE;
export const currentPlayer = (s) => (s.auction ? s.auction.turn : null);

function order(s, from) {
  const n = s.players.length;
  return Array.from({ length: n }, (_, k) => (from + k) % n);
}

/** Sıradaki kartı açar; oyun bittiyse phase='over'. */
export function nextCard(s) {
  if (s.phase === 'over') return s;
  if (s.deck.length === 0 || s.players.every((p) => !needsCards(p))) {
    s.phase = 'over';
    s.card = null;
    s.auction = null;
    return s;
  }
  s.card = s.deck.shift();
  // Açılış sırası: bir sonraki, hâlâ kart alabilen oyuncudan başlar.
  const n = s.players.length;
  let st = (s.starter + 1) % n;
  for (let k = 0; k < n && !needsCards(s.players[st]); k++) st = (st + 1) % n;
  s.starter = st;
  const openers = order(s, st).filter((i) => canOpen(s, i));
  if (openers.length === 0) return burn(s);
  s.phase = 'open';
  s.auction = { openers, turn: openers[0], amount: 0, leader: null, active: [], passed: [] };
  return s;
}

function burn(s) {
  s.last = { card: s.card, burned: true };
  s.log.push(s.last);
  s.phase = 'result';
  s.auction = null;
  return s;
}

function sell(s) {
  const { leader, amount } = s.auction;
  const p = s.players[leader];
  p.money -= amount;
  p.spent += amount;
  p.cards.push(s.card);
  s.last = { card: s.card, winner: leader, price: amount };
  s.log.push(s.last);
  s.phase = 'result';
  s.auction = null;
  return s;
}

/** Açılış aşaması: sıradaki oyuncu pas geçer. */
export function pass(s) {
  if (s.phase !== 'open') throw new Error('Şu an pas geçilemez');
  const a = s.auction;
  a.passed.push(a.turn);
  a.openers.shift();
  if (a.openers.length === 0) return burn(s);
  a.turn = a.openers[0];
  return s;
}

/** Açılış aşaması: sıradaki oyuncu ilk fiyatı verir. */
export function open(s, amount) {
  if (s.phase !== 'open') throw new Error('Şu an açılış yapılamaz');
  const a = s.auction;
  const p = s.players[a.turn];
  const base = basePrice(s.scores[s.card]);
  if (!Number.isInteger(amount) || amount < base) throw new Error(`En az ${base} vermelisin`);
  if (amount > p.money) throw new Error('Paran yetmiyor');
  a.amount = amount;
  a.leader = a.turn;
  s.phase = 'bid';
  // Rakipler: açılışta pas geçmemiş, yeri olan diğer oyuncular (sıra, açandan sonra gelenle başlar).
  a.active = order(s, a.leader + 1).filter((i) => i !== a.leader && needsCards(s.players[i]) && !a.passed.includes(i));
  return advance(s, a.leader);
}

// Sıradaki teklif verebilecek rakibe geç; parası yetmeyen otomatik çekilir.
function advance(s, after) {
  const a = s.auction;
  a.active = a.active.filter((i) => s.players[i].money >= minRaise(s));
  if (a.active.length === 0) return sell(s);
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (after + k) % n;
    if (a.active.includes(i)) {
      a.turn = i;
      return s;
    }
  }
  return sell(s);
}

/** Teklif aşaması: sıradaki oyuncu fiyatı `amount`a yükseltir. */
export function raise(s, amount) {
  if (s.phase !== 'bid') throw new Error('Şu an artırılamaz');
  const a = s.auction;
  const i = a.turn;
  const p = s.players[i];
  if (!Number.isInteger(amount) || amount < minRaise(s)) throw new Error(`En az ${minRaise(s)} vermelisin`);
  if (amount > p.money) throw new Error('Paran yetmiyor');
  const prev = a.leader;
  a.amount = amount;
  a.leader = i;
  a.active = a.active.filter((x) => x !== i);
  a.active.push(prev); // önceki lider artık cevap verebilir
  return advance(s, i);
}

/** Teklif aşaması: sıradaki oyuncu çekilir. */
export function fold(s) {
  if (s.phase !== 'bid') throw new Error('Şu an çekilinemez');
  const a = s.auction;
  const i = a.turn;
  a.active = a.active.filter((x) => x !== i);
  return advance(s, i);
}

export const deckScore = (s, i) => Math.round(s.players[i].cards.reduce((t, id) => t + s.scores[id], 0) * 10) / 10;

/** Sıralama: toplam güç, eşitlikte kalan para. */
export function standings(s) {
  return s.players
    .map((p, i) => ({ index: i, name: p.name, score: deckScore(s, i), money: p.money, cards: p.cards }))
    .sort((a, b) => b.score - a.score || b.money - a.money);
}
