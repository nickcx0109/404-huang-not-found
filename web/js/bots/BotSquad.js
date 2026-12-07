/** Shared by the server (SessionRoomGame) and single-player AI seats (G70). */
import { BotSeat } from './BotSeat.js';
import { SessionSeatView } from './SessionSeatView.js';
import { TeammateBrain } from './TeammateBrain.js';
import { PathBudget } from '../game/PathBudget.js';

/**
 * Plays the room's AI seats (G51): one TeammateBrain per bot, seated through a BotSeat that sends the same
 * `input` / `action` messages a browser sends into SessionRoomGame.input/action. One shared path-search budget
 * per step for the whole squad, and staggered thinking (docs/tech/SIM_PLAYTEST.md, AI 隊友).
 *
 * The squad does not know the game it plays in: `connect(link)` hands it the way to send messages, so a game
 * that moves its squad to a new level (SessionRoomGame#changeLevel) can plug it into the real room afterwards.
 */
export class BotSquad {
  /**
   * @param {object} options
   * @param {import('../game/GameSession.js').GameSession} options.session
   * @param {Map<string, object>} options.controllers  each seat's RemoteController (its accepted pose)
   * @param {string[]} options.botIds  the AI seats, in order (the order is the brain's `slot`)
   * @param {string} [options.skill]  SkillProfile name
   * @param {(index: number) => (() => number)} [options.randomFor]  a random source per bot
   * @param {object} [options.pathFinder]  the level's own (zombies use it, and a cleared barricade invalidates it)
   * @param {number} [options.searchesPerStep]  path searches the whole squad may start in one step
   * @param {number} [options.maxSightChecks]  wall checks a bot makes per look around
   * @param {(options: object) => object} [options.createBrain]
   */
  constructor({
    session, controllers, botIds, skill = 'normal', randomFor = () => Math.random,
    pathFinder = session.context.pathFinder, searchesPerStep = 1, maxSightChecks = 12,
    createBrain = options => TeammateBrain.create(options),
  }) {
    this.session = session;
    this._link = null;
    this.budget = new PathBudget(searchesPerStep);
    // The first search of a level is the slow one; do it now, once, not in the middle of a step.
    pathFinder?.warm?.();
    this._bots = botIds.map((id, index) => {
      const link = {
        input: message => this._link?.input(id, message),
        action: message => this._link?.action(id, message),
        now: () => this._link?.now() ?? 0,
      };
      const seat = new BotSeat(controllers.get(id), link);
      const brain = createBrain({
        level: session.context.level, collision: session.context.collision, pathFinder, skill,
        random: randomFor(index), slot: index, budget: this.budget, maxSightChecks,
      });
      const view = new SessionSeatView(session, id, controllers.get(id), seat, { isBot: other => this.has(other) });
      return { id, seat, brain, view };
    });
  }

  /** The squad of a room: its `players` flagged `bot`. */
  static forRoom(room, session, controllers, options = {}) {
    const botIds = room.players.filter(player => player.bot).map(player => player.id);
    return new BotSquad({ session, controllers, botIds, ...options });
  }

  /** @param {{input(id: string, message: object): void, action(id: string, message: object): void, now(): number}} link */
  connect(link) {
    this._link = link;
    return this;
  }

  has(id) {
    return this._bots.some(bot => bot.id === id);
  }

  get ids() {
    return this._bots.map(bot => bot.id);
  }

  /** id → PlayerBrain, for the simulator's recorder. */
  get brains() {
    return new Map(this._bots.map(bot => [bot.id, bot.brain]));
  }

  /** One step of `dt` seconds: every bot looks, decides and sends its messages. */
  update(dt) {
    if (this.session.disposed) return;
    this.budget.refill();
    for (const bot of this._bots) bot.seat.send(bot.brain.update(dt, bot.view), dt);
  }

  remove(id) {
    this._bots = this._bots.filter(bot => bot.id !== id);
  }

  dispose() {
    this._link = null;
    this._bots = [];
  }
}
