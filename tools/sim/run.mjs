#!/usr/bin/env node
// Headless fast-forward play test (G50): `node tools/sim/run.mjs --level ch1 --runs 30 --skill normal`.
// See docs/tech/SIM_PLAYTEST.md for the options and the output fields.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { SkillProfile } from '../../web/js/bots/SkillProfile.js';
import { runOnce } from './SimRun.mjs';
import { summarize, formatSummary } from './SimSummary.mjs';

const { values } = parseArgs({
  options: {
    level: { type: 'string', default: 'ch1' },
    runs: { type: 'string', default: '10' },
    skill: { type: 'string', default: 'normal' },
    players: { type: 'string', default: '1' },
    teammates: { type: 'string', default: '0' },
    seed: { type: 'string', default: '1' },
    'max-seconds': { type: 'string', default: '600' },
    out: { type: 'string' },
    quiet: { type: 'boolean' },
  },
});
const runs = Number(values.runs);
const players = Number(values.players);
const teammates = Number(values.teammates);
const seed = Number(values.seed);
const maxSeconds = Number(values['max-seconds']);
/** Stops with a one-line message (no stack trace) when an option is wrong. */
function usage(problem) {
  console.error(`run.mjs: ${problem}`);
  console.error('usage: node tools/sim/run.mjs [--level ch1|ch2|ch3] [--runs N] [--skill novice|normal|expert] ' +
    '[--players 1..3] [--teammates 0..2] [--seed N] [--max-seconds S] [--out file.json] [--quiet]');
  process.exit(2);
}
if (!['ch1', 'ch2', 'ch3'].includes(values.level)) usage('--level must be ch1, ch2 or ch3');
if (!SkillProfile.names().includes(values.skill)) usage(`--skill must be ${SkillProfile.names().join(', ')}`);
if (!Number.isInteger(runs) || runs < 1) usage('--runs must be a positive whole number');
if (!Number.isInteger(players) || players < 1 || players > 3) usage('--players must be 1, 2 or 3');
if (!Number.isInteger(teammates) || teammates < 0 || teammates > 2) usage('--teammates must be 0, 1 or 2');
if (players + teammates > 3) usage('--players plus --teammates must be at most 3 (a team has three seats)');
if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) usage('--seed must be an unsigned 32-bit integer');
if (!(maxSeconds > 0)) usage('--max-seconds must be positive');

const records = [];
const started = performance.now();
for (let index = 0; index < runs; index++) {
  const record = runOnce({ level: values.level, seed: seed + index, skill: values.skill, players, teammates, maxSeconds });
  records.push(record);
  if (!values.quiet) {
    console.log(`run ${String(index + 1).padStart(3)} seed ${record.seed}: ${record.outcome.padEnd(7)} ${String(record.seconds).padStart(7)} s, ` +
      `${(record.progress * 100).toFixed(0).padStart(3)}% route, ${record.deaths} death(s), ${record.kills} kills`);
  }
}
const summary = summarize(records);
console.log('');
console.log(formatSummary(summary));
console.log(`  (${runs} runs in ${((performance.now() - started) / 1000).toFixed(1)} s)`);
if (values.out) {
  const path = resolve(values.out);
  await writeFile(path, JSON.stringify({ options: { ...values, runs, players, teammates, seed, maxSeconds }, summary, runs: records }, null, 2));
  console.log(`  wrote ${path}`);
}
