#!/usr/bin/env node
// Walkability report for a level's colliders (B32):
//   node tools/level/walkability.mjs --level ch2 [--gap 1.6] [--png out.png]
// Lists (1) colliders that the props grew past their authored size, (2) free pockets a player
// circle can enter but that are cut off from the main area, and (3) pairs of boxes whose facing
// sides are closer than --gap metres (default 1.6) - overlapping, blocked or tight. --png writes a
// map (green = walkable, orange = walkable but narrower than --gap, blue = pocket). Uses the same
// CollisionWorld the game uses (player radius 0.35 m, boxes that block walking: taller than the 0.45 m step).
import { readFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { LevelData } from '../../web/js/LevelData.js';
import { CollisionWorld } from '../../web/js/CollisionWorld.js';
import { PLAYER_BODY } from '../../web/js/player/PlayerBody.js';
import { FOOTING } from '../../web/js/player/Footing.js';

const { values } = parseArgs({ options: { level: { type: 'string', default: 'ch2' }, gap: { type: 'string', default: '1.6' }, cell: { type: 'string', default: '0.1' }, png: { type: 'string' } } });
const raw = JSON.parse(await readFile(new URL(`../../web/levels/${values.level}.json`, import.meta.url), 'utf8'));
const level = new LevelData(raw, values.level);
const world = CollisionWorld.fromLevel(level);
const r = PLAYER_BODY.radius;
const cell = Number(values.cell);
const gap = Number(values.gap);
const b = world.bounds;
const cols = Math.floor((b.maxX - b.minX) / cell);
const rows = Math.floor((b.maxZ - b.minZ) / cell);
const cx = (i) => b.minX + (i + 0.5) * cell;
const cz = (j) => b.minZ + (j + 0.5) * cell;

// 1. colliders grown by their props
const authored = new Map(level.colliders.map((c) => [c.id, c]));
console.log('== colliders grown beyond their authored box');
for (const c of level.collisionBoxes) {
  const o = authored.get(c.id);
  if (Math.abs(o.w - c.w) > 0.01 || Math.abs(o.d - c.d) > 0.01) {
    console.log(`  ${c.id}: ${o.w}x${o.d} -> ${c.w.toFixed(2)}x${c.d.toFixed(2)}`);
  }
}

// free[i,j]: can the player centre stand here (walking, feet at 0)
const blocked = (x, z, rad) => world.boxes.some((bx) => bx.overlapsColumn(x, z, rad, 0, PLAYER_BODY.height) && (bx.maxY > FOOTING.stepHeight || !bx.climbable));
const inside = (x, z, rad) => x - rad >= b.minX && x + rad <= b.maxX && z - rad >= b.minZ && z + rad <= b.maxZ;
const freeAt = (rad) => {
  const g = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) g[j * cols + i] = inside(cx(i), cz(j), rad) && !blocked(cx(i), cz(j), rad) ? 1 : 0;
  return g;
};
const label = (g) => {
  const comp = new Int32Array(cols * rows).fill(-1);
  const sizes = [];
  for (let s = 0; s < g.length; s++) {
    if (!g[s] || comp[s] >= 0) continue;
    const id = sizes.length; let n = 0; const st = [s]; comp[s] = id;
    while (st.length) {
      const k = st.pop(); n++;
      const i = k % cols, j = (k - i) / cols;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, c = j + dj;
        if (a < 0 || c < 0 || a >= cols || c >= rows) continue;
        const q = c * cols + a;
        if (g[q] && comp[q] < 0) { comp[q] = id; st.push(q); }
      }
    }
    sizes.push(n);
  }
  return { comp, sizes };
};
const body = freeAt(r);
const lb = label(body);
const main = lb.sizes.indexOf(Math.max(...lb.sizes));
console.log(`\n== pockets at player radius ${r} m (cells ${cell} m)`);
const spot = (comp, id) => { let sx = 0, sz = 0, n = 0; for (let k = 0; k < comp.length; k++) if (comp[k] === id) { sx += cx(k % cols); sz += cz(Math.floor(k / cols)); n++; } return `(${(sx / n).toFixed(1)}, ${(sz / n).toFixed(1)})`; };
lb.sizes.forEach((n, id) => { if (id !== main && n * cell * cell > 0.2) console.log(`  isolated pocket ${(n * cell * cell).toFixed(1)} m2 near ${spot(lb.comp, id)}`); });

// 3. narrow gaps between two boxes: list pairs of boxes whose facing sides are 2r..gap apart
console.log(`\n== gaps between two boxes narrower than ${gap} m (but passable, > ${2 * r} m)`);
const bs = world.boxes.filter((bx) => bx.maxY > FOOTING.stepHeight || !bx.climbable);
const seen = new Set();
for (let a = 0; a < bs.length; a++) for (let c = a + 1; c < bs.length; c++) {
  const p = bs[a], q = bs[c];
  if (p.id === q.id) continue; // slices of one prop
  const gx = Math.max(q.minX - p.maxX, p.minX - q.maxX);
  const gz = Math.max(q.minZ - p.maxZ, p.minZ - q.maxZ);
  const d = Math.max(gx, gz);
  const overlapX = gx < 0, overlapZ = gz < 0;
  if (overlapX && overlapZ) { console.log(`  OVERLAP ${p.id} / ${q.id}`); continue; }
  // facing gap measured along an axis only when the boxes overlap on the other axis
  let g = null;
  if (overlapZ && gx > 0) g = gx; else if (overlapX && gz > 0) g = gz;
  if (g === null || g >= gap) continue;
  const tag = g < 2 * r ? 'BLOCKED (cannot pass)' : 'tight';
  const key = p.id + q.id;
  if (!seen.has(key)) { seen.add(key); console.log(`  ${g.toFixed(2)} m ${tag}: ${p.id} / ${q.id}`); }
}

// optional map: dark = blocked, green = wide enough, orange = passable but narrower than --gap,
// blue = inside an isolated pocket.
if (values.png) {
  const wide = freeAt(gap / 2);
  const W = cols, H = rows;
  const px = Buffer.alloc((W * 3 + 1) * H);
  for (let j = 0; j < H; j++) {
    px[j * (W * 3 + 1)] = 0;
    for (let i = 0; i < W; i++) {
      const k = (H - 1 - j) * W + i; // north (low z) at the top
      let c = [30, 30, 34];
      if (body[k]) c = lb.comp[k] !== main ? [70, 120, 255] : (wide[k] ? [80, 170, 90] : [235, 150, 40]);
      const o = j * (W * 3 + 1) + 1 + i * 3;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body2 = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(body2)); return Buffer.concat([len, body2, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  await writeFile(values.png, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
  console.log('wrote', values.png);
}
