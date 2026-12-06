/**
 * A PausePolicy that never pauses the sound (same `paused(locked)` interface). Online play does not
 * stop when the mouse is freed (Esc only opens the menu), so the music and effects must go on.
 */
export class NeverPausePolicy {
  paused() {
    return false;
  }
}
