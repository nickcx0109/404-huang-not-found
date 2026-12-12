import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { LocalSquad } from '../web/js/bots/LocalSquad.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';
import { StartGrace } from '../server/game/StartGrace.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { createWeaponCatalog } from '../web/js/game/createSession.js';
import { REVIVE_HEALTH } from '../web/js/pickups/ReviveInteraction.js';
import { CarryOverState } from '../web/js/game/CarryOverState.js';
import { FetchOrder } from '../web/js/bots/orders/MateOrder.js';

const ch2 = levelFileLoader()('ch2');
const spawns = ch2.spawns.players;
const plain = spawn => ({ x: spawn.x, y: 0, z: spawn.z, yaw: 0, pitch: 0, speedMultiplier: 1 });

function setup(t, { humanSpawn = 0, ...options } = {}) {
  const session = createSession(ch2, { players: [{ id: 'player-local', controller: plain(spawns[humanSpawn]) }], rng: () => 0.5 });
  new StartGrace(600).install(session);
  const squad = new LocalSquad({ session, humanSpawn, botOptions: { randomFor: () => () => 0.5 }, ...options });
  t.after(() => { squad.dispose(); session.dispose(); });
  return { session, squad, ctx: session.context, human: session.context.players[0] };
}

const listeners = events => JSON.stringify([...events._listeners].map(([name, entries]) => [name, entries.size]));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Runs `seconds` of page time in `dt` frames: squad first, then the session, as LocalMode.frame does. */
function run(squad, session, seconds, dt = 1 / 60, each = () => {}) {
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    squad.step(dt);
    session.update(dt);
    each();
  }
}

test('with no AI nothing is seated, built or listened to', t => {
  const { squad, ctx, session } = setup(t);
  const before = listeners(ctx.events);
  assert.equal(squad.resize(0), true);
  squad.step(0.05);
  assert.equal(ctx.players.length, 1);
  assert.equal(squad.size, 0);
  assert.equal(squad.botSquad, null);
  assert.deepEqual(squad.poses(), []);
  assert.equal(squad.poseOf('p2'), null);
  assert.equal(listeners(ctx.events), before);
  assert.equal(session.state, 'lobby');
});

test('two AI take the other spawns, with a name, a pistol and a bat', t => {
  const { squad, ctx } = setup(t);
  assert.equal(squad.resize(2), true);
  assert.deepEqual(ctx.players.map(p => p.id), ['player-local', 'p2', 'p3']);
  assert.deepEqual(ctx.players.map(p => p.name), [undefined, 'AI 1', 'AI 2']);
  assert.deepEqual(squad.ids, ['p2', 'p3']);
  assert.equal(squad.nameOf('p3'), 'AI 2');
  assert.equal(squad.nameOf('player-local'), null);
  for (const player of ctx.players.slice(1)) {
    assert.equal(player.weapons.inSlot('sidearm').id, 'pistol');
    assert.equal(player.weapons.inSlot('melee').id, 'bat');
  }
  assert.deepEqual([squad.controllers.get('p2').x, squad.controllers.get('p2').z], [spawns[1].x, spawns[1].z]);
  assert.deepEqual([squad.controllers.get('p3').x, squad.controllers.get('p3').z], [spawns[2].x, spawns[2].z]);
});

test('the AI avoid the spawn the person took', t => {
  const { squad } = setup(t, { humanSpawn: 1 });
  squad.resize(2);
  assert.deepEqual([squad.controllers.get('p2').x, squad.controllers.get('p3').x], [spawns[0].x, spawns[2].x]);
});

test('shrinking drops the last AI and its revive hold', t => {
  const { squad, ctx, session } = setup(t);
  squad.resize(2);
  session.revives.hold('p3', true);
  assert.equal(squad.resize(1), true);
  assert.deepEqual(ctx.players.map(p => p.id), ['player-local', 'p2']);
  assert.deepEqual(squad.ids, ['p2']);
  assert.equal(squad.controllers.has('p3'), false);
  assert.equal(squad.resize(0), true);
  assert.equal(squad.botSquad, null);
  assert.equal(ctx.players.length, 1);
});

test('only 0..2 whole seats, and only in the lobby', t => {
  const { squad, ctx, session } = setup(t);
  for (const bad of [3, -1, 1.5, '1', NaN, undefined]) assert.equal(squad.resize(bad), false, String(bad));
  assert.equal(ctx.players.length, 1);
  squad.resize(1);
  session.start();
  session.update(0.01);
  assert.equal(squad.resize(2), false);
  assert.equal(squad.resize(0), false);
  assert.equal(squad.size, 1);
});

test('the squad steps at 30 Hz, at most twice a frame', t => {
  let thinks = 0;
  const createBrain = () => ({ update: () => { thinks++; return fakeCommand(); } });
  const { squad } = setup(t, { botOptions: { createBrain } });
  squad.resize(1);
  squad.step(0.02);
  assert.equal(thinks, 0);
  squad.step(0.02);
  assert.equal(thinks, 1);
  squad.step(0.05);
  assert.equal(thinks, 2);
  squad.step(0.05);
  assert.equal(thinks, 4);
  squad.step(0.5);
  assert.equal(thinks, 6);
  assert.equal(squad.alpha, 0);
  assert.equal(squad.stats.steps, 6);
});

/** A BotCommand that stands still. */
function fakeCommand() {
  return {
    yaw: 0, pitch: 0, forward: false, sprint: false, fire: false, reload: false, secondary: false, revive: false,
    interact: false, switchTo: null, worldDirection: () => ({ x: 0, z: 0 }),
  };
}

test('an AI follows the person, through RemoteController', t => {
  const { squad, session, human } = setup(t);
  squad.resize(1);
  session.start();
  human.controller.x += 12;
  human.controller.z -= 8;
  const p2 = squad.controllers.get('p2');
  run(squad, session, 8);
  assert.ok(p2.ack > 0, 'its input went through accept');
  assert.ok(dist(p2, human.controller) <= 6, `AI is ${dist(p2, human.controller).toFixed(1)} m away`);
});

test('two AIs that catch up with the person do not end up standing on one spot (chapter 2)', t => {
  const { squad, session, human } = setup(t);
  squad.resize(2);
  session.start();
  const p2 = squad.controllers.get('p2');
  const p3 = squad.controllers.get('p3');
  const apart = () => p2.body.radius + p3.body.radius;
  // Out in the yard, then with his back to the gate (every spot behind him is in the gate), facing the yard.
  for (const [x, z, yaw] of [[0, -10, 0], [2, 16.2, 0], [-0.8, -11.8, 2], [3, 16.2, 0]]) {
    Object.assign(human.controller, { x, z, yaw });
    run(squad, session, 8);
    assert.ok(dist(p2, human.controller) <= 6 && dist(p3, human.controller) <= 6, 'both came along');
    assert.ok(dist(p2, p3) >= apart(), `at (${x}, ${z}) the AIs stand ${dist(p2, p3).toFixed(2)} m apart`);
  }
});

test('an AI that picks up a gun inside the jeep\'s circle does not get in and win chapter 1', t => {
  const ch1 = levelFileLoader()('ch1');
  const car = ch1.markers.find(m => m.id === 'car');
  // The person stands beside the jeep, outside its marker; a rifle lies right by it (left there by an AI sent away).
  const pose = { x: car.x + 4.5, y: 0, z: car.z, yaw: 0, pitch: 0, speedMultiplier: 1 };
  const session = createSession(ch1, { players: [{ id: 'player-local', controller: pose }], rng: () => 0.5 });
  new StartGrace(600).install(session);
  const squad = new LocalSquad({ session, botOptions: { randomFor: () => () => 0.5 } });
  t.after(() => { squad.dispose(); session.dispose(); });
  session.start();
  session.update(0.01);
  squad.join({ x: car.x + 4.5, z: car.z, yaw: 0 });
  const pickup = session.pickups.weaponPickups.place(new Rifle(), { x: car.x + 0.5, y: 0, z: car.z });
  squad.order.give(0, new FetchOrder({ id: pickup.id, x: pickup.position.x, z: pickup.position.z, radius: pickup.radius }));
  run(squad, session, 6);
  assert.equal(session.playerById('p2').weapons.inSlot('primary')?.id, 'rifle', 'it fetched the rifle');
  assert.equal(session.state, 'playing', 'only a person gets in');
});

test('an AI that joins mid-game looks around on other steps than the AI already there (G81 with the stagger)', t => {
  const { squad, session, human } = setup(t);
  session.start();
  session.update(0.01);
  squad.join(human.controller);
  run(squad, session, 0.6);
  squad.join(human.controller);
  const looks = new Map();
  let step = 0;
  for (const [id, brain] of squad.botSquad.brains) {
    const perceive = brain.perceive.bind(brain);
    brain.perceive = view => { looks.set(step, [...(looks.get(step) ?? []), id]); return perceive(view); };
  }
  const update = squad.botSquad.update.bind(squad.botSquad);
  squad.botSquad.update = dt => { step++; update(dt); };
  run(squad, session, 3);
  assert.ok(looks.size > 40, 'both keep looking around');
  assert.deepEqual([...looks.values()].filter(ids => ids.length > 1), [], 'never both in one step');
});

test('an AI never ends a step inside a wall', t => {
  const { squad, session, ctx, human } = setup(t);
  squad.resize(1);
  session.start();
  human.controller.x = -40;
  human.controller.z = -30;
  const p2 = squad.controllers.get('p2');
  run(squad, session, 8, 1 / 60, () => {
    assert.equal(ctx.collision.hit(p2.x, p2.z, p2.body.radius, p2.y, p2.y + p2.body.height), null);
  });
  assert.ok(p2.ack > 0);
});

test('a downed person is stood up by the AI while the game goes on', t => {
  const { squad, session, human } = setup(t);
  squad.resize(1);
  session.start();
  run(squad, session, 0.2);
  human.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'player-local' }));
  assert.equal(human.downed, true);
  run(squad, session, 12, 1 / 60, () => { if (human.downed) assert.equal(session.state, 'playing'); });
  assert.equal(human.downed, false);
  assert.equal(session.results.find(row => row.id === 'p2').revives, 1);
});

test('an AI on the far side of a hedgehog from a downed person walks round it instead of holding the key there', t => {
  const { squad, session, human, ctx } = setup(t);
  squad.resize(1);
  session.start();
  session.update(0.01);
  // 1.2 m apart with the west hedgehog between them: near enough by distance, but the revive needs a clear line.
  const near = { x: -21.22, z: 2.95 };
  const fallen = { x: -22.33, z: 2.49 };
  Object.assign(human.controller, fallen);
  const p2 = squad.controllers.get('p2');
  Object.assign(p2, near);
  Object.assign(session.playerById('p2').position, near);
  run(squad, session, 0.3);
  const origin = { x: near.x, y: 0.9, z: near.z };
  const along = Math.hypot(fallen.x - near.x, fallen.z - near.z);
  assert.ok(ctx.collision.raycast(origin, { x: (fallen.x - near.x) / along, y: 0, z: (fallen.z - near.z) / along }, along) < along,
    'something stands between the two spots');
  human.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'player-local' }));
  run(squad, session, 15);
  assert.equal(human.downed, false, `stood up (the AI is at ${p2.x.toFixed(2)}, ${p2.z.toFixed(2)})`);
  assert.equal(human.damageable.alive, true);
});

test('an AI shoots a zombie in front of it and writes the shared aim', t => {
  const { squad, session, ctx } = setup(t);
  squad.resize(1);
  session.start();
  const p2 = squad.controllers.get('p2');
  session.spawnEnemy('walker', { x: p2.x, z: p2.z - 6 });
  const shots = [];
  ctx.events.on(EVENTS.WEAPON_FIRED, e => shots.push(e.ownerId));
  run(squad, session, 3);
  assert.ok(shots.includes('p2'));
  assert.ok(Number.isFinite(ctx.aim.origin.x));
});

test('a paused page earns no walking: only the steps taken count', t => {
  const { squad, session } = setup(t);
  squad.resize(1);
  session.start();
  run(squad, session, 0.5);
  const before = squad._clockMs;
  // (the page was paused: step is not called for a long while)
  squad.step(0.05);
  assert.equal(squad.stats.steps - Math.round(before / (1000 / 30)), 1);
  assert.ok(Math.abs(squad._clockMs - before - 1000 / 30) < 1e-6);
});

test('poses are blended between the last two steps, the short way round, in one reused array', t => {
  const { squad } = setup(t);
  squad.resize(1);
  const track = squad._tracks[0];
  track.prev.x = 0; track.cur.x = 4; track.prev.yaw = 3.1; track.cur.yaw = -3.1;
  squad._acc = LocalSquad.STEP / 2;
  const [pose] = squad.poses();
  assert.ok(Math.abs(pose.x - 2) < 1e-9);
  assert.ok(Math.abs(pose.yaw - 3.1) < 0.1, `yaw ${pose.yaw}`);
  assert.equal(squad.poses(), squad.poses());
  assert.equal(pose.alive, true);
  assert.equal(pose.downed, false);
  assert.equal(pose.weapon, 'pistol');
  squad.session.playerById('p2').downed = true;
  assert.equal(squad.poses()[0].downed, true);
  assert.equal(squad.poseOf('p2'), squad.poses()[0]);
});

test('a pose says when its AI is pinned, for the red teammate alert outline', t => {
  const { squad } = setup(t);
  squad.resize(1);
  assert.equal(squad.poses()[0].pinned, false);
  squad.session.playerById('p2').pin = {};
  assert.equal(squad.poses()[0].pinned, true);
  squad.session.playerById('p2').pin = null;
  assert.equal(squad.poses()[0].pinned, false);
});

test('arriveAt puts every AI and its player on the spot and frees its next input', t => {
  const { squad, session } = setup(t);
  squad.resize(2);
  session.start();
  run(squad, session, 0.5);
  squad.arriveAt({ x: 5, z: -7, yaw: 1 });
  for (const id of squad.ids) {
    const controller = squad.controllers.get(id);
    assert.deepEqual([controller.x, controller.z, controller.yaw], [5, -7, 1]);
    const { position } = session.playerById(id);
    assert.deepEqual([position.x, position.z], [5, -7]);
    assert.equal(controller.lastInputAt, squad._clockMs);
    assert.equal(controller.ack, -1);
  }
});

test('invalidatePaths asks the path finder with or without an AI seated (the zombies search with it too, G75)', t => {
  const { squad, ctx } = setup(t);
  let calls = 0;
  ctx.pathFinder.invalidate = () => { calls++; };
  squad.invalidatePaths();
  assert.equal(calls, 1);
  squad.resize(1);
  squad.invalidatePaths();
  assert.equal(calls, 2);
});

test('after dispose a step does nothing', t => {
  const { squad } = setup(t);
  squad.resize(1);
  squad.step(0.05);
  const steps = squad.stats.steps;
  squad.dispose();
  squad.step(0.05);
  assert.equal(squad.stats.steps, steps);
  assert.ok(steps > 0);
});

test('carry and applyCarry take an AI\'s health and guns to a new session (G70b)', t => {
  const first = setup(t);
  first.squad.resize(2);
  const [ai1, ai2] = first.ctx.players.slice(1);
  ai1.damageable.health = 35;
  const rifle = new Rifle();
  rifle.ammo = 7;
  rifle.reserve = 20;
  ai1.weapons.equip(rifle);
  const states = first.squad.carry();
  assert.equal(states.length, 2);
  assert.ok(states.every(state => state instanceof CarryOverState));

  const next = setup(t);
  next.squad.resize(2);
  const catalog = createWeaponCatalog();
  next.squad.applyCarry(states, id => catalog.create(id));
  const [bi1, bi2] = next.ctx.players.slice(1);
  assert.deepEqual(CarryOverState.capture(bi1).toJSON(), CarryOverState.capture(ai1).toJSON());
  assert.deepEqual(CarryOverState.capture(bi2).toJSON(), CarryOverState.capture(ai2).toJSON());
  assert.equal(bi1.damageable.health, 35);
  assert.equal(bi1.weapons.current.id, 'rifle');
  assert.equal(bi1.weapons.current.ammo, 7);
});

test('the next chapter takes the fallen AI too, revived', t => {
  const { squad, ctx } = setup(t);
  squad.resize(2);
  ctx.players[1].damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'p2' }));
  const states = squad.carry({ newChapter: true });
  assert.ok(states[0] instanceof CarryOverState);
  assert.equal(states[0].health, REVIVE_HEALTH);
  assert.ok(states[1] instanceof CarryOverState);
});

test('applyCarry copes with more or fewer states than seats, and with none', t => {
  const { squad } = setup(t);
  squad.resize(1);
  const catalog = createWeaponCatalog();
  const make = health => new CarryOverState({ health, slot: 0, slots: [] });
  assert.doesNotThrow(() => squad.applyCarry([make(50), make(60), make(70)], id => catalog.create(id)));
  assert.equal(squad.session.playerById('p2').damageable.health, 50);
  assert.doesNotThrow(() => squad.applyCarry([], id => catalog.create(id)));
  assert.doesNotThrow(() => squad.applyCarry(null, id => catalog.create(id)));
  squad.resize(2);
  assert.doesNotThrow(() => squad.applyCarry([make(50)], id => catalog.create(id)));
  assert.equal(squad.session.playerById('p3').damageable.health, 100);
});

test('carry with no AI is an empty list', t => {
  const { squad } = setup(t);
  assert.deepEqual(squad.carry(), []);
});

test('onStep is told how long each squad step took (G78)', t => {
  let now = 0;
  const times = [];
  const { squad } = setup(t, { clock: () => (now += 3), onStep: ms => times.push(ms) });
  squad.resize(1);
  squad.step(0.05);
  assert.deepEqual(times, [3], 'one 30 Hz step in 0.05 s, from two clock reads 3 ms apart');
  squad.step(0.5);
  assert.equal(times.length, 3, 'a long frame is capped at MAX_STEPS');
});

test('without onStep a step is as before', t => {
  const { squad } = setup(t);
  squad.resize(1);
  assert.doesNotThrow(() => squad.step(0.05));
});

test('with no hero chosen nobody carries a hero tag (G73)', t => {
  const { squad, ctx } = setup(t, { hero: null });
  squad.resize(2);
  assert.deepEqual(ctx.players.map(p => p.hero), [null, null, null]);
  assert.deepEqual(squad.roster('player-local'),
    [{ id: 'player-local', hero: null }, { id: 'p2', hero: null }, { id: 'p3', hero: null }]);
});

test('setHero tags the person and the AIs with the other heroes', t => {
  const { squad, ctx } = setup(t);
  squad.resize(2);
  const heroes = () => ctx.players.map(p => p.hero);
  const before = squad.heroVersion;
  squad.setHero('B');
  assert.deepEqual(heroes(), ['B', 'A', 'C']);
  assert.equal(squad.hero, 'B');
  assert.equal(squad.heroVersion, before + 1);
  assert.equal(squad.heroOf('p3'), 'C');
  assert.deepEqual(squad.roster('player-local').map(r => r.hero), ['B', 'A', 'C']);
  squad.setHero('A');
  assert.deepEqual(heroes(), ['A', 'B', 'C']);
  squad.setHero(null);
  assert.deepEqual(heroes(), [null, null, null]);
  assert.equal(squad.heroVersion, before + 3);
});

test('a hero chosen at construction is given to the AIs as they are seated', t => {
  const { squad, ctx } = setup(t, { hero: 'C' });
  squad.resize(1);
  assert.deepEqual(ctx.players.map(p => p.hero), ['C', 'A']);
  squad.resize(2);
  assert.deepEqual(ctx.players.map(p => p.hero), ['C', 'A', 'B']);
});

/** A brain that does nothing and remembers the options it was made with. */
function recorder(seen) {
  return options => { seen.push(options.skill); return { update: () => ({}), goal: null }; };
}

test('setSkill in the lobby gives the rebuilt brains the new skill (G74)', t => {
  const seen = [];
  const { squad } = setup(t, { botOptions: { randomFor: () => () => 0.5, createBrain: recorder(seen) } });
  squad.resize(1);
  assert.deepEqual(seen, ['normal'], 'normal until told otherwise');
  seen.length = 0;
  squad.setSkill('expert');
  assert.deepEqual(seen, ['expert']);
  squad.resize(2);
  assert.deepEqual(seen, ['expert', 'expert', 'expert'], 'a later resize keeps it');
});

test('a skill given at construction is used by the first resize', t => {
  const seen = [];
  const { squad } = setup(t, { botOptions: { skill: 'novice', randomFor: () => () => 0.5, createBrain: recorder(seen) } });
  squad.resize(2);
  assert.deepEqual(seen, ['novice', 'novice']);
});

test('setSkill after the game has started waits for the next build', t => {
  const seen = [];
  const { squad, session } = setup(t, { botOptions: { randomFor: () => () => 0.5, createBrain: recorder(seen) } });
  squad.resize(1);
  session.start();
  session.update(0.01);
  seen.length = 0;
  const built = squad.botSquad;
  squad.setSkill('expert');
  assert.equal(squad.botSquad, built, 'the squad is not rebuilt mid-run');
  assert.deepEqual(seen, []);
  assert.equal(squad.botOptions.skill, 'expert');
});

test('setSkill with nobody seated builds nothing', t => {
  const { squad } = setup(t);
  squad.setSkill('expert');
  assert.equal(squad.botSquad, null);
});

/** The game running, with the person standing at the first spawn. */
function running(t, options) {
  const made = setup(t, options);
  made.session.start();
  made.session.update(0.01);
  return made;
}
const near = human => ({ x: human.controller.x, z: human.controller.z, yaw: human.controller.yaw });

test('join seats an AI beside the person while the game runs (G74)', t => {
  const { squad, ctx, session, human } = setup(t);
  assert.equal(squad.join(near(human)), false, 'not in the lobby');
  session.start();
  session.update(0.01);
  assert.equal(squad.join(near(human)), true);
  assert.deepEqual(ctx.players.map(p => p.id), ['player-local', 'p2']);
  assert.equal(ctx.players[1].name, 'AI 1');
  assert.equal(ctx.players[1].weapons.inSlot('sidearm').id, 'pistol');
  assert.equal(ctx.players[1].weapons.inSlot('melee').id, 'bat');
  assert.ok(dist(squad.controllers.get('p2'), human.controller) <= 2, 'beside the person');
  assert.equal(squad.size, 1);
  assert.equal(squad.join(near(human)), true);
  assert.equal(ctx.players[2].name, 'AI 2');
  assert.equal(squad.join(near(human)), false, 'two is the most');
  assert.equal(squad.size, 2);
});

test('an AI that joined steps, follows and keeps the page clock (G74)', t => {
  const { squad, session, human } = running(t);
  run(squad, session, 0.5);
  const clockBefore = squad.link.now();
  squad.join(near(human));
  assert.ok(squad.link.now() >= clockBefore, 'the clock is not set back');
  human.controller.x += 12;
  human.controller.z -= 8;
  const p2 = squad.controllers.get('p2');
  run(squad, session, 8);
  assert.ok(p2.ack > 0, 'its input went through accept');
  assert.ok(dist(p2, human.controller) <= 6);
  assert.ok(squad.link.now() > clockBefore);
});

test('a joined AI never stands in a wall, wherever the person turns', t => {
  const { squad, ctx, human } = running(t);
  const { bounds } = ctx.collision;
  let seated = 0;
  for (let i = 0; i < 120; i++) {
    const x = bounds.minX + 2 + ((i * 37) % 100) / 100 * (bounds.maxX - bounds.minX - 4);
    const z = bounds.minZ + 2 + ((i * 61) % 100) / 100 * (bounds.maxZ - bounds.minZ - 4);
    if (ctx.collision.hit(x, z, 0.4, 0, 1.8)) continue;
    human.controller.x = x;
    human.controller.z = z;
    human.controller.yaw = i * 0.7;
    assert.equal(squad.join(near(human)), true);
    const p = squad.controllers.get('p2');
    assert.equal(ctx.collision.hit(p.x, p.z, p.body.radius, p.y, p.y + p.body.height), null, `at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    squad.leave();
    seated++;
  }
  assert.ok(seated > 20, 'enough places were tried');
});

test('with every place beside the person blocked the AI stands on the person (G74)', t => {
  const { squad, ctx, human } = running(t);
  ctx.pathFinder.lineFree = () => false;
  squad.join({ x: human.controller.x, z: human.controller.z, yaw: 1 });
  const p2 = squad.controllers.get('p2');
  assert.deepEqual([p2.x, p2.z], [human.controller.x, human.controller.z]);
});

test('a joined AI wears the hero the person left (G73 with G74)', t => {
  const { squad, ctx, human } = running(t, { hero: 'B' });
  squad.join(near(human));
  assert.equal(ctx.players[1].hero, 'A');
  squad.join(near(human));
  assert.equal(ctx.players[2].hero, 'C');
});

test('leave sends the last AI away with its things and its revive hold (G74)', t => {
  const { squad, ctx, session, human } = running(t);
  squad.join(near(human));
  squad.join(near(human));
  session.revives.hold('p3', true);
  assert.equal(squad.leave(), true);
  assert.deepEqual(ctx.players.map(p => p.id), ['player-local', 'p2']);
  assert.deepEqual(squad.ids, ['p2']);
  assert.equal(squad.controllers.has('p3'), false);
  assert.equal(session.revives.targetFor(human), null);
  assert.equal(squad.leave(), true);
  assert.equal(squad.size, 0);
  assert.equal(squad.botSquad, null);
  assert.equal(squad.leave(), false, 'nobody left to send');
  assert.doesNotThrow(() => run(squad, session, 0.2));
});

test('an AI sent away leaves its gun and items on the ground where it stood, for the person to take (G81)', t => {
  const { squad, session, ctx, human } = running(t);
  squad.join(near(human));
  const ai = session.playerById('p2');
  const rifle = new Rifle();
  rifle.ammo = 9;
  ai.weapons.equip(rifle);
  ai.weapons.equip(createWeaponCatalog().create('bandage'));
  const at = { x: ai.position.x, z: ai.position.z };
  const field = session.pickups.weaponPickups;
  const before = field.pickups.length;
  const dropped = [];
  ctx.events.on(EVENTS.WEAPON_DROPPED, event => dropped.push(event.weaponId));
  assert.equal(squad.leave(), true);
  assert.deepEqual(dropped, ['rifle', 'bandage']);
  const laid = field.pickups.slice(before);
  assert.deepEqual(laid.map(pickup => pickup.weapon.id), ['rifle', 'bandage']);
  assert.equal(laid[0].weapon, rifle, 'the very gun, with its rounds');
  assert.equal(rifle.ammo, 9);
  for (const pickup of laid) assert.ok(dist(pickup.position, at) <= 1, 'where the AI stood');
  // The person walks over and takes the rifle.
  human.controller.x = laid[0].position.x;
  human.controller.z = laid[0].position.z;
  session.update(0.01);
  assert.equal(field.take(human, ctx), true);
  assert.equal(human.weapons.inSlot('primary'), rifle);
});

test('an AI that leaves with only its pistol and bat leaves nothing behind (G81)', t => {
  const { squad, session, human } = running(t);
  squad.join(near(human));
  const before = session.pickups.weaponPickups.pickups.length;
  squad.leave();
  assert.equal(session.pickups.weaponPickups.pickups.length, before);
});

test('leave does nothing in the lobby', t => {
  const { squad } = setup(t);
  squad.resize(1);
  assert.equal(squad.leave(), false);
  assert.equal(squad.size, 1);
});

test('after leave the AI that stays still plays (G74)', t => {
  const { squad, session, human } = running(t);
  squad.join(near(human));
  squad.join(near(human));
  squad.leave();
  human.controller.x += 10;
  const p2 = squad.controllers.get('p2');
  const before = p2.ack;
  run(squad, session, 4);
  assert.ok(p2.ack > before);
  assert.ok(dist(p2, human.controller) <= 6);
});

test('join and leave keep the brain of the AI who stays: it does not rediscover the zombies (G81)', t => {
  const { squad, session, human } = running(t);
  squad.join(near(human));
  const p2 = squad.controllers.get('p2');
  session.spawnEnemy('walker', { x: p2.x, z: p2.z - 8 });
  run(squad, session, 1.5);
  const built = squad.botSquad;
  const brain = built.brains.get('p2');
  assert.ok(brain.awareness.nearestDistance(brain.time) < Infinity, 'it has seen the zombie');
  squad.join(near(human));
  assert.equal(squad.botSquad, built, 'the squad is not rebuilt');
  assert.equal(squad.botSquad.brains.get('p2'), brain, 'AI 1 keeps its brain and what it saw');
  assert.ok(brain.awareness.nearestDistance(brain.time) < Infinity);
  assert.equal(squad.botSquad.brains.get('p3').slot, 1);
  assert.equal(squad.botSquad.brains.get('p3').order, squad.order, 'the new brain obeys the squad order too');
  squad.leave();
  assert.equal(squad.botSquad, built);
  assert.equal(squad.botSquad.brains.get('p2'), brain, 'and after the other leaves');
  assert.deepEqual(squad.botSquad.ids, ['p2']);
});

test('the first AI to join a run with none builds the squad; the last to leave drops it (G81)', t => {
  const { squad, human } = running(t);
  assert.equal(squad.botSquad, null);
  squad.join(near(human));
  assert.deepEqual(squad.botSquad.ids, ['p2']);
  squad.leave();
  assert.equal(squad.botSquad, null);
});

// ---- the order (G74b) ----------------------------------------------------------------------------

test('toggleOrder tells every AI to hold, then to follow; nobody to tell, or no game, gives null', t => {
  const { squad, ctx, session } = setup(t);
  assert.equal(squad.toggleOrder(), null, 'nobody seated');
  squad.resize(2);
  assert.equal(squad.toggleOrder(), null, 'not while in the lobby');
  session.start();
  session.update(0.01);
  assert.deepEqual(ctx.players.map(p => p.order), [undefined, 'follow', 'follow']);
  assert.equal(squad.toggleOrder(), 'hold');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['hold', 'hold']);
  assert.equal(squad.order.holding, true);
  assert.equal(squad.toggleOrder(), 'follow');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['follow', 'follow']);
});

test('each AI holds the place it stood when told', t => {
  const { squad, session } = setup(t);
  squad.resize(2);
  session.start();
  session.update(0.01);
  const p2 = squad.controllers.get('p2');
  const p3 = squad.controllers.get('p3');
  const at2 = { x: p2.x, z: p2.z };
  const at3 = { x: p3.x, z: p3.z };
  squad.toggleOrder();
  assert.equal(squad.order.spotFor(0).x, at2.x);
  assert.equal(squad.order.spotFor(1).z, at3.z);
});

test('a holding AI stays at its spot while the person walks away, and follows again when told (G74b)', t => {
  const { squad, session, human } = setup(t);
  squad.resize(1);
  session.start();
  session.update(0.01);
  const p2 = squad.controllers.get('p2');
  const spot = { x: p2.x, z: p2.z };
  squad.toggleOrder();
  human.controller.x += 12;
  human.controller.z -= 16;
  run(squad, session, 5);
  assert.ok(dist(p2, spot) <= 2, `held AI is ${dist(p2, spot).toFixed(1)} m from its spot`);
  assert.equal(squad.toggleOrder(), 'follow');
  run(squad, session, 8);
  assert.ok(dist(p2, human.controller) <= 6, `followed AI is ${dist(p2, human.controller).toFixed(1)} m from the person`);
});

test('a holding AI goes to revive a person inside the leash, then walks back to its spot', t => {
  const { squad, session, human } = setup(t);
  squad.resize(1);
  session.start();
  session.update(0.01);
  const p2 = squad.controllers.get('p2');
  const spot = { x: p2.x, z: p2.z };
  squad.toggleOrder();
  human.controller.x = spot.x + 5;
  human.controller.z = spot.z;
  run(squad, session, 0.3);
  human.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'player-local' }));
  assert.equal(human.downed, true);
  run(squad, session, 10);
  assert.equal(human.downed, false, 'the held AI came and revived within the leash');
  run(squad, session, 6);
  assert.ok(dist(p2, spot) <= 2, `back at its spot (${dist(p2, spot).toFixed(1)} m off)`);
});

test('a holding AI leaves a person who falls outside the leash', t => {
  const { squad, session, human } = setup(t);
  squad.resize(1);
  session.start();
  session.update(0.01);
  const p2 = squad.controllers.get('p2');
  const spot = { x: p2.x, z: p2.z };
  squad.toggleOrder();
  human.controller.x = spot.x + 25;
  human.controller.z = spot.z;
  run(squad, session, 0.3);
  human.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'player-local' }));
  run(squad, session, 5);
  assert.equal(human.downed, true);
  assert.ok(dist(p2, spot) <= 2, 'it kept its spot');
});

test('resize, join and leave put the order back to follow (G74b)', t => {
  const { squad, session, human } = setup(t);
  squad.resize(2);
  session.start();
  session.update(0.01);
  squad.toggleOrder();
  squad.leave();
  assert.equal(squad.order.kind, 'follow');
  assert.deepEqual(squad.ids.map(id => session.playerById(id).order), ['follow']);
  squad.toggleOrder();
  squad.join(near(human));
  assert.equal(squad.order.kind, 'follow');
  assert.deepEqual(squad.ids.map(id => session.playerById(id).order), ['follow', 'follow']);
});

// ---- one at a time, go there, pick that up (G81) ---------------------------------------------------

/** A spot `distance` m from the person that a straight line reaches, and the aim (from the eye) at its floor. */
function pointable(ctx, human, distance = 7) {
  const from = human.controller;
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const x = from.x + Math.sin(angle) * distance;
    const z = from.z + Math.cos(angle) * distance;
    const origin = { x: from.x, y: 1.7, z: from.z };
    const raw = { x: x - origin.x, y: -1.7, z: z - origin.z };
    const length = Math.hypot(raw.x, raw.y, raw.z);
    const direction = { x: raw.x / length, y: raw.y / length, z: raw.z / length };
    if (ctx.pathFinder.lineFree(from.x, from.z, x, z) && ctx.collision.raycast(origin, direction, length + 1) > length) {
      return { spot: { x, z }, aim: { origin, direction } };
    }
  }
  throw new Error('no free direction');
}

test('T walks the addressee all → AI 1 → AI 2 → all, and only in a running game with AIs (G81)', t => {
  const { squad, session, ctx } = setup(t);
  assert.equal(squad.cycleAddressee(), false, 'nobody seated');
  squad.resize(2);
  assert.equal(squad.cycleAddressee(), false, 'not in the lobby');
  session.start();
  session.update(0.01);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    squad.cycleAddressee();
    seen.push([squad.addressee, ctx.players.slice(1).map(p => p.addressed)]);
  }
  assert.deepEqual(seen, [[0, [true, false]], [1, [false, true]], [null, [false, false]], [0, [true, false]]]);
});

test('with one AI, T goes all → AI 1 → all', t => {
  const { squad, human } = running(t);
  squad.join(near(human));
  squad.cycleAddressee();
  assert.equal(squad.addressee, 0);
  squad.cycleAddressee();
  assert.equal(squad.addressee, null);
});

test('G with one AI chosen tells only that one; with all chosen it is the old squad-wide toggle (G81)', t => {
  const { squad, ctx, human } = running(t);
  squad.join(near(human));
  squad.join(near(human));
  squad.cycleAddressee();
  squad.cycleAddressee();
  assert.equal(squad.addressee, 1);
  assert.equal(squad.toggleOrder(), 'hold');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['follow', 'hold']);
  const p3 = squad.controllers.get('p3');
  assert.deepEqual(squad.order.spotFor(1), { x: p3.x, z: p3.z, yaw: p3.yaw });
  assert.equal(squad.toggleOrder(), 'follow');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['follow', 'follow']);
  squad.toggleOrder();
  squad.cycleAddressee();
  assert.equal(squad.addressee, null);
  assert.equal(squad.toggleOrder(), 'follow', 'one AI holding: G for all calls everyone back');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['follow', 'follow']);
  assert.equal(squad.toggleOrder(), 'hold');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['hold', 'hold']);
});

test('V sends every AI to the floor the crosshair points at, side by side, to hold it (G81)', t => {
  const { squad, session, ctx, human } = running(t);
  squad.join(near(human));
  squad.join(near(human));
  const { spot, aim } = pointable(ctx, human);
  assert.equal(squad.pointAt(aim), 'goto');
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['goto', 'goto']);
  const [a, b] = [squad.order.spotFor(0), squad.order.spotFor(1)];
  assert.ok(dist(a, spot) <= 0.81 && dist(b, spot) <= 0.81, 'beside the pointed spot');
  run(squad, session, 8);
  for (const [slot, id] of [[0, 'p2'], [1, 'p3']]) {
    const at = squad.controllers.get(id);
    assert.ok(dist(at, squad.order.spotFor(slot)) <= 2, `${id} is ${dist(at, squad.order.spotFor(slot)).toFixed(1)} m from where it was sent`);
  }
  human.controller.x += 10;
  run(squad, session, 3);
  assert.ok(dist(squad.controllers.get('p2'), a) <= 2, 'and it holds there while the person walks away');
});

test('V with one AI chosen sends only that one (G81)', t => {
  const { squad, ctx, human } = running(t);
  squad.join(near(human));
  squad.join(near(human));
  squad.cycleAddressee();
  const { spot, aim } = pointable(ctx, human);
  squad.pointAt(aim);
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['goto', 'follow']);
  assert.ok(dist(squad.order.spotFor(0), spot) < 1e-9, 'one AI goes to the very spot');
});

test('V on a weapon on the ground sends the nearest AI to pick it up, then it follows again (G81)', t => {
  const { squad, session, ctx, human } = running(t);
  squad.join(near(human));
  const { spot, aim } = pointable(ctx, human);
  const rifle = new Rifle();
  const pickup = session.pickups.weaponPickups.place(rifle, spot);
  assert.equal(squad.pointAt(aim), 'fetch');
  assert.equal(squad.order.itemFor(0).id, pickup.id);
  assert.equal(ctx.players[1].order, 'fetch');
  run(squad, session, 10, 1 / 60, () => {});
  const ai = session.playerById('p2');
  assert.equal(ai.weapons.inSlot('primary'), rifle, 'the AI took the rifle');
  assert.equal(pickup.empty, true);
  assert.equal(squad.order.kindFor(0), 'follow', 'and follows again');
  assert.equal(ctx.players[1].order, 'follow', 'the HUD label follows too');
});

test('V on a weapon goes to the nearest standing AI when the order is for all', t => {
  const { squad, session, ctx, human } = running(t);
  squad.join(near(human));
  squad.join(near(human));
  const { spot, aim } = pointable(ctx, human);
  session.pickups.weaponPickups.place(new Rifle(), spot);
  const p2 = squad.controllers.get('p2');
  const p3 = squad.controllers.get('p3');
  p3.x = spot.x; p3.z = spot.z;
  p2.x = spot.x + 30; p2.z = spot.z;
  squad.pointAt(aim);
  assert.deepEqual(ctx.players.slice(1).map(p => p.order), ['follow', 'fetch']);
});

test('V does nothing with nobody to tell, in the lobby, or at the sky', t => {
  const { squad, session, human, ctx } = setup(t);
  const sky = { origin: { x: human.controller.x, y: 1.7, z: human.controller.z }, direction: { x: 0, y: 1, z: 0 } };
  assert.equal(squad.pointAt(sky), null);
  squad.resize(1);
  assert.equal(squad.pointAt(pointable(ctx, human).aim), null, 'lobby');
  session.start();
  session.update(0.01);
  assert.equal(squad.pointAt(sky), null);
  assert.equal(squad.order.kindFor(0), 'follow');
});

test('join and leave also send the next order back to all (G81)', t => {
  const { squad, human } = running(t);
  squad.join(near(human));
  squad.cycleAddressee();
  squad.join(near(human));
  assert.equal(squad.addressee, null);
});

test('the brains the squad builds obey its order, and a test brain still wins over that', t => {
  const { squad } = setup(t);
  squad.resize(1);
  const brain = squad.botSquad.brains.get('p2');
  assert.equal(brain.order, squad.order);
  assert.equal(brain.goal.constructor.name, 'OrderedGoal');
  const seen = [];
  const other = setup(t, { botOptions: { randomFor: () => () => 0.5, createBrain: options => { seen.push(options.slot); return { update: () => ({}), goal: null }; } } });
  other.squad.resize(1);
  assert.deepEqual(seen, [0]);
});
