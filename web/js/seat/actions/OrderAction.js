/** Shared by the server (SessionRoomGame) and single-player AI seats (G70). */
import { ActionHandler } from './ActionHandlers.js';

/**
 * `order` (G79): a person tells the room's AI teammates follow me <-> hold here. The seat's `squadOrder` (the
 * server's RoomSquadOrder) decides whether it counts; a seat without one (single player's AI seats, which never
 * send it) ignores it.
 */
export class OrderAction extends ActionHandler {
  constructor() { super('order'); }
  handle(seat) { seat.squadOrder?.toggle(seat); }
}
