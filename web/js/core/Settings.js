import { EventBus } from './EventBus.js';

export const SETTINGS_KEY = '404.settings';
export const SENSITIVITY = Object.freeze({ min: 0.0005, max: 0.01, step: 0.0001 });
export const SETTINGS_DEFAULTS = Object.freeze({
  language: 'zh-TW',
  sensitivity: 0.0022,
  invertY: false,
  aimMode: 'toggle',
  masterVolume: 1,
  /** Effects start lower than the music (G132): with the music at about 80% of a shot (G129), 60% sounds right. */
  effectsVolume: 0.6,
  musicVolume: 1,
  quality: 'auto',
  /** AI teammates in a single-player run, 0..2 (G70). */
  aiTeammates: 0,
  /** The hero the person plays in single player ('A', 'B', 'C'), or null: not chosen (G73). */
  soloHero: null,
  /** How well single-player AI teammates play: a SkillProfile name (G74). */
  aiSkill: 'normal',
});

const between = (min, max) => value => Number.isFinite(value) && value >= min && value <= max;
const isVolume = between(0, 1);
const validators = new Map([
  ['language', value => ['zh-TW', 'en'].includes(value)],
  ['sensitivity', between(SENSITIVITY.min, SENSITIVITY.max)],
  ['invertY', value => typeof value === 'boolean'],
  ['aimMode', value => ['toggle', 'hold'].includes(value)],
  ['masterVolume', isVolume],
  ['effectsVolume', isVolume],
  ['musicVolume', isVolume],
  ['quality', value => ['auto', 'high', 'low'].includes(value)],
  ['aiTeammates', value => Number.isInteger(value) && value >= 0 && value <= 2],
  ['soloHero', value => value === null || ['A', 'B', 'C'].includes(value)],
  ['aiSkill', value => ['novice', 'normal', 'expert'].includes(value)],
]);

/** Validated preferences with a Storage-compatible adapter and per-setting change events. */
export class Settings {
  #values = { ...SETTINGS_DEFAULTS };
  #events = new EventBus();

  constructor(store = null) {
    this.store = store;
    try {
      const saved = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null');
      for (const [key, isValid] of validators) {
        if (isValid(saved?.[key])) this.#values[key] = saved[key];
      }
    } catch {
      // Unavailable storage or malformed JSON: use defaults.
    }
  }

  static browser() {
    try {
      return new Settings(globalThis.localStorage);
    } catch {
      return new Settings();
    }
  }

  get(key) { return this.#values[key]; }

  onChange(key, listener) { return this.#events.on(key, listener); }

  set(key, value) {
    if (!validators.get(key)?.(value) || this.#values[key] === value) return false;
    this.#values[key] = value;
    try {
      this.store?.setItem(SETTINGS_KEY, JSON.stringify(this.#values));
    } catch {
      // Keep live preferences even when persistence is blocked.
    }
    this.#events.emit(key, value);
    return true;
  }
}
