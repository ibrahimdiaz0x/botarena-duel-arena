// BotArena UI: five screens (Arena, Replay, Leaderboard, Version compare,
// Developer) rendered from the real duel engine. Deep links via URL hash,
// e.g. #screen=replay&botA=taktik&botB=sprint&seed=4217&step=37, so any
// duel state can be reopened, shared and screenshotted exactly.

const uiState = {
  screen: 'arena',
  botAId: 'taktik', botBId: 'sprint', seed: 4217, step: 0, playing: false,
  duel: null, timer: null,
  compareXId: 'taktik-v1', compareYId: 'taktik-v2',
};

function $(id) { return document.getElementById(id); }

function fillBotSelect(select, bots, selectedId) {
  select.innerHTML = bots.map((b) =>
    '<option value="' + b.id + '"' + (b.id === selectedId ? ' selected' : '') + '>' +
    b.name + ' — ' + b.tagline + '</option>').join('');
}

function rebuildDuel() {
  uiState.duel = runDuel(botById(uiState.botAId), botById(uiState.botBId), uiState.seed);
  uiState.step = Math.max(0, Math.min(60, uiState.step));
  $('hdr-seed').textContent = uiState.seed;
  $('hdr-hash').textContent = uiState.duel.logHash;
  $('rep-seed').textContent = uiState.seed;
  $('rep-hash').textContent = uiState.duel.logHash;
}

function syncHash() {
  const p = new URLSearchParams({
    screen: uiState.screen, botA: uiState.botAId, botB: uiState.botBId,
    seed: String(uiState.seed), step: String(uiState.step),
    x: uiState.compareXId, y: uiState.compareYId,
  });
  history.replaceState(null, '', '#' + p.toString());
}

function parseHashParams() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (p.get('screen')) uiState.screen = p.get('screen');
  if (p.get('botA')) uiState.botAId = p.get('botA');
  if (p.get('botB')) uiState.botBId = p.get('botB');
  if (p.get('seed')) uiState.seed = parseInt(p.get('seed'), 10) || 0;
  if (p.get('step')) uiState.step = parseInt(p.get('step'), 10) || 0;
  if (p.get('x')) uiState.compareXId = p.get('x');
  if (p.get('y')) uiState.compareYId = p.get('y');
}

/** Bot card for one side of the versus stage at the current step. */
function botCardHtml(bot, seatLabel, bid, verdict, isWinner, revealed) {
  const bidText = !revealed ? '?' : bid === null ? 'PASS' : String(bid);
  const verdictHtml = !revealed
    ? '<span class="verdict pass">sealed bid…</span>'
    : '<span class="verdict ' + (verdict === 'valid' ? 'ok' : verdict === 'pass' ? 'pass' : 'bad') +
      '">' + BID_VERDICT_TEXT[verdict] + '</span>';
  return '<div class="botcard' + (isWinner ? ' winner' : '') +
    '" style="border-color:' + bot.color + '">' +
    '<div class="botseat">' + seatLabel + '</div>' +
    '<div class="botname" style="color:' + bot.color + '">' + bot.name + '</div>' +
    '<div class="bidline"><span class="bidlab">BID</span>' +
    '<span class="bidval">' + bidText + '</span>' + verdictHtml + '</div></div>';
}

/** The versus stage (both bids, order, winner) shared by Arena and Replay. */
function stageHtml(duel, step) {
  const botA = botById(duel.botA), botB = botById(duel.botB);
  const revealed = step > 0;
  const entry = revealed ? duel.log[step - 1] : duel.log[0];
  const seat1Bot = botById(entry.seat1Bot), seat2Bot = botById(entry.seat2Bot);
  const units = '▦'.repeat(entry.size) + '▢'.repeat(5 - entry.size);
  const versus =
    botCardHtml(seat1Bot, 'Seat 1 · tie priority', entry.bidSeat1, entry.verdictSeat1,
      revealed && entry.winnerSeat === 'seat1', revealed) +
    '<div class="ordercard"><div class="ono">ORDER ' + entry.order + ' / 30 · HALF ' + entry.half + '</div>' +
    '<div class="units">' + units + '</div>' +
    '<div class="orderfacts">size <b>' + entry.size + '</b> units · ceiling <b>' + entry.ceiling +
    '</b><br>cost <b>' + entry.cost + '</b> (3/unit)</div></div>' +
    botCardHtml(seat2Bot, 'Seat 2', entry.bidSeat2, entry.verdictSeat2,
      revealed && entry.winnerSeat === 'seat2', revealed);
  let result;
  if (!revealed) {
    result = 'Sealed bids in — press Play or Step to reveal order 1.';
  } else if (step === 60) {
    const w = duel.winner === 'draw' ? 'Draw ' + duel.scoreA + ' – ' + duel.scoreB
      : (duel.winner === 'A' ? botA.name : botB.name) + ' wins the duel ' +
        Math.max(duel.scoreA, duel.scoreB) + ' – ' + Math.min(duel.scoreA, duel.scoreB);
    result = '🏆 ' + w + ' <span class="why">final totals over both halves · seed ' +
      duel.seed + ' · log ' + duel.logHash + '</span>';
  } else if (entry.winnerBot) {
    const winner = botById(entry.winnerBot);
    result = '<span style="color:' + winner.color + '">' + winner.name + '</span> takes order ' +
      entry.order + ' for ' + (entry.winnerSeat === 'seat1' ? entry.bidSeat1 : entry.bidSeat2) +
      ' · <span style="color:var(--green)">+' + entry.profit + ' pts</span>' +
      ' <span class="why">' + entry.reason + '</span>';
  } else {
    result = 'Order ' + entry.order + ' unfilled <span class="why">' + entry.reason +
      ' — nobody spends capacity</span>';
  }
  const totals = duelTotalsAtStep(duel, step);
  const scoreBox = (bot, pts, cap) =>
    '<div class="scorebox"><div class="row"><span class="nm" style="color:' + bot.color + '">' +
    bot.name + '</span><span class="pts">' + pts + ' pts</span></div>' +
    '<div class="capbar"><div class="capfill" style="width:' + (cap / START_CAPACITY * 100) +
    '%;background:' + bot.color + '"></div></div>' +
    '<div class="caplab"><span>capacity left this half</span><b>' + cap + ' / 24 units</b></div></div>';
  const scores = scoreBox(botA, totals.scoreA, totals.capA) + scoreBox(botB, totals.scoreB, totals.capB);
  const half = step <= 30 ? 1 : 2;
  const halfbar =
    '<span class="pill">Half <b>' + half + ' of 2</b>' + (half === 2 ? ' · seats swapped' : '') + '</span>' +
    '<span class="pill">Order <b>' + Math.min(step, 60) + '/60</b></span>' +
    '<span class="pill">Seat 1 <b>' + (half === 1 ? botA.name : botB.name) + '</b> wins ties</span>' +
    '<span class="pill">Totals <b>' + totals.scoreA + ' – ' + totals.scoreB + '</b></span>';
  const strip = (halfNo) => {
    let cells = '';
    for (let i = 0; i < 30; i++) {
      const e = duel.log[(halfNo - 1) * 30 + i];
      const idx = (halfNo - 1) * 30 + i;
      let cls = 'cell', style = '', label = String(i + 1);
      if (idx < step) {
        if (e.winnerBot) {
          cls += ' done';
          style = ' style="background:' + botById(e.winnerBot).color + '"';
          label = '+' + e.profit;
        } else { cls += ' unfilled'; label = '—'; }
      }
      if (idx === step - 1) cls += ' now';
      cells += '<div class="' + cls + '"' + style + ' title="Half ' + halfNo + ' order ' +
        (i + 1) + '">' + label + '</div>';
    }
    return '<div class="striplab">HALF ' + halfNo + ' — ' +
      (halfNo === 1 ? botA.name + ' in Seat 1' : botB.name + ' in Seat 1 (swapped)') +
      ' · cell = winner profit</div><div class="strip">' + cells + '</div>';
  };
  return { versus, result, scores, halfbar, strips: strip(1) + strip(2), entry };
}

function renderArenaScreen() {
  const s = stageHtml(uiState.duel, uiState.step);
  $('arena-halfbar').innerHTML = s.halfbar;
  $('arena-versus').innerHTML = s.versus;
  $('arena-result').innerHTML = s.result;
  $('arena-scores').innerHTML = s.scores;
  $('arena-strips').innerHTML = s.strips;
  const rows = uiState.duel.log.slice(0, uiState.step).slice(-6).reverse().map((e) => {
    const w = e.winnerBot ? botById(e.winnerBot) : null;
    return '<div class="logrow" style="border-left-color:' + (w ? w.color : '#3a4a75') + '">' +
      'H' + e.half + ' #' + e.order + ' · size ' + e.size + ' · ceil ' + e.ceiling +
      ' · bids <b>' + (e.bidSeat1 === null ? 'pass' : e.bidSeat1) + '</b> vs <b>' +
      (e.bidSeat2 === null ? 'pass' : e.bidSeat2) + '</b><br>' +
      (w ? '<b style="color:' + w.color + '">' + w.name + '</b> +' + e.profit + ' pts'
         : 'unfilled') +
      ' · cap ' + e.capacitySeat1After + '/' + e.capacitySeat2After +
      ' · score ' + e.scoreSeat1After + '–' + e.scoreSeat2After + ' (half)</div>';
  }).join('');
  $('arena-log').innerHTML = rows ||
    '<div class="logrow">No orders revealed yet. Bids are sealed; Play reveals them one by one.</div>';
  $('btn-play').textContent = uiState.playing ? '⏸ Pause' : '▶ Play';
  $('btn-back').disabled = uiState.step === 0;
  $('btn-fwd').disabled = uiState.step === 60;
}

function whyOrderHtml(duel, step) {
  if (step === 0) {
    return '<div class="head">Before order 1</div>Both bots start half 1 with 24 capacity. ' +
      'Step forward to reveal the first sealed bids.';
  }
  const e = duel.log[step - 1];
  const s1 = botById(e.seat1Bot), s2 = botById(e.seat2Bot);
  const line = (bot, bid, verdict, capAfter, scoreAfter) =>
    '<p style="margin:6px 0"><b style="color:' + bot.color + '">' + bot.name + '</b> bid <b>' +
    (bid === null ? 'pass' : bid) + '</b> — ' + BID_VERDICT_TEXT[verdict] +
    (verdict === 'valid' ? ' (above cost ' + e.cost + ', at/below ceiling ' + e.ceiling + ')' : '') +
    '.<br><span class="small">capacity left ' + capAfter + '/24 · half score ' + scoreAfter + '</span></p>';
  let head, tail;
  if (e.winnerBot) {
    const w = botById(e.winnerBot);
    head = w.name + ' won order ' + e.order + ' (half ' + e.half + ')';
    tail = 'Winner spends ' + e.size + ' capacity and earns bid − cost = <b>+' + e.profit +
      ' pts</b>. Reason: ' + e.reason + '.';
  } else {
    head = 'Order ' + e.order + ' (half ' + e.half + ') went to nobody';
    tail = 'No valid bid, so no capacity is spent and no points are earned. ' +
      'A bid must beat cost ' + e.cost + ' without passing ceiling ' + e.ceiling + '.';
  }
  return '<div class="head">' + head + '</div>' +
    line(s1, e.bidSeat1, e.verdictSeat1, e.capacitySeat1After, e.scoreSeat1After) +
    line(s2, e.bidSeat2, e.verdictSeat2, e.capacitySeat2After, e.scoreSeat2After) +
    '<p style="margin:8px 0 0">' + tail + '</p>' +
    (step === 60 ? '<p><b>Final:</b> ' + botById(duel.botA).name + ' ' + duel.scoreA + ' – ' +
      duel.scoreB + ' ' + botById(duel.botB).name + ' · log hash <span class="mono">' +
      duel.logHash + '</span></p>' : '');
}

function renderReplayScreen() {
  const s = stageHtml(uiState.duel, uiState.step);
  $('rep-halfbar').innerHTML = s.halfbar;
  $('rep-versus').innerHTML = s.versus;
  $('rep-result').innerHTML = s.result;
  $('rep-scores').innerHTML = s.scores;
  $('rep-strips').innerHTML = s.strips;
  $('rep-why').innerHTML = whyOrderHtml(uiState.duel, uiState.step);
  $('rep-slider').value = uiState.step;
  $('rep-back').disabled = uiState.step === 0;
  $('rep-fwd').disabled = uiState.step === 60;
}

function renderLeaderboardScreen() {
  const lb = runRoundRobin(REFERENCE_BOTS, LEADERBOARD_SEEDS);
  $('lb-note').textContent = REFERENCE_BOTS.length + ' bots · ' + lb.pairResults.length +
    ' pairs × ' + lb.duelsPerPair + ' seeds = ' +
    (lb.pairResults.length * lb.duelsPerPair) + ' duels · seeds ' +
    LEADERBOARD_SEEDS[0] + '…' + LEADERBOARD_SEEDS[LEADERBOARD_SEEDS.length - 1];
  $('lb-table').innerHTML =
    '<table><tr><th>#</th><th style="text-align:left">Bot</th><th>Played</th><th>W</th><th>D</th>' +
    '<th>L</th><th>Points</th><th>Avg score</th><th>Avg diff</th></tr>' +
    lb.rows.map((r, i) =>
      '<tr' + (i === 0 ? ' class="champ"' : '') + '><td>' + (i + 1) + '</td>' +
      '<td class="name"><span class="dot" style="background:' + r.bot.color + '"></span>' +
      '<span style="color:' + r.bot.color + '">' + r.bot.name + '</span></td>' +
      '<td>' + r.played + '</td><td>' + r.wins + '</td><td>' + r.draws + '</td><td>' + r.losses +
      '</td><td style="color:var(--amber);font-size:19px">' + r.points + '</td><td>' +
      r.avgScore.toFixed(1) + '</td><td>' + (r.diff >= 0 ? '+' : '') + (r.diff / r.played).toFixed(1) + '</td></tr>'
    ).join('') + '</table>';
  $('lb-pairs').innerHTML = lb.pairResults.map((p) => {
    const a = botById(p.a), b = botById(p.b);
    return '<div class="pairrow"><span><b style="color:' + a.color + '">' + a.name +
      '</b> vs <b style="color:' + b.color + '">' + b.name + '</b></span>' +
      '<b>' + p.aWins + '–' + p.draws + '–' + p.bWins + '</b></div>';
  }).join('') +
    '<p class="small" style="margin-top:9px">Deterministic: reopen this page and the table ' +
    'is identical, seed for seed. Change LEADERBOARD_SEEDS in ' +
    '<span class="mono">src/leaderboard-and-compare.js</span> to run another league.</p>';
}

function renderCompareScreen() {
  const x = botById(uiState.compareXId), y = botById(uiState.compareYId);
  const opponents = COMPARE_OPPONENT_IDS.map(botById);
  const cmp = compareBotVersions(x, y, opponents, COMPARE_SEEDS);
  const signed = (n, digits) => (n > 0 ? '+' : '') + n.toFixed(digits);
  const diffColor = (n) => n > 0 ? 'var(--green)' : n < 0 ? 'var(--red)' : 'var(--muted)';
  $('cmp-diff').innerHTML =
    '<div class="diffcard"><div class="lab">Avg score X→Y</div><div class="big">' +
      cmp.runX.avgScore.toFixed(1) + ' → ' + cmp.runY.avgScore.toFixed(1) + '</div></div>' +
    '<div class="diffcard"><div class="lab">Difference Y−X</div><div class="big" style="color:' +
      diffColor(cmp.diffAvgScore) + '">' + signed(cmp.diffAvgScore, 1) + ' /duel</div></div>' +
    '<div class="diffcard"><div class="lab">Points X→Y</div><div class="big">' +
      cmp.runX.points + ' → ' + cmp.runY.points +
      ' <span style="color:' + diffColor(cmp.diffPoints) + '">(' + signed(cmp.diffPoints, 0) + ')</span></div></div>' +
    '<div class="diffcard"><div class="lab">Orders changed</div><div class="big">' +
      cmp.changedOrders.length + ' <span style="font-size:15px;color:var(--muted)">of ' +
      (cmp.runX.played * 60) + '</span></div></div>';
  $('cmp-table').innerHTML =
    '<table><tr><th style="text-align:left">Opponent</th><th>' + x.name + ' W–D–L</th><th>' +
    y.name + ' W–D–L</th><th>Avg X</th><th>Avg Y</th></tr>' +
    cmp.runX.perOpponent.map((px, i) => {
      const py = cmp.runY.perOpponent[i];
      return '<tr><td class="name" style="font-size:15px"><span class="dot" style="background:' +
        px.opponent.color + '"></span>' + px.opponent.name + '</td><td>' +
        px.wins + '–' + px.draws + '–' + px.losses + '</td><td>' +
        py.wins + '–' + py.draws + '–' + py.losses + '</td><td>' +
        (px.scoreFor / COMPARE_SEEDS.length).toFixed(1) + '</td><td>' +
        (py.scoreFor / COMPARE_SEEDS.length).toFixed(1) + '</td></tr>';
    }).join('') + '</table>' +
    '<p class="small" style="margin-top:8px">Identical tasks for both versions: ' +
    opponents.map((o) => o.name).join(', ') + ' on seeds ' + COMPARE_SEEDS.join(', ') +
    '. Only the version bot changes.</p>';
  $('cmp-changed-head').textContent = 'Orders where the result changed — biggest swings first (' +
    cmp.changedOrders.length + ' total)';
  $('cmp-changed').innerHTML = cmp.changedOrders.slice(0, 12).map((c) => {
    const delta = c.yProfit - c.xProfit;
    return '<div class="chgrow">vs <b>' + botById(c.opponentId).name + '</b> · seed ' + c.seed +
      ' · H' + c.half + ' #' + c.order + ' (size ' + c.size + ', ceil ' + c.ceiling + ')<br>' +
      x.name + ': ' + c.xText + ' → ' + y.name + ': ' + c.yText +
      ' <span class="' + (delta >= 0 ? 'up' : 'down') + '">(' + signed(delta, 0) + ')</span></div>';
  }).join('') || '<div class="chgrow">No order changed: the two versions play identically here.</div>';
}

function renderDeveloperScreen() {
  $('dev-code').textContent = BOT_INTERFACE_DOC;
}

function showScreen(name) {
  uiState.screen = name;
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('active', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) =>
    s.classList.toggle('active', s.id === 'screen-' + name));
  if (name === 'arena') renderArenaScreen();
  if (name === 'replay') renderReplayScreen();
  if (name === 'leaderboard') renderLeaderboardScreen();
  if (name === 'compare') renderCompareScreen();
  if (name === 'developer') renderDeveloperScreen();
  syncHash();
}

function setStep(step) {
  uiState.step = Math.max(0, Math.min(60, step));
  if (uiState.step === 60) stopPlaying();
  renderArenaScreen();
  renderReplayScreen();
  syncHash();
}

function stopPlaying() {
  uiState.playing = false;
  if (uiState.timer) clearInterval(uiState.timer);
  uiState.timer = null;
  $('btn-play').textContent = '▶ Play';
}

function togglePlaying() {
  if (uiState.playing) { stopPlaying(); return; }
  if (uiState.step === 60) uiState.step = 0;
  uiState.playing = true;
  $('btn-play').textContent = '⏸ Pause';
  uiState.timer = setInterval(() => setStep(uiState.step + 1), 650);
}

function applyDuelControls() {
  uiState.botAId = $('sel-a').value;
  uiState.botBId = $('sel-b').value;
  uiState.seed = parseInt($('inp-seed').value, 10) || 0;
  stopPlaying();
  rebuildDuel();
  fillBotSelect($('rep-a'), ALL_BOTS, uiState.botAId);
  fillBotSelect($('rep-b'), ALL_BOTS, uiState.botBId);
  $('rep-seed-inp').value = uiState.seed;
  setStep(Math.min(uiState.step, 60));
}

function initBotArena() {
  parseHashParams();
  fillBotSelect($('sel-a'), ALL_BOTS, uiState.botAId);
  fillBotSelect($('sel-b'), ALL_BOTS, uiState.botBId);
  fillBotSelect($('rep-a'), ALL_BOTS, uiState.botAId);
  fillBotSelect($('rep-b'), ALL_BOTS, uiState.botBId);
  fillBotSelect($('cmp-x'), BOT_VERSIONS, uiState.compareXId);
  fillBotSelect($('cmp-y'), BOT_VERSIONS, uiState.compareYId);
  $('inp-seed').value = uiState.seed;
  $('rep-seed-inp').value = uiState.seed;
  rebuildDuel();

  document.querySelectorAll('#tabs button').forEach((b) =>
    b.addEventListener('click', () => showScreen(b.dataset.screen)));
  $('sel-a').addEventListener('change', applyDuelControls);
  $('sel-b').addEventListener('change', applyDuelControls);
  $('inp-seed').addEventListener('change', applyDuelControls);
  $('btn-play').addEventListener('click', togglePlaying);
  $('btn-fwd').addEventListener('click', () => { stopPlaying(); setStep(uiState.step + 1); });
  $('btn-back').addEventListener('click', () => { stopPlaying(); setStep(uiState.step - 1); });
  $('btn-reset').addEventListener('click', () => { stopPlaying(); setStep(0); });

  $('rep-load').addEventListener('click', () => {
    uiState.botAId = $('rep-a').value;
    uiState.botBId = $('rep-b').value;
    uiState.seed = parseInt($('rep-seed-inp').value, 10) || 0;
    fillBotSelect($('sel-a'), ALL_BOTS, uiState.botAId);
    fillBotSelect($('sel-b'), ALL_BOTS, uiState.botBId);
    $('inp-seed').value = uiState.seed;
    rebuildDuel();
    setStep(uiState.step);
  });
  $('rep-fwd').addEventListener('click', () => setStep(uiState.step + 1));
  $('rep-back').addEventListener('click', () => setStep(uiState.step - 1));
  $('rep-slider').addEventListener('input', (ev) => setStep(parseInt(ev.target.value, 10)));

  $('cmp-x').addEventListener('change', () => {
    uiState.compareXId = $('cmp-x').value; renderCompareScreen(); syncHash();
  });
  $('cmp-y').addEventListener('change', () => {
    uiState.compareYId = $('cmp-y').value; renderCompareScreen(); syncHash();
  });

  $('dev-export').addEventListener('click', () => {
    $('dev-json').value = exportDuelLogJSON(uiState.duel);
    $('dev-status').className = 'status ok';
    $('dev-status').textContent = 'Exported seed ' + uiState.seed + ' · log hash ' +
      uiState.duel.logHash + ' · ' + uiState.duel.log.length + ' orders.';
  });
  $('dev-download').addEventListener('click', () => downloadDuelLog(uiState.duel));
  $('dev-import').addEventListener('click', () => {
    try {
      const result = importDuelLogJSON($('dev-json').value);
      uiState.botAId = result.duel.botA;
      uiState.botBId = result.duel.botB;
      uiState.seed = result.duel.seed;
      fillBotSelect($('sel-a'), ALL_BOTS, uiState.botAId);
      fillBotSelect($('sel-b'), ALL_BOTS, uiState.botBId);
      fillBotSelect($('rep-a'), ALL_BOTS, uiState.botAId);
      fillBotSelect($('rep-b'), ALL_BOTS, uiState.botBId);
      $('inp-seed').value = uiState.seed;
      $('rep-seed-inp').value = uiState.seed;
      rebuildDuel();
      setStep(60);
      $('dev-status').className = 'status ' + (result.hashMatches ? 'ok' : 'err');
      $('dev-status').textContent = result.hashMatches
        ? '✓ Import verified: re-running seed ' + result.duel.seed + ' reproduces log hash ' +
          result.duel.logHash + ' exactly. Open the Replay tab to step through it.'
        : '⚠ Imported hash ' + result.importedHash + ' does not match the re-run hash ' +
          result.duel.logHash + ' — the log was edited or the bots changed.';
    } catch (err) {
      $('dev-status').className = 'status err';
      $('dev-status').textContent = 'Import failed: ' + err.message;
    }
  });

  showScreen(['arena', 'replay', 'leaderboard', 'compare', 'developer'].includes(uiState.screen)
    ? uiState.screen : 'arena');
  setStep(uiState.step);
}

document.addEventListener('DOMContentLoaded', initBotArena);
