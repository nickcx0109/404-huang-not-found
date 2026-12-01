import { EventBus } from '../core/EventBus.js';
import { zhTW } from './locales/zh-TW.js';
import { en } from './locales/en.js';

export const SUPPORTED_LOCALES = Object.freeze(['zh-TW', 'en']);
export const DEFAULT_LOCALE = 'zh-TW';

/**
 * Internationalization provider supporting locale switching, fallback lookups,
 * parameter interpolation, and observer subscriptions.
 */
export class I18n {
  static #default = null;

  #locale;
  #fallback;
  #dictionaries;
  #events = new EventBus();

  constructor({
    locale = DEFAULT_LOCALE,
    fallback = DEFAULT_LOCALE,
    dictionaries = { 'zh-TW': zhTW, en },
  } = {}) {
    this.#locale = locale;
    this.#fallback = fallback;
    this.#dictionaries = { ...dictionaries };
  }

  static get default() {
    if (!I18n.#default) {
      I18n.#default = new I18n();
    }
    return I18n.#default;
  }

  static set default(instance) {
    I18n.#default = instance;
  }

  get locale() {
    return this.#locale;
  }

  get fallback() {
    return this.#fallback;
  }

  get availableLocales() {
    return Object.keys(this.#dictionaries);
  }

  setLocale(locale) {
    if (!this.#dictionaries[locale] || this.#locale === locale) return false;
    this.#locale = locale;
    this.#events.emit('change', locale);
    return true;
  }

  onChange(listener) {
    return this.#events.on('change', listener);
  }

  t(key, params = {}) {
    let template = this.#dictionaries[this.#locale]?.[key];
    if (template === undefined || template === null) {
      template = this.#dictionaries[this.#fallback]?.[key];
    }
    if (template === undefined || template === null) {
      template = key;
    }
    if (typeof template !== 'string') {
      return String(template ?? key);
    }
    if (!params || Object.keys(params).length === 0) {
      return template;
    }
    return template.replace(/\{(\w+)\}/g, (match, paramKey) => {
      return paramKey in params ? String(params[paramKey]) : match;
    });
  }

  bindSettings(settings) {
    if (!settings) return () => {};
    const current = settings.get('language');
    if (current && this.#dictionaries[current]) {
      this.setLocale(current);
    }
    return settings.onChange('language', next => this.setLocale(next));
  }
}
