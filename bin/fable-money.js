#!/usr/bin/env node
// The Chronicle: run a world and print its fables as they are born,
// closing with an almanac of who ended up with what — and why.

import { World } from '../src/world.js';

const args = process.argv.slice(2);
function argOf(flag, fallback) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
}

const seedArg = argOf('--seed', '42');
const seed = /^\d+$/.test(seedArg) ? Number(seedArg) : seedArg;
const years = Number(argOf('--years', '3'));
const days = Number(argOf('--days', String(years * 360)));
const quiet = args.includes('--quiet');
const asJson = args.includes('--json');

const tty = process.stdout.isTTY && !asJson;
const c = {
  dim: (s) => (tty ? `\x1b[2m${s}\x1b[0m` : s),
  bold: (s) => (tty ? `\x1b[1m${s}\x1b[0m` : s),
  gold: (s) => (tty ? `\x1b[33m${s}\x1b[0m` : s),
  green: (s) => (tty ? `\x1b[32m${s}\x1b[0m` : s),
  italic: (s) => (tty ? `\x1b[3m${s}\x1b[0m` : s),
};

function wrap(text, width = 76, indent = '  ') {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) {
      lines.push(line.trim());
      line = w;
    } else {
      line += ' ' + w;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.map((l) => indent + l).join('\n');
}

function sparkline(series, width = 60) {
  if (!series.length) return '';
  const blocks = '▁▂▃▄▅▆▇█';
  const step = Math.max(1, Math.floor(series.length / width));
  const sampled = [];
  for (let i = 0; i < series.length; i += step) {
    let m = 0;
    for (let j = i; j < Math.min(series.length, i + step); j++) m = Math.max(m, series[j]);
    sampled.push(m);
  }
  const lo = Math.min(...sampled);
  const hi = Math.max(...sampled);
  const span = hi - lo || 1;
  return sampled.map((v) => blocks[Math.min(7, Math.floor(((v - lo) / span) * 8))]).join('');
}

const world = new World({ seed });

if (!asJson) {
  console.log('');
  console.log(c.bold('  FABLE MONEY — a chronicle of the Thicket'));
  console.log(
    c.dim(
      `  seed ${world.seedLabel} · ${world.agents.length} souls · ${world.ledger.genesisTotal.toLocaleString('en-US')} coppers minted, then sealed · ${days} days\n`,
    ),
  );
}

world.onFable = (f) => {
  if (asJson || quiet) return;
  console.log(c.gold(`  ── Day ${f.day} · ${f.season}, Year ${f.year} ─ ${c.bold(f.title.toUpperCase())}`));
  console.log(wrap(f.body));
  console.log(c.italic(c.dim(`    ⚖  ${f.moral}`)));
  console.log('');
};

world.run(days);

if (asJson) {
  console.log(JSON.stringify({ almanac: { ...world.almanac(), richest: world.almanac().richest.name }, chronicle: world.chronicle }, null, 2));
  process.exit(0);
}

const t = world.telemetry;
const alm = world.almanac();

console.log(c.bold('  THE ALMANAC'));
console.log(c.dim('  ─────────────────────────────────────────────────────────────────────'));
console.log(`  grain    ${c.green(sparkline(t.series.grainPrice))}`);
console.log(`  glimmer  ${c.gold(sparkline(t.series.glimmerPrice))}`);
console.log(c.dim(`           ${days} days of prices, dawn to dusk\n`));

const rows = Object.values(alm.byArchetype);
const wCol = Math.max(...rows.map((r) => r.label.length)) + 2;
console.log(c.dim(`  ${'house'.padEnd(wCol)}${'souls'.padStart(6)}${'coppers'.padStart(10)}${'grain'.padStart(8)}${'glimmer'.padStart(9)}${'net worth'.padStart(11)}`));
for (const r of rows.sort((a, b) => b.wealth - a.wealth)) {
  console.log(
    `  ${r.label.padEnd(wCol)}${String(r.count).padStart(6)}${r.coins.toLocaleString('en-US').padStart(10)}${String(r.grain).padStart(8)}${String(r.glimmer).padStart(9)}${r.wealth.toLocaleString('en-US').padStart(11)}`,
  );
}
console.log('');
console.log(`  richest soul     ${c.bold(alm.richest.name)} (${world.ledger.balance(alm.richest.id).toLocaleString('en-US')} coppers)`);
console.log(`  loans issued     ${alm.loansIssued.toLocaleString('en-US')} coppers across the years, ${alm.defaults} defaults`);
console.log(`  ledger entries   ${alm.ledgerEntries.toLocaleString('en-US')} · money supply still exactly ${alm.moneySupply.toLocaleString('en-US')} ✓`);
console.log(`  inequality       Gini ${alm.gini.toFixed(2)}`);
console.log(`  fables born      ${alm.fables}`);
console.log('');
console.log(c.dim(`  Retell this exact history: npx fable-money --seed ${world.seedLabel} --days ${days}`));
console.log('');
