#!/usr/bin/env node
// Walk round every model prop with the real player physics (B32):
//   node tools/level/hugwalk.mjs --level ch2 [--gap 0.5] [--file other-level.json]
// The player walks a loop around each prop's model, --gap metres out from its sides (the body is
// 0.35 m, so 0.5 leaves 0.15 m to spare), with only that prop's own collision boxes in the world, so
// nothing else can be blamed. A loop that stalls means invisible wall: the boxes reach further out
// than the model. Prints the props whose loop stalls (where, and how far round it got) and a total.
// The body uses the same Footing and velocity blend as PlayerController (walk speed, 1/60 s steps).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LevelData } from '../../web/js/LevelData.js';
import { CollisionWorld, Aabb } from '../../web/js/CollisionWorld.js';
import { Footing } from '../../web/js/player/Footing.js';
import { PLAYER_BODY } from '../../web/js/player/PlayerBody.js';
import { PLAYER_SPEED } from '../../web/js/player/PlayerSpeed.js';
import { glbBox, placement, corners } from './ModelBoxes.mjs';

const { values } = parseArgs({ options: { level: { type: 'string', default: 'ch2' }, file: { type: 'string' }, gap: { type: 'string', default: '0.5' } } });
const root = new URL('../../', import.meta.url);
const file = values.file ? pathToFileURL(resolve(values.file)) : new URL(`web/levels/${values.level}.json`, root);
const level = new LevelData(JSON.parse(await readFile(file, 'utf8')), values.level);
const DT = 1 / 60;
const ACCELERATION = 14; // PlayerController DEFAULTS.acceleration

/** Walks the body through the waypoints; returns how many it reached and where it stalled. */
function walk(boxes, path) {
  const world = new CollisionWorld();
  boxes.forEach((b) => world.add(new Aabb(b.x - b.w / 2, b.y, b.z - b.d / 2, b.x + b.w / 2, b.y + b.h, b.z + b.d / 2, b.id, b.visible !== false)));
  const footing = new Footing(world, { body: PLAYER_BODY });
  let { x, z } = path[0];
  let vx = 0;
  let vz = 0;
  for (let i = 1; i < path.length; i++) {
    const target = path[i];
    const length = Math.hypot(target.x - x, target.z - z);
    const limit = Math.ceil((length / PLAYER_SPEED.walk) * 3 / DT) + 60;
    let reached = false;
    for (let frame = 0; frame < limit && !reached; frame++) {
      const dx = target.x - x;
      const dz = target.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.12) { reached = true; break; }
      const blend = 1 - Math.exp(-ACCELERATION * DT);
      vx += ((dx / distance) * PLAYER_SPEED.walk - vx) * blend;
      vz += ((dz / distance) * PLAYER_SPEED.walk - vz) * blend;
      const moved = footing.move(x, z, vx * DT, vz * DT);
      x = moved.x; z = moved.z;
      if (moved.hitX) vx = 0;
      if (moved.hitZ) vz = 0;
      footing.update(DT, x, z);
    }
    if (!reached) return { reached: i - 1, stalledAt: { x, z }, segment: i };
  }
  return { reached: path.length - 1, stalledAt: null };
}

const gap = Number(values.gap);
let props = 0;
const stalled = [];
for (const prop of level.props) {
  if (!prop.collider) continue;
  const local = await glbBox(prop.name);
  if (!local) continue;
  const placed = placement(prop, level.collider(prop.collider));
  const loop = corners(local, prop, placed, gap);
  const b = level.bounds;
  if (loop.some((c) => Math.abs(c.x - b.x) > b.w / 2 - 0.4 || Math.abs(c.z - b.z) > b.d / 2 - 0.4)) continue; // loop would leave the map
  const own = level.solidBoxes.filter((b) => b.id === prop.collider);
  // start at the middle of the first side so the loop begins in free space, then go round once and back to the start
  const start = { x: (loop[0].x + loop[1].x) / 2, z: (loop[0].z + loop[1].z) / 2 };
  const path = [start, loop[1], loop[2], loop[3], loop[0], start];
  props++;
  const result = walk(own, path);
  if (result.stalledAt) stalled.push({ id: prop.collider, name: prop.name, ...result });
}
console.log(`level ${values.level}: walked round ${props} model props at ${gap} m from the model (walk speed ${PLAYER_SPEED.walk} m/s)`);
stalled.forEach((s) => console.log(`  STALLED ${s.id.padEnd(16)} ${s.name.padEnd(12)} after ${s.reached}/5 corners, stuck near (${s.stalledAt.x.toFixed(2)}, ${s.stalledAt.z.toFixed(2)})`));
console.log(`${stalled.length} of ${props} loops stalled`);
process.exitCode = stalled.length ? 1 : 0;
