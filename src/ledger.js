// The Ledger is the physics of Fable Money: a double-entry book in which
// coin is neither created nor destroyed after genesis. Every copper that
// changes hands is a journal entry, and the sum of all balances is a
// conserved quantity — checked, not assumed.

export class Ledger {
  constructor({ journalCapacity = 2048 } = {}) {
    this.balances = new Map(); // accountId -> integer coppers
    this.genesisTotal = 0;
    this.sealed = false;
    this.entriesTotal = 0;
    this.journal = []; // ring buffer of recent entries
    this.journalCapacity = journalCapacity;
    this._journalHead = 0;
  }

  /** Create coin at genesis only. After seal(), minting is impossible. */
  mint(account, amount, memo = 'genesis') {
    if (this.sealed) throw new Error('Ledger is sealed: no coin may be minted after genesis');
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('mint amount must be a positive integer');
    this.balances.set(account, this.balance(account) + amount);
    this.genesisTotal += amount;
    this._record({ tick: 0, from: '∅', to: account, amount, memo });
  }

  /** Seal the money supply. From here on, transfers only. */
  seal() {
    this.sealed = true;
  }

  balance(account) {
    return this.balances.get(account) ?? 0;
  }

  /**
   * Move coin between accounts. Returns true on success, false if the
   * payer cannot cover it. Overdrafts are physically impossible.
   */
  transfer(from, to, amount, memo = '', tick = 0) {
    if (!Number.isInteger(amount)) throw new Error(`non-integer transfer: ${amount}`);
    if (amount <= 0) return false;
    const fromBal = this.balance(from);
    if (fromBal < amount) return false;
    this.balances.set(from, fromBal - amount);
    this.balances.set(to, this.balance(to) + amount);
    this._record({ tick, from, to, amount, memo });
    return true;
  }

  totalSupply() {
    let sum = 0;
    for (const v of this.balances.values()) sum += v;
    return sum;
  }

  /** The conservation law. Throws if a single copper has leaked or bred. */
  assertConservation() {
    const supply = this.totalSupply();
    if (supply !== this.genesisTotal) {
      throw new Error(`Conservation violated: supply ${supply} !== genesis ${this.genesisTotal}`);
    }
    for (const [account, bal] of this.balances) {
      if (bal < 0 || !Number.isInteger(bal)) {
        throw new Error(`Impossible balance for ${account}: ${bal}`);
      }
    }
  }

  recentEntries(n = 20) {
    const out = [];
    const len = Math.min(n, this.journal.length);
    for (let i = 0; i < len; i++) {
      const idx = (this._journalHead - 1 - i + this.journal.length) % this.journal.length;
      out.push(this.journal[idx]);
    }
    return out;
  }

  _record(entry) {
    this.entriesTotal++;
    if (this.journal.length < this.journalCapacity) {
      this.journal.push(entry);
      this._journalHead = this.journal.length % this.journalCapacity;
    } else {
      this.journal[this._journalHead] = entry;
      this._journalHead = (this._journalHead + 1) % this.journalCapacity;
    }
  }
}
