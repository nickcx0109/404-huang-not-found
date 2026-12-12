/**
 * PropSetCatalog: which prop sets exist, and the one place that loads them.
 *
 * A level lists the sets it uses in its "propSets" (like "manifests" for models); App asks the
 * catalog to import just those before it builds the level's PropFactory. A chapter's set modules
 * are therefore never downloaded on another chapter's page. Adding a set is one `entry(...)` line
 * (or a new catalog); nothing here switches on a chapter or a prop name.
 *
 * This file has no rendering dependency: the modules are imported through the loaders that
 * each entry carries, so it can be tested without Three.js.
 */

/** Raised when a level asks for a prop set the catalog does not have, or one that fails to load. */
export class PropSetError extends Error {
  /**
   * @param {string} message
   * @param {object} [details]
   * @param {string} [details.id]     the prop set id concerned
   * @param {string} [details.level]  the level that asked for it
   * @param {Error} [details.cause]
   */
  constructor(message, details = {}) {
    super(message, details.cause ? { cause: details.cause } : undefined);
    this.name = 'PropSetError';
    this.id = details.id ?? null;
    this.level = details.level ?? null;
  }
}

export class PropSetCatalog {
  /**
   * @param {Array<{id: string, load: () => Promise<Function>}>} entries  in registration order;
   *   `load` resolves to the PropSet subclass (its static `id` must equal the entry's id)
   */
  constructor(entries) {
    this._entries = new Map();
    for (const entry of entries) {
      if (this._entries.has(entry.id)) throw new TypeError('Prop set "' + entry.id + '" is in the catalog twice');
      this._entries.set(entry.id, entry);
    }
    /** factory class -> ids already registered with it, so a repeated install adds nothing twice */
    this._installed = new WeakMap();
  }

  /** The prop sets that ship with the game, in the order they have always been registered. */
  static standard() {
    const set = (id, file, name) => ({ id, load: () => import(file).then((module) => module[name]) });
    return new PropSetCatalog([
      set('common', './CommonProps.js', 'CommonProps'),
      set('ch1', './Ch1Props.js', 'Ch1Props'),
      set('ch2', './Ch2Props.js', 'Ch2Props'),
      set('ch3', './Ch3Props.js', 'Ch3Props'),
      set('ch3_access', './Ch3AccessProps.js', 'Ch3AccessProps'),
    ]);
  }

  has(id) {
    return this._entries.has(id);
  }

  ids() {
    return Array.from(this._entries.keys());
  }

  /**
   * The ids to load, in catalog order and without repeats. `null` or `undefined` (a level that
   * does not say) means every set.
   * @param {string[]|null|undefined} wanted
   * @param {string} [level]  level name, for the error message
   * @throws {PropSetError} when an id is not in the catalog
   */
  resolve(wanted, level) {
    if (wanted === null || wanted === undefined) return this.ids();
    const unknown = wanted.filter((id) => !this._entries.has(id));
    if (unknown.length > 0) {
      throw new PropSetError(
        'Level "' + (level || '?') + '" needs prop set "' + unknown[0] + '", which is not registered. ' +
          'Known prop sets: ' + this.ids().join(', ') + '.',
        { id: unknown[0], level }
      );
    }
    const asked = new Set(wanted);
    return this.ids().filter((id) => asked.has(id));
  }

  /**
   * Imports the wanted sets (in parallel) and registers them with `factoryClass` in catalog
   * order. Safe to call again: a set is registered at most once per factory class.
   * @param {{registerSet: Function}} factoryClass  PropFactory (anything PropSet.registerWith accepts)
   * @param {string[]|null|undefined} wanted
   * @param {string} [level]
   * @returns {Promise<string[]>} the ids this level uses
   */
  async install(factoryClass, wanted, level) {
    const ids = this.resolve(wanted, level);
    const done = this._installed.get(factoryClass) || new Set();
    this._installed.set(factoryClass, done);
    const fresh = ids.filter((id) => !done.has(id));
    const sets = await Promise.all(fresh.map((id) => this._load(id, level)));
    sets.forEach((propSet, i) => {
      propSet.registerWith(factoryClass);
      done.add(fresh[i]);
    });
    return ids;
  }

  async _load(id, level) {
    let propSet;
    try {
      propSet = await this._entries.get(id).load();
    } catch (error) {
      throw new PropSetError('Prop set "' + id + '" failed to load: ' + error.message, { id, level, cause: error });
    }
    if (!propSet || typeof propSet.registerWith !== 'function' || propSet.id !== id) {
      throw new PropSetError(
        'Prop set "' + id + '" did not load as a PropSet with that id (got ' + (propSet && propSet.id) + ').',
        { id, level }
      );
    }
    return propSet;
  }
}
