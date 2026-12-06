/**
 * How far above or below its own feet a zombie can land a melee hit (metres).
 * A zombie is 1.8 m tall and cannot climb. Boxes up to about 1 m are low enough for it to claw at
 * someone standing on top; the taller ones in the levels (1.1 m and up) are out of reach, so a
 * player has to climb onto them on purpose. `up` is the limit for a target standing higher,
 * `down` for one standing lower (a zombie on an upper floor above a player below).
 */
export const ATTACK_REACH_SETTINGS = Object.freeze({
  up: 1,
  down: 1,
});
