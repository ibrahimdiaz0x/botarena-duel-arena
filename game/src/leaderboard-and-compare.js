// BotArena leaderboard and version comparison, both driven by runDuel.
// Leaderboard: round-robin of all reference bots, every pair on the same
// seed set, seats swapped inside each duel (half 1 / half 2).
// Comparison: version X and version Y against the same three opponents on
// the same seeds, with every order whose result changed listed.

const LEADERBOARD_SEEDS = [11, 23, 37, 41, 53, 67, 71, 83, 97, 103, 113, 127, 139, 149, 157, 167];
const COMPARE_SEEDS = [101, 202, 303, 404, 505, 606, 707, 808];
const COMPARE_OPPONENT_IDS = ['sprint', 'marge', 'zufall-fix'];

/** Round-robin table: wins, draws, losses, league points (3/1/0), avg score. */
function runRoundRobin(bots, seeds) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0,
    scoreFor: 0, scoreAgainst: 0,
  }]));
  const pairResults = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const a = bots[i], b = bots[j];
      let aWins = 0, draws = 0, bWins = 0;
      for (const seed of seeds) {
        const duel = runDuel(a, b, seed);
        const ra = table.get(a.id), rb = table.get(b.id);
        ra.played++; rb.played++;
        ra.scoreFor += duel.scoreA; ra.scoreAgainst += duel.scoreB;
        rb.scoreFor += duel.scoreB; rb.scoreAgainst += duel.scoreA;
        if (duel.winner === 'A') { ra.wins++; rb.losses++; ra.points += 3; aWins++; }
        else if (duel.winner === 'B') { rb.wins++; ra.losses++; rb.points += 3; bWins++; }
        else { ra.draws++; rb.draws++; ra.points += 1; rb.points += 1; draws++; }
      }
      pairResults.push({ a: a.id, b: b.id, aWins, draws, bWins });
    }
  }
  const rows = Array.from(table.values()).map((r) => ({
    ...r,
    avgScore: r.played ? r.scoreFor / r.played : 0,
    diff: r.scoreFor - r.scoreAgainst,
  }));
  rows.sort((x, y) => y.points - x.points || y.diff - x.diff || y.avgScore - x.avgScore);
  return { rows, pairResults, seeds, duelsPerPair: seeds.length };
}

/** One version against the three fixed opponents on the compare seeds. */
function runVersionAgainstOpponents(versionBot, opponents, seeds) {
  const perOpponent = [];
  const duels = [];
  let wins = 0, draws = 0, losses = 0, scoreFor = 0, scoreAgainst = 0;
  for (const opponent of opponents) {
    let w = 0, d = 0, l = 0, sf = 0, sa = 0;
    for (const seed of seeds) {
      const duel = runDuel(versionBot, opponent, seed);
      duels.push({ opponentId: opponent.id, seed, duel });
      sf += duel.scoreA; sa += duel.scoreB;
      if (duel.winner === 'A') w++; else if (duel.winner === 'B') l++; else d++;
    }
    perOpponent.push({ opponent, wins: w, draws: d, losses: l, scoreFor: sf, scoreAgainst: sa });
    wins += w; draws += d; losses += l; scoreFor += sf; scoreAgainst += sa;
  }
  const played = wins + draws + losses;
  return {
    versionBot, perOpponent, duels, wins, draws, losses, played,
    scoreFor, scoreAgainst, avgScore: played ? scoreFor / played : 0,
    points: wins * 3 + draws,
  };
}

/**
 * Compare version X and version Y on identical tasks: same three opponents,
 * same seeds. Lists every order (half + order number, per opponent and seed)
 * where the version bot's outcome changed: won/lost/unfilled or profit.
 */
function compareBotVersions(versionX, versionY, opponents, seeds) {
  const runX = runVersionAgainstOpponents(versionX, opponents, seeds);
  const runY = runVersionAgainstOpponents(versionY, opponents, seeds);
  const changedOrders = [];
  for (let k = 0; k < runX.duels.length; k++) {
    const dx = runX.duels[k], dy = runY.duels[k];
    for (let i = 0; i < dx.duel.log.length; i++) {
      const ex = dx.duel.log[i], ey = dy.duel.log[i];
      const outX = orderOutcomeFor(ex, versionX.id);
      const outY = orderOutcomeFor(ey, versionY.id);
      if (outX.key !== outY.key) {
        changedOrders.push({
          opponentId: dx.opponentId, seed: dx.seed,
          half: ex.half, order: ex.order, size: ex.size, ceiling: ex.ceiling,
          xText: outX.text, yText: outY.text,
          xProfit: outX.profit, yProfit: outY.profit,
        });
      }
    }
  }
  changedOrders.sort((a, b) => Math.abs(b.yProfit - b.xProfit) - Math.abs(a.yProfit - a.xProfit));
  return {
    runX, runY, changedOrders,
    diffAvgScore: runY.avgScore - runX.avgScore,
    diffPoints: runY.points - runX.points,
    seeds, opponents,
  };
}

function orderOutcomeFor(entry, botId) {
  const won = entry.winnerBot === botId;
  const profit = won ? entry.profit : 0;
  const bid = entry.seat1Bot === botId ? entry.bidSeat1 : entry.bidSeat2;
  const text = won
    ? 'won, bid ' + bid + ', +' + profit
    : entry.winnerBot
      ? 'lost' + (bid === null ? ' (pass)' : ', bid ' + bid)
      : 'unfilled' + (bid === null ? ' (pass)' : ', bid ' + bid);
  return { key: (won ? 'W' : entry.winnerBot ? 'L' : 'U') + ':' + profit, text, profit };
}
