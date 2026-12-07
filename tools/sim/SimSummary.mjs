import { SEGMENTS, round } from './SimRecorder.mjs';

const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const maybe = value => value === null ? null : round(value);

/**
 * Sums up many runs of the same level and skill (G50): clear rate, clear time, deaths and where they
 * happened, time and damage per tenth of the route, kills and what was used. Pure data in, data out.
 */
export function summarize(runs) {
  const cleared = runs.filter(run => run.outcome === 'victory');
  const deathsBySegment = Array(SEGMENTS).fill(0);
  for (const run of runs) {
    for (const death of run.deathEvents) deathsBySegment[Math.min(SEGMENTS - 1, Math.floor(death.progress * SEGMENTS))]++;
  }
  const segmentSeconds = Array.from({ length: SEGMENTS }, (_, tenth) =>
    maybe(mean(runs.map(run => run.segmentSeconds[tenth]).filter(value => value !== null))));
  const damageBySegment = Array.from({ length: SEGMENTS }, (_, tenth) => round(mean(runs.map(run => run.damageBySegment[tenth])) ?? 0));
  const most = Math.max(...damageBySegment);
  return {
    level: runs[0]?.level ?? null,
    skill: runs[0]?.skill ?? null,
    players: runs[0]?.players ?? null,
    runs: runs.length,
    clearRate: runs.length ? round(cleared.length / runs.length, 3) : 0,
    outcomes: Object.fromEntries(['victory', 'defeat', 'timeout'].map(outcome => [outcome, runs.filter(run => run.outcome === outcome).length])),
    meanClearSeconds: maybe(mean(cleared.map(run => run.clearSeconds))),
    medianClearSeconds: maybe(median(cleared.map(run => run.clearSeconds))),
    meanProgress: round(mean(runs.map(run => run.progress)) ?? 0, 3),
    meanDeaths: round(mean(runs.map(run => run.deaths)) ?? 0),
    deathsBySegment,
    meanSegmentSeconds: segmentSeconds,
    meanDamageBySegment: damageBySegment,
    worstSegment: most > 0 ? damageBySegment.indexOf(most) : null,
    meanDamageTaken: round(mean(runs.map(run => run.damageTaken)) ?? 0),
    meanKills: round(mean(runs.map(run => run.kills)) ?? 0),
    meanShotsFired: round(mean(runs.map(run => run.shotsFired)) ?? 0),
    meanRoundsUsed: round(mean(runs.map(run => run.roundsUsed)) ?? 0),
    meanReloads: round(mean(runs.map(run => run.reloads)) ?? 0),
    meanHealsUsed: round(mean(runs.map(run => run.healsUsed)) ?? 0),
    meanAmmoRefills: round(mean(runs.map(run => run.ammoRefills)) ?? 0),
    meanPickups: round(mean(runs.map(run => run.pickups.length)) ?? 0),
    meanFuelBlasts: round(mean(runs.map(run => run.fuelBlasts ?? 0)) ?? 0),
    meanAiFuelBlasts: round(mean(runs.map(run => run.aiFuelBlasts ?? 0)) ?? 0),
  };
}

const percent = tenth => `${tenth * 10}-${tenth * 10 + 10}%`;
const cells = values => values.map(value => value === null ? '   -' : String(value).padStart(4)).join(' ');

/** The summary as lines for the terminal. */
export function formatSummary(summary) {
  const lines = [
    `${summary.level} · ${summary.skill} · ${summary.players} player(s) · ${summary.runs} runs`,
    `  clear rate      ${(summary.clearRate * 100).toFixed(0)}%  (victory ${summary.outcomes.victory}, defeat ${summary.outcomes.defeat}, timeout ${summary.outcomes.timeout})`,
    `  clear time      mean ${summary.meanClearSeconds ?? '-'} s, median ${summary.medianClearSeconds ?? '-'} s`,
    `  progress        mean ${(summary.meanProgress * 100).toFixed(0)}% of the route`,
    `  deaths          mean ${summary.meanDeaths} per run`,
    `  route tenths    ${Array.from({ length: SEGMENTS }, (_, tenth) => String(tenth * 10).padStart(4)).join(' ')}  (% from start)`,
    `  deaths at       ${cells(summary.deathsBySegment)}`,
    `  seconds in      ${cells(summary.meanSegmentSeconds.map(value => value === null ? null : Math.round(value)))}`,
    `  damage taken    ${cells(summary.meanDamageBySegment.map(Math.round))}`,
    `  most damage     ${summary.worstSegment === null ? '-' : percent(summary.worstSegment)} of the route`,
    `  kills           mean ${summary.meanKills}`,
    `  shots / rounds  mean ${summary.meanShotsFired} / ${summary.meanRoundsUsed}, reloads ${summary.meanReloads}`,
    `  heals / ammo    mean ${summary.meanHealsUsed} heals, ${summary.meanAmmoRefills} ammo box refills, ${summary.meanPickups} pickups`,
  ];
  return lines.join('\n');
}
