import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSummaries, loadTable, median, medianSummary, medianVisits, notModifiedShare, summarizeVisit, tallyRequests,
} from '../tools/perf/loadMetrics.mjs';

test('summarizeVisit adds up the requests, their bytes, the 304 answers and the cache hits', () => {
  const visit = summarizeVisit([
    { status: 200, transferBytes: 1000, decodedBytes: 4000 },
    { status: 304, transferBytes: 300, decodedBytes: 900 },
    { status: 200, transferBytes: 0, decodedBytes: 80, fromCache: true },
  ], 1234);
  assert.deepEqual(visit, { requests: 3, notModified: 1, fromCache: 1, transferBytes: 1300, decodedBytes: 4980, readyMs: 1234, operableMs: null, loadedMs: null });
  assert.deepEqual(summarizeVisit([], 10, 20, 30), { requests: 0, notModified: 0, fromCache: 0, transferBytes: 0, decodedBytes: 0, readyMs: 10, operableMs: 20, loadedMs: 30 });
});

test('tallyRequests reads the raw wire status (a revalidated 304 the page saw as 200 stays 304) and gives a cache hit no transfer bytes', () => {
  const entries = tallyRequests([
    { rawStatus: 304, seenStatus: 200, fromCache: false, wireBytes: 250, decodedBytes: 4000 },
    { rawStatus: 200, seenStatus: 200, fromCache: false, wireBytes: 900, decodedBytes: 2000 },
    { rawStatus: null, seenStatus: 200, fromCache: true, wireBytes: 33, decodedBytes: 500 },
  ]);
  assert.deepEqual(entries, [
    { status: 304, fromCache: false, transferBytes: 250, decodedBytes: 4000 },
    { status: 200, fromCache: false, transferBytes: 900, decodedBytes: 2000 },
    { status: 200, fromCache: true, transferBytes: 0, decodedBytes: 500 },
  ]);
  const visit = summarizeVisit(entries, 100);
  assert.equal(visit.notModified, 1);
  assert.equal(visit.fromCache, 1);
  assert.equal(visit.transferBytes, 1150);
});

test('median takes the middle value, or the mean of the two middle values, and refuses an empty list', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([7]), 7);
  assert.throws(() => median([]), RangeError);
});

test('medianSummary takes the median of each field over several visits, and keeps operableMs null when no visit has one', () => {
  const visit = (requests, notModified, transferBytes, decodedBytes, readyMs, operableMs = null) =>
    ({ requests, notModified, fromCache: 0, transferBytes, decodedBytes, readyMs, operableMs, loadedMs: null });
  const summary = medianSummary([visit(10, 0, 100, 300, 900), visit(12, 2, 300, 200, 500), visit(11, 1, 200, 400, 700)]);
  assert.deepEqual(summary, { requests: 11, notModified: 1, fromCache: 0, transferBytes: 200, decodedBytes: 300, readyMs: 700, operableMs: null, loadedMs: null });
  assert.equal(medianSummary([visit(1, 0, 1, 1, 1, 30), visit(1, 0, 1, 1, 1, 10), visit(1, 0, 1, 1, 1, 20)]).operableMs, 20);
});

test('medianVisits summarizes every stage of the visits and leaves a stage that never happened null', () => {
  const stage = (requests, readyMs) => ({ requests, notModified: 0, fromCache: 0, transferBytes: 0, decodedBytes: 0, readyMs, operableMs: null, loadedMs: null });
  const result = medianVisits([
    { atReady: stage(10, 100), atOperable: null, settled: stage(20, 100) },
    { atReady: stage(12, 300), atOperable: null, settled: stage(30, 300) },
    { atReady: stage(14, 200), atOperable: null, settled: stage(40, 200) },
  ]);
  assert.equal(result.atReady.requests, 12);
  assert.equal(result.settled.requests, 30);
  assert.equal(result.atOperable, null);
});

test('compareSummaries gives the change per field and leaves the percentage empty when the old value is 0', () => {
  const base = { fromCache: 0, operableMs: null, loadedMs: null };
  const diff = compareSummaries(
    { ...base, requests: 100, notModified: 0, transferBytes: 4000, decodedBytes: 0, readyMs: 800 },
    { ...base, requests: 40, notModified: 60, transferBytes: 1000, decodedBytes: 0, readyMs: 1000 },
  );
  assert.deepEqual(diff.requests, { before: 100, after: 40, diff: -60, pct: -60 });
  assert.deepEqual(diff.transferBytes, { before: 4000, after: 1000, diff: -3000, pct: -75 });
  assert.equal(diff.notModified.pct, null);
  assert.equal(diff.readyMs.diff, 200);
});

test('notModifiedShare is the fraction of 304 answers, and 0 with no requests', () => {
  assert.equal(notModifiedShare({ requests: 8, notModified: 6 }), 0.75);
  assert.equal(notModifiedShare({ requests: 0, notModified: 0 }), 0);
});

test('loadTable prints one first-visit and one return-visit row per chapter for the chosen stage', () => {
  const summary = { requests: 4, notModified: 1, fromCache: 0, transferBytes: 2048, decodedBytes: 4096, readyMs: 1500.4, operableMs: null, loadedMs: 1800.2 };
  const visit = { atReady: summary, atOperable: { ...summary, operableMs: 2600 }, settled: null };
  const results = [{ level: 'ch2', first: visit, return: { ...visit, atReady: { ...summary, notModified: 4, transferBytes: 0 } } }];
  const ready = loadTable(results).split('\n');
  assert.equal(ready.length, 4);
  assert.equal(ready[2], '| ch2 | 首訪 | 4 | 25% | 0 | 2.0 | 4.0 | 1500 | — | 1800 |');
  assert.equal(ready[3], '| ch2 | 回訪 | 4 | 100% | 0 | 0.0 | 4.0 | 1500 | — | 1800 |');
  assert.equal(loadTable(results, 'atOperable').split('\n')[2], '| ch2 | 首訪 | 4 | 25% | 0 | 2.0 | 4.0 | 1500 | 2600 | 1800 |');
  assert.equal(loadTable(results, 'settled').split('\n')[2], '| ch2 | 首訪 | — | — | — | — | — | — | — | — |');
});
