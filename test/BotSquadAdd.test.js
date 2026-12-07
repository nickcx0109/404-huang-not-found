import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { BotSquad } from '../web/js/bots/BotSquad.js';
import { BotSquad as ServerBotSquad } from '../server/game/BotSquad.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';

const ch2 = levelFileLoader()('ch2');
const plain = spawn => ({ x: spawn.x, y: 0, z: spawn.z, yaw: 0, pitch: 0, speedMultiplier: 1 });

/** A session with a person and three more seats, and a recording createBrain. */
function setup(t) {
  const spawns = ch2.spawns.players;
  const players = ['p1', 'p2', 'p3', 'p4'].map((id, index) => ({ id, controller: plain(spawns[index % spawns.length]) }));
  const session = createSession(ch2, { players, rng: () => 0.5 });
  const controllers = new Map(players.map(seat => [seat.id, seat.controller]));
  const made = [];
  const randoms = [];
  const createBrain = options => {
    const brain = { options, update: () => ({}) };
    made.push(brain);
    return brain;
  };
  const randomFor = index => { randoms.push(index); return () => 0.5; };
  t.after(() => session.dispose());
  return { session, controllers, made, randoms, createBrain, randomFor };
}

test('add seats one more bot and keeps the brains already there (G81)', t => {
  const { session, controllers, made, createBrain, randomFor } = setup(t);
  const squad = new BotSquad({ session, controllers, botIds: ['p2'], createBrain, randomFor });
  const first = squad.brains.get('p2');
  assert.equal(squad.add('p3'), true);
  assert.deepEqual(squad.ids, ['p2', 'p3']);
  assert.equal(squad.brains.get('p2'), first, 'the first bot keeps its brain');
  assert.equal(made.length, 2, 'only one brain was made for the new seat');
  assert.equal(squad.brains.get('p3').options.slot, 1);
  assert.equal(squad.brains.get('p3').options.budget, squad.budget, 'the new brain shares the squad\'s path budget');
});

test('add refuses a bot already seated or a seat with no controller', t => {
  const { session, controllers, createBrain, randomFor } = setup(t);
  const squad = new BotSquad({ session, controllers, botIds: ['p2'], createBrain, randomFor });
  assert.equal(squad.add('p2'), false);
  assert.equal(squad.add('nobody'), false);
  assert.deepEqual(squad.ids, ['p2']);
});

test('add takes the lowest slot nobody has, with that slot\'s random source', t => {
  const { session, controllers, randoms, createBrain, randomFor } = setup(t);
  const squad = new BotSquad({ session, controllers, botIds: ['p2', 'p3'], createBrain, randomFor });
  squad.remove('p2');
  randoms.length = 0;
  squad.add('p4');
  assert.equal(squad.brains.get('p4').options.slot, 0, 'slot 0 was free again');
  assert.deepEqual(randoms, [0]);
  assert.equal(squad.brains.get('p3').options.slot, 1);
});

/** A BotCommand that stands still. */
function stand() {
  return {
    yaw: 0, pitch: 0, forward: false, sprint: false, fire: false, reload: false, secondary: false, revive: false,
    interact: false, switchTo: null, worldDirection: () => ({ x: 0, z: 0 }),
  };
}

test('an added bot is played every step, and the others count it as a bot', t => {
  const { session, controllers } = setup(t);
  const seen = [];
  const createBrain = options => ({
    update: (dt, view) => {
      seen.push([options.slot, view.mates().filter(mate => !mate.human).map(mate => mate.id)]);
      return stand();
    },
  });
  const squad = new BotSquad({ session, controllers, botIds: ['p2'], createBrain, randomFor: () => () => 0.5 });
  squad.add('p3');
  squad.update(1 / 30);
  assert.deepEqual(seen, [[0, ['p3']], [1, ['p2']]]);
});

test('the server\'s BotSquad is the same class, built the same way as before (online unchanged)', t => {
  assert.equal(ServerBotSquad, BotSquad);
  const { session, controllers, made, createBrain, randomFor, randoms } = setup(t);
  const squad = new BotSquad({ session, controllers, botIds: ['p2', 'p3', 'p4'], createBrain, randomFor });
  assert.deepEqual(made.map(brain => brain.options.slot), [0, 1, 2]);
  assert.deepEqual(randoms, [0, 1, 2]);
  assert.deepEqual(Object.keys(made[0].options).sort(),
    ['budget', 'collision', 'level', 'maxSightChecks', 'pathFinder', 'random', 'skill', 'slot']);
  assert.equal(made[0].options.skill, 'normal');
  assert.equal(made[0].options.maxSightChecks, 12);
  assert.equal(made[0].options.pathFinder, session.context.pathFinder);
  assert.deepEqual(squad.ids, ['p2', 'p3', 'p4']);
});
