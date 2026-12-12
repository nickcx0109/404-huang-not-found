#!/usr/bin/env node
// B57 load measurement: for each chapter, a first visit (empty browser cache) and a return visit (the same
// browser cache, a second load). Each visit counts the responses finished by window.__ready, the bytes on the
// wire and after decoding, and the time from navigation start to window.__ready.
//
//   node tools/perf/load.mjs                              -> ch1, ch2, ch3; 3 runs each (medians)
//   node tools/perf/load.mjs --levels ch2 --runs 1 --json <file>
//
// Serves the game through the production HTTP side (server/http/gameHttp.js, the routes of server/main.mjs)
// on a free local port. A failed request, a page error or a page that never reports ready exits with an error.
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { createGameHttp } from '../../server/http/gameHttp.js';
import { loadTable, medianSummary, summarizeVisit } from './loadMetrics.mjs';

const { values } = parseArgs({
  options: {
    levels: { type: 'string', default: 'ch1,ch2,ch3' },
    runs: { type: 'string', default: '3' },
    json: { type: 'string', default: '' },
  },
});
const levels = values.levels.split(',').map(level => level.trim()).filter(Boolean);
for (const level of levels) if (!/^[A-Za-z0-9_-]+$/.test(level)) throw new Error(`Invalid level: ${level}`);
const runs = Number(values.runs);
if (!Number.isInteger(runs) || runs < 1 || runs > 20) throw new Error('Invalid --runs (1 to 20)');

const TIMEOUT_MS = 180000;

/** Loads one URL in a page of `context` and returns that visit's summary. Throws on any failure. */
async function visit(context, url) {
  const page = await context.newPage();
  const finished = [];
  const failed = [];
  const pageErrors = [];
  page.on('requestfinished', request => finished.push(request));
  page.on('requestfailed', request => failed.push(`${request.url()} (${request.failure()?.errorText ?? 'unknown'})`));
  page.on('pageerror', error => pageErrors.push(error.message));
  try {
    const started = Date.now();
    await page.goto(url, { waitUntil: 'commit', timeout: TIMEOUT_MS });
    await page.waitForFunction(() => window.__ready === true, null, { polling: 100, timeout: TIMEOUT_MS });
    const readyMs = Date.now() - started;
    // Requests counted are the ones finished by the time the page reported ready.
    const requests = await Promise.all(finished.map(async request => {
      const response = await request.response();
      const sizes = await request.sizes();
      const status = response ? response.status() : 0;
      const body = status === 304 || status === 204 ? Buffer.alloc(0) : await response.body();
      return {
        url: request.url(),
        status,
        transferBytes: sizes.responseBodySize + sizes.responseHeadersSize,
        decodedBytes: body.length,
      };
    }));
    if (failed.length) throw new Error(`Request failed for ${url}: ${failed.join(', ')}`);
    if (pageErrors.length) throw new Error(`Page error for ${url}: ${pageErrors.join(' | ')}`);
    return summarizeVisit(requests, readyMs);
  } catch (error) {
    if (pageErrors.length) throw new Error(`Page error for ${url}: ${pageErrors.join(' | ')}`, { cause: error });
    throw error;
  } finally {
    await page.close();
  }
}

const http = createGameHttp();
const port = await http.listen(0, '127.0.0.1');
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const results = [];
  for (const level of levels) {
    const url = `http://127.0.0.1:${port}/web/index.html?level=${level}`;
    const first = [];
    const again = [];
    for (let run = 0; run < runs; run++) {
      // A new context has an empty cache; the second visit in it is the return visit.
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      try {
        first.push(await visit(context, url));
        again.push(await visit(context, url));
      } finally {
        await context.close();
      }
    }
    console.error(`done ${level}: ${runs} run(s)`);
    results.push({ level, first: medianSummary(first), return: medianSummary(again), runs: { first, return: again } });
  }
  console.log(loadTable(results));
  if (values.json) await writeFile(values.json, JSON.stringify({ runs, levels, results }, null, 2) + '\n');
} finally {
  try {
    await browser?.close();
  } finally {
    await http.close();
  }
}
