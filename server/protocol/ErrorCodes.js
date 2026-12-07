/** `code` values of the server's `error` message (docs/tech/NETWORK.md). */
export const ErrorCode = Object.freeze({
  NO_ROOM: 'no-room',
  FULL: 'full',
  STARTED: 'started',
  BAD_MESSAGE: 'bad-message',
  BAD_LEVEL: 'bad-level',
  NOT_HOST: 'not-host',
  START_FAILED: 'start-failed',
  HERO_TAKEN: 'hero-taken',
  NOT_PICKING: 'not-picking',
  /** `regroup` while the team's game is still being played. */
  NOT_OVER: 'not-over',
  /** `ready` while the team is not regrouping. */
  NOT_REGROUPING: 'not-regrouping',
  /** `start` while the team regroups: everyone says ready instead. */
  REGROUPING: 'regrouping',
  /** `remove-bot` for a seat that is not an AI teammate. */
  NOT_BOT: 'not-bot',
  /** `create` while the server already holds its most rooms (`maxRooms`). */
  SERVER_BUSY: 'server-busy',
  SERVER_ERROR: 'server-error',
});
