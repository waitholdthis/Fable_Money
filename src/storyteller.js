// The Storyteller turns a detected motif into a fable. Every proper noun
// and every number in the text is real: the protagonist is the actual
// agent whose ledger tells that story, the prices are the market's own.
// The grammar is deterministic under the world's seed — retell the seed,
// retell the fable, word for word.

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function coppers(n) {
  return `${n} ${n === 1 ? 'copper' : 'coppers'}`;
}

const GRAMMAR = {
  GILDED_FEVER: {
    titles: [
      (c) => `The Stone Worth ${c.price} Coppers`,
      () => `The Gilded Fever`,
      (c) => `How Shine Begat Shine`,
    ],
    bodies: [
      (c, w) =>
        `In the ${w.season()} of Year ${w.year()}, glimmer-stones climbed to ${c.price} coppers apiece — ${c.multiple} times their old worth. ${c.zealot.name} would not sell a single stone, and borrowed against the whole hoard to buy more, whispering that shine begets shine. In the market square, ${c.loans > 0 ? `${c.loans} such promissory notes` : 'fresh promissory notes'} changed hands before noon, and even ${c.skeptic.name}, who trusted only grain, paused to look.`,
      (c, w) =>
        `A stone that fed no one and warmed no den sold for ${c.price} coppers in the ${w.season()} market of Year ${w.year()}. ${c.zealot.name} owned more of them than anyone and slept beside the pile. When asked what a glimmer-stone was truly worth, the fox smiled: "Whatever the next buyer says." The next buyers kept saying more.`,
    ],
    morals: [
      'What everyone believes cannot fall is already falling.',
      'A price is a promise made by strangers to strangers.',
      'The fever feels like wisdom to everyone who has it.',
    ],
  },
  THE_SHATTERING: {
    titles: [
      () => `The Shattering`,
      (c) => `The Day the Stones Fell to ${c.price}`,
      () => `What the Next Buyer Said`,
    ],
    bodies: [
      (c, w) =>
        `The stones that had touched ${c.peak} coppers fetched ${c.price} by the ${w.season()} of Year ${w.year()} — ${c.lostShare} parts in a hundred, gone like frost at noon. ${c.ruined.name} had borrowed to buy at the top and now sold at the bottom to eat, learning both halves of the same lesson in one season. ${c.steady.name}, whose wealth was grain and patience, noticed the crash mostly as a quieter market square.`,
      (c, w) =>
        `One morning in Year ${w.year()} the next buyer finally said "less," and then every buyer said it at once. Glimmer fell from ${c.peak} to ${c.price} coppers while the kettle was still warm. ${c.ruined.name} watched a winter's fortune become a story to frighten kits with. The stones themselves were unchanged: exactly as shiny, exactly as useless, as the day they were dug.`,
    ],
    morals: [
      'The stone never promised anything. The prices did.',
      'Markets take the stairs up and the window down.',
      'What is bought with borrowed courage is sold in borrowed time.',
    ],
  },
  BROKEN_PROMISES: {
    titles: [
      () => `The Season of Broken Promises`,
      (c) => `${c.defaults} Debts and a Long Memory`,
    ],
    bodies: [
      (c, w) =>
        `In Year ${w.year()}, ${c.defaults} promises came due that could not be kept, and the owls began asking ${c.rate} coppers on the hundred where once they had asked eight. ${c.banker.name} spread seized glimmer across the ledger-desk and sighed at how bright and worthless it looked. ${c.defaulter ? `${c.defaulter.name} left the counting-tree with empty paws and a name written in the book of shame.` : 'More than one name was written in the book of shame that season.'}`,
      (c, w) =>
        `The counting-tree grew quiet in Year ${w.year()}. After ${c.defaults} defaults, ${c.banker.name} lent only to those who did not need it, at ${c.rate} on the hundred. Coin that once flowed like spring melt now sat frozen in careful nests, and honest borrowers paid for the sins of bold ones.`,
    ],
    morals: [
      'Credit is trust wearing a number.',
      'One broken promise raises the price of every promise after it.',
      'The lender remembers longest what the borrower forgets first.',
    ],
  },
  LEAN_WINTER: {
    titles: [
      () => `The Lean Winter`,
      (c) => `Grain at ${c.price}`,
    ],
    bodies: [
      (c, w) =>
        `The winter of Year ${w.year()} put grain at ${c.price} coppers the measure — it had sold for ${c.summerPrice} under the summer sun. ${c.hungriest.name} went to sleep hungry ${Math.max(1, Math.round(c.hungriest.recentHungryNights))} nights that moon and thought often of songs that had seemed, at the time, a fine day's work. At the granary door, ${c.provider.name} sold by the strict measure and said, not unkindly: "Summer was when this bread was cheap."`,
      (c, w) =>
        `Snow came early in Year ${w.year()} and the price of grain climbed to ${c.price} coppers where ${c.summerPrice} had bought it in the warm months. The whole Thicket carried ${c.totalHunger} nights of hunger between them that season. Those who had traded shine for supper found the exchange humbler than the one that had gone the other way.`,
    ],
    morals: [
      'Winter grades the summer’s homework.',
      'You cannot eat what only glitters.',
      'The granary is a letter written to your future self.',
    ],
  },
  FROZEN_COIN: {
    titles: [
      () => `The Winter of Frozen Coin`,
      () => `The Coin That Slept`,
    ],
    bodies: [
      (c, w) =>
        `In Year ${w.year()} the coppers themselves seemed to hibernate. Coin passed from paw to paw at half its old pace, and ${c.hoarder.name} alone sat upon ${c.share} of every hundred coppers in the Thicket. The market square was not poor, exactly — it was silent, which is poverty wearing better clothes.`,
      (c, w) =>
        `The Thicket learned in Year ${w.year()} that money is only warm while it moves. With ${c.hoarder.name} nesting on ${c.share} coppers of every hundred and the rest held tight in fearful paws, prices drifted and stalls stood empty. Nothing had been lost, and yet everything was scarcer.`,
    ],
    morals: [
      'A hoarded coin buys nothing and costs everyone.',
      'Money is a message; unsent, it says nothing.',
      'The miser’s pile is the market’s missing weather.',
    ],
  },
  SEASON_OF_PLENTY: {
    titles: [
      () => `The Season of Plenty`,
      (c) => `Bread at ${c.price}`,
    ],
    bodies: [
      (c, w) =>
        `The summer of Year ${w.year()} was so kind that grain fell to ${coppers(c.price)} the measure and no soul in the Thicket went to sleep hungry. ${c.grower.name} had grown more than any other and grumbled, in the way of growers, that plenty is hard on the seller. The granaries held ${c.granaries} measures against a winter no one wanted to think about, and a few thought about it anyway.`,
      (c, w) =>
        `In Year ${w.year()} the fields gave until the carts complained. Grain sold for ${coppers(c.price)}, hunger was a rumor, and even the grasshoppers salted a little away — though not, it must be said, very much. ${c.grower.name} looked at the ${c.granaries} full measures in the Thicket's granaries and permitted one entire smile.`,
    ],
    morals: [
      'Abundance is the easiest test and the most often failed.',
      'Cheap bread is the sound of many quiet mornings of work.',
      'Save in the season that laughs at saving.',
    ],
  },
};

/**
 * Compose a fable from a detected motif and its cast of real inhabitants.
 * Deterministic under the world's rng.
 */
export function composeFable(motif, context, world) {
  const g = GRAMMAR[motif.id];
  const title = world.rng.pick(g.titles)(context, world);
  const body = world.rng.pick(g.bodies)(context, world);
  const moral = world.rng.pick(g.morals);
  return {
    day: world.day,
    year: world.year(),
    season: cap(world.season()),
    motif: motif.id,
    kind: motif.kind,
    title,
    body,
    moral,
  };
}
