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
   * Is the game over (lost or won), so the team may regroup and play the level again? The room
   * then calls `end` and, once everyone is ready, `start` again on this same object.
   */
  get finished() {
    return false;
  }

  /** One fixed simulation step while the room is playing. */
  tick(room, dt) {}

  /** A validated `input` message from a member of a playing room. */
  input(room, playerId, message) {}

  /** A validated `action` message from a member of a playing room. */
  action(room, playerId, message) {}

  /** A member's connection dropped during the game; the seat is held for a rejoin (the player stays). */
  memberAway(room, playerId) {}

  /** A held seat was taken back by the same player on a new connection. */
  memberBack(room, playerId) {}

  /** A member left, or a held seat expired; other members may remain. */
  memberLeft(room, playerId) {}

  /** The last member left and the room is being deleted. */
  end(room) {}
}
