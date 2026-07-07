# Fable Money

*An economy that writes its own fables.*

Fable Money is a deterministic agent-based micro-economy — real double-entry
bookkeeping, a real order-book market, real collateralized credit — inhabited
by sixty storybook animals. Ants produce and save. Grasshoppers sing and
spend. Foxes chase momentum with borrowed coin. Owls lend against collateral.
Magpies hoard whatever glitters.

No agent knows any economics. And yet: bubbles inflate, credit crunches
bite, lean winters starve the improvident, and hoarded coin freezes the
market square. When the simulation's own telemetry traces one of these
shapes, a **Storyteller** detects the motif and composes a fable about it —
starring, by name, the actual animals whose ledgers tell that story.

```
── Day 151 · Summer, Year 1 ─ WHAT THE NEXT BUYER SAID
One morning in Year 1 the next buyer finally said "less," and then every
buyer said it at once. Glimmer fell from 775 to 443 coppers while the kettle
was still warm. Torin the Fox watched a winter's fortune become a story to
frighten kits with. The stones themselves were unchanged: exactly as shiny,
exactly as useless, as the day they were dug.
  ⚖  Markets take the stairs up and the window down.
```

Nothing above was scripted. The fox is real (he leveraged into the top and
was margin-called by an owl), the prices are the market's own, and the crash
emerged from nothing but small appetites colliding in an order book.

## Why this exists

Economics is usually taught with equations and remembered with stories. This
project closes the loop: it *derives the stories from the equations*. Every
Aesop-shaped truth in the chronicle — that bubbles are consensus, that credit
is trust wearing a number, that winter grades the summer's homework — is
re-proven from first principles on every run, then told the way humans have
always told it.

It is also an argument about generative narrative: the strongest stories
aren't sampled from a language model, they're **earned by a world**. The
Storyteller here can only say what actually happened.

## The three laws

The engine is built on invariants that are checked, not assumed
(`npm test` enforces all of them):

1. **Conservation.** The entire money supply is minted at genesis, then the
   ledger is sealed. Every trade, tip, loan, and seizure is a double-entry
   transfer. After ten simulated years, the supply is *exactly* what was
   minted — to the copper. Glimmer-stones obey the same law.
2. **Determinism.** One integer (or string) seed decides everything. The same
   seed retells the same history — every price tick, every default, every
   fable, word for word. `npx fable-money --seed 42` is a citation.
3. **Honesty.** Overdrafts are structurally impossible. An order that cannot
   pay dies at settlement. Credit moves existing coin; defaults transfer
   collateral, and defaulters are remembered.

## Quick start

Requires Node ≥ 18. No dependencies — not one.

```sh
git clone https://github.com/waitholdthis/fable_money.git
cd fable_money

# run a three-year chronicle
node bin/fable-money.js --seed 42

# ten years, different world
node bin/fable-money.js --seed the-thicket --years 10

# machine-readable chronicle + almanac
node bin/fable-money.js --seed 42 --json

# the laws, enforced
npm test
```

### The living demo

```sh
npm run bundle     # builds demo/fable-money.bundle.js
open demo/index.html
```

A live view of the Thicket: grain and glimmer prices drawn as the years
pass (winters shaded), the five houses' fortunes rising and falling, and
fables appearing in the Chronicle the moment history earns them. Pick any
seed and press *Retell*.

### As a library

```js
import { World } from 'fable-money';

const world = new World({ seed: 'my-thicket' });
world.onFable = (f) => console.log(`${f.title} — ${f.moral}`);
world.run(5 * 360); // five years

console.log(world.almanac());          // who ended up with what
console.log(world.telemetry.series);   // every daily price, velocity, gini…
world.ledger.assertConservation();     // throws if a single copper leaked
```

## How it works

```
              ┌──────────────────────────────────────────────┐
              │                 World.tick()                 │
              │            (one day in the Thicket)          │
              └──────────────────────────────────────────────┘
 dawn: fields   grain grows (seasonal sine), meals are eaten,
                grasshoppers busk, festival days recirculate hoards
 noon: market   agents place limit orders from temperament
                → OrderBook (price-time priority, continuous double auction)
                → settlement checks *real* balances at the moment of trade
 dusk: debts    CreditDesk collects or seizes collateral; books close;
                a no-trade day decays the mark toward the real bid
 night: story   Telemetry records prices/velocity/gini/defaults/hunger
                → motif detectors read the shape of history
                → Storyteller casts the fable from the actual ledger
```

| Module | What it is |
|---|---|
| `src/ledger.js` | Double-entry ledger; sealed money supply; conservation as a throwing assertion |
| `src/market.js` | Order book: price-time priority, resting-price execution, insolvent orders swept |
| `src/agents.js` | The five temperaments as small behavioral rules over pantry, purse, and appetite |
| `src/credit.js` | Collateralized lending, rates that price recent fear, seizure and the book of shame |
| `src/telemetry.js` | Daily series and the moving-average machinery the detectors read |
| `src/motifs.js` | Six signatures of economic history, as pure detectors over telemetry |
| `src/storyteller.js` | A deterministic grammar that turns a detected motif + a real cast into a fable |
| `src/world.js` | The day loop that wires it all, and the invariant checks |

### The motifs

A fable is never scheduled. Each motif fires only when the emergent numbers
actually trace its signature:

| Motif | Signature (abridged) |
|---|---|
| **The Gilded Fever** | glimmer > 1.6× its 75-day mean on rising volume, at heights worth remembering |
| **The Shattering** | a >42% drawdown from the 35-day peak |
| **The Season of Broken Promises** | a cluster of loan defaults; rates reprice fear |
| **The Lean Winter** | winter grain at ~2× last summer's price while someone goes hungry |
| **The Winter of Frozen Coin** | velocity collapses while inequality is high — and no crash explains it |
| **The Season of Plenty** | summer bread below 0.62× the year's mean, and zero hunger |

Every proper noun in a fable is cast from the world: the zealot is the agent
holding the most stones, the ruined is the biggest mark-to-market loser, the
hungriest is genuinely the hungriest. The grammar is seeded by the same RNG
as the world, so the *telling* is as reproducible as the history.

## Things to try

- `--seed` a few words you care about. Every string is a different centuries-long history waiting to be told.
- Break the ants (`census` option of `World`) and watch famine reprice everything.
- Write a seventh motif. `src/motifs.js` detectors are ~20 lines: find a shape in `world.telemetry`, return a cast. The Storyteller does the rest.
- Hunt for a seed whose Year 1 contains all six motifs. (We haven't found one.)

## For contributors

The bar for additions: **mechanisms, not scripts.** A pull request that makes
the fox "sometimes cause a crash" will be declined; a pull request that gives
agents a new appetite from which crashes *emerge more interestingly* is the
whole point. Ideas we'd love to see:

- New instruments that conserve coin: insurance, rent, wagers, annuities.
- New motifs with honest signatures: deflation spirals, cornered markets, bank runs.
- New tellers: the same chronicle as sagas, court records, or weather reports.
- Population dynamics: inheritance, apprenticeship, migration between Thickets.

Keep the three laws sacred. `npm test` must pass; if you add an asset or a
transfer path, add its conservation test.

## License

MIT. The morals are public domain, as morals should be.
