import { TeamPresentation } from './logic/TeamPresentation.js';
import { PinnedTeammates } from './logic/PinnedTeammates.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Scratch record for the pickup offer; its values are copied out at once, so one is enough.
 * Only pickups write nameKey, so it is cleared before every read: an ammo box or a downed
 * teammate must not keep the name of the gun offered the frame before.
 */
const OFFER = { name: '', nameKey: null, swap: false, full: false, verb: '', note: null };
const defaultLanguage = new I18n();

/**
 * The plain numbers the HUD draws for one player.
 * This is the only HUD class that looks at the session: widgets get a PlayerStatus, never game objects,
 * so a network client can later fill the same fields from a snapshot sent by the host.
 */
export class PlayerStatus {
  /** Raw teammate names last formatted, by row (private, so status stays plain data). */
  #mateNames = [];
  /** Whether winning this level goes straight on to another chapter (ChapterAdvance.leadsOn); injected, never by level name. */
  #leadsOn;

  /**
   * @param {{leadsOn?: () => boolean}} [options]  leadsOn: true when a win here leads on to the next chapter
   *   (single player with a next chapter); by default a win never does, so every victory shows its result
   */
  constructor({ leadsOn = () => false } = {}) {
    this.#leadsOn = leadsOn;
    this.health = 0;
    this.maxHealth = 1;
    /** True while this player lies on the ground waiting for a teammate. */
    this.down = false;
    /** True while a zombie (the Pouncer) holds this player to the ground: no walking, no weapons. */
    this.pinned = false;
    /** Names of the teammates a zombie (the Pouncer) holds to the ground right now, for the "help them" line; empty when nobody is. */
    this.pinnedMates = [];
    /** Sprint stamina, 0 (empty) to 1 (full); `staminaLocked` is true from running dry until sprinting is allowed again. */
    this.stamina = 1;
    this.staminaLocked = false;
    this.sprinting = false;
    /** The hero this player plays ('A', 'B', 'C'): picked online, or chosen on the single-player setup screen (G73); null otherwise. */
    this.hero = null;
    this.armed = false;
    this.ammo = 0;
    this.magazine = 0;
    this.reserve = 0;
    this.reloading = false;
    /** The weapon on the ground the player could take now: its screen name, and whether it would replace one. */
    this.pickup = null;
    /** Language key of that name ('item.rifle'), or null when the name is shown as it is or via pickup. */
    this.pickupKey = null;
    this.pickupSwap = false;
    /** True when the item on the ground is one the player already carries as many of as they can. */
    this.pickupFull = false;
    /** What E does there ('PICK UP', 'SWAP FOR', 'REFILL') and why it cannot ('FULL', 'READY IN 42s') or null. */
    this.pickupVerb = null;
    this.pickupNote = null;
    /** A timed action involving this player (bandaging yourself, a teammate, or being bandaged): its text and 0..1, or null. */
    this.action = null;
    this.actionProgress = 0;
    this.actionKey = null;
    this.actionName = null;
    /**
     * What the player carries, one plain record per slot { id, count }: id is the item id or null for an
     * empty slot, count is how many of a stackable item (null for a weapon). `selected` is the slot in hand.
     */
    this.slots = [];
    this.selected = -1;
    this.state = null;
    this.canRestart = false;
    this.wave = 0;
    this.kills = 0;
    this.enemies = 0;
    this.breakSeconds = 0;
    /** The level's goal line for the start screen, and its countdown { label, seconds } or null. */
    this.goal = 'SURVIVE THE WAVES';
    /** Language key of the top-left corner line (「目標：…」), or null for none. */
    this.cornerGoal = null;
    this.objective = null;
    /** Language key of the top line that replaces the zombie count, or null. */
    this.statusLine = null;
    /** The place `{x, z, r}` the top line shows the distance and direction to (Objective.hintTarget), or null. */
    this.target = null;
    /** The level's count toward a target { label, count, target } (label is a language key), or null. */
    this.tally = null;
    /** A boss's health bar { label, value, max, phase } (label is a language key, phase 1 or 2), or null. */
    this.gauge = null;
    /** The chapter 3 key card and elevator { keycard, open } (Objective.accessStatus), or null on levels without them. */
    this.access = null;
    /** True when winning this level finishes the whole story (Objective.finale): the victory is the game cleared. */
    this.finale = false;
    /**
     * True when this run is won and the win goes straight on to the next chapter's cutscene (G84): there is no
     * result to show and nothing to restart, so the victory screen, the restart line and the start layer stay away.
     */
    this.continues = false;
    /** Language key of what this player carries for the objective (Objective.carriedBy), e.g. a fuel barrel, or null. */
    this.carrying = null;
    this.canMove = false;
    /** Where the player stands and looks: metres, and radians (0 looks toward -Z, positive turns left). */
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    /** Possible attackers as plain records { id, x, z }, for the directional damage overlay. */
    this.threats = [];
    /**
     * Each player's part of a finished run, on the result screens only (empty while playing): plain records
     * { id, name, hero, you, kills, revives, downs, weapon }; name is '' for the single player (the screen says
     * 「你」), weapon is the id of the weapon fired or swung most, or null.
     */
    this.results = [];
    /**
     * The other players as plain records { id, name, health, maxHealth, down, pinned, healing, hero, order, addressed };
     * hero is the one they picked online, else null; order (the kind, G74b/G81) and addressed (the next order is for
     * this AI, G81) are single player's AI labels, null / false for anyone else.
     */
    this.mates = [];
  }

  /** Takes the sprint stamina from a controller that has one (a server-side controller has none). */
  readStamina(controller) {
    const stamina = controller?.stamina;
    this.stamina = stamina ? stamina.ratio : 1;
    this.staminaLocked = stamina ? stamina.exhausted : false;
    this.sprinting = Boolean(controller?.sprinting);
  }

  /** Copies the slots into reused records; a holder without fixed slots lists what it has in order. */
  _readSlots(player) {
    const held = player?.weapons?.weapons ?? [];
    for (let index = 0; index < held.length; index++) {
      const record = this.slots[index] ?? (this.slots[index] = { id: null, count: null, charge: null });
      const item = held[index];
      record.id = item ? item.id : null;
      record.count = item && Number.isInteger(item.count) ? item.count : null;
      // Shown in whole percent, so the HUD only redraws when the number on screen changes.
      record.charge = item && Number.isFinite(item.charge) ? Math.ceil(item.charge * 100) : null;
    }
    this.slots.length = held.length;
    this.selected = player?.weapons ? player.weapons.index ?? -1 : -1;
  }

  /** Finds a timed action this player does or receives; the text says who is bandaging whom. */
  _readAction(context, player) {
    this.action = null;
    this.actionProgress = 0;
    this.actionKey = null;
    this.actionName = null;
    if (!player) return;
    for (const other of context.players) {
      const progress = other.weapons?.current?.progress?.(context.time);
      if (!progress) continue;
      if (other === player) {
        if (progress.targetId === player.id) {
          this.actionKey = 'action.healSelf';
        } else {
          this.actionKey = 'action.healOther';
          this.actionName = PlayerStatus.nameOf(context.players.find(mate => mate.id === progress.targetId));
        }
      } else if (progress.targetId === player.id) {
        this.actionKey = 'action.healedBy';
        this.actionName = PlayerStatus.nameOf(other);
      } else continue;
      this.action = defaultLanguage.t(this.actionKey, { name: this.actionName });
      this.actionProgress = progress.fraction;
      return;
    }
  }

  static nameOf(player) {
    return String(player?.name ?? player?.id ?? '').toUpperCase().slice(0, 12);
  }

  /**
   * Copies the current numbers out of the session into this object (reused, nothing is allocated per frame).
   * @returns {PlayerStatus} this
   */
  read(session, playerId) {
    const context = session.context;
    const player = context.players.find(candidate => candidate.id === playerId) ?? context.players[0];
    const weapon = player?.weapons.current ?? null;
    this.health = player ? player.damageable.health : 0;
    this.maxHealth = player ? player.damageable.maxHealth : 1;
    this.down = player ? TeamPresentation.down(player) : false;
    this.pinned = Boolean(player?.pinned);
    this.readStamina(player?.controller);
    this.hero = player?.hero ?? null;
    // Melee weapons have no rounds to show, so the ammo display treats them as unarmed.
    this.armed = weapon !== null && weapon.usesAmmo !== false;
    this.ammo = weapon ? weapon.ammo : 0;
    this.magazine = weapon ? weapon.magazine : 0;
    this.reserve = weapon ? weapon.reserve : 0;
    this.reloading = weapon ? Boolean(weapon.reloading) : false;
    OFFER.nameKey = null;
    const offer = player?.damageable.alive && session.canMove ?
      (session.revives?.offerFor(player, OFFER) ?? session.pickups?.offerFor(player, OFFER, context.time)) : null;
    this.pickup = offer ? offer.name : null;
    this.pickupKey = offer ? offer.nameKey ?? null : null;
    this.pickupSwap = offer ? offer.swap : false;
    this.pickupFull = offer ? offer.full : false;
    this.pickupVerb = offer ? offer.verb ?? null : null;
    this.pickupNote = offer ? offer.note ?? null : null;
    this._readSlots(player);
    this._readAction(context, player);
    const revive = session.revives?.progressFor(player);
    if (revive) {
      this.action = revive.text;
      this.actionProgress = revive.fraction;
      this.actionKey = 'action.revive';
      this.actionName = revive.name;
    }
    // The downed player sees the same bar and who is reviving them (G93); online it goes out in the snapshot's `action`.
    const rescue = revive ? null : session.revives?.revivedBy?.(player);
    if (rescue) {
      this.actionKey = 'action.revivedBy';
      this.actionName = PlayerStatus.nameOf({ name: rescue.name });
      this.action = defaultLanguage.t(this.actionKey, { name: this.actionName });
      this.actionProgress = rescue.fraction;
    }
    this.state = session.state;
    this.canRestart = Boolean(session.canRestart);
    this.wave = session.wave;
    // The whole run's kills (G98): earlier floors and chapters included.
    this.kills = session.runKills ?? session.kills ?? 0;
    this.enemies = context.enemies.length;
    this.breakSeconds = session.state === 'wave-break' ? Math.max(0, Math.ceil(session.breakEndsAt - context.time)) : 0;
    this.canMove = Boolean(session.canMove);
    this.goal = session.objective?.goal ?? 'SURVIVE THE WAVES';
    this.cornerGoal = session.objective?.cornerGoal ?? null;
    this.objective = session.objective?.status ?? null;
    this.statusLine = session.objective?.statusLine ?? null;
    this.target = session.objective?.hintTarget?.(context.level) ?? null;
    this.tally = session.objective?.tally ?? null;
    this.gauge = session.objective?.gauge ?? null;
    this.access = session.objective?.accessStatus ?? null;
    this.finale = session.objective?.finale === true;
    this.continues = session.state === 'victory' && this.#leadsOn() === true;
    this.carrying = player ? session.objective?.carriedBy?.(player.id) ?? null : null;
    this.x = player ? player.position.x : 0;
    this.z = player ? player.position.z : 0;
    this.yaw = player?.controller ? player.controller.yaw : 0;
    const enemies = context.enemies;
    for (let index = 0; index < enemies.length; index++) {
      const { id, position } = enemies[index];
      this._writeThreat(index, id, position.x, position.z);
    }
    let count = 0;
    for (const other of context.players) {
      if (other === player) continue;
      this._writeThreat(enemies.length + count, other.id, other.position.x, other.position.z);
      const mate = this.mates[count] ?? (this.mates[count] = { id: null, name: '', health: 0, maxHealth: 1, down: false, pinned: false, healing: false, hero: null, order: null, addressed: false });
      const rawName = other.name ?? other.id;
      // Names are formatted only when the player or the raw name changes, not every frame.
      if (mate.id !== other.id || this.#mateNames[count] !== rawName) {
        mate.id = other.id;
        this.#mateNames[count] = rawName;
        mate.name = PlayerStatus.nameOf(other);
      }
      mate.health = other.damageable.health;
      mate.maxHealth = other.damageable.maxHealth;
      mate.down = TeamPresentation.down(other);
      mate.pinned = Boolean(other.pinned);
      mate.hero = other.hero ?? null;
      mate.order = other.order ?? null;
      mate.addressed = Boolean(other.addressed);
      mate.healing = TeamPresentation.carriesHealing(other.weapons?.weapons);
      count++;
    }
    this.threats.length = enemies.length + count;
    this.mates.length = count;
    PinnedTeammates.names(this.mates, this.pinnedMates);
    this._readResults(session, context, player);
    return this;
  }

  _writeThreat(index, id, x, z) {
    const threat = this.threats[index] ?? (this.threats[index] = {});
    threat.id = id;
    threat.x = x;
    threat.z = z;
  }

  /** Fills `results` once the run has ended (a win or a loss); before that it stays empty and costs nothing. */
  _readResults(session, context, player) {
    const ended = session.state === 'game-over' || session.state === 'victory';
    const rows = ended ? session.results ?? [] : [];
    this.results.length = 0;
    for (const row of rows) {
      const owner = context.players.find(candidate => candidate.id === row.id);
      this.results.push({ ...row, name: owner?.name ? PlayerStatus.nameOf(owner) : '', hero: owner?.hero ?? null, you: owner === player });
    }
  }
}
