// The laws of the Thicket, checked by machine:
//   1. Conservation — not one copper is created or destroyed after genesis.
//   2. Determinism — the same seed retells the same history, word for word.
//   3. Honesty — the ledger refuses overdrafts and post-genesis minting.
//   4. Fair markets — price-time priority and correct settlement.

import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { Ledger } from '../src/ledger.js';
import { OrderBook } from '../src/market.js';

test('conservation: money supply is invariant over three years', () => {
  const w = new World({ seed: 7 });
  const genesis = w.ledger.genesisTotal;
  w.run(3 * 360);
  w.ledger.assertConservation();
  assert.equal(w.ledger.totalSupply(), genesis);
  const glimmer = w.agents.reduce((s, a) => s + a.glimmer, 0);
  assert.equal(glimmer, w.genesisGlimmer);
  for (const a of w.agents) {
    assert.ok(w.ledger.balance(a.id) >= 0, `${a.name} has negative coin`);
    assert.ok(a.glimmer >= 0, `${a.name} has negative glimmer`);
    assert.ok(a.grain >= 0, `${a.name} has negative grain`);
  }
});

test('determinism: the same seed retells the same fable, coin for coin', () => {
  const run = () => {
    const w = new World({ seed: 'the-thicket' });
    w.run(2 * 360);
    return {
      chronicle: JSON.stringify(w.chronicle),
      balances: w.agents.map((a) => [a.name, w.ledger.balance(a.id), a.glimmer]),
      prices: [w.grainBook.lastPrice, w.glimmerBook.lastPrice],
    };
  };
  const a = run();
  const b = run();
  assert.equal(a.chronicle, b.chronicle);
  assert.deepEqual(a.balances, b.balances);
  assert.deepEqual(a.prices, b.prices);
});

test('different seeds tell different histories', () => {
  const w1 = new World({ seed: 1 });
  const w2 = new World({ seed: 2 });
  w1.run(360);
  w2.run(360);
  const b1 = w1.agents.map((a) => w1.ledger.balance(a.id)).join(',');
  const b2 = w2.agents.map((a) => w2.ledger.balance(a.id)).join(',');
  assert.notEqual(b1, b2);
});

test('ledger: overdrafts are impossible, minting after seal is forbidden', () => {
  const l = new Ledger();
  l.mint('ant', 100);
  l.mint('fox', 50);
  l.seal();
  assert.throws(() => l.mint('fox', 1), /sealed/);
  assert.equal(l.transfer('fox', 'ant', 51), false);
  assert.equal(l.balance('fox'), 50);
  assert.equal(l.transfer('fox', 'ant', 50), true);
  assert.equal(l.balance('fox'), 0);
  assert.equal(l.balance('ant'), 150);
  assert.throws(() => l.transfer('ant', 'fox', 1.5), /non-integer/);
  l.assertConservation();
});

test('order book: trades execute at the resting price with time priority', () => {
  const book = new OrderBook('grain', 10);
  const trades = [];
  const settle = (buyer, seller, qty, price) => {
    trades.push({ buyer, seller, qty, price });
    return { executed: qty, buyerBound: false, sellerBound: false };
  };
  book.submit({ agentId: 's1', side: 'sell', price: 9, qty: 5 }, settle);
  book.submit({ agentId: 's2', side: 'sell', price: 9, qty: 5 }, settle); // same price, later
  book.submit({ agentId: 's3', side: 'sell', price: 11, qty: 5 }, settle);
  book.submit({ agentId: 'b1', side: 'buy', price: 10, qty: 8 }, settle);

  assert.equal(trades.length, 2);
  assert.deepEqual(trades[0], { buyer: 'b1', seller: 's1', qty: 5, price: 9 }); // oldest first
  assert.deepEqual(trades[1], { buyer: 'b1', seller: 's2', qty: 3, price: 9 }); // resting price
  assert.equal(book.asks.length, 2); // s2 remainder + s3
  assert.equal(book.asks[0].qty, 2);
  assert.equal(book.lastPrice, 9);
});

test('order book: an insolvent resting order is swept aside, matching continues', () => {
  const book = new OrderBook('glimmer', 25);
  const settle = (buyer, seller, qty, price) => {
    if (seller === 'ghost') return { executed: 0, buyerBound: false, sellerBound: true };
    return { executed: qty, buyerBound: false, sellerBound: false };
  };
  book.submit({ agentId: 'ghost', side: 'sell', price: 20, qty: 5 }, settle);
  book.submit({ agentId: 'real', side: 'sell', price: 21, qty: 5 }, settle);
  book.submit({ agentId: 'buyer', side: 'buy', price: 25, qty: 5 }, settle);
  assert.equal(book.lastPrice, 21); // ghost dropped, real filled
  assert.equal(book.asks.length, 0);
});

test('a long century: ten years without a single violated invariant', () => {
  const w = new World({ seed: 99 });
  w.run(10 * 360);
  w.ledger.assertConservation();
  assert.ok(w.chronicle.length >= 1, 'a decade should produce at least one fable');
  assert.ok(w.telemetry.length() === 10 * 360);
});
