// The Credit Desk: owls lend real, existing coppers against collateral.
// Because the Ledger conserves money, credit here does not create coin —
// it moves patience from those who have it to those who don't, at a price.
// Defaults transfer collateral instead, and are remembered.

const LOAN_TERM_DAYS = 45;
const COLLATERAL_RATIO = 1.15; // required cover, marked to market
const SHAME_DAYS = 120; // how long a defaulter is refused

export class CreditDesk {
  constructor() {
    this.loans = []; // open loans
    this.defaultLog = []; // {day, borrowerId, lenderId, shortfall}
    this.totalIssued = 0;
    this.totalDefaults = 0;
    this.lastDefaulterId = null;
  }

  /** Base rate rises with recent trouble: fear is priced in. */
  rate(world) {
    const recent = this.defaultLog.filter((d) => d.day > world.day - 60).length;
    return 0.08 + 0.03 * recent;
  }

  loansOf(lenderId) {
    return this.loans.filter((l) => l.lenderId === lenderId);
  }

  outstanding() {
    return this.loans.reduce((s, l) => s + l.repay, 0);
  }

  /**
   * A borrower asks for coin. The richest able owl lends if collateral
   * covers the debt with margin. Returns true if coin moved.
   */
  request(borrower, amount, purpose) {
    const world = this.world;
    amount = Math.max(1, Math.round(amount));
    if (borrower.is('OWL')) return false;
    if (world.day < borrower.borrowShameUntil) return false;
    const owed = this.loans
      .filter((l) => l.borrowerId === borrower.id)
      .reduce((s, l) => s + l.repay, 0);
    // An owl values collateral against the long anchor, not the day's
    // fever: stones marked at mania prices are worth their history.
    const glimmerMark = Math.min(
      world.glimmerBook.lastPrice,
      (world.telemetry.ma('glimmerPrice', 200) ?? world.glimmerBook.lastPrice) * 1.3,
    );
    const collateralValue =
      borrower.glimmer * glimmerMark * 0.9 + borrower.grain * world.grainBook.lastPrice * 0.5;
    if (collateralValue < (owed + amount) * COLLATERAL_RATIO) return false;

    const owls = world.agents
      .filter((a) => a.is('OWL') && world.ledger.balance(a.id) > amount * 1.5)
      .sort((a, b) => world.ledger.balance(b.id) - world.ledger.balance(a.id));
    const lender = owls[0];
    if (!lender) return false;

    if (!world.ledger.transfer(lender.id, borrower.id, amount, `loan:${purpose}`, world.day)) return false;
    const r = this.rate(world);
    this.loans.push({
      lenderId: lender.id,
      borrowerId: borrower.id,
      principal: amount,
      repay: Math.round(amount * (1 + r)),
      rate: r,
      due: world.day + LOAN_TERM_DAYS,
      purpose,
    });
    this.totalIssued += amount;
    return true;
  }

  /** Called every dusk: collect what is due, seize what is not paid. */
  settle(world) {
    let defaultsToday = 0;
    const remaining = [];
    for (const loan of this.loans) {
      if (loan.due > world.day) {
        remaining.push(loan);
        continue;
      }
      const borrower = world.agentById(loan.borrowerId);
      const lender = world.agentById(loan.lenderId);
      const coins = world.ledger.balance(borrower.id);

      if (coins >= loan.repay) {
        world.ledger.transfer(borrower.id, lender.id, loan.repay, 'loan repaid', world.day);
        continue;
      }

      // Partial payment, then collateral seizure at a haircut.
      let shortfall = loan.repay;
      if (coins > 0) {
        world.ledger.transfer(borrower.id, lender.id, coins, 'loan partial', world.day);
        shortfall -= coins;
      }
      const glimmerPrice = world.glimmerBook.lastPrice * 0.9;
      while (shortfall > 0 && borrower.glimmer > 0) {
        borrower.glimmer -= 1;
        lender.glimmer += 1;
        shortfall -= glimmerPrice;
      }
      const grainPrice = world.grainBook.lastPrice * 0.9;
      while (shortfall > 0 && borrower.grain >= 2) {
        borrower.grain -= 1;
        lender.grain += 1;
        shortfall -= grainPrice;
      }
      // Whatever remains is written off; the owl eats the loss.
      defaultsToday++;
      this.totalDefaults++;
      this.lastDefaulterId = borrower.id;
      borrower.borrowShameUntil = world.day + SHAME_DAYS;
      this.defaultLog.push({
        day: world.day,
        borrowerId: borrower.id,
        lenderId: lender.id,
        shortfall: Math.max(0, Math.round(shortfall)),
      });
    }
    this.loans = remaining;
    return defaultsToday;
  }
}
