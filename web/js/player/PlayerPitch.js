export const PLAYER_MAX_PITCH_DEGREES = 65;
export const PLAYER_MAX_PITCH = PLAYER_MAX_PITCH_DEGREES * (Math.PI / 180);

export function clampPlayerPitch(pitch, limit = PLAYER_MAX_PITCH) {
  const max = Math.min(limit, PLAYER_MAX_PITCH);
  return Math.min(max, Math.max(-max, pitch));
}
