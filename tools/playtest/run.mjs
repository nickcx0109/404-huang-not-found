#!/usr/bin/env node
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { startServer } from '../serve.mjs';
import { RuleBasedBrain } from './RuleBasedBrain.mjs';
import { LlmBrain } from './LlmBrain.mjs';
import { contactSheet } from './contactSheet.mjs';
import { summarizeFrameTimes } from './frameTimes.mjs';

const { values } = parseArgs({
  options: {
    level: { type: 'string', default: 'ch2' },
    seconds: { type: 'string', default: '60' },
    quality: { type: 'string', default: 'default' },
    headed: { type: 'boolean' },
    debug: { type: 'boolean' },
    out: { type: 'string' },
    port: { type: 'string', default: '0' },
    'warn-p95-ms': { type: 'string', default: '50' },
    'fail-p99-ms': { type: 'string', default: '250' },
    'shot-every': { type: 'string', default: '5' },
    brain: { type: 'string', default: 'rules' },
    skill: { type: 'string', default: '0.6' },
    seed: { type: 'string', default: '1' },
  },
});
const { level, quality, headed } = values;
const seconds = Number(values.seconds);
const shotEvery = Number(values['shot-every']);
const port = Number(values.port);
if (!['ch1', 'ch2', 'ch3'].includes(level)) throw new Error('--level must be ch1, ch2, or ch3');
if (!['default', 'low', 'medium', 'high'].includes(quality)) throw new Error('Invalid --quality');
if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('--seconds must be positive');
if (!Number.isFinite(shotEvery) || shotEvery <= 0) throw new Error('--shot-every must be positive');
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid --port');
const warnP95Ms = Number(values['warn-p95-ms']);
const failP99Ms = Number(values['fail-p99-ms']);
const skill = Number(values.skill);
const seed = Number(values.seed);
if (!values.skill.trim() || !(skill >= 0 && skill <= 1)) throw new Error('--skill must be between 0 and 1');
if (!values.seed.trim() || !Number.isInteger(seed) || seed < 0 || seed > 0xFFFFFFFF) {
  throw new Error('--seed must be an unsigned 32-bit integer');
}
if (!(Number.isFinite(warnP95Ms) && warnP95Ms > 0)) throw new Error('--warn-p95-ms must be positive');
if (!(Number.isFinite(failP99Ms) && failP99Ms > 0)) throw new Error('--fail-p99-ms must be positive');
const strategies = new Map([['rules', RuleBasedBrain], ['llm', LlmBrain]]);
const Strategy = strategies.get(values.brain);
if (!Strategy) throw new Error('--brain must be rules or llm');
const brain = new Strategy({ skill, seed });
const decisionInterval = values.brain === 'llm' ? 1500 : 120;

const out = values.out ? resolve(values.out) : await mkdtemp(join(tmpdir(), 'aoop-playtest-'));
await mkdir(out, { recursive: true });
console.log('Artifacts ' + out);
const shots = [];
const samples = [];
const events = [];
const frameTimes = [];
let previous;
let anchor;
let wantsMove = false;
let nextShot = 0;
let stuck = false;
let server;
let browser;
let context;
let page;
let startedAt;
let video;
let exhausted = false;
let completed = false;
const elapsed = () => startedAt === undefined ? null : (performance.now() - startedAt) / 1000;
const errorEvent = (type, message) => events.push({ type, seconds: elapsed(), message });

async function capture(seconds) {
  const file = join(out, 'shot-' + String(shots.length).padStart(4, '0') + '.jpg');
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 15000 });
  shots.push({ file, seconds });
}

function monitorMotion(state, seconds, levelChanged) {
  const { position } = state;
  if (levelChanged || !wantsMove || state.rooted || state.downed || !anchor ||
      Math.hypot(anchor.x - position.x, anchor.z - position.z) >= 0.25) {
    anchor = { ...position, seconds };
    stuck = false;
  }
  const stuckFor = seconds - anchor.seconds;
  if (stuckFor >= 3 && !stuck) {
    events.push({ type: 'stuck', seconds, level: state.level, position, duration: stuckFor });
    stuck = true;
  }
  return stuckFor;
}

try {
  server = await startServer({ port, quiet: true });
  browser = await chromium.launch({ headless: !headed,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const viewport = { width: 960, height: 540 };
  context = await browser.newContext({ viewport, recordVideo: { dir: out, size: viewport } });
  page = await context.newPage();
  const recording = page.video();
  page.on('console', message => {
    if (message.type() === 'error') errorEvent('console-error', message.text());
  });
  page.on('pageerror', error => errorEvent('page-error', error.message));
  const params = new URLSearchParams({ level, play: '1', autoplay: '1', server: 'off' });
  if (values.debug) params.set('debug', '1');
  if (quality !== 'default') params.set('quality', quality);
  await page.goto(server.url + '/web/index.html?' + params, { timeout: 120000 });

  async function startRoom() {
    await page.waitForFunction(() => window.__autoplay || window.__error, null, { timeout: 60000 });
    return page.evaluate(async () => {
      if (window.__error) throw new Error(window.__error);
      await window.__autoplay.start();
      return performance.timeOrigin;
    });
  }
  let room = await startRoom();
  startedAt = performance.now();
  let nextDecision = 0;
  let roomStartedAt = 0;
  while (true) {
    const secondsPassed = elapsed();
    let packet;
    try {
      packet = await page.evaluate(() => {
        const bot = window.__autoplay;
        if (!bot || bot.startedAt === undefined) return null;
        return { state: bot.snapshot(), ...bot.drain(), room: performance.timeOrigin };
      });
      if (!packet || packet.room !== room) {
        room = await startRoom();
        roomStartedAt = elapsed();
        previous = undefined;
        events.push({ type: 'level-transition', seconds: roomStartedAt, url: page.url() });
        continue;
      }
    } catch (error) {
      if (!/Execution context was destroyed/.test(error.message)) throw error;
      await page.waitForLoadState('domcontentloaded');
      continue;
    }
    const { state } = packet;
    frameTimes.push(...packet.frameTimes);
    for (const event of packet.events) {
      events.push({ ...event, level: state.level, seconds: roomStartedAt + event.seconds });
    }
    const { enemies, waypoint, ...stats } = state;
    const sample = { seconds: secondsPassed, ...stats, enemyCount: enemies.length };
    samples.push(sample);
    if (previous && state.kills > previous.kills) {
      events.push({ type: 'kill', seconds: secondsPassed, level: state.level, count: state.kills - previous.kills });
    }
    const stuckFor = monitorMotion(state, secondsPassed, !previous);
    previous = sample;
    exhausted = secondsPassed >= seconds;
    completed = ['game-over', 'victory'].includes(state.state);
    if (secondsPassed >= nextShot || exhausted || completed) {
      await capture(secondsPassed);
      nextShot = (Math.floor(secondsPassed / shotEvery) + 1) * shotEvery;
    }
    if (exhausted || completed) break;
    if (secondsPassed >= nextDecision) {
      const action = await brain.decide({ ...state, stuckFor });
      try {
        await page.evaluate(action => window.__autoplay?.apply(action), action);
      } catch (error) {
        if (!/Execution context was destroyed/.test(error.message)) throw error;
      }
      wantsMove = action.forward || action.back || action.left || action.right;
      nextDecision = secondsPassed + decisionInterval / 1000;
    }
    await delay(80);
  }
  await context.close();
  context = null;
  video = basename(await recording.path());
  await contactSheet(browser, shots, join(out, 'contact-sheet.jpg'));
} catch (error) {
  errorEvent('runner-error', error.message.split('\n')[0]);
} finally {
  for (const close of [() => context?.close(), () => browser?.close(), () => server?.close()]) {
    try {
      await close();
    } catch (error) {
      errorEvent('cleanup-error', error.message.split('\n')[0]);
    }
  }
}

const timing = summarizeFrameTimes(frameTimes);
const count = type => events.filter(event => event.type === type).length;
const failures = ['runner-error', 'cleanup-error', 'page-error', 'out-of-map'].filter(count);
const warnings = ['console-error', 'possible-wall-clip', 'stuck'].filter(count);
if (timing.p99Ms > failP99Ms) failures.push('p99 frame time exceeded threshold');
if (timing.p95Ms > warnP95Ms) warnings.push('p95 frame time exceeded threshold');
if (previous?.state === 'game-over') warnings.push('player defeated');
const summary = {
  status: failures.length ? 'FAIL' : warnings.length ? 'WARN' : 'PASS',
  reasons: [...failures, ...warnings],
  level, quality, seconds: previous?.seconds ?? null, requestedSeconds: seconds,
  brain: values.brain, skill, seed,
  end: previous?.state ?? null, timedOut: exhausted,
  frameTimes: timing,
  performanceThresholds: { warnP95Ms, failP99Ms },
  kills: events.filter(e => e.type === 'kill').reduce((n, e) => n + e.count, 0),
  damage: events.filter(e => e.type === 'damage').reduce((n, e) => n + e.amount, 0),
  downed: count('downed'), wave: previous?.wave ?? null,
  video: video ?? null,
  screenshots: shots.length,
};
const json = data => JSON.stringify(data, null, 2) + '\n';
await writeFile(join(out, 'log.json'), json({
  summary, events, samples, shots: shots.map(({ file, seconds }) => ({ file: basename(file), seconds })),
}));
await writeFile(join(out, 'summary.json'), json(summary));
console.log(json(summary));
if (summary.status === 'FAIL') process.exitCode = 1;
