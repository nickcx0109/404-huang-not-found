/**
 * The team room's AI skill (G80) in the shape a SettingChoicePicker reads and writes (`get` / `set` of one key), so the
 * single-player SkillPicker can show it. The value is the room's: `show` takes what the server announced
 * (room.botSkill), and `set` only asks for a level (the handler sends `bot-skill`) without changing what is shown;
 * the server's next `room` message does that, for every browser at once.
 */
export class RoomSkillChoice {
  static DEFAULT = 'normal';

  /** @param {string[]} levels  the levels a picker may ask for (SkillPicker.LEVELS) */
  constructor(levels) {
    this.levels = levels;
    this.value = RoomSkillChoice.DEFAULT;
    this.locked = false;
    /** @type {((level: string) => void)|null} */
    this.handler = null;
  }

  /** Takes the room's level; anything unknown (an older server sends none) reads as the default. Returns true when it changed. */
  show(level) {
    const next = this.levels.includes(level) ? level : RoomSkillChoice.DEFAULT;
    if (next === this.value) return false;
    this.value = next;
    return true;
  }

  get() {
    return this.value;
  }

  /** A picker button was pressed: ask for `level` (a known one, different from the room's); returns what is shown. */
  set(key, level) {
    if (!this.locked && this.levels.includes(level) && level !== this.value) this.handler?.(level);
    return this.value;
  }
}
