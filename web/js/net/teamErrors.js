import { I18n } from '../i18n/I18n.js';

/**
 * What the player reads for each server `error` code (docs/tech/NETWORK.md) and for the
 * connection problems the client finds itself. Unknown codes fall back to a generic line.
 */
export function teamErrorText(code, i18n = I18n.default) {
  const key = 'error.' + code;
  const translated = i18n.t(key);
  if (translated !== key) return translated;
  return i18n.t('error.generic', { code: String(code) });
}
