/**
 * What a level asks of the players before they win (Strategy, one per level).
 * The session calls update() every simulation step while players can move; the objective
 * calls session.win() when it is met. Losing stays the session's job (everyone down).
 */
export class Objective {
  constructor() {
    if (new.target === Objective) throw new TypeError('Objective is abstract');
  }

  /** One line for the start screen, e.g. 'HOLD THE GATE UNTIL IT OPENS'. */
  get goal() { return 'SURVIVE THE WAVES'; }

  /**
   * Language key of the one short line pinned in the top-left corner of the screen (「目標：…」), or null for none.
   * It comes from the level's data (`"cornerGoal"` in its objective), so a new level needs no code.
   */
  get cornerGoal() { return this._cornerGoal ?? null; }

  /** Gives the corner line's language key (Objectives sets it from the level's data); returns the objective. */
  withCornerGoal(key) {
    this._cornerGoal = key ? String(key) : null;
    return this;
  }

  /** Plain HUD record { label, seconds } while there is something to show, otherwise null. */
  get status() { return null; }

  /** Language key of the line the HUD shows at the top instead of how many zombies are left, or null for that count. */
  get statusLine() { return null; }

  /**
   * The place `{x, z, r}` the HUD's top line points the local player to (distance and arrow beside the
   * line), or null when the line is plain text. It follows focusMarker() unless an objective says otherwise.
   */
  hintTarget(level) { return this.focusMarker(); }

  /**
   * The level marker `{id, x, z, r}` the team should head for now (the next step), or null. The HUD's
   * distance hint (hintTarget) and the blue find-it outline (snapshot `focus`, FocusOutlineViews) follow it.
   */
  focusMarker() { return null; }

  /** Id of focusMarker(), or null: what a snapshot sends as `focus`. */
  get focus() { return this.focusMarker()?.id ?? null; }

  /** A count toward a target for the HUD, { label, count, target } with `label` a language key, or null. */
  get tally() { return null; }

  /**
   * A bar for the HUD while there is something to show, otherwise null:
   * `{ label, value, max, phase }` with `label` a language key, `value` from 0 to `max`, and
   * `phase` a small whole number (1, 2, ...) the bar may show. None by default.
   */
  get gauge() { return null; }

  /**
   * True when this objective brings every enemy itself: the session then starts no waves, asks its
   * director for nothing, and never ends a wave or takes a break, so the run stays in 'playing' until
   * it is won or lost. The objective spawns through session.spawnEnemy. False by default (the
   * director's waves run as always). Read every step; meant to stay the same for the whole run.
   */
  get ownsSpawning() { return false; }

  /**
   * True when winning this objective finishes the whole story (the last level of the last chapter), so
   * the victory reads as the game cleared rather than a level won. False by default.
   */
  get finale() { return false; }

  /**
   * Language key of what that player carries for this objective right now (the HUD keeps it on screen
   * while they do, e.g. a fuel barrel on their back), or null when they carry nothing for it.
   * @param {string} playerId
   */
  carriedBy(playerId) { return null; }

  /**
   * Things of this objective the players use with E (parts with `take` and `offerFor`, like a
   * PickupField); the session asks them before the guns on the ground. None by default.
   */
  get interactions() { return []; }

  /**
   * Things of this objective used with E only when nothing else is (after the guns and ammo on the ground),
   * like setting a carried fuel barrel down. None by default.
   */
  get lastInteractions() { return []; }

  /**
   * Why the block in front of an exit (LevelFlow) may not be cleared yet: a language key for the prompt,
   * or null when the players may clear it. Nothing is locked by default.
   * @param {string} exitId  id of the exit marker the block stands in front of
   */
  exitLock(exitId) { return null; }

  /** Called once when the session that owns this objective is built: the place to subscribe to its events. */
  begin(session) {}
  /**
   * Id of the level's `objective` marker the players are meant to walk to and act on (a light marks it
   * and the HUD offers E there), or null when the objective has none.
   */
  get beacon() { return null; }

  /** @param {number} dt  @param {import('../GameSession.js').GameSession} session */
  update(dt, session) {}

  /** A player pressed E (EVENTS.OBJECTIVE_REQUESTED) while the game can be played. */
  request(playerId, session) {}

  /**
   * A level of the chapter this objective sends the whole team to now ({ target: level name }), handed
   * out once; null when none. Single player loads it like a level exit (LocalMode), online the room
   * moves everyone (SessionRoomGame).
   */
  takeDeparture() { return null; }

  /**
   * What must survive a change of level within the chapter, as plain JSON, or null for nothing.
   * The next level's objective gets it through restoreCarry and ignores what it does not know.
   */
  carryState() { return null; }

  /** @param {object|null} state  what carryState returned on the previous level  @param {GameSession} session */
  restoreCarry(state, session) {}

  /** Called when the session is disposed: undo what begin() set up. */
  dispose() {}
}
