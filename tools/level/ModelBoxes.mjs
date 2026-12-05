// Shared by propfit.mjs and hugwalk.mjs: where a level prop's model really stands (B32).
import { readFile } from 'node:fs/promises';

const ROOT = new URL('../../', import.meta.url);

/** x / z extent of a GLB (from its POSITION accessors), or null when the prop has no model file. */
export async function glbBox(name) {
  let data;
  try { data = await readFile(new URL(`web/assets/models/${name}.glb`, ROOT)); } catch { return null; }
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const mesh of gltf.meshes) {
    for (const primitive of mesh.primitives) {
      const a = gltf.accessors[primitive.attributes.POSITION];
      box.minX = Math.min(box.minX, a.min[0]); box.maxX = Math.max(box.maxX, a.max[0]);
      box.minZ = Math.min(box.minZ, a.min[2]); box.maxZ = Math.max(box.maxZ, a.max[2]);
    }
  }
  return box;
}

/**
 * The model of a prop as it is drawn: { local, rotY, sx, sz } (its own box, its turn in degrees and
 * its scale on x / z). Sandbags are turned and stretched to their collider the way Ch2Props does.
 */
export function placement(prop, collider) {
  const placed = { rotY: prop.rotY || 0, sx: prop.scale, sz: prop.scale };
  if (prop.name === 'sandbags') {
    const size = prop.size || collider;
    placed.rotY += size.d > size.w ? 90 : 0;
    placed.sx = prop.scale * Math.max(size.w, size.d) / 5;
    placed.sz = prop.scale * Math.min(size.w, size.d) / 0.9;
  }
  return placed;
}

/** Is level point (x, z) inside the model of `prop` drawn with `placed` (see placement) and box `local`? */
export function insideModel(local, prop, placed, x, z) {
  const a = placed.rotY * Math.PI / 180;
  const dx = x - prop.x;
  const dz = z - prop.z;
  const lx = (dx * Math.cos(a) - dz * Math.sin(a)) / placed.sx;
  const lz = (dx * Math.sin(a) + dz * Math.cos(a)) / placed.sz;
  return lx >= local.minX && lx <= local.maxX && lz >= local.minZ && lz <= local.maxZ;
}

/** The four corners (level x, z) of the model's box once placed, grown outwards by `margin` metres. */
export function corners(local, prop, placed, margin = 0) {
  const a = placed.rotY * Math.PI / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const out = [];
  for (const [fx, fz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = (fx > 0 ? local.maxX : local.minX) * placed.sx + fx * margin;
    const lz = (fz > 0 ? local.maxZ : local.minZ) * placed.sz + fz * margin;
    out.push({ x: prop.x + cos * lx + sin * lz, z: prop.z - sin * lx + cos * lz });
  }
  return out;
}
