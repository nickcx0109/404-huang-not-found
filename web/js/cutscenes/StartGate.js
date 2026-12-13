/**
 * Whether the stand-alone cutscene page may play at once instead of waiting on 「點一下播放」.
 *
 * The gate exists for a page nobody has clicked yet (a hand-opened address has no user activation, so sound would be
 * refused). The single-player 「開始」 button is different: the player just clicked, and the browser keeps that click
 * as user activation across the same-site navigation to cutscene.html, so the opening can play straight away.
 * That page is recognisable by where it sends the player afterwards: `next` is this site's own `index.html`
 * with `play=1`, and not an online room (`server=`).
 *
 * Hand-opened pages, a chosen starting shot (`at`) or a frozen frame (`freeze`) and every online address keep the gate.
 *
 * @param {URL|string} page  the address of the cutscene page (location.href)
 * @returns {boolean}  true when the click gate can be left out
 */
export function playsWithoutClickGate(page) {
  const here = new URL(page);
  const params = here.searchParams;
  if (!params.get('name') || params.has('at') || params.has('freeze')) return false;
  const raw = params.get('next');
  if (!raw) return false;
  let next;
  try { next = new URL(raw, here); } catch { return false; }
  return next.origin === here.origin && next.pathname === new URL('index.html', here).pathname &&
    next.searchParams.get('play') === '1' && !next.searchParams.has('server');
}
