// Pure helpers for tools/perf/load.mjs (no DOM, no browser): sum up one page visit, take medians over
// repeated runs, compare two results (before/after a change), and print the Markdown table.

const FIELDS = ['requests', 'notModified', 'fromCache', 'transferBytes', 'decodedBytes', 'readyMs', 'operableMs', 'loadedMs'];
const STAGES = ['atReady', 'atOperable', 'settled'];

/**
 * Turns the browser's raw network records into the entries summarizeVisit adds up. The status is the raw one
 * from the response headers on the wire (`rawStatus`; Playwright's `response.status()` can show a revalidated
 * 304 as 200); only a record without it (a cache hit, no network) falls back to the status the page saw.
 * @param {{rawStatus: ?number, seenStatus: ?number, fromCache: boolean, wireBytes: number, decodedBytes: number}[]} records
 */
export function tallyRequests(records) {
  return records.map(record => ({
    status: record.rawStatus ?? record.seenStatus ?? 0,
    fromCache: Boolean(record.fromCache),
    transferBytes: record.fromCache ? 0 : record.wireBytes,
    decodedBytes: record.decodedBytes,
  }));
}

/**
 * One page visit. `requests` lists the responses finished by the moment being tallied.
 * `fromCache` answers never touched the network; they add no transfer bytes.
 * @param {{status: number, transferBytes: number, decodedBytes: number, fromCache?: boolean}[]} requests
 * @param {number} readyMs time from navigation start to window.__ready
 * @param {?number} [operableMs] time to a playable game: first frame drawn and weapon models loaded (null without ?play=1)
 * @param {?number} [loadedMs] time the last response of the visit finished
 */
export function summarizeVisit(requests, readyMs, operableMs = null, loadedMs = null) {
  let transferBytes = 0;
  let decodedBytes = 0;
  let notModified = 0;
  let fromCache = 0;
  for (const request of requests) {
    transferBytes += request.transferBytes;
    decodedBytes += request.decodedBytes;
    if (request.fromCache) fromCache++;
    else if (request.status === 304) notModified++;
  }
  return { requests: requests.length, notModified, fromCache, transferBytes, decodedBytes, readyMs, operableMs, loadedMs };
}

/** Median of a non-empty list of numbers (the mean of the two middle values for an even count). */
export function median(values) {
  if (values.length === 0) throw new RangeError('median needs at least one value');
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Median of every field over repeated visits of the same page (a field that is null in every visit stays null). */
export function medianSummary(visits) {
  return Object.fromEntries(FIELDS.map(field => {
    const present = visits.map(visit => visit[field]).filter(value => value !== null && value !== undefined);
    return [field, present.length === 0 ? null : median(present)];
  }));
}

/** medianSummary for each stage (atReady, atOperable, settled) of repeated visits; a stage that never happened stays null. */
export function medianVisits(visits) {
  return Object.fromEntries(STAGES.map(stage => {
    const present = visits.map(visit => visit[stage]).filter(Boolean);
    return [stage, present.length === 0 ? null : medianSummary(present)];
  }));
}

/** Before/after per field: the difference and its percentage of `before` (null when `before` is 0). */
export function compareSummaries(before, after) {
  return Object.fromEntries(FIELDS.map(field => {
    const diff = after[field] - before[field];
    const pct = before[field] === 0 ? null : (diff / before[field]) * 100;
    return [field, { before: before[field], after: after[field], diff, pct }];
  }));
}

/** Share of requests answered 304 Not Modified (0 when nothing was requested). */
export function notModifiedShare(summary) {
  return summary.requests === 0 ? 0 : summary.notModified / summary.requests;
}

/**
 * Markdown table: one row per chapter and visit kind (首訪 = empty cache, 回訪 = same browser cache).
 * @param {{level: string, first: object, return: object}[]} results from medianVisits
 * @param {'atReady'|'atOperable'|'settled'} [stage] which tally of the visit to print
 */
export function loadTable(results, stage = 'atReady') {
  const header = '| 章節 | 造訪 | 請求數 | 304 比例 | 快取直出 | 傳輸（KB） | 解壓後（KB） | 到 ready（ms） | 到可操作（ms） | 到載完（ms） |';
  const rule = '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|';
  const rows = results.flatMap(({ level, first, return: again }) => [
    loadRow(level, '首訪', first[stage]),
    loadRow(level, '回訪', again[stage]),
  ]);
  return [header, rule, ...rows].join('\n');
}

function loadRow(level, visit, summary) {
  if (!summary) return `| ${level} | ${visit} | — | — | — | — | — | — | — | — |`;
  const share = (notModifiedShare(summary) * 100).toFixed(0) + '%';
  const ms = value => (value === null || value === undefined ? '—' : String(Math.round(value)));
  return `| ${level} | ${visit} | ${summary.requests} | ${share} | ${summary.fromCache} | ${(summary.transferBytes / 1024).toFixed(1)} | ` +
    `${(summary.decodedBytes / 1024).toFixed(1)} | ${ms(summary.readyMs)} | ${ms(summary.operableMs)} | ${ms(summary.loadedMs)} |`;
}
