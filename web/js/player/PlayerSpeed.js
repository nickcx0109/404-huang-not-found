/**
 * Walking speeds in m/s, shared by the browser's PlayerController and the server's movement check
 * (RemoteController), so both sides agree on how far a player may go. No three.js here: Node imports it.
 */
export const PLAYER_SPEED = Object.freeze({ walk: 4.5, sprint: 7.0 });

/**
 * A player counts as sprinting (and spends stamina) only while moving faster than this share of the
 * walking speed; standing still with Shift held costs nothing. The browser and the server use the same share.
 */
export const SPRINT_MIN_SPEED_SHARE = 0.6;
