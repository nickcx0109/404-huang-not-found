#!/usr/bin/env node
// B57 load measurement: for each chapter, a first visit (empty browser cache) and a return visit (the same
// browser cache, a second load). Each visit counts the requests the browser finished, the bytes on the wire
// and after decoding, the 304 answers, and the time from navigation start to window.__ready and (with --play)
// to "operable" (the first frame is drawn and the first-person weapon models have loaded).
//
//   node tools/perf/load.mjs                              -> ch1, ch2, ch3; 3 runs each (medians)
//   node tools/perf/load.mjs --play                       -> the same with ?play=1 (the real game)
//   node tools/perf/load.mjs --play --channel chrome     -> with the installed Chrome instead of Playwright's Chromium
//   node tools/perf/load.mjs --levels ch2 --runs 1 --json <file>
//
// With ?play=1 use --channel chrome (or msedge): Playwright's own Chromium cannot decode H.264, so the cutscene
// videos never load and the page waits out their timeouts (~15 s), which hides everything B55 and B56 change.
//
// Numbers come from the browser's own network events (Chrome DevTools Protocol), not from Playwright's
// Response objects: `response.status()` can show a revalidated 304 as 200, and `request.sizes()` reads
// the headers of the cache-merged response. The raw status is the CDP `responseReceivedExtraInfo.statusCode`;
// the wire size is `loadingFinished.encodedDataLength`; the decoded size is the sum of `dataReceived.dataLength`.
// The server side (the production HTTP routes of server/main.mjs, on a free local port) records every answer it
// actually sent, and the run stops with an error if the 304 count or the body bytes disagree with the browser.
// Each visit is tallied three ways: at window.__ready, at operable (--play) and once the network has been quiet.
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { createGameHttp } from '../../server/http/gameHttp.js';
import { loadTable, medianVisits, summarizeVisit, tallyRequests } from './loadMetrics.mjs';

const { values } = parseArgs({
  options: {
    levels: { type: 'string', default: 'ch1,ch2,ch3' },
    runs: { type: 'string', default: '3' },
    json: { type: 'string', default: '' },
    play: { type: 'boolean', default: false },
    quiet: { type: 'string', default: '1500' },
    external: { type: 'boolean', default: false },
    channel: { type: 'string', default: '' },
  },
});
const levels = values.levels.split(',').map(level => level.trim()).filter(Boolean);
for (const level of levels) if (!/^[A-Za-z0-9_-]+$/.test(level)) throw new Error(`Invalid level: ${level}`);
const runs = Number(values.runs);
if (!Number.isInteger(runs) || runs < 1 || runs > 20) throw new Error('Invalid --runs (1 to 20)');
const quietMs = Number(values.quiet);
if (!Number.isInteger(quietMs) || quietMs < 200 || quietMs > 20000) throw new Error('Invalid --quiet (200 to 20000 ms)');
const play = values.play;
// The title screen asks Google Fonts for its fonts. A real network answers in an unpredictable time (seconds, or a
// 15 s timeout), which swamps what B55 and B56 change, so by default every host but the local server fails to
// resolve at once and the page falls back to system fonts. --external lets those requests through.
const browserArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
if (!values.external) browserArgs.push('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1');

const STAGE_TITLE = {
  atReady: '到 window.__ready 為止完成的請求',
  atOperable: '到可操作（第一個畫面已畫出、第一人稱武器模型載入完）為止完成的請求',
  settled: '網路靜止後的全部請求',
};
const TIMEOUT_MS = 180000;
const SETTLE_CAP_MS = 60000;

/** In the page: when window.__ready turned true and, with ?play=1, when the first-person weapon models were ready. */
function installMarks(withPlay) {
  const marks = (window.__loadMarks = { origin: performance.timeOrigin, ready: null, operable: null, operableError: null });
  const wall = () => performance.timeOrigin + performance.now();
  let hooked = false;
  const timer = setInterval(() => {
    if (marks.ready === null && window.__ready === true) marks.ready = wall();
    if (withPlay && !hooked && window.__app?.gameplayReady) {
      hooked = true;
      window.__app.gameplayReady.then(
        () => { marks.operable = wall(); },
        error => { marks.operableError = String(error); marks.operable = wall(); },
      );
    }
    if (marks.ready !== null && (!withPlay || marks.operable !== null)) clearInterval(timer);
  }, 4);
}

/** Keeps what the server actually sent: status, header bytes and body bytes per answer. */
function recordServerSide(server) {
  const answers = [];
  const lengthOf = chunk => (chunk == null || typeof chunk === 'function' ? 0 : Buffer.byteLength(chunk));
  server.prependListener('request', (req, res) => {
    let bodyBytes = 0;
    const write = res.write.bind(res);
    const end = res.end.bind(res);
    res.write = (chunk, ...rest) => { bodyBytes += lengthOf(chunk); return write(chunk, ...rest); };
    res.end = (chunk, ...rest) => { bodyBytes += lengthOf(chunk); return end(chunk, ...rest); };
    res.on('finish', () => {
      answers.push({ url: req.url, method: req.method, status: res.statusCode, headerBytes: Buffer.byteLength(res._header ?? ''), bodyBytes });
    });
  });
  return answers;
}

/** Loads one URL in a page of `context` and returns that visit's three tallies. Throws on any failure. */
async function visit(context, url, served) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  const requests = new Map();
  const pageOrigin = new URL(url).origin;
  const failed = [];
  const pageErrors = [];
  let wallBase = null; // epoch seconds minus the CDP monotonic clock
  let inFlight = 0;
  let lastActivity = Date.now();
  const entry = id => {
    if (!requests.has(id)) requests.set(id, { id, url: '', rawStatus: null, seenStatus: null, fromCache: false, wireBytes: 0, decodedBytes: 0, finishedAt: null });
    return requests.get(id);
  };
  const touch = () => { lastActivity = Date.now(); };
  cdp.on('Network.requestWillBeSent', event => {
    if (wallBase === null) wallBase = event.wallTime - event.timestamp;
    const request = entry(event.requestId);
    if (!event.redirectResponse) inFlight++;
    request.url = event.request.url;
    touch();
  });
  cdp.on('Network.responseReceived', event => {
    const request = entry(event.requestId);
    request.seenStatus = event.response.status;
    request.fromCache = Boolean(event.response.fromDiskCache || event.response.fromPrefetchCache || event.response.fromServiceWorker);
    touch();
  });
  cdp.on('Network.responseReceivedExtraInfo', event => { entry(event.requestId).rawStatus = event.statusCode; });
  cdp.on('Network.dataReceived', event => { entry(event.requestId).decodedBytes += event.dataLength; touch(); });
  cdp.on('Network.loadingFinished', event => {
    const request = entry(event.requestId);
    request.wireBytes = event.encodedDataLength;
    request.finishedAt = wallBase + event.timestamp;
    inFlight--;
    touch();
  });
  cdp.on('Network.loadingFailed', event => {
    const request = entry(event.requestId);
    if (new URL(request.url || 'about:blank').origin === pageOrigin) failed.push(`${request.url} (${event.errorText})`);
    inFlight--;
    touch();
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(installMarks, play);
  const servedBefore = served.length;
  try {
    await page.goto(url, { waitUntil: 'commit', timeout: TIMEOUT_MS });
    await page.waitForFunction(
      withPlay => window.__loadMarks?.ready != null && (!withPlay || window.__loadMarks.operable != null),
      play, { polling: 50, timeout: TIMEOUT_MS });
    // The visit ends when the network has been quiet for `quietMs` (or after SETTLE_CAP_MS).
    const settleStart = Date.now();
    touch();
    while ((inFlight > 0 || Date.now() - lastActivity < quietMs) && Date.now() - settleStart < SETTLE_CAP_MS) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const marks = await page.evaluate(() => ({ ...window.__loadMarks }));
    if (failed.length) throw new Error(`Request failed for ${url}: ${failed.join(', ')}`);
    if (pageErrors.length) throw new Error(`Page error for ${url}: ${pageErrors.join(' | ')}`);
    if (marks.operableError) throw new Error(`Gameplay failed to load for ${url}: ${marks.operableError}`);
    // Only answers from the game server count. blob: and data: URLs are made in the page (decoded textures) and
    // never reach the network; the fonts of the title screen come from Google Fonts (outside B55/B56 and the
    // network of the day; blocked unless --external), so they are listed apart as `external`.
    const origin = pageOrigin;
    const done = [...requests.values()].filter(request => request.finishedAt !== null && /^https?:/.test(request.url));
    const finished = done.filter(request => request.url.startsWith(origin + '/'));
    const external = done.filter(request => !request.url.startsWith(origin + '/')).map(request => new URL(request.url).host);
    // Operable = the first frame is drawn (window.__ready) and the weapon models are loaded: whichever comes last.
    const operableAt = marks.operable === null ? null : Math.max(marks.ready, marks.operable);
    const readyMs = marks.ready - marks.origin;
    const operableMs = operableAt === null ? null : operableAt - marks.origin;
    const loadedMs = Math.max(...finished.map(request => request.finishedAt * 1000)) - marks.origin;
    const at = mark => tallyRequests(finished.filter(request => request.finishedAt * 1000 <= mark));
    const tally = {
      atReady: summarizeVisit(at(marks.ready), readyMs, operableMs, loadedMs),
      atOperable: operableAt === null ? null : summarizeVisit(at(operableAt), readyMs, operableMs, loadedMs),
      settled: summarizeVisit(tallyRequests(finished), readyMs, operableMs, loadedMs),
    };
    return { tally, server: { ...crossCheck(url, finished, served.slice(servedBefore)), external }, finished };
  } catch (error) {
    if (pageErrors.length) throw new Error(`Page error for ${url}: ${pageErrors.join(' | ')}`, { cause: error });
    throw error;
  } finally {
    await page.close();
  }
}

/** What the server really answered for this visit, against what the browser says it received. */
function crossCheck(url, finished, answers) {
  const server = { requests: answers.length, notModified: answers.filter(a => a.status === 304).length, wireBytes: 0, bodyBytes: 0 };
  for (const answer of answers) {
    server.wireBytes += answer.headerBytes + answer.bodyBytes;
    server.bodyBytes += answer.bodyBytes;
  }
  const network = finished.filter(request => !request.fromCache);
  const browser = {
    requests: network.length,
    notModified: network.filter(request => (request.rawStatus ?? request.seenStatus) === 304).length,
    wireBytes: network.reduce((sum, request) => sum + request.wireBytes, 0),
    playwrightStyle304: network.filter(request => request.seenStatus === 304).length,
  };
  const problems = [];
  if (server.requests !== browser.requests) {
    const count = (list, key) => list.reduce((map, item) => map.set(key(item), (map.get(key(item)) ?? 0) + 1), new Map());
    const serverUrls = count(answers, answer => answer.url);
    const browserUrls = count(network, request => new URL(request.url).pathname + new URL(request.url).search);
    const odd = [...browserUrls].filter(([key, n]) => n !== (serverUrls.get(key) ?? 0)).map(([key, n]) => `${key} x${n} vs ${serverUrls.get(key) ?? 0}`);
    problems.push(`requests: server sent ${server.requests}, browser got ${browser.requests} from the network (${odd.slice(0, 5).join(', ')})`);
  }
  if (server.notModified !== browser.notModified) problems.push(`304: server sent ${server.notModified}, browser raw status says ${browser.notModified}`);
  // Wire bytes may differ by a few bytes per request (HTTP framing); more than 2% off means a wrong count.
  if (server.wireBytes > 0 && Math.abs(server.wireBytes - browser.wireBytes) / server.wireBytes > 0.02) {
    problems.push(`wire bytes: server wrote ${server.wireBytes}, browser counted ${browser.wireBytes}`);
  }
  if (problems.length) throw new Error(`Server and browser disagree for ${url}: ${problems.join('; ')}`);
  return { server, browser };
}

const http = createGameHttp();
const served = recordServerSide(http.server);
const port = await http.listen(0, '127.0.0.1');
let browser;
try {
  browser = await chromium.launch({ headless: true, args: browserArgs, ...(values.channel ? { channel: values.channel } : {}) });
  const results = [];
  for (const level of levels) {
    const url = `http://127.0.0.1:${port}/web/index.html?level=${level}${play ? '&play=1' : ''}`;
    const first = [];
    const again = [];
    const checks = [];
    for (let run = 0; run < runs; run++) {
      // A new context has an empty cache; the second visit in it is the return visit.
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      try {
        const one = await visit(context, url, served);
        const two = await visit(context, url, served);
        first.push(one.tally);
        again.push(two.tally);
        checks.push({ first: one.server, return: two.server });
      } finally {
        await context.close();
      }
    }
    console.error(`done ${level}${play ? ' (play=1)' : ''}: ${runs} run(s)`);
    results.push({ level, first: medianVisits(first), return: medianVisits(again), runs: { first, return: again }, checks });
  }
  const stages = play ? ['atReady', 'atOperable', 'settled'] : ['atReady', 'settled'];
  console.log(stages.map(stage => `${STAGE_TITLE[stage]}\n\n${loadTable(results, stage)}`).join('\n\n'));
  if (values.json) await writeFile(values.json, JSON.stringify({ play, runs, levels, results }, null, 2) + '\n');
} finally {
  try {
    await browser?.close();
  } finally {
    await http.close();
  }
}
