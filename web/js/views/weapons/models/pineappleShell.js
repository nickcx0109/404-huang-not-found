// The raised blocks of a fragmentation grenade ("pineapple"), as plain numbers: no Three.js here, so
// it can be tested in Node. The body is a surface of revolution about the Y axis; `radiusAt(y)` is its
// outline. Rows and columns cut it into patches, and every patch becomes a low block whose top is a
// little smaller than its foot, which leaves a V-shaped groove between neighbours.

/**
 * @param {object} shape
 * @param {(y: number) => number} shape.radiusAt  the body's radius at height y
 * @param {number[]} shape.rows  the heights of the grooves that go round, bottom to top (n rows need n + 1)
 * @param {number} shape.columns  blocks round the body
 * @param {number} [shape.rise]  how far a block stands out of the body
 * @param {number} [shape.sink]  how far its foot is pushed into the body, so no gap shows
 * @param {number} [shape.inset]  share of a block's width and height its top gives up on each side
 * @returns {number[]}  triangle corners, x y z each, wound so that every face looks outward
 */
export function pineappleBlocks({ radiusAt, rows, columns, rise = 0.003, sink = 0.001, inset = 0.16 }) {
  const positions = [];
  const step = Math.PI * 2 / columns;
  const at = (radius, angle, y) => [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
  for (let row = 0; row + 1 < rows.length; row++) {
    const low = rows[row];
    const high = rows[row + 1];
    const lowTop = low + (high - low) * inset;
    const highTop = high - (high - low) * inset;
    for (let column = 0; column < columns; column++) {
      const from = column * step;
      const to = from + step;
      const fromTop = from + step * inset;
      const toTop = to - step * inset;
      // foot: a b c d, top: e f g h, both counter-clockwise seen from outside
      const a = at(radiusAt(low) - sink, from, low);
      const b = at(radiusAt(low) - sink, to, low);
      const c = at(radiusAt(high) - sink, to, high);
      const d = at(radiusAt(high) - sink, from, high);
      const e = at(radiusAt(lowTop) + rise, fromTop, lowTop);
      const f = at(radiusAt(lowTop) + rise, toTop, lowTop);
      const g = at(radiusAt(highTop) + rise, toTop, highTop);
      const h = at(radiusAt(highTop) + rise, fromTop, highTop);
      for (const [p, q, r, s] of [[e, f, g, h], [a, b, f, e], [b, c, g, f], [c, d, h, g], [d, a, e, h]]) {
        positions.push(...p, ...q, ...r, ...p, ...r, ...s);
      }
    }
  }
  return positions;
}
