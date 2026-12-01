import { EventBus } from './EventBus.js';
import { PlayerName, PLAYER_NAME_MAX } from '../net/PlayerName.js';

export const PROFILE_KEY = '404.player-profile';
export const PLAYER_TAG_LENGTH = 4;
export const PLAYER_TAG_PATTERN = /^\d{4}$/;
export const DISPLAY_ID_PATTERN = new RegExp(`^.{1,${PLAYER_NAME_MAX}}#\\d{${PLAYER_TAG_LENGTH}}$`);

/**
 * Player identity remembered across visits: a normalized name (reusing PlayerName rules and
 * legacy `net:player-name` storage) paired with a persistent 4-digit numeric suffix (`NAME#1234`).
 * All storage access is guarded so private windows or blocked storage still work in-memory.
 */
export class PlayerProfile {
  #name = '';
  #tag = '0000';
  #events = new EventBus();

  /**
   * @param {{getItem(key: string): string|null, setItem(key: string, value: string): void}|null} storage
   * @param {{key?: string, nameKey?: string, fallback?: string, random?: () => number}} [options]
   */
  constructor(storage = null, { key = PROFILE_KEY, nameKey = 'net:player-name', fallback = 'PLAYER', random = Math.random } = {}) {
    this.storage = storage;
    this.key = key;
    this.fallback = fallback;
    this._names = new PlayerName(storage, { key: nameKey, fallback });

    const saved = this._readSaved();
    const savedName = PlayerName.normalize(saved?.name ?? '');
    const legacyName = savedName ? '' : this._names.load();
    this.#name = savedName || legacyName;

    const hasValidTag = PlayerProfile.isValidTag(saved?.tag);
    this.#tag = hasValidTag ? saved.tag : PlayerProfile.generateTag(random);

    if (!hasValidTag || (legacyName && !savedName)) {
      this._persistProfile();
    }
  }

  static browser(options = {}) {
    let storage = null;
    try {
      storage = globalThis.localStorage ?? null;
    } catch {
      storage = null;
    }
    return new PlayerProfile(storage, options);
  }

  static normalizeName(text) {
    return PlayerName.normalize(text);
  }

  static isValidTag(tag) {
    return typeof tag === 'string' && PLAYER_TAG_PATTERN.test(tag);
  }

  static isValidDisplayId(text) {
    return typeof text === 'string' && DISPLAY_ID_PATTERN.test(text.trim());
  }

  static generateTag(random = Math.random) {
    const raw = Number(random());
    const clamped = Number.isFinite(raw) ? Math.min(0.999999999999, Math.max(0, raw)) : 0;
    return String(Math.floor(clamped * 10 ** PLAYER_TAG_LENGTH)).padStart(PLAYER_TAG_LENGTH, '0');
  }

  static formatDisplayId(name, tag) {
    const normalized = PlayerName.normalize(name);
    if (!normalized || !PlayerProfile.isValidTag(tag)) return '';
    return `${normalized}#${tag}`;
  }

  get name() { return this.#name; }
  get tag() { return this.#tag; }
  get hasName() { return this.#name.length > 0; }
  get displayId() { return this.#name ? `${this.#name}#${this.#tag}` : ''; }

  /** Formats `text` (or the current name / fallback) with this profile's 4-digit tag. */
  format(text = this.#name) {
    const effective = PlayerName.normalize(text) || this.#name || this.fallback;
    return `${effective}#${this.#tag}`;
  }

  /**
   * Saves a non-empty normalized name and keeps the 4-digit tag stable.
   * Returns false without modifying stored state when `text` is blank.
   */
  setName(text) {
    const normalized = PlayerName.normalize(text);
    if (!normalized) return false;
    const changed = normalized !== this.#name;
    this.#name = normalized;
    this._names.use(normalized);
    this._persistProfile();
    if (changed) {
      this.#events.emit('change', { name: this.#name, tag: this.#tag, displayId: this.displayId });
    }
    return true;
  }

  /**
   * Resolves a name for online play: remembers a typed non-empty name, otherwise falls back
   * to the saved name or default fallback, always paired with this profile's `#1234` tag.
   */
  resolve(text = this.#name) {
    const normalized = PlayerName.normalize(text);
    if (normalized) {
      this.setName(normalized);
      return { name: this.#name, tag: this.#tag, displayId: this.displayId };
    }
    const effective = this.#name || this.fallback;
    return { name: effective, tag: this.#tag, displayId: `${effective}#${this.#tag}` };
  }

  onChange(listener) {
    return this.#events.on('change', listener);
  }

  _readSaved() {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  _persistProfile() {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ name: this.#name, tag: this.#tag }));
    } catch {
      // Blocked or full storage: keep working in-memory for this visit.
    }
  }
}
