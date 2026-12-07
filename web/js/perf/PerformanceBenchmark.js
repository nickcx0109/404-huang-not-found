import { FrameTimeStats } from '../core/FrameTimeStats.js';
import { clampFrameTime } from '../core/frameTime.js';
import { RemoteEnemyViews } from '../play/RemoteEnemyViews.js';
import { TeammateBenchLoad } from './TeammateBenchLoad.js';

const ZOMBIES = 40;
const MAX_ZOMBIES = 80;
const COLUMNS = 8;
const WARMUP_MS = 3000;
const SAMPLE_MS = 20000;

/** A fixed rendering workload using the production scene, postprocessing and zombie views. */
export class PerformanceBenchmark {
  constructor(app) {
    this.app = app;
    this.stats = new FrameTimeStats();
    this.views = new RemoteEnemyViews(app.scene, app.style);
    // ?zombies=60 measures a bigger crowd; the default stays the same so old numbers still compare.
    const asked = Number(new URLSearchParams(globalThis.location?.search ?? '').get('zombies'));
    this.zombies = Number.isInteger(asked) && asked >= 1 && asked <= MAX_ZOMBIES ? asked : ZOMBIES;
    // ?teammates=2 adds a hidden single-player session with AI teammates and times their BotSquad steps (G78).
    const mates = Number(new URLSearchParams(globalThis.location?.search ?? '').get('teammates'));
    const teammates = Number.isInteger(mates) && mates >= 1 && mates <= TeammateBenchLoad.MAX ? mates : 0;
    this.load = teammates > 0 ? new TeammateBenchLoad({ level: app.level, collision: app.built.collision, count: teammates }) : null;
  }

  start() {
    const { app } = this;
    const spawn = app.level.spawns.players[0];
    const yaw = (spawn.yaw || 0) * Math.PI / 180;
    app.camera.position.set(spawn.x, 2.5, spawn.z);
    app.camera.rotation.set(-8 * Math.PI / 180, yaw, 0, 'YXZ');
    app.hud.setStartVisible(false);
    this.views.update(Array.from({ length: this.zombies }, (_, index) => {
      const side = (index % COLUMNS - (COLUMNS - 1) / 2) * 0.95;
      const depth = 6 + Math.floor(index / COLUMNS) * 1.1;
      return {
        id: index,
        type: 'walker',
        x: spawn.x + side * Math.cos(yaw) - depth * Math.sin(yaw),
        z: spawn.z - side * Math.sin(yaw) - depth * Math.cos(yaw),
        yaw: yaw + Math.PI,
      };
    }));

    let firstFrame;
    let previousFrame;
    let sampling = false;
    const frame = (now) => {
      try {
        firstFrame ??= now;
        const time = (now - firstFrame) / 1000;
        if (previousFrame !== undefined && previousFrame - firstFrame >= WARMUP_MS) {
          if (!sampling) {
            sampling = true;
            this.load?.startSampling();
          }
          this.stats.record(now - previousFrame, app.stats.calls);
          if (this.stats.elapsedMs >= SAMPLE_MS) {
            window.__benchmark = {
              zombies: this.views.views.size,
              pixelRatio: app.stats.pixelRatio,
              ...this.stats.summary(),
              ...(this.load ? { teammates: this.load.summary() } : {}),
            };
            return;
          }
        }
        const dt = clampFrameTime((now - (previousFrame ?? now)) / 1000, 0.05);
        this.load?.update(dt);
        app.atmosphere.update(dt, time);
        app.built.update(time);
        app._render(time);
        previousFrame = now;
        window.__ready = true;
        requestAnimationFrame(frame);
      } catch (error) {
        window.__error = error.message;
        app.hud.showError(error.message);
      }
    };
    requestAnimationFrame(frame);
  }
}
