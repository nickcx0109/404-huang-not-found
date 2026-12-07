import { EVENTS } from '../../web/js/game/events.js';

export const SEGMENTS = 10;

/** Which tenth of the route a progress share (0..1) falls in. */
export function segmentOf(progress) {
  return Math.min(SEGMENTS - 1, Math.max(0, Math.floor(progress * SEGMENTS)));
}

/**
 * Writes down what happened in one simulated run (G50): damage taken and where along the route, downs,
 * shots, reloads, heals, pickups, the health of every player each second and when the team first reached
 * each tenth of the route. Listens to the session's own events and reads positions; changes nothing.
 */
export class SimRecorder {
  /**
   * @param {import('../../web/js/game/GameSession.js').GameSession} session
   * @param {{progress(x: number, z: number): number}} goal  measures route progress (LevelGoal)
   * @param {Map<string, {x: number, z: number}>} poses  player id → accepted position
   * @param {Map<string, import('../../web/js/bots/PlayerBrain.js').PlayerBrain>} [brains]
   * @param {{ids: string[], brains: Map<string, object>}} [teammates]  the AI seats (G51): kept apart from the
   *   simulated players, so the team numbers stay about the people; they get their own behaviour seconds,
   *   distance to the nearest person, deaths and revives
   */
  constructor(session, goal, poses, brains = new Map(), teammates = { ids: [], brains: new Map() }) {
    this.session = session;
    this.goal = goal;
    this.poses = poses;
    this.brains = brains;
    this.ids = [...poses.keys()];
    this.progress = new Map(this.ids.map(id => [id, 0]));
    this.teamProgress = 0;
    this.reachedAt = Array(SEGMENTS + 1).fill(null);
    this.reachedAt[0] = 0;
    this.damageBySegment = Array(SEGMENTS).fill(0);
    this.damageTaken = 0;
    this.deaths = [];
    this.healthCurve = Object.fromEntries(this.ids.map(id => [id, []]));
    this.shotsFired = 0;
    this.roundsUsed = 0;
    this.reloads = 0;
    this.healed = 0;
    this.healsUsed = 0;
    this.pickups = [];
    this.ammoRefills = 0;
    this.behaviourSeconds = {};
    this.teammates = teammates;
    this.teammateBehaviourSeconds = {};
    this.teammateDeaths = 0;
    /** Fuel barrels that blew up, and how many of those an AI teammate's bullet set off (G72). */
    this.fuelBlasts = 0;
    this.aiFuelBlasts = 0;
    this._distanceSum = 0;
    this._distanceSamples = 0;
    this._nextSampleAt = 0;
    const players = new Set(this.ids);
    const events = session.context.events;
    this._off = [
      events.on(EVENTS.ENTITY_DAMAGED, ({ entity, amount, health }) => {
        if (teammates.ids.includes(entity?.id) && health <= 0) this.teammateDeaths++;
        if (!players.has(entity?.id)) return;
        const progress = this.progress.get(entity.id);
        this.damageTaken += amount;
        this.damageBySegment[segmentOf(progress)] += amount;
        if (health <= 0) this.deaths.push({ player: entity.id, time: round(session.context.time), progress: round(progress, 3) });
      }),
      events.on(EVENTS.WEAPON_FIRED, ({ ownerId, ammo }) => {
        if (!players.has(ownerId)) return;
        this.shotsFired++;
        if (ammo !== null && ammo !== undefined) this.roundsUsed++;
      }),
      events.on(EVENTS.EXPLODED, ({ kind, ownerId }) => {
        if (kind !== 'fuel') return;
        this.fuelBlasts++;
        if (teammates.ids.includes(ownerId)) this.aiFuelBlasts++;
      }),
      events.on(EVENTS.WEAPON_RELOAD_STARTED, ({ ownerId }) => { if (players.has(ownerId)) this.reloads++; }),
      events.on(EVENTS.ENTITY_HEALED, ({ entity, amount }) => {
        if (!players.has(entity?.id)) return;
        this.healed += amount;
        this.healsUsed++;
      }),
      events.on(EVENTS.WEAPON_PICKED_UP, ({ ownerId, weaponId }) => {
        if (players.has(ownerId)) this.pickups.push({ player: ownerId, weapon: weaponId, time: round(session.context.time) });
      }),
      events.on(EVENTS.AMMO_REFILLED, ({ ownerId }) => { if (players.has(ownerId)) this.ammoRefills++; }),
    ];
  }

  /** Call once after every simulation step of `dt` seconds. */
  sample(dt) {
    const time = this.session.context.time;
    for (const id of this.ids) {
      const pose = this.poses.get(id);
      const progress = Math.max(this.progress.get(id), this.goal.progress(pose.x, pose.z));
      this.progress.set(id, progress);
      this.teamProgress = Math.max(this.teamProgress, progress);
      const state = this.brains.get(id)?.behaviour?.name;
      if (state) this.behaviourSeconds[state] = (this.behaviourSeconds[state] ?? 0) + dt;
    }
    for (const id of this.teammates.ids) {
      const state = this.teammates.brains.get(id)?.behaviour?.name;
      if (state) this.teammateBehaviourSeconds[state] = (this.teammateBehaviourSeconds[state] ?? 0) + dt;
    }
    for (let tenth = 1; tenth <= SEGMENTS; tenth++) {
      if (this.reachedAt[tenth] === null && this.teamProgress + 1e-9 >= tenth / SEGMENTS) this.reachedAt[tenth] = round(time);
    }
    if (time + 1e-9 >= this._nextSampleAt) {
      this._nextSampleAt += 1;
      for (const id of this.ids) this.healthCurve[id].push(this.session.playerById(id)?.damageable.health ?? 0);
      this._sampleTeammateDistance();
    }
  }

  /** Once a second: how far each AI is from the nearest simulated player. */
  _sampleTeammateDistance() {
    for (const id of this.teammates.ids) {
      const mate = this.session.playerById(id);
      if (!mate) continue;
      let nearest = Infinity;
      for (const person of this.ids) {
        const pose = this.poses.get(person);
        nearest = Math.min(nearest, Math.hypot(pose.x - mate.position.x, pose.z - mate.position.z));
      }
      if (nearest < Infinity) {
        this._distanceSum += nearest;
        this._distanceSamples++;
      }
    }
  }

  /** Mean distance (m) between an AI and the nearest simulated player over the run, or null with no AI. */
  teammateDistance() {
    return this._distanceSamples ? round(this._distanceSum / this._distanceSamples) : null;
  }

  /** Teammates the AI seats stood back up (summed from the session's results). */
  teammateRevives() {
    return (this.session.results ?? []).filter(row => this.teammates.ids.includes(row.id)).reduce((sum, row) => sum + row.revives, 0);
  }

  /** The objective was completed: the whole route counts as walked. */
  finish() {
    const time = round(this.session.context.time);
    this.teamProgress = 1;
    for (let tenth = 1; tenth <= SEGMENTS; tenth++) this.reachedAt[tenth] ??= time;
  }

  /** Seconds the team spent in each tenth of the route (null for tenths not finished). */
  segmentSeconds() {
    return Array.from({ length: SEGMENTS }, (_, tenth) => {
      const from = this.reachedAt[tenth];
      const to = this.reachedAt[tenth + 1];
      return from === null || to === null ? null : round(to - from);
    });
  }

  /** The tenth of the route where the most damage was taken (null when none was). */
  worstSegment() {
    const most = Math.max(...this.damageBySegment);
    return most > 0 ? this.damageBySegment.indexOf(most) : null;
  }

  dispose() {
    for (const off of this._off) off();
    this._off = [];
  }
}

export function round(value, digits = 2) {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}
