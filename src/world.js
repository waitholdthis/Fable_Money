// The World: one tick is one day in the Thicket. Dawn brings production,
// noon brings the market, dusk brings debts and bookkeeping — and when the
// numbers trace a shape the Storyteller recognizes, night brings a fable.

import { makeRng, seedFromString } from './rng.js';
import { Ledger } from './ledger.js';
import { OrderBook } from './market.js';
import { Telemetry, gini } from './telemetry.js';
import { ARCHETYPES, Agent, act, makeNamer } from './agents.js';
import { CreditDesk } from './credit.js';
import { MOTIFS } from './motifs.js';
import { composeFable } from './storyteller.js';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const YEAR_DAYS = 360;
const GRAIN_SPOILAGE = 0.997; // pantries decay a little every night

const DEFAULT_CENSUS = { ANT: 18, GRASSHOPPER: 14, FOX: 10, OWL: 5, MAGPIE: 13 };

export class World {
  constructor({ seed = 42, census = DEFAULT_CENSUS } = {}) {
    this.seed = typeof seed === 'string' ? seedFromString(seed) : seed >>> 0;
    this.seedLabel = String(seed);
    this.rng = makeRng(this.seed);
    this.day = 0;
    this.ledger = new Ledger();
    this.telemetry = new Telemetry();
    this.credit = new CreditDesk();
    this.credit.world = this;
    this.grainBook = new OrderBook('grain', 10);
    this.glimmerBook = new OrderBook('glimmer', 25);
    this.chronicle = []; // the fables, in order of occurrence
    this.motifCooldowns = new Map();
    this.onFable = null; // optional callback(fable)

    // Genesis: mint the entire money supply, then seal it forever.
    this.agents = [];
    this._agentIndex = new Map();
    const namer = makeNamer(this.rng);
    let id = 0;
    for (const [key, count] of Object.entries(census)) {
      const arch = ARCHETYPES[key];
      for (let i = 0; i < count; i++) {
        const a = new Agent(`a${id++}`, arch, namer(), this.rng);
        this.agents.push(a);
        this._agentIndex.set(a.id, a);
        this.ledger.mint(a.id, this.rng.int(arch.startCoins[0], arch.startCoins[1]));
      }
    }
    this.ledger.seal();
    this.genesisGlimmer = this.agents.reduce((s, a) => s + a.glimmer, 0);
  }

  agentById(id) {
    return this._agentIndex.get(id);
  }

  dayOfYear() {
    return this.day % YEAR_DAYS;
  }

  season() {
    return SEASONS[Math.floor(this.dayOfYear() / 90)];
  }

  year() {
    return Math.floor(this.day / YEAR_DAYS) + 1;
  }

  /** Seasonal productivity: 1.45 at midsummer, 0.55 in deep winter. */
  seasonFactor() {
    return 1 + 0.45 * Math.sin((2 * Math.PI * (this.dayOfYear() - 45)) / YEAR_DAYS);
  }

  priceOf(good) {
    return good === 'grain' ? this.grainBook.lastPrice : this.glimmerBook.lastPrice;
  }

  placeOrder(good, agent, side, price, qty) {
    const book = good === 'grain' ? this.grainBook : this.glimmerBook;
    qty = Math.floor(qty);
    if (qty <= 0 || !(price > 0)) return;
    book.submit({ agentId: agent.id, side, price, qty }, (buyerId, sellerId, q, p) =>
      this._settle(good, buyerId, sellerId, q, p),
    );
  }

  /**
   * Settlement: the only path by which goods and coin change owners in the
   * market. Both legs are checked against reality at the moment of trade.
   */
  _settle(good, buyerId, sellerId, qty, price) {
    const buyer = this.agentById(buyerId);
    const seller = this.agentById(sellerId);
    if (buyerId === sellerId) return { executed: 0, buyerBound: true, sellerBound: true };

    const sellerHas = good === 'grain' ? Math.floor(seller.grain) : seller.glimmer;
    let q = Math.min(qty, sellerHas);
    const sellerBound = q < qty;

    const coins = this.ledger.balance(buyerId);
    let affordable = Math.floor(coins / price);
    // Integer rounding can overshoot by a copper; step down if needed.
    while (affordable > 0 && Math.max(1, Math.round(price * affordable)) > coins) affordable--;
    let buyerBound = false;
    if (q > affordable) {
      q = affordable;
      buyerBound = true;
    }
    if (q <= 0) return { executed: 0, buyerBound: buyerBound || affordable <= 0, sellerBound };

    const cost = Math.max(1, Math.round(price * q));
    if (!this.ledger.transfer(buyerId, sellerId, cost, `${good} x${q}`, this.day)) {
      return { executed: 0, buyerBound: true, sellerBound };
    }
    if (good === 'grain') {
      seller.grain -= q;
      buyer.grain += q;
    } else {
      seller.glimmer -= q;
      buyer.glimmer += q;
    }
    return { executed: q, buyerBound, sellerBound };
  }

  /** Advance one day. Returns any fables born tonight. */
  tick() {
    this.day++;
    const rng = this.rng;
    const sf = this.seasonFactor();

    // Dawn: fields and pantries.
    let production = 0;
    for (const a of this.agents) {
      const grown = a.archetype.baseYield * sf * (0.85 + 0.3 * rng.float());
      a.grain += grown;
      production += grown;
      let ate = false;
      if (a.grain >= 1) {
        a.grain -= 1;
        a.hunger = Math.max(0, a.hunger - 2);
        ate = true;
      } else {
        a.hunger++;
      }
      a.recentHungryNights = a.recentHungryNights * 0.966 + (ate ? 0 : 1);
      a.grain *= GRAIN_SPOILAGE;
    }

    // Morning songs: grasshoppers busk in the square, and any soul with a
    // comfortable purse may toss a copper. This is how coin flows back
    // from the thrifty to the merry — the grasshopper's side of the deal.
    for (const g of this.agents) {
      if (!g.is('GRASSHOPPER')) continue;
      if (!rng.chance(0.3 + 0.4 * ((sf - 0.45) / 1.1))) continue; // sings more in summer
      for (let k = 0; k < 3; k++) {
        const listener = this.agents[rng.int(0, this.agents.length - 1)];
        if (listener === g) continue;
        const purse = this.ledger.balance(listener.id);
        const generosity = 0.05 + (1 - listener.temperament.thrift) * 0.45;
        if (purse > 120 && rng.chance(generosity)) {
          // A fat purse tips better: song is how coin flows back downhill.
          const tip = Math.min(8, 1 + Math.floor(purse / 250));
          this.ledger.transfer(listener.id, g.id, tip, 'song', this.day);
        }
      }
    }

    // The Feast: once each season the whole Thicket celebrates. Musicians
    // are hired, extra bread is eaten, and shiny stones are given as gifts.
    // Festivals are the great recirculator: hoarded coin comes back out.
    if (this.dayOfYear() % 90 === 75) {
      const musicians = this.agents.filter((a) => a.is('GRASSHOPPER'));
      for (const a of this.agents) {
        const purse = this.ledger.balance(a.id);
        if (purse < 80) continue;
        // Even ants dance at the Feast — and pay the band.
        for (let k = 0; k < 2; k++) {
          const m = musicians[rng.int(0, musicians.length - 1)];
          if (m === a) continue;
          const fee = Math.min(15, 2 + Math.floor(purse / 150) + rng.int(0, 3));
          this.ledger.transfer(a.id, m.id, fee, 'feast music', this.day);
        }
        if (rng.chance(0.2 + 0.3 * a.temperament.shine)) {
          this.placeOrder('glimmer', a, 'buy', this.glimmerBook.lastPrice * 1.05, 1);
        }
        this.placeOrder('grain', a, 'buy', Math.min(this.grainBook.lastPrice * 1.08, 12), rng.int(1, 3));
      }
      for (const a of this.agents) {
        if (a.grain >= 2) a.grain -= 1; // feast eating
      }
    }

    // Noon: the market square, visited in fair (random) order.
    for (const a of rng.shuffle([...this.agents])) act(a, this);

    // Dusk: debts come due; the books are closed.
    const defaultsToday = this.credit.settle(this);
    const grainDay = this.grainBook.closeDay();
    const glimmerDay = this.glimmerBook.closeDay();

    const t = this.telemetry;
    t.record('grainPrice', grainDay.price);
    t.record('glimmerPrice', glimmerDay.price);
    t.record('grainVolume', grainDay.volume);
    t.record('glimmerVolume', glimmerDay.volume);
    t.record('velocity', (grainDay.coinVolume + glimmerDay.coinVolume) / this.ledger.genesisTotal);
    t.record('gini', gini(this.agents.map((a) => this.ledger.balance(a.id))));
    t.record('defaults', defaultsToday);
    t.record('hunger', this.agents.reduce((s, a) => s + a.hunger, 0));
    t.record('loansOpen', this.credit.loans.length);
    t.record('production', production);
    for (const a of this.agents) a.recordWealth(this);

    // Night: the Storyteller reads the day's shape of history.
    const fables = [];
    for (const motif of MOTIFS) {
      const readyAt = this.motifCooldowns.get(motif.id) ?? 0;
      if (this.day < readyAt) continue;
      const context = motif.detect(this);
      if (!context) continue;
      this.motifCooldowns.set(motif.id, this.day + motif.cooldown);
      const fable = composeFable(motif, context, this);
      this.chronicle.push(fable);
      fables.push(fable);
      if (this.onFable) this.onFable(fable);
    }

    // The conservation laws are checked, not trusted.
    if (this.day % 30 === 0) {
      this.ledger.assertConservation();
      const glimmerNow = this.agents.reduce((s, a) => s + a.glimmer, 0);
      if (glimmerNow !== this.genesisGlimmer) {
        throw new Error(`Glimmer conservation violated: ${glimmerNow} !== ${this.genesisGlimmer}`);
      }
    }
    return fables;
  }

  run(days, onDay = null) {
    for (let i = 0; i < days; i++) {
      const fables = this.tick();
      if (onDay) onDay(this, fables);
    }
    return this;
  }

  // ---- helpers the Storyteller uses to cast real inhabitants ------------

  maxBy(fn, filter = () => true) {
    let best = null;
    let bestV = -Infinity;
    for (const a of this.agents) {
      if (!filter(a)) continue;
      const v = fn(a);
      if (v > bestV) {
        bestV = v;
        best = a;
      }
    }
    return best;
  }

  richest(key = null) {
    return this.maxBy((a) => this.ledger.balance(a.id), key ? (a) => a.is(key) : () => true);
  }

  /** A final accounting of the world, suitable for an almanac. */
  almanac() {
    const byArch = {};
    for (const key of Object.keys(ARCHETYPES)) {
      const members = this.agents.filter((a) => a.is(key));
      byArch[key] = {
        label: ARCHETYPES[key].plural,
        count: members.length,
        coins: members.reduce((s, a) => s + this.ledger.balance(a.id), 0),
        grain: Math.round(members.reduce((s, a) => s + a.grain, 0)),
        glimmer: members.reduce((s, a) => s + a.glimmer, 0),
        wealth: Math.round(members.reduce((s, a) => s + a.wealth(this), 0)),
      };
    }
    return {
      seed: this.seedLabel,
      days: this.day,
      years: this.year(),
      souls: this.agents.length,
      moneySupply: this.ledger.genesisTotal,
      ledgerEntries: this.ledger.entriesTotal,
      loansIssued: this.credit.totalIssued,
      defaults: this.credit.totalDefaults,
      fables: this.chronicle.length,
      gini: this.telemetry.last('gini'),
      byArchetype: byArch,
      richest: this.richest(),
    };
  }
}
