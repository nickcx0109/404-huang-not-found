import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventBus } from '../web/js/core/EventBus.js';
import { SoundBoard } from '../web/js/audio/SoundBoard.js';
import { ZombieSounds } from '../web/js/audio/ZombieSounds.js';
import { SynthSounds } from '../web/js/audio/SynthSounds.js';
import { ZOMBIE_VOICES, withZombieVoices } from '../web/js/audio/zombieVoices.js';
import { Enemy } from '../web/js/enemies/Enemy.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Pouncer } from '../web/js/enemies/Pouncer.js';
import { EntityStandIns } from '../web/js/net/EntityStandIns.js';
import { pouncerWorld } from './support/pouncerWorld.js';

class Output {
  constructor() { this.cues = []; }
  play(cue) { this.cues.push(cue); }
  setLoop() {}
}

function rig(enemies, options = {}) {
  const output = new Output();
  const board = new SoundBoard(output, () => ({ x: 0, z: 0, yaw: 0 }));
  const rule = new ZombieSounds(new EventBus(), () => enemies, { rng: () => 0, ...options });
  board.install(rule);
  return { output, board, rule };
}

test('the standard zombie voices give the Pouncer its laugh and keep the others', () => {
  const classes = ZOMBIE_VOICES.map(([enemyClass]) => enemyClass);
  assert.ok(classes.includes(Enemy) && classes.includes(Pouncer));
  const { rule } = rig([]);
  withZombieVoices(rule);
  const pouncer = pouncerWorld().spawn(25, 0);
  assert.equal(rule.voiceOf(pouncer).groan, 'pouncer_laugh');
  assert.ok(rule.voiceOf(pouncer).groanEvery[0] >= 5, 'not more often than every few seconds');
  assert.equal(rule.voiceOf({ constructor: Walker }).groan, 'zombie_groan');
});

test('the laugh has sound files and a synth fallback', () => {
  const manifest = JSON.parse(readFileSync(new URL('../web/assets/sfx/manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.pouncer_laugh.length >= 2);
  assert.ok(SynthSounds.registerInto(new Map()).has('pouncer_laugh'));
});

test('a roaming Pouncer laughs; one that is crouching, leaping or pinning does not', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(25, 0);
  pouncer.victim = world.player;
  const { output, board, rule } = rig([pouncer]);
  withZombieVoices(rule);
  board.update(1);
  assert.deepEqual(output.cues, [], 'not at once, its timer has to run out');
  board.update(10);
  assert.deepEqual(output.cues, ['pouncer_laugh'], 'roaming: it laughs once its timer runs out');
  for (const phase of ['crouch', 'leap', 'pin', 'recover']) {
    output.cues.length = 0;
    pouncer.go(phase);
    board.update(30);
    assert.deepEqual(output.cues, [], phase + ': silent');
  }
  pouncer.go('stalk');
  board.update(0.1);
  assert.deepEqual(output.cues, ['pouncer_laugh'], 'it laughs as soon as it roams again, its timer was already due');
});

test('a Pouncer laughs no more often than its own gap, however often ZombieSounds updates', () => {
  const pouncer = pouncerWorld().spawn(25, 0);
  const { output, board, rule } = rig([pouncer]);
  rule.register(Pouncer, { groan: 'pouncer_laugh', groanEvery: [6, 6] });
  for (let i = 0; i < 600; i++) board.update(0.1);
  assert.equal(output.cues.length, 9, 'sixty seconds, one laugh every six, the first after six');
});

test('the laugh does not take the place of the shared groan of the other zombies', () => {
  const pouncer = pouncerWorld().spawn(25, 0);
  const walker = Object.create(Walker.prototype);
  Object.assign(walker, { active: true, damageable: { alive: true }, position: { x: 3, y: 0, z: 0 } });
  const { output, board, rule } = rig([pouncer, walker], { gapSeconds: [1, 1] });
  withZombieVoices(rule);
  for (let i = 0; i < 40; i++) board.update(0.25);
  assert.equal(output.cues.filter(cue => cue === 'zombie_groan').length, 10, 'ten seconds, one groan a second');
  assert.ok(output.cues.includes('pouncer_laugh'));
});

test('online, a Pouncer stand-in laughs while the snapshots say it walks and stops when they say it crouches', () => {
  const standIns = EntityStandIns.standard();
  const { output, board, rule } = rig([], { gapSeconds: [100, 100] });
  rule.enemies = () => standIns.living;
  withZombieVoices(rule);
  const sample = pose => ({ id: 'enemy-3', type: 'pouncer', x: 5, z: 5, health: 60, state: 'walk', pose });
  standIns.updateEnemies([sample('')]);
  board.update(6);
  board.update(6);
  assert.deepEqual(output.cues, ['pouncer_laugh']);
  output.cues.length = 0;
  standIns.updateEnemies([sample('crouch')]);
  board.update(30);
  assert.deepEqual(output.cues, []);
  standIns.updateEnemies([sample('')]);
  board.update(0.1);
  assert.deepEqual(output.cues, ['pouncer_laugh']);
});
