/** Whether a gameplay shortcut may run in the current browser mode. */
export function allowsGameplayKey(code, { play, debug, pointerLocked }) {
  if (play && !pointerLocked) return false;
  if (code === 'KeyB') return Boolean(debug);
  return code === 'KeyF';
}
