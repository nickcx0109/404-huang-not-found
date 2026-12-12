// Pure helpers for tools/perf/load.mjs (no DOM, no browser): sum up one page visit, take medians over
// repeated runs, compare two results (before/after a change), and print the Markdown table.

const FIELDS = ['requests', 'notModified', 'transferBytes', 'decodedBytes', 'readyMs'];

/**
 * One page visit. `requests` lists the responses finished before the page was ready.
 * @param {{status: number, transferBytes: number, decodedBytes: number}[]} requests
 * @param {number} readyMs time from navigation start to window.__ready
 */
export function summarizeVisit(requests, readyMs) {
  let transferBytes = 0;
  let decodedBytes = 0;
  let notModified = 0;
  for (const request of requests) {
    transferBytes += request.transferBytes;
    decodedBytes += request.decodedBytes;
    if (request.status === 304) notModified++;
  }
  return { requests: requests.length, notModified, transferBytes, decodedBytes, readyMs };
}

/** Median of a non-empty list of numbers (the mean of the two middle values for an even count). */
export function median(values) {
  if (values.length === 0) throw new RangeError('median needs at least one value');
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Median of every field over repeated visits of the same page. */
export function medianSummary(visits) {
  return Object.fromEntries(FIELDS.map(field => [field, median(visits.map(visit => visit[field]))]));
}

/** Before/after per field: the difference and its percentage of `before` (null when `before` is 0). */
export function compareSummaries(before, after) {
  return Object.fromEntries(FIELDS.map(field => {
    const diff = after[field] - before[field];
    const pct = before[field] === 0 ? null : (diff / before[field]) * 100;
    return [field, { before: before[field], after: after[field], diff, pct }];
  }));
}

/** Share of responses answered 304 Not Modified (0 when nothing was requested). */
export function notModifiedShare(summary) {
  return summary.requests === 0 ? 0 : summary.notModified / summary.requests;
}

/**
 * Markdown table: one row per chapter and visit kind (首訪 = empty cache, 回訪 = same browser cache).
 * @param {{level: string, first: object, return: object}[]} results summaries from medianSummary
 */
export function loadTable(results) {
  const header = '| 章節 | 造訪 | 請求數 | 304 比例 | 傳輸（KB） | 解壓後（KB） | 到 ready（ms） |';
  const rule = '|---|---|---:|---:|---:|---:|---:|';
  const rows = results.flatMap(({ level, first, return: again }) => [
    loadRow(level, '首訪', first),
    loadRow(level, '回訪', again),
  ]);
  return [header, rule, ...rows].join('\n');
}

function loadRow(level, visit, summary) {
  const share = (notModifiedShare(summary) * 100).toFixed(0) + '%';
  return `| ${level} | ${visit} | ${summary.requests} | ${share} | ${(summary.transferBytes / 1024).toFixed(1)} | ` +
    `${(summary.decodedBytes / 1024).toFixed(1)} | ${Math.round(summary.readyMs)} |`;
}
