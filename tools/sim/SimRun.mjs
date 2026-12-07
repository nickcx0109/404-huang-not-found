import { SessionRoomGame, levelFileLoader } from '../../server/game/SessionRoomGame.js';
import { PathFinder } from '../../web/js/PathFinder.js';
import { SkillProfile } from '../../web/js/bots/SkillProfile.js';
import { Perception } from '../../web/js/bots/Perception.js';
import { Navigator } from '../../web/js/bots/Navigator.js';
import { LevelGoals } from '../../web/js/bots/LevelGoals.js';
import { PlayerBrain } from '../../web/js/bots/PlayerBrain.js';
import { BotSeat } from '../../web/js/bots/BotSeat.js';
import { SessionSeatView } from '../../web/js/bots/SessionSeatView.js';
import { SimRecorder, round } from './SimRecorder.mjs';
import { seededRandom, derivedRandom } from './seededRandom.mjs';

export const STEP_SECONDS = 1 / 30;

/** The sim sends no snapshots: nobody is watching. Same shape as SnapshotWriter. */
class SilentWriter {
  frame() { return {}; }
  forViewer() { return {}; }
}

/** One chapter only: winning ends the run instead of loading the next chapter. */
const NO_NEXT_CHAPTER = Object.freeze({ next: () => null });

/**
 * Runs one level once, headless and as fast as the CPU allows (G50): the same SessionRoomGame the online
 * server runs, stepped 30 times per simulated second on a fake clock, with one PlayerBrain per seat sending
 * the same `input` / `action` messages a browser would. Everything random is seeded from `seed`
 * (the session's rng, the bots, and Math.random for the few game parts that use it directly), so a seed
 * replays the same run.
 *
 * @param {object} options
 * @param {string} options.level  ch1, ch2, ch3
 * @param {number} [options.seed]
 * @param {string|SkillProfile} [options.skill]
 * @param {number} [options.players]  1..3 simulated players (PlayerBrain, they play "the people")
 * @param {number} [options.teammates]  0..2 AI teammates (G51) behind them, played by the room's BotSquad; players + teammates ≤ 3
 * @param {string|SkillProfile} [options.teammateSkill]  their skill (default: `skill`)
 * @param {number} [options.maxSeconds]  simulated seconds before the run counts as timed out
 * @param {(name: string) => object} [options.loadLevel]
 * @returns {object} the run's record (see docs/tech/SIM_PLAYTEST.md)
 */
export function runOnce({
  level, seed = 1, skill = 'normal', players = 1, teammates = 0, teammateSkill = skill, maxSeconds = 600,
  loadLevel = levelFileLoader(), stepSeconds = STEP_SECONDS,
} = {}) {
  if (!Number.isInteger(players) || players < 1 || players > 3) throw new RangeError('players must be 1..3');
  if (!Number.isInteger(teammates) || teammates < 0 || players + teammates > 3) {
    throw new RangeError('teammates must be a whole number with players + teammates at most 3');
  }
  const profile = skill instanceof SkillProfile ? skill : SkillProfile.get(skill);
  const savedRandom = Math.random;
  Math.random = derivedRandom(seed, 99);
  let clockMs = 0;
  const game = new SessionRoomGame({
    loadLevel, now: () => clockMs, sessionOptions: { rng: seededRandom(seed) },
    writer: new SilentWriter(), progression: NO_NEXT_CHAPTER,
    bots: { skill: teammateSkill, randomFor: index => derivedRandom(seed, 50 + index) },
  });
  const room = {
    level,
    players: [
      ...Array.from({ length: players }, (_, index) => ({ id: `p${index + 1}`, name: `bot-${index + 1}` })),
      ...Array.from({ length: teammates }, (_, index) => ({ id: `p${players + index + 1}`, name: `AI ${index + 1}`, bot: true })),
    ],
    broadcast() {}, sendTo() {}, announce() {},
  };
  let recorder = null;
  const started = performance.now();
  try {
    game.start(room);
    const session = game.session;
    const levelData = session.context.level;
    const collision = session.context.collision;
    const pathFinder = new PathFinder(collision, { clearance: 0.05 });
    const goals = LevelGoals.standard();
    // The simulated players only; the AI seats are played by game.squad inside game.step().
    const bots = room.players.filter(player => !player.bot).map(({ id }, index) => {
      const pose = game.controllers.get(id);
      const seat = new BotSeat(pose, {
        input: message => game.input(room, id, message),
        action: message => game.action(room, id, message),
        now: () => clockMs,
      });
      const random = derivedRandom(seed, index + 1);
      const brain = new PlayerBrain({
        skill: profile, random, goal: goals.create(levelData),
        perception: Perception.forLevel(levelData, collision),
        navigator: new Navigator(pathFinder, { random }),
      });
      return { id, seat, brain, view: new SessionSeatView(session, id, pose, seat) };
    });
    const playerPoses = new Map(bots.map(bot => [bot.id, game.controllers.get(bot.id)]));
    recorder = new SimRecorder(session, goals.create(levelData), playerPoses,
      new Map(bots.map(bot => [bot.id, bot.brain])), { ids: game.squad.ids, brains: game.squad.brains });

    let outcome = 'timeout';
    const steps = Math.ceil(maxSeconds / stepSeconds);
    for (let step = 0; step < steps; step++) {
      clockMs += stepSeconds * 1000;
      for (const bot of bots) bot.seat.send(bot.brain.update(stepSeconds, bot.view), stepSeconds);
      game.step(room, clockMs);
      recorder.sample(stepSeconds);
      if (session.state === 'victory') { outcome = 'victory'; recorder.finish(); break; }
      if (session.state === 'game-over') { outcome = 'defeat'; break; }
    }
    const seconds = round(session.context.time);
    return {
      level, seed, skill: profile.name, players, teammates, outcome, seconds,
      clearSeconds: outcome === 'victory' ? seconds : null,
      progress: round(recorder.teamProgress, 3),
      deaths: recorder.deaths.length,
      deathEvents: recorder.deaths,
      damageTaken: round(recorder.damageTaken),
      healthCurve: recorder.healthCurve,
      reachedAt: recorder.reachedAt,
      segmentSeconds: recorder.segmentSeconds(),
      damageBySegment: recorder.damageBySegment.map(value => round(value)),
      worstSegment: recorder.worstSegment(),
      kills: session.kills,
      shotsFired: recorder.shotsFired,
      roundsUsed: recorder.roundsUsed,
      reloads: recorder.reloads,
      healsUsed: recorder.healsUsed,
      healed: round(recorder.healed),
      ammoRefills: recorder.ammoRefills,
      pickups: recorder.pickups,
      behaviourSeconds: Object.fromEntries(Object.entries(recorder.behaviourSeconds).map(([key, value]) => [key, round(value)])),
      stuck: bots.reduce((sum, bot) => sum + bot.brain.navigator.stuckCount, 0),
      teammateBehaviourSeconds: Object.fromEntries(Object.entries(recorder.teammateBehaviourSeconds).map(([key, value]) => [key, round(value)])),
      teammateRevives: recorder.teammateRevives(),
      teammateDistance: recorder.teammateDistance(),
      teammateDeaths: recorder.teammateDeaths,
      fuelBlasts: recorder.fuelBlasts,
      aiFuelBlasts: recorder.aiFuelBlasts,
      teammateStuck: [...(game.squad?.brains.values() ?? [])].reduce((sum, brain) => sum + brain.navigator.stuckCount, 0),
      wallMs: Math.round(performance.now() - started),
    };
  } finally {
    recorder?.dispose();
    game.end(room);
    Math.random = savedRandom;
  }
}
