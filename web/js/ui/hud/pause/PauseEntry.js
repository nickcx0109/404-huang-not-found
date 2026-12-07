/** One extra button on the pause screen. Subclasses say what activating it does. */
export class PauseEntry {
  constructor(id, labelKey) {
    if (new.target === PauseEntry) throw new TypeError('PauseEntry is abstract');
    this.id = id;
    this.labelKey = labelKey;
  }

  /** @param {EventBus|null} events */
  activate(events) { throw new Error(`${this.constructor.name} must implement activate`); }

  /** Whether the button can be pressed now, given the HUD's status (G74); always, unless a subclass says otherwise. */
  enabled(status) { return true; }
}

/** An entry that only announces its event on the bus. */
export class EventPauseEntry extends PauseEntry {
  constructor(id, labelKey, eventName) {
    super(id, labelKey);
    this.eventName = eventName;
  }

  activate(events) { events?.emit(this.eventName); }
}
