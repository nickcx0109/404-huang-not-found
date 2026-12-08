import { PLAYER_SPEED } from '../player/PlayerSpeed.js';
import { Stamina, STAMINA } from '../player/Stamina.js';

/**
 * Plays one seat with a BotCommand, through exactly the messages a browser sends (G50, docs/tech/NETWORK.md):
 * every step an `input` with the position the keys walked to, the view and the sprint flag, then the
 * `action`s for the buttons pressed. Like the browser it works out its own walk (walking or sprinting speed,
 * its own stamina bar) and the receiving side — RemoteController on the server — checks the distance, the
 * walls and the stamina as it would for anyone. The position it starts each step from is the one the game
 * accepted last (`pose`), as a browser takes the server's correction.
 *
 * `link` is where the messages go: { input(message), action(message), now() } (now: server clock in ms).
 */
export class BotSeat {
  /**
   * @param {{x: number, y?: number, z: number, speedMultiplier?: number}} pose  the seat's accepted position
   * @param {{input(message: object): void, action(message: object): void, now(): number}} link
   * @param {{viewDelayMs?: number}} [options]  viewDelayMs: the bot sees zombies where they are now, while a
   *   browser draws them this much in the past, so shots carry `at` this far ahead to make the server's shot
   *   rewind land on the present
   */
  constructor(pose, link, { viewDelayMs = 100 } = {}) {
    this.pose = pose;
    this.link = link;
    this.viewDelayMs = viewDelayMs;
    this.stamina = new Stamina(STAMINA);
    this.seq = 0;
    /** Whether the last `revive` action said the key is held (sent only when it changes, like the browser). */
    this.reviving = false;
  }

  /** Sends one step of `command`, `dt` seconds long. */
  send(command, dt) {
    const pose = this.pose;
    const direction = command.worldDirection(command.yaw);
    const moving = direction.x !== 0 || direction.z !== 0;
    const sprint = moving && command.sprint && command.forward && this.stamina.canSprint;
    const speed = (sprint ? PLAYER_SPEED.sprint : PLAYER_SPEED.walk) * (pose.speedMultiplier ?? 1);
    this.stamina.update(dt, sprint);
    this.link.input({
      t: 'input', seq: ++this.seq,
      x: pose.x + direction.x * speed * dt, y: pose.y ?? 0, z: pose.z + direction.z * speed * dt,
      yaw: command.yaw, pitch: command.pitch, sprint,
    });
    if (command.switchTo !== null) this.link.action({ t: 'action', kind: 'switch', index: command.switchTo });
    if (command.reload) this.link.action({ t: 'action', kind: 'reload' });
    if (command.fire) this.link.action({ t: 'action', kind: 'fire', at: this.link.now() + this.viewDelayMs });
    if (command.secondary) this.link.action({ t: 'action', kind: 'secondary' });
    if (command.revive !== this.reviving) {
      this.reviving = command.revive;
      this.link.action({ t: 'action', kind: 'revive', holding: this.reviving });
    }
    if (command.interact) this.pressInteract();
  }

  /** E asks for both, like the browser's PlayerCombat: whatever is there (a gun, the car) answers. */
  pressInteract() {
    this.link.action({ t: 'action', kind: 'pickup' });
    this.link.action({ t: 'action', kind: 'board' });
  }
}
