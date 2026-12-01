import { EVENTS } from '../game/events.js';

/**
 * Turns the local controller's stamina on for a run of the game: sprinting now costs stamina, and
 * running dry tells the rest of the game (the gasp sound) through the event bus. Without it (the plain
 * walk-through) the controller sprints as long as Shift is held. dispose() puts that back.
 */
export class StaminaCues {
  constructor(controller, events, ownerId) {
    this.controller = controller;
    controller.limitSprint = true;
    controller.stamina.reset();
    controller.onExhausted = () => events.emit(EVENTS.PLAYER_EXHAUSTED, { ownerId });
  }

  /** Nothing to do per frame; App's view list calls it on every entry. */
  update() {}

  dispose() {
    this.controller.limitSprint = false;
    this.controller.onExhausted = null;
  }
}
