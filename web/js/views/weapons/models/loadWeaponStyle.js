export const WEAPON_STYLE_URL = '../art/style/chapters/weapons.json';

const pendingStyles = new Map();

/** Share the style request when the held and ground models load in the same run. */
export function loadWeaponStyle(url = WEAPON_STYLE_URL) {
  if (!pendingStyles.has(url)) {
    const pending = fetch(url, { cache: 'no-store' }).then(response => {
      if (!response.ok) throw new Error('Cannot load weapon style ' + url + ' (HTTP ' + response.status + ')');
      return response.json();
    }).finally(() => pendingStyles.delete(url));
    pendingStyles.set(url, pending);
  }
  return pendingStyles.get(url);
}
