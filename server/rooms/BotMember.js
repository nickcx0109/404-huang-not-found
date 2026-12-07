/**
 * The member behind an AI seat (G51). A Room member is anything with `send(message)` (the room knows nothing
 * about sockets), and this is the kind that never listens: the AI plays through the game's BotSquad, not
 * through messages, so everything the room sends it is dropped. `bot` marks it for the room.
 */
export class BotMember {
  bot = true;

  send() {}
}
