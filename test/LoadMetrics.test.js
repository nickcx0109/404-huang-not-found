import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSummaries, loadTable, median, medianSummary, notModifiedShare, summarizeVisit } from '../tools/perf/loadMetrics.mjs';

test('summarizeVisit adds up the requests, their bytes and the 304 answers', () => {
  const visit = summarizeVisit([
    { status: 200, transferBytes: 1000, decodedBytes: 4000 },
    { status: 304, transferBytes: 300, decodedBytes: 0 },
    { status: 200, transferBytes: 50, decodedBytes: 80 },
  ], 1234);
  assert.deepEqual(visit, { requests: 3, notModified: 1, transferBytes: 1350, decodedBytes: 4080, readyMs: 1234 });
  assert.deepEqual(summarizeVisit([], 10), { requests: 0, notModified: 0, transferBytes: 0, decodedBytes: 0, readyMs: 10 });
});

test('median takes the middle value, or the mean of the two middle values, and refuses an empty list', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([7]), 7);
  assert.throws(() => median([]), RangeError);
});

test('medianSummary takes the median of each field over several visits', () => {
  const summary = medianSummary([
    { requests: 10, notModified: 0, transferBytes: 100, decodedBytes: 300, readyMs: 900 },
    { requests: 12, notModified: 2, transferBytes: 300, decodedBytes: 200, readyMs: 500 },
    { requests: 11, notModified: 1, transferBytes: 200, decodedBytes: 400, readyMs: 700 },
  ]);
  assert.deepEqual(summary, { requests: 11, notModified: 1, transferBytes: 200, decodedBytes: 300, readyMs: 700 });
});

test('compareSummaries gives the change per field and leaves the percentage empty when the old value is 0', () => {
  const diff = compareSummaries(
    { requests: 100, notModified: 0, transferBytes: 4000, decodedBytes: 0, readyMs: 800 },
    { requests: 40, notModified: 60, transferBytes: 1000, decodedBytes: 0, readyMs: 1000 },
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

test('loadTable prints one first-visit and one return-visit row per chapter', () => {
  const summary = { requests: 4, notModified: 1, transferBytes: 2048, decodedBytes: 4096, readyMs: 1500.4 };
  const lines = loadTable([{ level: 'ch2', first: summary, return: { ...summary, notModified: 4, transferBytes: 0 } }]).split('\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[2], '| ch2 | 首訪 | 4 | 25% | 2.0 | 4.0 | 1500 |');
  assert.equal(lines[3], '| ch2 | 回訪 | 4 | 100% | 0.0 | 4.0 | 1500 |');
});
