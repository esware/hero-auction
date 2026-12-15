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
let games = 0, burned = 0, sold = 0, forcedN = 0, full = 0, playersSeen = 0;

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
    assert.equal(s.auction.owner, s.starter);
  }
}

const ALL = E.UNIVERSES.map((u) => u.id);
const combos = [...ALL.map((id) => [id]), ['marvel', 'dc'], ['mcu', 'dceu'], ['xmen', 'batman', 'spider'], ALL];
assert.equal(E.poolFor(ALL, CHARACTERS).length, CHARACTERS.length, 'evrensiz karakter var');
for (const universes of combos) {
  const pool = E.poolFor(universes, CHARACTERS);
  assert.equal(new Set(pool.map((c) => c.id)).size, pool.length, 'havuzda tekrar');
  for (let n = E.MIN_PLAYERS; n <= E.MAX_PLAYERS; n++) {
    if (pool.length < n * E.DECK_SIZE) {
      assert.throws(() => E.createGame({ universes, names: Array(n).fill('x'), pool, rnd }));
      continue;
    }
    for (let g = 0; g < 800; g++) {
      const s = E.createGame({ universes, names: Array.from({ length: n }, (_, i) => 'P' + i), pool, rnd });
      const aggr = rnd(); // oyundan oyuna değişen saldırganlık
      let steps = 0;
      while (s.phase !== 'over') {
        assert.ok(++steps < 5000, 'oyun bitmiyor');
        check(s);
        if (s.phase === 'result') {
          assert.ok(!s.last.burned, 'kart yanmamalı');
          if (s.last.forced) {
            forcedN++;
            assert.equal(s.last.winner, s.starter, 'mecburi kart sıra sahibine gitmeli');
            assert.ok(s.last.price === E.BASE_PRICE || (s.last.price === 0 && s.players[s.last.winner].money < E.BASE_PRICE), 'mecburi fiyat yanlış');
          } else sold++;
          E.nextCard(s);
        } else if (s.phase === 'open') {
          if (rnd() < 0.25 + 0.6 * (1 - aggr)) E.pass(s);
          else {
            const money = s.players[s.auction.turn].money;
            E.open(s, rnd() < 0.1 ? money : Math.min(money, E.BASE_PRICE + Math.floor(rnd() * 20)));
          }
        } else {
          if (rnd() < 0.3 + 0.5 * (1 - aggr)) E.fold(s);
          else {
            const money = s.players[s.auction.turn].money;
            E.raise(s, rnd() < 0.1 ? money : Math.min(money, E.minRaise(s) + Math.floor(rnd() * 15)));
          }
        }
      }
      check(s);
      const st = E.standings(s);
      assert.equal(st.length, n);
      for (let i = 1; i < n; i++) assert.ok(st[i - 1].score >= st[i].score, 'sıralama bozuk');
      assert.ok(s.players.every((p) => p.cards.length === E.DECK_SIZE), 'deste dolmadan bitti');
      assert.equal(s.deck.length, 0);
      full += s.players.filter((p) => p.cards.length === E.DECK_SIZE).length;
      playersSeen += n;
      games++;
    }
  }
}

// Geçersiz hamleler reddedilmeli
{
  const pool = E.poolFor(['marvel', 'dc'], CHARACTERS);
  const s = E.createGame({ universes: ['marvel', 'dc'], names: ['A', 'B', 'C'], pool, rnd });
  const base = E.BASE_PRICE;
  assert.throws(() => E.open(s, base - 1));
  assert.throws(() => E.open(s, 500));
  assert.throws(() => E.raise(s, 50));
  E.open(s, base);
  assert.equal(s.phase, 'bid');
  assert.throws(() => E.raise(s, base));
  assert.throws(() => E.raise(s, base + 2.5));
  assert.throws(() => E.pass(s));
  E.fold(s); E.fold(s);
  assert.equal(s.phase, 'result');
  assert.deepEqual(s.last, { card: s.card, winner: 0, price: base });
  assert.equal(s.players[0].money, E.START_MONEY - base);

  // Mecburi kart: kimse istemezse kart sıra sahibine kalır.
  E.nextCard(s); // sıra B'de, parası var
  assert.equal(s.auction.owner, 1);
  let card = s.card;
  E.pass(s); E.pass(s); E.pass(s); // B, C, A istemedi -> B taban fiyata almak zorunda
  assert.deepEqual(s.last, { card, winner: 1, price: base, forced: true });
  assert.equal(s.players[1].money, E.START_MONEY - base);

  s.players[2].money = 1; s.players[2].spent = E.START_MONEY - 1;
  E.nextCard(s); // sıra C'de ama parası yetmiyor: ilk söz A'da
  assert.equal(s.auction.owner, 2);
  assert.equal(s.auction.turn, 0);
  card = s.card;
  E.pass(s); E.pass(s); // A ve B istemedi -> C bedavaya alır
  assert.deepEqual(s.last, { card, winner: 2, price: 0, forced: true });
  assert.equal(s.players[2].money, 1);

  E.nextCard(s); // sıra A
  E.pass(s);
  assert.equal(s.auction.turn, 1, 'A bıraktı, söz B\'de');
  E.open(s, base); // B aldı (C parasız, A pas geçmişti)
  assert.equal(s.last.winner, 1);
  assert.equal(s.last.forced, undefined);

  E.nextCard(s); E.nextCard(s); // sıra B, sonra tekrar parasız C
  if (s.auction.owner !== 2) { while (s.phase === 'open') E.pass(s); E.nextCard(s); }
  assert.equal(s.auction.owner, 2);
  E.open(s, base); // rakip satın alır: C'ye kalmaz
  if (s.phase === 'bid') E.fold(s);
  assert.notEqual(s.last.winner, 2);
}

console.log(`OK — ${games} oyun, ${sold} satış, ${forcedN} mecburi, destesini dolduran oyuncu oranı %${((full / playersSeen) * 100).toFixed(1)}`);
