/**
 * Strategy object that runs the game inside a Room.
 * The default does nothing, so rooms work as a lobby only; G8d plugs a
 * GameSession-backed subclass in through RoomServer's `createGame` option.
 * A game talks to players through `room.sendTo(playerId, message)` and `room.broadcast(message)`.
 */
export class RoomGame {
  /**
   * The room wants to switch from lobby to playing. Return false or throw to
   * refuse (e.g. the level failed to load); the room then stays in the lobby
   * and members get `start-failed`. The room is still in the lobby during
   * this call and becomes playing right after it succeeds.
   * @returns {boolean | void}
   */
  start(room) {
    return true;
  }

  /**
   * Is the game over (lost or won), so the team may regroup and play again? The room then calls
   * `end` and `startOver` and, once everyone is ready, `start` again on this same object.
   */
  get finished() {
    return false;
  }

  /**
   * The team regroups after a finished game (called right after `end`): the level its next `start`
   * plays. The default stays on the level the room was on.
   * @returns {string}
   */
  startOver(room) {
    return room.level;
  }

  /** One fixed simulation step while the room is playing. */
  tick(room, dt) {}

  /** A validated `input` message from a member of a playing room. */
  input(room, playerId, message) {}

  /** A validated `action` message from a member of a playing room. */
  action(room, playerId, message) {}

  /** A member's connection dropped during the game; the seat is held for a rejoin (the player stays). */
  memberAway(room, playerId) {}

  /**
   * The same player is back on a new connection: a held seat was taken back, or a seat whose old connection the
   * server had not seen close was taken over (then `memberAway` comes first, for the old connection).
   */
  memberBack(room, playerId) {}

  /** A member left, or a held seat expired; other members may remain. */
  memberLeft(room, playerId) {}

  /** The last member left and the room is being deleted. */
  end(room) {}
}
