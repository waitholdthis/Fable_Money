// A continuous double auction with price-time priority — the same
// mechanism that runs real exchanges, scaled down to a woodland square.
// Trades settle through the Ledger, so no promise can outrun the coin
// behind it: an order that cannot pay simply dies.

export class OrderBook {
  /**
   * @param {string} good   name of the traded good ('grain' | 'glimmer')
   * @param {number} openingPrice  belief before the first trade
   */
  constructor(good, openingPrice) {
    this.good = good;
    this.bids = []; // sorted: highest price first, then oldest first
    this.asks = []; // sorted: lowest price first, then oldest first
    this.lastPrice = openingPrice;
    this.seq = 0;
    this.volumeToday = 0; // units traded today
    this.coinVolumeToday = 0; // coppers exchanged today
    this.tradesToday = 0;
  }

  /**
   * Submit a limit order and match it immediately against the book.
   * @param {{agentId:string, side:'buy'|'sell', price:number, qty:number}} order
   * @param {(buyer:string, seller:string, qty:number, price:number) =>
   *         {executed:number, buyerBound:boolean, sellerBound:boolean}} settle
   *   Settlement callback: attempts the trade against real balances and
   *   inventories, returns how many units actually cleared and which side
   *   (if any) ran out of coin or goods.
   */
  submit(order, settle) {
    if (order.qty <= 0 || !(order.price > 0)) return;
    let qty = Math.floor(order.qty);
    const isBuy = order.side === 'buy';
    const book = isBuy ? this.asks : this.bids;

    while (qty > 0 && book.length > 0) {
      const best = book[0];
      const crosses = isBuy ? best.price <= order.price : best.price >= order.price;
      if (!crosses) break;

      const tryQty = Math.min(qty, best.qty);
      const price = best.price; // resting order sets the price
      const buyer = isBuy ? order.agentId : best.agentId;
      const seller = isBuy ? best.agentId : order.agentId;
      const { executed, buyerBound, sellerBound } = settle(buyer, seller, tryQty, price);

      if (executed > 0) {
        this.lastPrice = price;
        this.volumeToday += executed;
        this.coinVolumeToday += Math.max(1, Math.round(price * executed));
        this.tradesToday++;
        best.qty -= executed;
        qty -= executed;
        if (best.qty <= 0) book.shift();
      }

      if (executed < tryQty) {
        // Someone hit a real-world wall. Drop whichever side is spent.
        const aggressorBound = isBuy ? buyerBound : sellerBound;
        const restingBound = isBuy ? sellerBound : buyerBound;
        if (restingBound) book.shift();
        if (aggressorBound) return; // aggressor is out of coin/goods
        if (!restingBound && !aggressorBound) return; // defensive: avoid livelock
      }
    }

    if (qty > 0) {
      this._rest({ agentId: order.agentId, side: order.side, price: order.price, qty, seq: this.seq++ });
    }
  }

  _rest(order) {
    const book = order.side === 'buy' ? this.bids : this.asks;
    book.push(order);
    book.sort(
      order.side === 'buy'
        ? (a, b) => b.price - a.price || a.seq - b.seq
        : (a, b) => a.price - b.price || a.seq - b.seq,
    );
  }

  bestBid() {
    return this.bids[0]?.price ?? null;
  }

  bestAsk() {
    return this.asks[0]?.price ?? null;
  }

  /**
   * Market closes at dusk: unfilled orders do not survive the night.
   * A day with no trades decays the mark toward the real bid — a price
   * nobody pays is a rumor, not a price.
   */
  closeDay() {
    if (this.tradesToday === 0) {
      const floorBid = this.bestBid();
      this.lastPrice = Math.max(floorBid ?? 0, this.lastPrice * 0.98);
    }
    const summary = {
      good: this.good,
      price: this.lastPrice,
      volume: this.volumeToday,
      coinVolume: this.coinVolumeToday,
      trades: this.tradesToday,
    };
    this.bids = [];
    this.asks = [];
    this.volumeToday = 0;
    this.coinVolumeToday = 0;
    this.tradesToday = 0;
    return summary;
  }
}
