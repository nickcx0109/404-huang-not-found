/** Writes the forward direction for a yaw and pitch in radians (yaw 0 looks toward -Z). */
export function writeAimDirection(direction, yaw, pitch) {
  const cosPitch = Math.cos(pitch);
  direction.x = -Math.sin(yaw) * cosPitch;
  direction.y = Math.sin(pitch);
  direction.z = -Math.cos(yaw) * cosPitch;
}
