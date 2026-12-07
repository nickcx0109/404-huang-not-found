import { EVENTS } from '../game/events.js';
import { Enemy } from '../enemies/Enemy.js';
import { SoundRule } from './SoundRule.js';

/**
 * Zombie voices, heard from where the zombie is. Each enemy class is registered with its cues:
 * - `spawn`: when one of them shows up (e.g. a runner's scream);
 * - `groan`: now and then one living zombie of that kind groans, every `gapSeconds` on average;
 *   with `groanEvery: [low, high]` the kind instead keeps its own clock: each zombie of it sounds off every
 *   low to high seconds, not competing for the shared groan (a rarer, louder voice such as the Pouncer's laugh);
 * - `death`: when it dies.
 * A zombie that says `canGroan()` is false (a Pouncer that is crouching) stays quiet until it may.
 * A class that is not registered uses the voice registered for `Enemy`, if any.
 */
export class ZombieSounds extends SoundRule {
  /** @param {() => Enemy[]} enemies  the zombies right now (GameContext.enemies) */
  constructor(events, enemies, { rng = Math.random, gapSeconds = [1.5, 3.5] } = {}) {
    super(events);
    this.enemies = enemies;
    this.rng = rng;
    this.gapSeconds = gapSeconds;
    this.voices = new Map();
    this.nextGroanIn = this._gap();
    this.clock = 0;
    /** When each zombie with its own groan clock (`groanEvery`) is next due. */
    this.dueAt = new WeakMap();
  }

  register(enemyClass, { spawn = null, groan = null, death = null, groanEvery = null } = {}) {
    this.voices.set(enemyClass, Object.freeze({ spawn, groan, death, groanEvery }));
    return this;
  }

  voiceOf(enemy) {
    return this.voices.get(enemy.constructor) ?? this.voices.get(Enemy) ?? null;
  }

  subscribe() {
    this.listen(EVENTS.ENEMY_SPAWNED, ({ enemy }) => this._say(enemy, 'spawn'));
    this.listen(EVENTS.ENTITY_DIED, ({ entity }) => {
      if (entity instanceof Enemy) this._say(entity, 'death');
    });
  }

  update(dt) {
    this.clock += dt;
    const zombies = this.enemies().filter(enemy => enemy.active && enemy.damageable.alive);
    for (const enemy of zombies) this._keepOwnClock(enemy);
    this.nextGroanIn -= dt;
    if (this.nextGroanIn > 0) return;
    this.nextGroanIn = this._gap();
    const living = zombies.filter(enemy => {
      const voice = this.voiceOf(enemy);
      return voice?.groan && !voice.groanEvery && enemy.canGroan();
    });
    if (living.length === 0) return;
    this._say(living[Math.min(living.length - 1, Math.floor(this.rng() * living.length))], 'groan');
  }

  /** A zombie of a kind with `groanEvery` sounds off when its own timer is due and it may; else it waits. */
  _keepOwnClock(enemy) {
    const voice = this.voiceOf(enemy);
    if (!voice?.groan || !voice.groanEvery) return;
    if (!this.dueAt.has(enemy)) this.dueAt.set(enemy, this.clock + this._between(voice.groanEvery));
    if (this.clock < this.dueAt.get(enemy) || !enemy.canGroan()) return;
    this.dueAt.set(enemy, this.clock + this._between(voice.groanEvery));
    this._say(enemy, 'groan');
  }

  _say(enemy, part) {
    const cue = this.voiceOf(enemy)?.[part];
    if (cue) this.board.play(cue, { position: enemy.position });
  }

  _gap() {
    return this._between(this.gapSeconds);
  }

  _between([low, high]) {
    return low + this.rng() * (high - low);
  }
}
