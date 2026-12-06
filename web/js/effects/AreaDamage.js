import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';

const RAY = { x: 0, y: 0, z: 0 };
const FROM = { x: 0, y: 0, z: 0 };

/**
 * Damages everyone in the area: every living enemy and every living player (the thrower included) whose
 * body is within `radius` of `centre`. `damageAt(fraction)` gives the amount, fraction 0 at the centre
 * and 1 at the edge. With `blockedByWalls`, a box between the centre and the body shields it.
 * A spherical blast also measures vertical reach to the centre of the target's body.
 * Only sends DAMAGE_REQUESTED, marked `friendlyFire` so the session lets it reach either team.
 * @returns {number} how many bodies were asked to take damage
 */
export function damageInRadius(ctx, options) {
  let count = 0;
  for (const enemy of ctx.enemies) count += hurt(ctx, enemy, enemy.radius, options);
  for (const player of ctx.players) count += hurt(ctx, player, player.body?.radius, options);
  return count;
}

function hurt(ctx, body, bodyRadius = 0, {
  centre, radius, damageAt, sourceId, kind, blockedByWalls = false, spherical = false, excludeId = null,
}) {
  if (!body.damageable.alive || body.id === excludeId) return 0;
  const dx = body.position.x - centre.x;
  const dz = body.position.z - centre.z;
  const flat = Math.hypot(dx, dz);
  const rayY = Math.max(centre.y, 0.3);
  const targetHeight = spherical ? (body.height ?? body.body?.height ?? 1.8) / 2 : 0.9;
  const dy = (body.position.y ?? 0) + targetHeight - rayY;
  const distance = spherical ? Math.hypot(flat, dy) : flat;
  const reach = Math.max(0, distance - bodyRadius);
  if (reach > radius) return 0;
  if (blockedByWalls && distance > 1e-6) {
    FROM.x = centre.x;
    FROM.y = rayY;
    FROM.z = centre.z;
    const length = Math.hypot(flat, dy);
    RAY.x = dx / length;
    RAY.y = dy / length;
    RAY.z = dz / length;
    if (ctx.collision.raycast(FROM, RAY, length) < Math.max(0, length - bodyRadius)) return 0;
  }
  const amount = damageAt(radius > 0 ? reach / radius : 0);
  if (amount <= 0) return 0;
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount, sourceId, targetId: body.id, kind, friendlyFire: true }));
  return 1;
}
