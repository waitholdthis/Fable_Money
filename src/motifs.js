// Motifs: the recurring shapes of economic history, expressed as pattern
// detectors over the world's telemetry. Nothing here is scripted to
// happen — a motif only fires when the emergent numbers actually trace
// its signature. Each detector returns a context object naming the real
// inhabitants and quantities involved, so the fable can be *about* them.

function fmt(x) {
  return Math.round(x);
}

export const MOTIFS = [
  {
    id: 'GILDED_FEVER',
    name: 'The Gilded Fever',
    kind: 'bubble',
    cooldown: 150,
    detect(w) {
      const t = w.telemetry;
      if (t.length() < 90) return null;
      const p = t.last('glimmerPrice');
      const anchor = t.ma('glimmerPrice', 75);
      const hotVolume = t.ma('glimmerVolume', 7) > 1.4 * Math.max(0.5, t.ma('glimmerVolume', 60));
      // A fever is a fever only at heights worth remembering.
      if (p > anchor * 1.6 && p > 45 && hotVolume) {
        const zealot = w.maxBy((a) => a.glimmer, (a) => a.is('FOX') || a.is('GRASSHOPPER'));
        return {
          price: fmt(p),
          multiple: (p / anchor).toFixed(1),
          zealot,
          skeptic: w.richest('ANT'),
          loans: w.credit.loans.filter((l) => l.purpose === 'speculation').length,
        };
      }
      return null;
    },
  },
  {
    id: 'THE_SHATTERING',
    name: 'The Shattering',
    kind: 'crash',
    cooldown: 150,
    detect(w) {
      const t = w.telemetry;
      if (t.length() < 60) return null;
      const p = t.last('glimmerPrice');
      const peak = t.maxN('glimmerPrice', 35);
      if (peak > 45 && p < peak * 0.58) {
        const ruined = w.maxBy(
          (a) => -a.wealthDelta(20),
          (a) => a.is('FOX') || a.is('GRASSHOPPER'),
        );
        return {
          price: fmt(p),
          peak: fmt(peak),
          lostShare: Math.round((1 - p / peak) * 100),
          ruined,
          steady: w.richest('ANT'),
        };
      }
      return null;
    },
  },
  {
    id: 'BROKEN_PROMISES',
    name: 'The Season of Broken Promises',
    kind: 'credit crunch',
    cooldown: 180,
    detect(w) {
      const t = w.telemetry;
      if (t.length() < 45) return null;
      const recentDefaults = t.sumN('defaults', 25);
      if (recentDefaults >= 3) {
        const banker = w.maxBy((a) => w.credit.loansOf(a.id).length + w.ledger.balance(a.id) / 1e6, (a) => a.is('OWL'));
        const defaulter = w.credit.lastDefaulterId ? w.agentById(w.credit.lastDefaulterId) : null;
        return {
          defaults: recentDefaults,
          rate: Math.round(w.credit.rate(w) * 100),
          banker,
          defaulter,
        };
      }
      return null;
    },
  },
  {
    id: 'LEAN_WINTER',
    name: 'The Lean Winter',
    kind: 'scarcity',
    cooldown: 200,
    detect(w) {
      const t = w.telemetry;
      if (w.season() !== 'winter' || t.length() < 200) return null;
      const p = t.last('grainPrice');
      const summerMean = t.meanRange('grainPrice', t.length() - 250, t.length() - 150);
      const hungriest = w.maxBy((a) => a.recentHungryNights + (a.is('GRASSHOPPER') ? 0.5 : 0));
      if (summerMean && p > summerMean * 1.9 && hungriest.recentHungryNights >= 2) {
        return {
          price: fmt(p),
          summerPrice: fmt(summerMean),
          hungriest,
          provider: w.maxBy((a) => a.grain, (a) => a.is('ANT') || a.is('OWL')),
          totalHunger: t.last('hunger'),
        };
      }
      return null;
    },
  },
  {
    id: 'FROZEN_COIN',
    name: 'The Winter of Frozen Coin',
    kind: 'velocity collapse',
    cooldown: 240,
    detect(w) {
      const t = w.telemetry;
      if (t.length() < 240) return null;
      // Post-crash quiet is the Shattering's epilogue, not its own tale.
      const crashedLately = w.chronicle.some(
        (f) => f.motif === 'THE_SHATTERING' && f.day > w.day - 90,
      );
      if (crashedLately) return null;
      const recent = t.ma('velocity', 15);
      const historic = t.meanRange('velocity', 30, t.length() - 30);
      if (historic && recent < historic * 0.35 && t.last('gini') > 0.42) {
        return {
          hoarder: w.richest(),
          share: Math.round((100 * w.ledger.balance(w.richest().id)) / w.ledger.genesisTotal),
          gini: t.last('gini').toFixed(2),
        };
      }
      return null;
    },
  },
  {
    id: 'SEASON_OF_PLENTY',
    name: 'The Season of Plenty',
    kind: 'abundance',
    cooldown: 300,
    detect(w) {
      const t = w.telemetry;
      if (w.season() !== 'summer' || t.length() < 200) return null;
      const p = t.last('grainPrice');
      const yearMean = t.ma('grainPrice', 300);
      if (p < yearMean * 0.62 && t.last('hunger') === 0) {
        return {
          price: fmt(p),
          grower: w.maxBy((a) => a.grain, (a) => a.is('ANT')),
          granaries: Math.round(w.agents.reduce((s, a) => s + a.grain, 0)),
        };
      }
      return null;
    },
  },
];
