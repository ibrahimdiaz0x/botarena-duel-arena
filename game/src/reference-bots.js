// BotArena reference bots: five deterministic strategies plus versioned
// variants for the version-comparison screen. A bot is an object with
// bid(view, rng) returning an integer bid or null to pass. view holds only
// what the bot may see: order size, ceiling, cost, own capacity and score,
// orders left, seat priority and the public history of this half.

/** Sprint: bids low (cost + ~a third of the headroom) to win volume. */
function sprintBid(view) {
  if (view.capacityLeft < view.size) return null;
  const headroom = view.ceiling - view.cost;
  if (headroom < 1) return null;
  return view.cost + Math.max(1, Math.round(headroom * 0.3));
}

/** Marge: bids near the ceiling for margin, passes on thin orders. */
function margeBid(view) {
  if (view.capacityLeft < view.size) return null;
  if (view.ceiling - view.cost < 4) return null;
  return Math.max(view.cost + 3, view.ceiling - 2);
}

/** Taktik: adapts its margin to remaining capacity and orders left.
 *  Capacity-rich late in the half it bids low to spend units; capacity-poor
 *  it charges a scarcity margin and skips low-value orders. */
function taktikBid(view, aggression) {
  if (view.capacityLeft < view.size) return null;
  const headroom = view.ceiling - view.cost;
  if (headroom < 1) return null;
  const unitsPerOrder = view.capacityLeft / view.ordersLeft;
  if (unitsPerOrder < 0.55 && headroom < 5) return null; // save scarce units
  let marginShare;
  if (unitsPerOrder >= 1.6) marginShare = 0.12;        // spend it or lose it
  else if (unitsPerOrder >= 1.0) marginShare = 0.3;
  else if (unitsPerOrder >= 0.7) marginShare = 0.5;
  else marginShare = 0.68;                             // scarce: charge more
  marginShare *= aggression;
  const margin = Math.max(1, Math.round(headroom * marginShare));
  return Math.min(view.ceiling, view.cost + margin);
}

/** Sparfuchs: only takes orders paying a rich margin per capacity unit,
 *  hoarding its 24 units for the best ceilings of the half. */
function sparfuchsBid(view) {
  if (view.capacityLeft < view.size) return null;
  const headroom = view.ceiling - view.cost;
  const late = view.ordersLeft <= 6;
  const minMarginPerUnit = late ? 0.8 : 1.9;
  if (headroom / view.size < minMarginPerUnit) return null;
  return Math.min(view.ceiling, view.cost + Math.max(2, Math.round(headroom * 0.45)));
}

/** Zufall-fix: seeded pseudo-random bids; the rng is seeded per duel, so
 *  its "random" play replays exactly from the seed. */
function zufallFixBid(view, rng) {
  if (view.capacityLeft < view.size) return null;
  if (view.ceiling <= view.cost) return null;
  if (rng() < 0.18) return null;
  return view.cost + 1 + Math.floor(rng() * (view.ceiling - view.cost));
}

const REFERENCE_BOTS = [
  { id: 'sprint', name: 'Sprint', color: '#22d3ee', tagline: 'Bids low, wins volume',
    bid: (view) => sprintBid(view) },
  { id: 'marge', name: 'Marge', color: '#fbbf24', tagline: 'Bids near ceiling for margin',
    bid: (view) => margeBid(view) },
  { id: 'taktik', name: 'Taktik', color: '#a78bfa', tagline: 'Adapts margin to capacity left',
    bid: (view) => taktikBid(view, 1) },
  { id: 'sparfuchs', name: 'Sparfuchs', color: '#34d399', tagline: 'Hoards units for rich orders',
    bid: (view) => sparfuchsBid(view) },
  { id: 'zufall-fix', name: 'Zufall-fix', color: '#fb7185', tagline: 'Seeded pseudo-random bids',
    bid: (view, rng) => zufallFixBid(view, rng) },
];

/** Versioned variants compared on the version-comparison screen: X vs Y
 *  against the same three opponents on the same seeds. */
const BOT_VERSIONS = [
  { id: 'taktik-v1', name: 'Taktik v1', color: '#a78bfa', tagline: 'Cautious margins (x0.75)',
    bid: (view) => taktikBid(view, 0.75) },
  { id: 'taktik-v2', name: 'Taktik v2', color: '#c4b5fd', tagline: 'Greedy margins (x1.3), late spend',
    bid: (view) => taktikBid(view, 1.3) },
  { id: 'sprint-v1', name: 'Sprint v1', color: '#22d3ee', tagline: 'Always cost+1',
    bid: (view) => (view.capacityLeft >= view.size && view.ceiling > view.cost
      ? view.cost + 1 : null) },
  { id: 'sprint-v2', name: 'Sprint v2', color: '#67e8f9', tagline: 'Low bid, skips thin size-5 orders',
    bid: (view) => {
      if (view.size === 5 && view.ceiling - view.cost < 5) return null;
      return sprintBid(view);
    } },
  { id: 'marge-v1', name: 'Marge v1', color: '#fbbf24', tagline: 'Ceiling-1, takes thin orders',
    bid: (view) => (view.capacityLeft >= view.size && view.ceiling > view.cost
      ? Math.max(view.cost + 1, view.ceiling - 1) : null) },
  { id: 'marge-v2', name: 'Marge v2', color: '#fcd34d', tagline: 'Ceiling-3, minimum margin 3',
    bid: (view) => margeBid(view) },
];

const ALL_BOTS = REFERENCE_BOTS.concat(BOT_VERSIONS);

function botById(id) {
  return ALL_BOTS.find((b) => b.id === id) || REFERENCE_BOTS[2];
}
