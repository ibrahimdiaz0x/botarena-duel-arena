// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts a half with 24
// capacity, cost is 3 points per unit, a bid is valid only above cost, at or
// below the ceiling, with enough capacity left. Lowest valid bid wins, ties
// go to Seat 1 (fixed seat priority). The winner spends capacity and earns
// bid minus cost. The same 30 orders are played twice with seats swapped;
// the higher total wins the duel, equal totals draw. No Math.random anywhere:
// orders and bot randomness come from mulberry32 seeded by the duel seed.

const ORDERS_PER_DUEL = 30;
const START_CAPACITY = 24;
const COST_PER_UNIT = 3;

/** mulberry32: small deterministic PRNG, same seed -> same stream, always. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders of a duel seed: size 1-5 units, ceiling 8-28. */
function generateOrders(seed) {
  const rng = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

/** Why a bid counts or not: 'valid', 'pass', 'at-or-below-cost',
 *  'above-ceiling' or 'not-enough-capacity'. */
function judgeBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'pass';
  if (!Number.isInteger(bid)) return 'pass';
  if (capacityLeft < order.size) return 'not-enough-capacity';
  if (bid <= COST_PER_UNIT * order.size) return 'at-or-below-cost';
  if (bid > order.ceiling) return 'above-ceiling';
  return 'valid';
}

const BID_VERDICT_TEXT = {
  valid: 'valid bid',
  pass: 'passed',
  'at-or-below-cost': 'invalid: at or below cost',
  'above-ceiling': 'invalid: above ceiling',
  'not-enough-capacity': 'invalid: not enough capacity',
};

/**
 * Play one half: 30 orders, seat1Bot holds the tie priority.
 * Each bot is called as bot.bid(view, rng) with only what it may see:
 * the order, its own capacity and score, orders left and past results.
 * Returns the per-order log plus both scores and capacities left.
 */
function playHalf(seat1Bot, seat2Bot, orders, seed, halfNumber) {
  const bots = { seat1: seat1Bot, seat2: seat2Bot };
  const state = {
    seat1: { capacity: START_CAPACITY, score: 0, won: 0 },
    seat2: { capacity: START_CAPACITY, score: 0, won: 0 },
  };
  // Bot randomness is seeded from the duel seed, half and bot id, so a
  // replay of the same seed reproduces every Zufall-fix bid exactly.
  const rngs = {
    seat1: mulberry32((seed ^ Math.imul(halfNumber + 1, 0x9e3779b9) ^ hashString(seat1Bot.id)) >>> 0),
    seat2: mulberry32((seed ^ Math.imul(halfNumber + 1, 0x85ebca6b) ^ hashString(seat2Bot.id)) >>> 0),
  };
  const log = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const bids = {};
    const verdicts = {};
    for (const seat of ['seat1', 'seat2']) {
      const view = {
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size,
        ceiling: order.ceiling,
        cost,
        capacityLeft: state[seat].capacity,
        ownScore: state[seat].score,
        seatPriority: seat === 'seat1',
        history: log.slice(),
      };
      let bid = null;
      try {
        bid = bots[seat].bid(view, rngs[seat]);
      } catch (err) {
        bid = null; // a throwing bot passes; the duel never crashes
      }
      bids[seat] = Number.isInteger(bid) ? bid : null;
      verdicts[seat] = judgeBid(bids[seat], order, state[seat].capacity);
    }
    let winnerSeat = null;
    let reason;
    const v1 = verdicts.seat1 === 'valid';
    const v2 = verdicts.seat2 === 'valid';
    if (v1 && v2) {
      if (bids.seat1 < bids.seat2) { winnerSeat = 'seat1'; reason = 'lowest valid bid wins'; }
      else if (bids.seat2 < bids.seat1) { winnerSeat = 'seat2'; reason = 'lowest valid bid wins'; }
      else { winnerSeat = 'seat1'; reason = 'equal bids: Seat 1 priority decides'; }
    } else if (v1 || v2) {
      winnerSeat = v1 ? 'seat1' : 'seat2';
      reason = 'only valid bid wins';
    } else {
      reason = 'no valid bid: order goes to nobody';
    }
    let profit = 0;
    if (winnerSeat) {
      profit = bids[winnerSeat] - cost;
      state[winnerSeat].capacity -= order.size;
      state[winnerSeat].score += profit;
      state[winnerSeat].won += 1;
    }
    log.push({
      half: halfNumber,
      order: order.index + 1,
      size: order.size,
      ceiling: order.ceiling,
      cost,
      seat1Bot: seat1Bot.id,
      seat2Bot: seat2Bot.id,
      bidSeat1: bids.seat1,
      bidSeat2: bids.seat2,
      verdictSeat1: verdicts.seat1,
      verdictSeat2: verdicts.seat2,
      winnerSeat,
      winnerBot: winnerSeat ? bots[winnerSeat].id : null,
      profit,
      reason,
      capacitySeat1After: state.seat1.capacity,
      capacitySeat2After: state.seat2.capacity,
      scoreSeat1After: state.seat1.score,
      scoreSeat2After: state.seat2.score,
    });
  }
  return { log, seat1: state.seat1, seat2: state.seat2 };
}

/**
 * Run a full duel: the seed's 30 orders twice, seats swapped for half 2,
 * each bot restarting at 24 capacity. Same seed + same bots = same log.
 */
function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const half1 = playHalf(botA, botB, orders, seed, 1); // A in Seat 1
  const half2 = playHalf(botB, botA, orders, seed, 2); // seats swapped
  const scoreA = half1.seat1.score + half2.seat2.score;
  const scoreB = half1.seat2.score + half2.seat1.score;
  const duel = {
    seed,
    botA: botA.id,
    botB: botB.id,
    orders,
    halves: [half1, half2],
    log: half1.log.concat(half2.log),
    scoreA,
    scoreB,
    winner: scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'draw',
  };
  duel.logHash = hashDuelLog(duel);
  return duel;
}

/** Short stable hash of the whole duel log (FNV-1a, 12 hex chars). */
function hashDuelLog(duel) {
  const canonical = duel.log.map((e) => [
    e.half, e.order, e.size, e.ceiling, e.bidSeat1, e.bidSeat2,
    e.winnerBot, e.profit, e.capacitySeat1After, e.capacitySeat2After,
    e.scoreSeat1After, e.scoreSeat2After,
  ].join(',')).join(';');
  return fnv1aHex(duel.seed + '|' + duel.botA + '|' + duel.botB + '|' + canonical);
}

function fnv1aHex(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
}

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Running totals for bot A / bot B after `step` revealed orders (0..60). */
function duelTotalsAtStep(duel, step) {
  let scoreA = 0, scoreB = 0, capA = START_CAPACITY, capB = START_CAPACITY;
  for (let i = 0; i < Math.min(step, duel.log.length); i++) {
    const e = duel.log[i];
    if (e.half === 1) {
      scoreA = e.scoreSeat1After; scoreB = e.scoreSeat2After;
      capA = e.capacitySeat1After; capB = e.capacitySeat2After;
    } else {
      // Half 2 seats are swapped; capacity restarts, scores carry over.
      scoreA = duel.halves[0].seat1.score + e.scoreSeat2After;
      scoreB = duel.halves[0].seat2.score + e.scoreSeat1After;
      capA = e.capacitySeat2After; capB = e.capacitySeat1After;
    }
  }
  if (step === 30) { capA = START_CAPACITY; capB = START_CAPACITY; }
  return { scoreA, scoreB, capA, capB };
}
