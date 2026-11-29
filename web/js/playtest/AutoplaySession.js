import { EVENTS } from '../game/events.js';
import { PathFinder } from '../PathFinder.js';
import { Weapon } from '../weapons/Weapon.js';

export class AutoplaySession {
  constructor(app) {
    this.app = app;
    this.player = app.player;
    this.collision = app.built.collision;
    this.pathFinder = new PathFinder(this.collision, { clearance: 0.1 });
    this.route = this.pathFinder.createRoute();
    const objectives = app.level.markersOfType('objective');
    this.destinations = [...objectives, ...app.level.spawns.zombies, ...app.level.spawns.players];
    this.visit = 0;
    this.events = [];
    this.frameTimes = [];
    this.hazard = null;
    this.interacting = false;
  }

  async start() {
    if (this.startedAt !== undefined) return;
    const { app, player } = this;
    await window.__gameDebug.ready();
    this.startedAt = performance.now();
    const local = app.game.context.players[0];
    const subscriptions = [
      app.events.on(EVENTS.ENTITY_DAMAGED, ({ entity, amount, health }) => {
        if (entity === local) this.record('damage', { amount, health });
      }),
      app.events.on(EVENTS.WAVE_STARTED, ({ wave }) => this.record('wave', { wave })),
    ];
    let last = this.startedAt;
    let frame;
    let downed = false;
    const sample = now => {
      this.frameTimes.push(now - last);
      last = now;
      if (local.downed && !downed) this.record('downed');
      downed = local.downed;
      frame = requestAnimationFrame(sample);
    };
    player.onMove = (x, z) => this.checkPosition(x, z);
    frame = requestAnimationFrame(sample);
    window.addEventListener('pagehide', () => {
      cancelAnimationFrame(frame);
      subscriptions.forEach(unsubscribe => unsubscribe());
    }, { once: true });
    player.activate();
    app.game.update(0);
    this.checkPosition(player.x, player.z);
  }

  record(type, data = {}) {
    this.events.push({ type, seconds: (performance.now() - this.startedAt) / 1000, ...data });
  }

  checkPosition(x, z) {
    const { player, collision } = this;
    const { minX, maxX, minZ, maxZ } = collision.bounds;
    const { radius, height } = player.options;
    const pos = player.camera.position;
    const outside = ![pos.x, pos.y, pos.z].every(Number.isFinite) || pos.y < 0 ||
      pos.x < minX || pos.x > maxX || pos.z < minZ || pos.z > maxZ;
    const dx = player.x - x;
    const dz = player.z - z;
    const distance = Math.hypot(dx, dz);
    const crossed = distance > 0.02 && collision.raycast(
      { x, y: height / 2, z }, { x: dx / distance, y: 0, z: dz / distance }, distance
    ) < distance - 0.01;
    const wall = collision.hit(player.x, player.z, radius * 0.95, 0, height);
    const hazard = outside ? 'out-of-map' : wall || crossed ? 'possible-wall-clip' : null;
    if (hazard && hazard !== this.hazard) {
      this.record(hazard, { position: pos.toArray(), from: { x, z }, collider: wall?.id });
    }
    this.hazard = hazard;
  }

  waypoint(target, arrival = 0.8) {
    const { x, z } = this.player;
    const { pathFinder, route } = this;
    if (!target || !pathFinder.findPathInto(x, z, target.x, target.z, route)) return null;
    for (let i = 1; i < Math.min(route.length, 4); i++) {
      const next = { x: route.points[2 * i], z: route.points[2 * i + 1] };
      if (Math.hypot(next.x - x, next.z - z) >= arrival || i === route.length - 1) return next;
    }
    return target;
  }

  patrol() {
    if (this.boxCount !== this.collision.boxes.length) {
      this.pathFinder.invalidate();
      this.boxCount = this.collision.boxes.length;
    }
    const { x, z } = this.player;
    for (let i = 0; i < this.destinations.length; i++) {
      const goal = this.destinations[this.visit % this.destinations.length];
      if (Math.hypot(goal.x - x, goal.z - z) > 1.2) {
        const point = this.waypoint(goal);
        if (point && Math.hypot(point.x - x, point.z - z) > 0.2) return point;
      }
      this.visit++;
    }
    return null;
  }

  snapshot() {
    const { app, player } = this;
    const ctx = app.game.context;
    const local = ctx.players[0];
    const { current, index, weapons } = local.weapons;
    const describe = weapon => weapon ? { id: weapon.id, ...weapon.ammoSnapshot(),
      unlimitedReserve: weapon.reserve === Infinity,
      range: weapon.createShot !== Weapon.prototype.createShot ? weapon.createShot(ctx)?.range ?? 0 : 0 } : null;
    const { x, y, z } = player.camera.position;
    const enemies = ctx.enemies.filter(enemy => enemy.damageable.alive).map(enemy => {
      const aimY = enemy.position.y + enemy.headHeight;
      const dx = enemy.position.x - x;
      const dy = aimY - y;
      const dz = enemy.position.z - z;
      const range = Math.hypot(dx, dy, dz);
      const visible = range === 0 || this.collision.raycast({ x, y, z },
        { x: dx / range, y: dy / range, z: dz / range }, range) >= range;
      return { id: enemy.id, x: enemy.position.x, z: enemy.position.z, y: aimY, visible };
    });
    return {
      level: app.level.name, time: ctx.time, state: app.game.state, wave: app.game.wave, kills: app.game.kills,
      position: { x, y, z }, yaw: player.yaw, health: local.damageable.health, downed: local.downed,
      rooted: player.rooted, objective: app.game.objective.status ?? null, enemies,
      weapon: { ...describe(current), index, reloading: current?.reloading ?? false },
      inventory: Array.from(weapons, describe),
      waypoint: this.patrol(),
    };
  }

  apply(action) {
    const { app, player } = this;
    if (!app.game.canMove) return;
    player.drive(action);
    const ownerId = app.game.context.players[0].id;
    if (Number.isInteger(action.slot)) app.events.emit(EVENTS.SWITCH_REQUESTED, { ownerId, index: action.slot });
    if (action.reload) app.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId });
    app.combat.updateAim();
    if (action.fire) {
      if (!app.game.context.players[0].weapons.current?.automatic) app.combat.trigger.release();
      app.combat.trigger.press();
    } else app.combat.trigger.release();
    const interacting = action.interact === true;
    if (interacting !== this.interacting) {
      window.dispatchEvent(new KeyboardEvent(interacting ? 'keydown' : 'keyup', { code: 'KeyE' }));
      this.interacting = interacting;
    }
  }

  drain() {
    return { events: this.events.splice(0), frameTimes: this.frameTimes.splice(0) };
  }
}
