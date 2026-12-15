// Motoru rastgele oyunlarla sınar: node tools/sim-test.mjs
import assert from 'node:assert/strict';
import { CHARACTERS } from '../data/characters.js';
import * as E from '../js/engine.js';

// Veri kontrolleri
const scores = CHARACTERS.map((c) => c.score);
assert.equal(new Set(scores).size, scores.length, 'eşit puan var');
assert.ok(scores.every((x) => x > 0 && x <= 100), 'puan aralık dışı');
assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, CHARACTERS.length, 'tekrarlı id');

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
let games = 0, burned = 0, sold = 0, full = 0, playersSeen = 0;

function check(s) {
  const owned = s.players.flatMap((p) => p.cards);
  assert.equal(new Set(owned).size, owned.length, 'kart iki kişide');
  for (const p of s.players) {
    assert.ok(p.money >= 0, 'para eksiye düştü');
    assert.ok(p.cards.length <= E.DECK_SIZE, '5ten fazla kart');
    assert.equal(p.money + p.spent, E.START_MONEY, 'para korunmuyor');
  }
  if (s.auction) {
    const t = s.players[s.auction.turn];
    assert.ok(t.cards.length < E.DECK_SIZE, 'destesi dolu oyuncuya sıra geldi');
    if (s.phase === 'bid') {
      assert.notEqual(s.auction.turn, s.auction.leader, 'lider kendine karşı artırıyor');
      assert.ok(t.money >= E.minRaise(s), 'parası yetmeyene sıra geldi');
      assert.ok(s.players[s.auction.leader].money >= s.auction.amount, 'lider teklifini ödeyemez');
    } else assert.ok(E.canOpen(s, s.auction.turn), 'açamayacak oyuncuya sıra geldi');
  }
}

for (const mode of E.MODES) {
  const pool = E.poolFor(mode.id, CHARACTERS);
  assert.ok(pool.length >= E.MAX_PLAYERS * E.DECK_SIZE, `${mode.id} havuzu küçük: ${pool.length}`);
  for (let n = E.MIN_PLAYERS; n <= E.MAX_PLAYERS; n++) {
    for (let g = 0; g < 1500; g++) {
      const s = E.createGame({ modeId: mode.id, names: Array.from({ length: n }, (_, i) => 'P' + i), pool, rnd });
      const aggr = rnd(); // oyundan oyuna değişen saldırganlık
      let steps = 0;
      while (s.phase !== 'over') {
        assert.ok(++steps < 5000, 'oyun bitmiyor');
        check(s);
        if (s.phase === 'result') {
          s.last.burned ? burned++ : sold++;
          E.nextCard(s);
        } else if (s.phase === 'open') {
          if (rnd() < 0.25 + 0.6 * (1 - aggr)) E.pass(s);
          else {
            const base = E.basePrice(s.scores[s.card]);
            const money = s.players[s.auction.turn].money;
            E.open(s, rnd() < 0.1 ? money : Math.min(money, base + 5 * Math.floor(rnd() * 10)));
          }
        } else {
          if (rnd() < 0.3 + 0.5 * (1 - aggr)) E.fold(s);
          else {
            const money = s.players[s.auction.turn].money;
            E.raise(s, rnd() < 0.1 ? money : Math.min(money, E.minRaise(s) + 5 * Math.floor(rnd() * 12)));
          }
        }
      }
      check(s);
      const st = E.standings(s);
      assert.equal(st.length, n);
      for (let i = 1; i < n; i++) assert.ok(st[i - 1].score >= st[i].score, 'sıralama bozuk');
      assert.ok(s.deck.length === 0 || s.players.every((p) => p.cards.length === E.DECK_SIZE), 'erken bitti');
      full += s.players.filter((p) => p.cards.length === E.DECK_SIZE).length;
      playersSeen += n;
      games++;
    }
  }
}

// Geçersiz hamleler reddedilmeli
{
  const pool = E.poolFor('crossover', CHARACTERS);
  const s = E.createGame({ modeId: 'crossover', names: ['A', 'B', 'C'], pool, rnd });
  const base = E.basePrice(s.scores[s.card]);
  assert.throws(() => E.open(s, base - 5));
  assert.throws(() => E.open(s, 5000));
  assert.throws(() => E.raise(s, 500));
  E.open(s, base);
  assert.equal(s.phase, 'bid');
  assert.throws(() => E.raise(s, base));
  assert.throws(() => E.raise(s, base + 2.5));
  assert.throws(() => E.pass(s));
  E.fold(s); E.fold(s);
  assert.equal(s.phase, 'result');
  assert.deepEqual(s.last, { card: s.card, winner: 0, price: base });
  assert.equal(s.players[0].money, E.START_MONEY - base);
}

console.log(`OK — ${games} oyun, ${sold} satış, ${burned} yanan kart, destesini dolduran oyuncu oranı %${((full / playersSeen) * 100).toFixed(1)}`);
