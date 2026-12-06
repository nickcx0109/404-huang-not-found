#!/usr/bin/env node
// How well do the collision boxes fit the models drawn on them? (B32)
//   node tools/level/propfit.mjs --level ch2 [--min 0.3] [--file other-level.json]
// For every prop bound to a collider and drawn with a GLB model, samples a 0.05 m grid and reports,
// per prop: "air" = solid ground that the model does not cover (an invisible wall the player bumps
// into; "reach" is how far the worst air point is from the model, at most 1.5) and "walk-through" =
// model ground that is not solid (the player walks into the model). Areas are in m2.
// Models are taken at their real GLB size; sandbags are fitted to the collider the way Ch2Props
// does. Props that stretch their model some other way (hq_wall, mvidia_gate), tall props with a thin
// foot (street_lamp, its arm hangs high) and models that are not ready (fence) show up here although
// they are fine: read the list with that in mind.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LevelData } from '../../web/js/LevelData.js';
import { CollisionWorld } from '../../web/js/CollisionWorld.js';
import { glbBox, placement, insideModel } from './ModelBoxes.mjs';

const { values } = parseArgs({ options: { level: { type: 'string', default: 'ch2' }, file: { type: 'string' }, min: { type: 'string', default: '0.3' } } });
const root = new URL('../../', import.meta.url);
const file = values.file ? pathToFileURL(resolve(values.file)) : new URL(`web/levels/${values.level}.json`, root);
const level = new LevelData(JSON.parse(await readFile(file, 'utf8')), values.level);
const world = CollisionWorld.fromLevel(level);
const STEP = 0.05;

const rows = [];
for (const prop of level.props) {
  if (!prop.collider) continue;
  const local = await glbBox(prop.name);
  if (!local) continue;
  const box = level.collisionBox(prop.collider);
  const placed = placement(prop, level.collider(prop.collider));
  const near = (x, z) => insideModel(local, prop, placed, x, z);
  const own = world.boxes.filter((b) => b.id === prop.collider);
  let air = 0, walk = 0, reach = 0;
  for (let x = box.x - box.w / 2 - 1; x < box.x + box.w / 2 + 1; x += STEP) {
    for (let z = box.z - box.d / 2 - 1; z < box.z + box.d / 2 + 1; z += STEP) {
      const solid = own.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
      const seen = near(x, z);
      if (solid && !seen) {
        air += STEP * STEP;
        let best = 1.5;
        for (let r = STEP; r < best; r += STEP) {
          let hit = false;
          for (let k = 0; k < 16 && !hit; k++) hit = near(x + r * Math.cos(k * Math.PI / 8), z + r * Math.sin(k * Math.PI / 8));
          if (hit) { best = r; break; }
        }
        reach = Math.max(reach, best);
      }
      if (!solid && seen) walk += STEP * STEP;
    }
  }
  rows.push({ id: prop.collider, name: prop.name, air, walk, reach });
}
const min = Number(values.min);
console.log(`level ${values.level}: props whose box leaves air > ${min} m2 or lets the model be walked through > ${min} m2`);
rows.filter((r) => r.air > min || r.walk > min).sort((a, b) => b.air + b.walk - a.air - a.walk)
  .forEach((r) => console.log(`  ${r.id.padEnd(16)} ${r.name.padEnd(14)} air ${r.air.toFixed(2).padStart(5)} m2 (reach ${r.reach.toFixed(2)} m)   walk-through ${r.walk.toFixed(2).padStart(5)} m2`));
const total = rows.reduce((s, r) => ({ air: s.air + r.air, walk: s.walk + r.walk }), { air: 0, walk: 0 });
console.log(`total over ${rows.length} model props: air ${total.air.toFixed(1)} m2, walk-through ${total.walk.toFixed(1)} m2`);
