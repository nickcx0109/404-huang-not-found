/** How a cutscene file is fetched: tries, how long one try may take, and the pause between tries. */
export const DEFAULT_RETRY = Object.freeze({ attempts: 3, timeoutMs: 4000, delayMs: 300 });

/** Fills in what `retry` leaves out; bad numbers fall back to the defaults. */
export function retryOptions(retry = {}) {
  const pick = (value, fallback, min) => (Number.isFinite(value) && value >= min ? value : fallback);
  return {
    attempts: Math.floor(pick(retry?.attempts, DEFAULT_RETRY.attempts, 1)),
    timeoutMs: pick(retry?.timeoutMs, DEFAULT_RETRY.timeoutMs, 1),
    delayMs: pick(retry?.delayMs, DEFAULT_RETRY.delayMs, 0),
  };
}

/**
 * Runs `attempt(signal, n)` until it resolves, giving each try a time limit.
 * A try fails when it rejects or runs out of time; its `signal` is aborted then, so it can let go
 * of what it started. When every try has failed the result says so, and `signal` (the viewer
 * leaving) stops everything at once. It never rejects, so a missing file cannot stop a cutscene.
 *
 * @param {(signal: AbortSignal, attempt: number) => Promise<unknown>} attempt
 * @param {{ attempts?: number, timeoutMs?: number, delayMs?: number }} [retry]
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ ok: boolean, aborted: boolean, attempts: number }>}
 */
export async function retryLoad(attempt, retry = {}, signal) {
  const { attempts, timeoutMs, delayMs } = retryOptions(retry);
  for (let n = 1; n <= attempts; n++) {
    if (signal?.aborted) return { ok: false, aborted: true, attempts: n - 1 };
    const result = await tryOnce(attempt, n, timeoutMs, signal);
    if (result === 'ok') return { ok: true, aborted: false, attempts: n };
    if (result === 'aborted') return { ok: false, aborted: true, attempts: n };
    if (n < attempts && !(await pause(delayMs, signal))) return { ok: false, aborted: true, attempts: n };
  }
  return { ok: false, aborted: false, attempts };
}

function tryOnce(attempt, n, timeoutMs, signal) {
  return new Promise(resolve => {
    const own = new AbortController();
    let timer = 0;
    const finish = result => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', leave);
      if (result !== 'ok') own.abort();
      resolve(result);
    };
    const leave = () => finish('aborted');
    signal?.addEventListener('abort', leave, { once: true });
    timer = setTimeout(() => finish('failed'), timeoutMs);
    let started; // the try begins at once, so a listener it adds is there before any event
    try {
      started = Promise.resolve(attempt(own.signal, n));
    } catch (error) {
      started = Promise.reject(error);
    }
    started.then(() => finish('ok'), () => finish('failed'));
  });
}

/** Waits `ms`; false when `signal` aborted first. */
function pause(ms, signal) {
  if (ms <= 0) return Promise.resolve(!signal?.aborted);
  return new Promise(resolve => {
    const end = value => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      resolve(value);
    };
    const stop = () => end(false);
    const timer = setTimeout(() => end(true), ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}
