// Pump.fun 6H Paper Sprint (Dec 25) bot: "heartbeat breadth".
//
// Orders land 2 slots after the decision batch and the final window is
// unseen, so the entry signal must already be visible in a fresh coin's
// first batches and must not be fittable to one dev window. Breadth is
// that signal: many distinct wallets buying early. This entry adds a
// heartbeat test on top of breadth — the buying must still be alive in
// the most recent buyer slot (at least 2 distinct buyers there), unless
// breadth is overwhelming (13+ buyers) — so we never buy the tail of a
// push that has already stopped. It also asks for commitment: at least
// 4 buys of 0.03 SOL or more, so dust-only breadth does not qualify.
//
// Vetoes guard against buying someone else's exit liquidity: the creator
// has sold, sell flow above 16% of buy flow, one buy above 50% of buy
// flow, repeat-buyer churn (unique buyers under 55% of buy trades), or
// spot already past 3.5x its first observed price. Probe size grows
// with buyer count (the 1%-of-reserve cap usually binds first) and is
// trimmed by a quarter when sell pressure is already noticeable.
//
// Only 5 position slots exist, so exits are mechanical and impatient:
// bank +28%, cut -10%, trail once +20% is seen, plus whale-dump,
// dead-money and time-cap exits. A spaced minimum-size filler tier
// (7+ buyers, 0.012 SOL, at most 2 concurrent) clears the 20 round-trip
// guardrail cheaply, and a drawdown guard halts new entries if marked
// value falls 10% below its peak (the guardrail allows 50%).
// Deterministic: no clock, no randomness, no environment reads.

import { runBot } from './vendor/makefun-bot.ts';
import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

const P = {
  minBuyers: 10,
  overwhelmingBuyers: 13,
  minBuyerSlots: 2,
  heartbeatBuyers: 2,
  committedBuys: 4,
  committedLamports: 30_000_000n,
  entryWindow: 2,
  minUniqueRatioBps: 5500,
  baseProbe: 450_000_000n,
  perBuyer: 55_000_000n,
  maxProbe: 900_000_000n,
  minCap: 12_000_000n,
  maxSellBps: 1600,
  maxWhaleBps: 5000,
  maxExtensionBps: 25000, // spot <= 3.5x first observed price
  fillerProbe: 12_000_000n,
  fillerMinBuyers: 7,
  fillerWindow: 10,
  fillerMax: 24,
  fillerGap: 150,
  fillerMaxPositions: 2,
  takeProfitBps: 2800,
  stopLossBps: -1000,
  trailArmBps: 2000,
  trailDropBps: 1000,
  maxHold: 450,
  deadSlots: 75,
  deadBandBps: 100,
  dumpLamports: 400_000_000n,
  buySlippageBps: 10000,
  sellSlippageBps: 2000,
  ddGuardBps: 9000,
};

interface Coin {
  creator: string;
  creatorSold: boolean;
  buyableAt: number;
  buyers: Set<string>;
  buyerSlots: Set<number>;
  lastBuyerSlot: number;
  lastSlotBuyers: Set<string>;
  committed: number;
  buyTrades: number;
  buyFlow: bigint;
  sellFlow: bigint;
  biggestBuy: bigint;
  firstPrice: number;
  tried: boolean;
  tier: number;
  entrySlot: number;
  peakPrice: number;
}

const newCoin = (creator: string): Coin => ({
  creator,
  creatorSold: false,
  buyableAt: 0,
  buyers: new Set(),
  buyerSlots: new Set(),
  lastBuyerSlot: -1,
  lastSlotBuyers: new Set(),
  committed: 0,
  buyTrades: 0,
  buyFlow: 0n,
  sellFlow: 0n,
  biggestBuy: 0n,
  firstPrice: 0,
  tried: false,
  tier: 0,
  entrySlot: 0,
  peakPrice: 0,
});

const coins = new Map<string, Coin>();
let peakValue = 0n;
let fillerUsed = 0;
let lastFillerSlot = -1_000_000;

function spot(state: BotState, mint: string): number | null {
  const c = state.curves.get(mint);
  if (!c || c.virtual_token_reserves === 0n) return null;
  return Number(c.virtual_quote_reserves) / Number(c.virtual_token_reserves);
}

function markedValue(state: BotState): bigint {
  let v = state.cash;
  for (const [mint, pos] of state.positions) {
    const px = spot(state, mint);
    if (px !== null && pos.token_amount > 0n) {
      v += BigInt(Math.floor(Number(pos.token_amount) * px));
    }
  }
  return v;
}

function dirty(c: Coin, px: number | null): boolean {
  if (c.creatorSold || c.buyFlow === 0n) return true;
  if (c.sellFlow * 10000n > c.buyFlow * BigInt(P.maxSellBps)) return true;
  if (c.biggestBuy * 10000n > c.buyFlow * BigInt(P.maxWhaleBps)) return true;
  if (c.buyTrades > 0 && c.buyers.size * 10000 < c.buyTrades * P.minUniqueRatioBps) return true;
  if (px !== null && c.firstPrice > 0 && px > c.firstPrice * (1 + P.maxExtensionBps / 10000)) return true;
  return false;
}

function heartbeat(c: Coin): boolean {
  if (c.buyers.size >= P.overwhelmingBuyers) return true;
  return c.lastSlotBuyers.size >= P.heartbeatBuyers;
}

function onBatch(state: BotState, batch: Batch): OrderInput[] {
  const orders: OrderInput[] = [];
  const fee = state.txFeeLamports();
  let free = state.freeCashLamports();
  const orderCap = state.hello.caps.max_orders_per_batch;
  const emit = (o: OrderInput): boolean => {
    if (orders.length >= orderCap) return false;
    orders.push(o);
    return true;
  };

  for (const f of batch.fills) {
    if (f.status === 'filled' || f.side !== 'buy') continue;
    const c = coins.get(f.mint);
    if (c && !state.positions.has(f.mint)) {
      if (c.tier === 2) fillerUsed -= 1;
      c.tried = false;
      c.tier = 0;
    }
  }

  for (const e of batch.events) {
    if (e.event === 'CreateEvent') {
      if (!coins.has(e.mint)) coins.set(e.mint, newCoin(e.creator ?? e.user));
      continue;
    }
    if (e.event !== 'TradeEvent') continue;
    let c = coins.get(e.mint);
    if (!c) {
      c = newCoin(e.creator ?? '');
      coins.set(e.mint, c);
    }
    const amt = BigInt(e.sol_amount);
    if (e.is_buy) {
      c.buyers.add(e.user);
      c.buyerSlots.add(e.slot);
      if (e.slot > c.lastBuyerSlot) {
        c.lastBuyerSlot = e.slot;
        c.lastSlotBuyers = new Set([e.user]);
      } else if (e.slot === c.lastBuyerSlot) {
        c.lastSlotBuyers.add(e.user);
      }
      if (amt >= P.committedLamports) c.committed += 1;
      c.buyTrades += 1;
      c.buyFlow += amt;
      if (amt > c.biggestBuy) c.biggestBuy = amt;
    } else {
      c.sellFlow += amt;
      if (c.creator && e.user === c.creator) c.creatorSold = true;
    }
    if (c.firstPrice === 0) {
      const px = spot(state, e.mint);
      if (px !== null && px > 0) c.firstPrice = px;
    }
    if (c.buyableAt === 0 && state.maxBuyLamports(e.mint) >= P.minCap) {
      c.buyableAt = e.slot;
    }
  }

  for (const mint of state.positions.keys()) {
    const c = coins.get(mint);
    const px = spot(state, mint);
    if (!c || px === null) continue;
    if (c.entrySlot === 0) c.entrySlot = state.slot;
    if (px > c.peakPrice) c.peakPrice = px;
  }

  const value = markedValue(state);
  if (value > peakValue) peakValue = value;
  const guardOn = peakValue > 0n && value < (peakValue * BigInt(P.ddGuardBps)) / 10000n;

  const pendingBuy = new Set<string>();
  const pendingSell = new Set<string>();
  for (const po of state.pending.values()) {
    (po.order.side === 'buy' ? pendingBuy : pendingSell).add(po.order.mint);
  }

  // Exits first: freeing a slot beats a new probe.
  for (const [mint, pos] of state.positions) {
    if (pendingSell.has(mint) || pos.token_amount === 0n) continue;
    const c = coins.get(mint);
    const px = spot(state, mint);
    if (!c || px === null) continue;
    const entryPx = Number(pos.cost_lamports) / Number(pos.token_amount);
    if (!(entryPx > 0)) continue;
    const retBps = Math.floor((px / entryPx - 1) * 10000);
    const age = c.entrySlot > 0 ? state.slot - c.entrySlot : 0;
    const dumped = batch.events.some(
      (e) => e.event === 'TradeEvent' && e.mint === mint && !e.is_buy && BigInt(e.sol_amount) >= P.dumpLamports,
    );
    const trailing =
      c.peakPrice >= entryPx * (1 + P.trailArmBps / 10000) &&
      px <= c.peakPrice * (1 - P.trailDropBps / 10000);
    const dead = age >= P.deadSlots && retBps < P.deadBandBps;
    if (retBps >= P.takeProfitBps || retBps <= P.stopLossBps || trailing || dead || age >= P.maxHold || dumped) {
      if (emit({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: P.sellSlippageBps })) {
        free -= fee;
      }
    }
  }

  if (!guardOn) {
    let slots = state.hello.caps.max_open_positions - state.committedPositionCount();
    for (const e of batch.events) {
      if (slots <= 0 || orders.length >= orderCap) break;
      if (e.event !== 'TradeEvent' && e.event !== 'CreateEvent') continue;
      const c = coins.get(e.mint);
      if (!c || c.tried || c.buyableAt === 0) continue;
      const curve = state.curves.get(e.mint);
      if (!curve || curve.complete) continue;
      if (state.positions.has(e.mint) || pendingBuy.has(e.mint)) continue;
      if (dirty(c, spot(state, e.mint))) continue;
      const age = state.slot - c.buyableAt;
      let tier = 0;
      if (
        age <= P.entryWindow &&
        c.buyers.size >= P.minBuyers &&
        c.buyerSlots.size >= P.minBuyerSlots &&
        c.committed >= P.committedBuys &&
        heartbeat(c)
      ) {
        tier = 1;
      } else if (age <= P.fillerWindow && c.buyers.size >= P.fillerMinBuyers) {
        tier = 2;
      }
      if (tier === 0) continue;
      if (tier === 2) {
        if (fillerUsed >= P.fillerMax) continue;
        if (state.slot - lastFillerSlot < P.fillerGap) continue;
        if (state.committedPositionCount() > P.fillerMaxPositions) continue;
      }
      const cap = state.maxBuyLamports(e.mint);
      if (cap < P.minCap) continue;
      let want: bigint;
      if (tier === 1) {
        want = P.baseProbe + BigInt(c.buyers.size - P.minBuyers) * P.perBuyer;
        // A strong heartbeat (4+ distinct buyers in the latest slot) is
        // demand still arriving, not just demand that arrived: lean in
        // by a tenth before the reserve cap and the sell-pressure trim.
        if (c.lastSlotBuyers.size >= 4) want = (want * 11n) / 10n;
        if (want > P.maxProbe) want = P.maxProbe;
        if (c.sellFlow * 10000n > c.buyFlow * 900n) want = (want * 3n) / 4n;
      } else {
        want = P.fillerProbe;
      }
      let amount = want < cap ? want : cap;
      if (amount > free - fee) amount = free - fee;
      if (amount < P.minCap) continue;
      if (emit({ side: 'buy', mint: e.mint, quote_lamports: amount, max_slippage_bps: P.buySlippageBps })) {
        c.tried = true;
        c.tier = tier;
        if (tier === 2) {
          fillerUsed += 1;
          lastFillerSlot = state.slot;
        }
        free -= amount + fee;
        slots -= 1;
      }
    }
  }

  return orders;
}

await runBot({ onBatch });
