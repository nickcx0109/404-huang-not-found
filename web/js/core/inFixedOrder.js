/**
 * Starts `start(id)` for every id at once (so downloads overlap), then calls `finish(id, started)`
 * one id at a time in sorted order, whatever order the downloads came back in.
 *
 * Why: whatever `finish` creates (three.js materials, for one) gets numbered in the order it runs,
 * and the renderer sorts and breaks depth ties by those numbers. Finishing in network order made
 * the same level draw slightly differently on every load (TODO B31).
 *
 * @template T
 * @param {string[]} ids
 * @param {(id: string) => Promise<T>} start   begins the work; must not reject
 * @param {(id: string, started: T) => Promise<void>|void} finish   runs once per id, one after another
 */
export async function inFixedOrder(ids, start, finish) {
  const sorted = Array.from(new Set(ids)).sort();
  const pending = new Map(sorted.map((id) => [id, start(id)]));
  for (const id of sorted) {
    await finish(id, await pending.get(id));
  }
}
