import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Runner } from '../web/js/enemies/Runner.js';
import { Tank } from '../web/js/enemies/Tank.js';
import { HitReactions } from '../web/js/enemies/HitReaction.js';
import { HitReactionSystem } from '../web/js/enemies/HitReactionSystem.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { DamagePipeline, HeadshotRule } from '../web/js/entities/DamagePipeline.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';

const SHOT_DAMAGE = new Pistol({ fire: () => null }).createShot().damage;
const pipeline = new DamagePipeline([new HeadshotRule()]);

/** A player at the origin and a zombie far down the -z axis; the zombie's own brain chases the player. */
function range(type, { z = -25 } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision, { clearance: 0.002 }), events: new EventBus() });
  const player = { id: 'p1', position: { x: 0, y: 0, z: 0 }, body: { radius: 0.35 }, damageable: { alive: true } };
  ctx.players.push(player);
  const factory = new EnemyFactory(ctx).register('walker', Walker).register('runner', Runner).register('tank', Tank);
  const system = new HitReactionSystem(ctx);
  const zombie = factory.create(type, { x: 0, z });
  ctx.enemies.push(zombie);
  return { ctx, zombie, system };
}

/** One pistol bullet, through the headshot rule, into the zombie's health. */
function shoot(zombie, head = false) {
  const info = pipeline.apply(new DamageInfo({ amount: SHOT_DAMAGE, sourceId: 'p1', targetId: zombie.id, weaponId: 'pistol',
    hitPart: head ? 'head' : 'body' }));
  return zombie.damageable.takeDamage(info);
}

/** Shots it takes to put the zombie down by shooting the same place again and again. */
function shotsToKill(type, head) {
  const { zombie } = range(type);
  let shots = 0;
  while (zombie.damageable.alive && shots < 50) {
    shoot(zombie, head);
    shots++;
  }
  return shots;
}

test('the pistol does 22 a shot: a walker takes four body shots or two head shots, a runner two or one', () => {
  assert.equal(SHOT_DAMAGE, 22);
  assert.equal(shotsToKill('walker', false), 4);
  assert.equal(shotsToKill('walker', true), 2);
  assert.equal(shotsToKill('runner', false), 2);
  assert.equal(shotsToKill('runner', true), 1);
  assert.ok(shotsToKill('tank', false) >= 10, 'a tank is still a wall of health');
});

test('the pistol fires 2.5 shots a second and the starter pistol is the same gun', () => {
  for (const pistol of [new Pistol({ fire: () => null }), new StarterPistol({ fire: () => null })]) {
    assert.equal(pistol.cooldownSeconds, 0.4);
    const ctx = { time: 0, events: new EventBus() };
    assert.equal(pistol.fire(ctx), true);
    ctx.time = 0.39;
    assert.equal(pistol.fire(ctx), false, 'too soon');
    ctx.time = 0.4;
    assert.equal(pistol.fire(ctx), true, 'a shot every 0.4 s');
    let shots = 0;
    for (let time = 1; time < 2.95; time += 0.005) {
      ctx.time = time;
      if (pistol.fire(ctx)) shots++;
    }
    assert.ok(shots >= 4 && shots <= 5, `two seconds of mashing gives ${shots} shots`);
  }
});

/** Fires `shots` pistol hits 0.4 s apart at a zombie walking at the player; returns how it moved. */
function volley(type, { dt = 1 / 30, shots = 10, head = false } = {}) {
  const { ctx, zombie } = range(type);
  const interval = 0.4;
  const start = zombie.position.z;
  let furthestBack = 0;
  let stopped = 0;
  for (let tick = 0, next = 0; tick * dt < shots * interval - 1e-9; tick++) {
    if (tick * dt >= next - 1e-9) {
      zombie.damageable.health = zombie.damageable.maxHealth; // keep it alive: this measures movement only
      shoot(zombie, head);
      zombie.damageable.health = zombie.damageable.maxHealth;
      next += interval;
    }
    ctx.time += dt;
    zombie.update(dt, ctx);
    if (zombie.stagger.active) stopped += dt;
    furthestBack = Math.min(furthestBack, zombie.position.z - start);
  }
  const seconds = shots * interval;
  return { perSecond: (zombie.position.z - start) / seconds, backBy: -furthestBack, stoppedShare: stopped / seconds };
}

test('a pistol hit stops a walker about a quarter of a second and shoves it a quarter of a metre', () => {
  const { ctx, zombie } = range('walker');
  shoot(zombie);
  assert.equal(zombie.stagger.active, true);
  const start = zombie.position.z;
  let stopped = 0;
  while (zombie.stagger.active) {
    ctx.time += 1 / 30;
    zombie.update(1 / 30, ctx);
    stopped += 1 / 30;
  }
  const pushed = start - zombie.position.z;
  assert.ok(stopped >= 0.2 && stopped <= 0.3, 'stopped ' + stopped);
  assert.ok(pushed >= 0.18 && pushed <= 0.35, 'knocked back ' + pushed);
});

test('under steady pistol fire a walker is held and shoved but still creeps closer, at any frame rate', () => {
  for (const dt of [1 / 20, 1 / 30, 1 / 60]) {
    const walker = volley('walker', { dt });
    assert.ok(walker.perSecond > 0, `at ${Math.round(1 / dt)} Hz the walker nets ${walker.perSecond} m/s`);
    assert.ok(walker.perSecond < 0.5, 'but it is mostly held: ' + walker.perSecond);
    assert.ok(walker.stoppedShare > 0.5, 'stopped more than half the time: ' + walker.stoppedShare);
    assert.ok(walker.backBy > 0.15, 'each shot visibly knocks it back: ' + walker.backBy);
    assert.ok(volley('runner', { dt }).perSecond > walker.perSecond, 'a runner shrugs it off more');
  }
});

test('a head shot holds a walker longer than a body shot and a tank hardly moves', () => {
  const body = volley('walker', { shots: 2 });
  const head = volley('walker', { shots: 2, head: true });
  assert.ok(head.stoppedShare > body.stoppedShare, 'head ' + head.stoppedShare + ' body ' + body.stoppedShare);
  const tank = volley('tank');
  assert.ok(tank.backBy < 0.05, 'a tank is not pushed: ' + tank.backBy);
  assert.ok(tank.stoppedShare < 0.4, 'and is barely stopped: ' + tank.stoppedShare);
});

test('the pistol rocks a zombie more per hit than the rifle and the smg, and the body leans plainly', () => {
  const table = HitReactions.standard();
  const reaction = (id, amount) => {
    const found = table.forDamage(new DamageInfo({ amount, sourceId: 'p1', targetId: 'z', weaponId: id }));
    return { pause: found.pauseFor(amount), push: found.pushFor(amount), lean: found.lean };
  };
  const pistol = reaction('pistol', 22);
  assert.ok(pistol.lean >= 0.2, 'about 15 degrees: ' + pistol.lean);
  for (const [id, amount] of [['rifle', 24], ['smg', 13]]) {
    const other = reaction(id, amount);
    assert.ok(other.pause < pistol.pause && other.push < pistol.push && other.lean < pistol.lean, id);
    assert.ok(other.lean >= 0.1, id + ' still leans');
  }
});
