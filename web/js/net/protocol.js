/**
 * Wire-format helpers shared by the browser network classes (docs/tech/NETWORK.md, 協定).
 * Snapshots use 2 decimals for coordinates. Inputs keep x/z precision for collision.
 * Angles use 3 decimals.
 */

/** Client → server message types. */
export const CLIENT_MESSAGES = Object.freeze({
  CREATE: 'create',
  JOIN: 'join',
  LEAVE: 'leave',
  START: 'start',
  START_LEVEL: 'start-level',
  PICK: 'pick',
  HOVER: 'hover',
  UNPICK: 'unpick',
  SKIP: 'skip',
  WATCHED: 'watched',
  REGROUP: 'regroup',
  READY: 'ready',
  ADD_BOT: 'add-bot',
  REMOVE_BOT: 'remove-bot',
  BOT_SKILL: 'bot-skill',
  PING: 'ping',
  INPUT: 'input',
  ACTION: 'action',
});

/** Server → client message types. */
export const SERVER_MESSAGES = Object.freeze({
  ROOM: 'room',
  ERROR: 'error',
  PONG: 'pong',
  SNAPSHOT: 'snapshot',
  EVENT: 'event',
});

/** `kind` values allowed in an `action` message. */
export const ACTION_KINDS = Object.freeze(['fire', 'help', 'reload', 'secondary', 'switch', 'cycle', 'pickup', 'revive', 'interact', 'board', 'order']);

/** Rounds a coordinate to 2 decimals. */
export function roundCoord(value) {
  return Math.round(value * 100) / 100;
}

/** Rounds an angle in radians to 3 decimals. */
export function roundAngle(value) {
  return Math.round(value * 1000) / 1000;
}

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isString = (value) => typeof value === 'string';
const isArray = (value) => Array.isArray(value);
const isObject = (value) => value !== null && typeof value === 'object' && !isArray(value);
const isBoolean = (value) => typeof value === 'boolean';
const isNumberOrNull = (value) => value === null || isFiniteNumber(value);
const isList = (value, isItem) => isArray(value) && value.every((item) => isObject(item) && isItem(item));
const allFinite = (record, keys) => keys.every((key) => isFiniteNumber(record[key]));

/**
 * `room.players` entry: `{ id, name, displayId?, hero?, want?, ready?, bot? }`; `want` is the hero the player
 * is looking at while the team chooses; `hero` is the hero the player picked
 * ('A', 'B', 'C'); `ready: true` while the team regroups after a lost game and this player is ready;
 * `bot: true` for an AI teammate's seat (G51); `skipped` / `watched` only while the team watches the opening.
 */
const isRosterEntry = (p) => isString(p.id) && isString(p.name)
  && (p.displayId === undefined || p.displayId === null || isString(p.displayId))
  && (p.hero === undefined || p.hero === null || isString(p.hero))
  && (p.want === undefined || p.want === null || isString(p.want))
  && (p.ready === undefined || isBoolean(p.ready))
  && (p.skipped === undefined || isBoolean(p.skipped))
  && (p.watched === undefined || isBoolean(p.watched))
  && (p.bot === undefined || isBoolean(p.bot));

/**
 * Snapshot player: `{ id, x, y, z, yaw, pitch, health, downed, alive, weapon, ammo, reserve }`; `pinned: true`
 * (not checked here) only while a zombie holds the player down; `order` (not checked here, G79) on an AI seat
 * once anyone told the AI teammates to follow or hold ('follow' / 'hold').
 * `ammo` and `reserve` are null for weapons without rounds (see game/events.js).
 */
const isSnapshotPlayer = (p) => isString(p.id) && allFinite(p, ['x', 'y', 'z', 'yaw', 'pitch', 'health'])
  && isBoolean(p.downed) && isBoolean(p.alive) && isString(p.weapon)
  && isNumberOrNull(p.ammo) && isNumberOrNull(p.reserve)
  && (p.windupLeft === undefined || (isFiniteNumber(p.windupLeft) && p.windupLeft >= 0));

/**
 * An attack winding up (a boss's warning on the ground): `{ kind, x, z, radius, progress, toX?, toZ? }`;
 * `toX` and `toZ` come together, only for an attack that travels.
 */
const isSnapshotCast = (c) => isObject(c) && isString(c.kind) && allFinite(c, ['x', 'z', 'radius', 'progress'])
  && ((c.toX === undefined && c.toZ === undefined) || allFinite(c, ['toX', 'toZ']));

/**
 * Snapshot zombie: `{ id, type, x, z, yaw, health, state, fusing?, pose?, lift?, cast? }`; `cast` only while an attack
 * winds up; `pose` and `lift` (metres in the air) only while a Pouncer crouches, leaps, pins or recovers.
 */
const isSnapshotEnemy = (e) => (isString(e.id) || isFiniteNumber(e.id)) && isString(e.type)
  && allFinite(e, ['x', 'z', 'yaw', 'health']) && isString(e.state)
  && (e.fusing === undefined || isBoolean(e.fusing))
  && (e.pose === undefined || isString(e.pose))
  && (e.lift === undefined || isFiniteNumber(e.lift))
  && (e.cast === undefined || isSnapshotCast(e.cast));

/** Snapshot ammo crate: `{ id, ready }`. */
const isSnapshotCrate = (c) => isString(c.id) && isBoolean(c.ready);

/** Snapshot effect: `{ id, kind, x, y, z, radius? }`. */
const isSnapshotEffect = (e) => (isString(e.id) || isFiniteNumber(e.id)) && isString(e.kind)
  && allFinite(e, ['x', 'y', 'z']) && (e.radius === undefined || isFiniteNumber(e.radius));

/** An optional snapshot list: absent, or every entry passes. */
/**
 * Snapshot result row: `{ id, kills, revives, downs, weapon, grade, score }`, `weapon` the id fired or swung most or null (G66);
 * `grade` (a letter) and `score` (0-100) are optional so older servers still parse, and `grade` is any string so a future letter
 * never makes the whole snapshot fail (G124).
 */
const isSnapshotStat = (s) => isString(s.id) && allFinite(s, ['kills', 'revives', 'downs'])
  && (s.weapon === null || isString(s.weapon))
  && (s.grade === undefined || isString(s.grade)) && (s.score === undefined || isFiniteNumber(s.score));

const isOptionalList = (value, isItem) => value === undefined || isList(value, isItem);

/**
 * Required fields per server message type (NETWORK.md, Server → Client); anything failing
 * these is ignored. Error codes are any string so new server codes need no client change.
 * `pickups`, `crates`, `effects`, `stats` (result rows at the end of a run, each with an optional letter `grade` and `score`, G124) and `focus` (a marker id or null) are the optional snapshot fields; `room.host` and `room.token` are optional for older servers,
 * and so are `room.botSkill` (how well the AI seats play, G80) and `room.startLevel` (the retry start).
 */
const SERVER_SHAPES = Object.freeze({
  [SERVER_MESSAGES.ROOM]: (m) => isString(m.code) && isString(m.you) && isList(m.players, isRosterEntry)
    && m.players.some((player) => player.id === m.you) && isString(m.level) && isString(m.state)
    && (m.host === undefined || m.host === null || isString(m.host))
    && (m.token === undefined || m.token === null || isString(m.token))
    && (m.startLevel === undefined || isString(m.startLevel))
    && (m.botSkill === undefined || isString(m.botSkill))
    && (m.cutscene === undefined || isString(m.cutscene)),
  [SERVER_MESSAGES.ERROR]: (m) => isString(m.code),
  [SERVER_MESSAGES.PONG]: (m) => isFiniteNumber(m.c) && isFiniteNumber(m.s),
  [SERVER_MESSAGES.SNAPSHOT]: (m) => isFiniteNumber(m.tick) && isFiniteNumber(m.time) && isFiniteNumber(m.ack)
    && isString(m.state) && isFiniteNumber(m.wave) && isFiniteNumber(m.kills)
    && isList(m.players, isSnapshotPlayer) && isList(m.enemies, isSnapshotEnemy)
    && (m.pickups === undefined || isArray(m.pickups))
    && (m.level === undefined || isString(m.level))
    && (m.cleared === undefined || (isArray(m.cleared) && m.cleared.every(isString)))
    && (m.flow === undefined || m.flow === null || (isObject(m.flow) && isFiniteNumber(m.flow.progress)))
    && (m.focus === undefined || m.focus === null || isString(m.focus))
    && isOptionalList(m.crates, isSnapshotCrate) && isOptionalList(m.effects, isSnapshotEffect)
    && isOptionalList(m.stats, isSnapshotStat),
  [SERVER_MESSAGES.EVENT]: (m) => isString(m.name) && isObject(m.detail),
});

/**
 * Parses one server text frame. Returns the message object, or null when the frame is not
 * JSON, not an object, has an unknown `t`, or lacks the fields its type requires.
 */
export function parseServerMessage(data) {
  if (typeof data !== 'string') return null;
  let message;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(message) || !isString(message.t)) return null;
  const check = Object.hasOwn(SERVER_SHAPES, message.t) ? SERVER_SHAPES[message.t] : null;
  return check && check(message) ? message : null;
}
