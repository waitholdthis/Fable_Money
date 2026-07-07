// The five temperaments of the Thicket. Each archetype is a folk-economic
// stance made flesh: the Ant produces and saves, the Grasshopper lives for
// today, the Fox chases momentum, the Owl lends against collateral, and
// the Magpie hoards what glitters. No agent knows any economics — every
// boom, bubble, and crash below is emergent from these small appetites.

export const ARCHETYPES = {
  ANT: {
    key: 'ANT',
    label: 'Ant',
    plural: 'Ants',
    baseYield: 1.35, // grain grown per day before seasonal modulation
    startCoins: [260, 340],
    startGlimmer: [0, 3],
    temperament: { thrift: 0.85, greed: 0.15, fear: 0.5, shine: 0.1 },
  },
  GRASSHOPPER: {
    key: 'GRASSHOPPER',
    label: 'Grasshopper',
    plural: 'Grasshoppers',
    baseYield: 0.9,
    startCoins: [180, 260],
    startGlimmer: [3, 7],
    temperament: { thrift: 0.1, greed: 0.45, fear: 0.2, shine: 0.35 },
  },
  FOX: {
    key: 'FOX',
    label: 'Fox',
    plural: 'Foxes',
    baseYield: 1.08,
    startCoins: [280, 380],
    startGlimmer: [5, 10],
    temperament: { thrift: 0.35, greed: 0.85, fear: 0.35, shine: 0.6 },
  },
  OWL: {
    key: 'OWL',
    label: 'Owl',
    plural: 'Owls',
    baseYield: 1.0,
    startCoins: [800, 1100],
    startGlimmer: [0, 0],
    temperament: { thrift: 0.88, greed: 0.4, fear: 0.6, shine: 0.05 },
  },
  MAGPIE: {
    key: 'MAGPIE',
    label: 'Magpie',
    plural: 'Magpies',
    baseYield: 1.08,
    startCoins: [220, 300],
    startGlimmer: [8, 14],
    temperament: { thrift: 0.5, greed: 0.3, fear: 0.4, shine: 0.95 },
  },
};

const NAME_POOL = [
  'Odessa', 'Bram', 'Tilly', 'Fern', 'Sorrel', 'Pip', 'Nutmeg', 'Barley',
  'Clover', 'Thistle', 'Maple', 'Alder', 'Rye', 'Fennel', 'Tansy', 'Bracken',
  'Hazel', 'Rowan', 'Sedge', 'Aster', 'Vesper', 'Juniper', 'Moss', 'Ember',
  'Sable', 'Birch', 'Larkin', 'Quill', 'Marlow', 'Ivy', 'Cinder', 'Willow',
  'Reed', 'Poppy', 'Sage', 'Dune', 'Frost', 'Gale', 'Onyx', 'Perrin',
  'Lark', 'Tarn', 'Elm', 'Yarrow', 'Nettle', 'Fen', 'Cob', 'Dax',
  'Mira', 'Opal', 'Slate', 'Torin', 'Una', 'Vale', 'Wick', 'Zephyr',
  'Briar', 'Coral', 'Dell', 'Hollis', 'Isolde', 'Kestrel', 'Loam', 'Nim',
];

export class Agent {
  constructor(id, archetype, name, rng) {
    this.id = id;
    this.archetype = archetype;
    this.name = `${name} the ${archetype.label}`;
    this.shortName = name;
    this.grain = 12 + rng.range(0, 8); // pantry stock (float; spoils slowly)
    this.glimmer = rng.int(archetype.startGlimmer[0], archetype.startGlimmer[1]);
    this.hunger = 0; // consecutive days without a full meal
    this.recentHungryNights = 0; // ~30-day decayed count of hungry nights
    this.borrowShameUntil = 0; // day before which no owl will lend again
    this.wealthHistory = []; // trailing marks, capped
    // Temperament: archetype means with individual variation.
    const t = archetype.temperament;
    const jitter = (x) => Math.min(1, Math.max(0, x + rng.gauss() * 0.08));
    this.temperament = {
      thrift: jitter(t.thrift),
      greed: jitter(t.greed),
      fear: jitter(t.fear),
      shine: jitter(t.shine),
    };
  }

  is(key) {
    return this.archetype.key === key;
  }

  /** Mark-to-market net worth in coppers. */
  wealth(world) {
    return (
      world.ledger.balance(this.id) +
      this.grain * world.grainBook.lastPrice +
      this.glimmer * world.glimmerBook.lastPrice
    );
  }

  recordWealth(world) {
    this.wealthHistory.push(this.wealth(world));
    if (this.wealthHistory.length > 45) this.wealthHistory.shift();
  }

  /** Wealth change over the trailing n marks (negative = losses). */
  wealthDelta(n) {
    const h = this.wealthHistory;
    if (h.length < 2) return 0;
    const back = Math.max(0, h.length - 1 - n);
    return h[h.length - 1] - h[back];
  }
}

/** Deal unique woodland names; overflow gets a numeral suffix. */
export function makeNamer(rng) {
  const pool = rng.shuffle([...NAME_POOL]);
  let overflow = 2;
  return () => (pool.length ? pool.pop() : `Wanderer ${overflow++}`);
}

// ---------------------------------------------------------------------------
// Daily behavior. Each function inspects the world and places limit orders,
// borrows, or repays. All quantities are bounded by real holdings — the
// ledger and settlement layer enforce honesty regardless.
// ---------------------------------------------------------------------------

const GRAIN_BUFFER_DAYS = 14; // what an ant considers a prudent pantry
const DESPERATION_HUNGER = 5;
const GRAIN_WORTH = 6; // what a measure of grain is worth to a fed animal

function coins(world, a) {
  return world.ledger.balance(a.id);
}

/** Everyone: if the pantry runs low, buy grain — harder as hunger grows. */
function feedThyself(a, world) {
  // Days of cover desired; in autumn every prudent soul lays in stores.
  const laying = world.season() === 'autumn' ? 1.8 + a.temperament.thrift : 1;
  const need = (4 + a.temperament.thrift * 6) * laying;
  if (a.grain >= need) return;
  const p = world.grainBook.lastPrice;
  const urgency = 1 + Math.min(2.5, a.hunger * 0.22);
  // Anchored by use value: no fed animal pays fever prices for bread,
  // and even a starving one has a limit.
  const cap = GRAIN_WORTH * (1.2 + 0.7 * a.hunger);
  const bid = Math.min(p * (1.02 + 0.08 * world.rng.float()) * urgency, cap);
  const qty = Math.max(1, Math.ceil(need - a.grain));
  const affordable = Math.floor(coins(world, a) / Math.max(1, bid));

  if (affordable < qty && a.hunger >= 2 && a.glimmer > 0) {
    // Sell the shiny to eat: fire-sale pricing when starving.
    const discount = a.hunger >= DESPERATION_HUNGER ? 0.82 : 0.95;
    const pawn = Math.max(6, world.glimmerBook.lastPrice * discount);
    world.placeOrder('glimmer', a, 'sell', pawn, Math.min(a.glimmer, 2));
  }
  if (affordable < qty && a.hunger >= 3 && world.day >= a.borrowShameUntil) {
    world.credit.request(a, Math.ceil(bid * qty * 1.5), 'bread');
  }
  world.placeOrder('grain', a, 'buy', bid, Math.min(qty, Math.max(1, affordable + 2)));
}

/**
 * Anyone with more grain than their temperament wants to store brings the
 * rest to market. Deep pantries undercut: gluts push prices down, not just
 * up — but no one sells below what the growing was worth.
 */
function sellSurplus(a, world) {
  const seasonalPad = world.season() === 'autumn' ? 12 : 0; // hold for winter
  const buffer = 8 + a.temperament.thrift * 14 + seasonalPad; // thrifty souls store more
  const surplus = Math.floor(a.grain - buffer);
  if (surplus < 2) return;
  const p = world.grainBook.lastPrice;
  const pressure = Math.min(0.3, surplus * 0.012);
  const ask = Math.min(Math.max(2.5, p * (1.06 - pressure - 0.08 * world.rng.float())), GRAIN_WORTH * 5);
  world.placeOrder('grain', a, 'sell', ask, surplus);
}

function actAnt(a, world) {
  feedThyself(a, world);
  sellSurplus(a, world);
  const c = coins(world, a);
  // A very full purse looks for a store of value — even a sensible ant
  // will buy a shiny stone; during a fever, more than one.
  const p = world.glimmerBook.lastPrice;
  const fevered =
    world.telemetry.length() > 90 && p > 1.5 * world.telemetry.ma('glimmerPrice', 90);
  const sensible = p < GRAIN_WORTH * 8; // no ant pays a fortune for a pebble...
  if (c > 400 && (sensible || fevered) && world.rng.chance(fevered ? 0.16 : 0.1)) {
    // ...unless the whole Thicket swears the pebble only ever goes up.
    world.placeOrder('glimmer', a, 'buy', p * (1.0 + 0.03 * world.rng.float()), 1);
  }
  // But an ant also takes profits when the fever gets absurd.
  if (a.glimmer > 1 && fevered && p > 2.2 * world.telemetry.ma('glimmerPrice', 90) && world.rng.chance(0.3)) {
    world.placeOrder('glimmer', a, 'sell', p * 0.99, a.glimmer - 1);
  }
}

function actGrasshopper(a, world) {
  feedThyself(a, world);
  sellSurplus(a, world);
  const c = coins(world, a);
  // Song and sunshine: in flush times, grasshoppers chase the shiny.
  if (c > 220 && world.rng.chance(0.18 + 0.3 * a.temperament.shine * world.seasonFactor())) {
    const p = world.glimmerBook.lastPrice;
    const qty = 1 + (world.rng.chance(a.temperament.greed) ? 1 : 0);
    world.placeOrder('glimmer', a, 'buy', p * (1.0 + 0.06 * world.rng.float()), qty);
  }
  // At silly prices, sell the family stone and sing about it.
  const anchor = world.telemetry.ma('glimmerPrice', 200);
  if (a.glimmer > 0 && anchor && world.glimmerBook.lastPrice > anchor * 2 && world.rng.chance(0.3)) {
    world.placeOrder('glimmer', a, 'sell', world.glimmerBook.lastPrice * 1.0, 1);
  }
  // When coin runs thin outside of hunger, quietly pawn a stone.
  if (c < 60 && a.glimmer > 1 && world.rng.chance(0.5)) {
    world.placeOrder('glimmer', a, 'sell', Math.max(7, world.glimmerBook.lastPrice * 0.97), 1);
  }
}

function actFox(a, world) {
  feedThyself(a, world);
  sellSurplus(a, world);
  const t = world.telemetry;
  if (t.length() < 12) return;
  const short = t.ma('glimmerPrice', 8);
  const long = t.ma('glimmerPrice', 45);
  const p = world.glimmerBook.lastPrice;
  const c = coins(world, a);

  if (short > long * 1.02) {
    // Momentum up: lever in. The fox borrows against its own hoard.
    const conviction = Math.min(1, (short / long - 1) * 8) * a.temperament.greed;
    let budget = Math.floor(c * (0.25 + 0.55 * conviction));
    if (
      conviction > 0.35 &&
      c < p * 8 &&
      a.glimmer >= 3 &&
      world.day >= a.borrowShameUntil &&
      world.rng.chance(0.6)
    ) {
      world.credit.request(a, Math.round(p * (2 + 4 * a.temperament.greed)), 'speculation');
      budget = Math.floor(coins(world, a) * 0.8);
    }
    const qty = Math.floor(budget / (p * 1.04));
    if (qty >= 1) world.placeOrder('glimmer', a, 'buy', p * (1.02 + 0.05 * world.rng.float()), Math.min(qty, 12));
  } else if (short < long * 0.985 && a.glimmer > 0) {
    // Momentum down: the fox does not argue with the wind.
    const panic = a.temperament.fear + (long > 0 ? Math.min(1, (1 - short / long) * 6) : 0);
    const qty = panic > 0.8 ? a.glimmer : Math.max(1, Math.floor(a.glimmer * 0.5));
    const ask = Math.max(7, p * (0.99 - 0.05 * Math.min(1, panic)));
    world.placeOrder('glimmer', a, 'sell', ask, qty);
  } else if (a.glimmer > 0 && world.rng.chance(0.35)) {
    // No wind at all: flip a stone for a fox's margin. But a market where
    // nothing trades is a market quoting a price nobody will pay — when
    // volume dies, the impatient fox undercuts until it finds the real bid.
    const thin = t.ma('glimmerVolume', 12) < 0.5;
    const mult = thin ? 0.9 + 0.08 * world.rng.float() : 1.03 + 0.08 * world.rng.float();
    world.placeOrder('glimmer', a, 'sell', Math.max(7, p * mult), 1);
  }
  // And at absurd multiples of the long anchor, even a bullish fox rings
  // the till. Sellers into strength are what give bubbles their ceiling.
  const anchor = t.ma('glimmerPrice', 200);
  if (a.glimmer > 1 && p > anchor * 2.1 && world.rng.chance(0.25 * a.temperament.greed)) {
    world.placeOrder('glimmer', a, 'sell', p * (1.0 + 0.03 * world.rng.float()), Math.max(1, Math.floor(a.glimmer * 0.4)));
  }
}

function actOwl(a, world) {
  feedThyself(a, world);
  const t = world.telemetry;
  const p = world.grainBook.lastPrice;
  const season = world.season();
  // Granary arbitrage: buy grain cheap in the plentiful months,
  // sell it dear when the snow comes. Owls are the Thicket's stabilizers —
  // but the counting-house reserve comes first: an owl must stay liquid to lend.
  const c = coins(world, a);
  if ((season === 'spring' || season === 'summer') && c > 500 && p < GRAIN_WORTH * 0.8 && a.grain < 130) {
    const budget = Math.floor((c - 400) * 0.05);
    const qty = Math.floor(budget / (p * 1.02));
    if (qty >= 2) world.placeOrder('grain', a, 'buy', p * 1.02, Math.min(qty, 8));
  }
  const hoard = Math.floor(a.grain - GRAIN_BUFFER_DAYS - 6);
  if ((season === 'autumn' || season === 'winter') && hoard >= 2) {
    // Sell into the stockpiling rush and the winter itself, at prices that
    // clear: a granary is a business, not a museum.
    const daily = Math.max(1, Math.floor(hoard * 0.1));
    world.placeOrder('grain', a, 'sell', Math.max(GRAIN_WORTH * 1.05, p * 1.02), daily);
  } else if (hoard > 60) {
    // Trim only what the granary cannot hold, never at a loss.
    world.placeOrder('grain', a, 'sell', Math.max(GRAIN_WORTH * 0.75, p), hoard - 50);
  }
  // Owls do not keep glimmer; seized collateral is sold, not loved.
  if (a.glimmer > 0) {
    world.placeOrder('glimmer', a, 'sell', Math.max(7, world.glimmerBook.lastPrice * 0.94), a.glimmer);
  }
}

function actMagpie(a, world) {
  feedThyself(a, world);
  sellSurplus(a, world);
  const c = coins(world, a);
  const p = world.glimmerBook.lastPrice;
  const reserve = world.grainBook.lastPrice * 12; // keep some bread money back
  if (c > reserve + p * 1.2 && world.rng.chance(0.25 + 0.35 * a.temperament.shine)) {
    world.placeOrder('glimmer', a, 'buy', p * (1.0 + 0.04 * world.rng.float()), world.rng.int(1, 2));
  }
  // A magpie parts with a stone rarely, and never cheaply — though at
  // dizzy heights even a magpie's grip loosens a little.
  const anchor = world.telemetry.ma('glimmerPrice', 200);
  const dizzy = anchor ? Math.min(0.2, 0.08 * (p / (anchor * 1.5))) : 0.08;
  if (a.glimmer > 6 && world.rng.chance(dizzy)) {
    const thin = world.telemetry.ma('glimmerVolume', 12) < 0.5;
    world.placeOrder('glimmer', a, 'sell', p * (thin ? 0.95 : 1.1 + 0.1 * world.rng.float()), 1);
  }
}

const BEHAVIOR = {
  ANT: actAnt,
  GRASSHOPPER: actGrasshopper,
  FOX: actFox,
  OWL: actOwl,
  MAGPIE: actMagpie,
};

export function act(agent, world) {
  BEHAVIOR[agent.archetype.key](agent, world);
}
