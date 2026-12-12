import { LevelFlow } from './LevelFlow.js';
import { EVENTS } from '../game/events.js';
import { travelTo } from './travelTo.js';
import { zhTW } from '../i18n/locales/zh-TW.js';

// Connects LevelFlow to the running page: the E key, the on-screen prompt, hiding a cleared
// block, loading the next level, and remembering cleared blocks for the browser session.
//
// A level without exits gets nothing at all: no listeners, no DOM, no per-frame work.
//
// Contract for whoever builds a block: its visible prop must be bound to the block's
// collider and keep its meshes out of the static batch (userData.dynamic = true), otherwise
// it cannot be hidden when the block is cleared.
const STORE_KEY = 'level-flow:cleared';

/** Set-like store kept in sessionStorage; falls back to memory where storage is unavailable. */
function sessionSet() {
  let saved = [];
  try {
    saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) || '[]');
  } catch (error) {
    saved = [];
  }
  const keys = new Set(Array.isArray(saved) ? saved : []);
  return {
    has: (key) => keys.has(key),
    add: (key) => {
      keys.add(key);
      try {
        window.sessionStorage.setItem(STORE_KEY, JSON.stringify(Array.from(keys)));
      } catch (error) {
        // private mode or a full store: the block is still cleared until the page reloads
      }
    },
  };
}

/** Forgets every block cleared so far: a run that starts the story over finds them standing again (G106). */
export function forgetClearedBlocks() {
  try {
    window.sessionStorage.removeItem(STORE_KEY);
  } catch (error) {
    // no storage: nothing was remembered either
  }
}

/**
 * Hides the props bound to a removed block (PropFactory marks each prop root with the id of the
 * collider it is bound to). Props that merely stand inside the block's box are left alone.
 */
export function hideVisuals(root, box) {
  root.children.forEach((object) => {
    if (object.userData.propName && object.userData.collider === box.id) object.visible = false;
  });
}

function createPrompt() {
  const element = document.createElement('div');
  element.className = 'flow-prompt';
  element.hidden = true;
  element.innerHTML = '<span class="flow-prompt__text"></span><i class="flow-prompt__bar"><b></b></i>';
  element.querySelector('span').textContent = zhTW['prompt.clearWay'];
  document.body.appendChild(element);
  const bar = element.querySelector('b');
  return {
    show(status) {
      element.hidden = !status;
      if (status) bar.style.width = Math.round(status.progress * 100) + '%';
    },
    remove: () => element.remove(),
  };
}

/** With gameplay on (?play=1) the HUD draws the prompt; this only tells it what to show. */
function createHudPrompt(events) {
  const id = 'level-flow';
  let shown = null;
  return {
    show(status) {
      // A locked block shows why it cannot be cleared, without the line that fills up.
      const progress = status ? (status.note ? null : status.progress) : null;
      const now = status ? (status.note ?? progress) : null;
      if (now === shown) return;
      shown = now;
      events.emit(EVENTS.PROMPT_CHANGED, status ? { id, key: status.note ?? 'prompt.clearWay', progress } : { id, text: null });
    },
    remove() {},
  };
}

/**
 * @param {App} app  after its level, collision and player exist
 * @returns {{update: (dt: number) => void, flow: LevelFlow, dispose: () => void}|null}
 */
export function installLevelFlow(app) {
  const flow = new LevelFlow({
    level: app.level,
    collision: app.built.collision,
    player: app.player,
    store: sessionSet(),
    navigate: (target, from) => travelTo(app, target, from),
    // Only a running game has an objective that can lock a block; the scene viewer has none.
    lock: (exitId) => app.game?.objective?.exitLock?.(exitId) ?? null,
  });
  const from = new URLSearchParams(window.location.search).get('from');
  // A floor with only a one-way arrival still puts the player there; it needs nothing else.
  if (flow.exits.length === 0) {
    if (from) flow.arriveFrom(from);
    return null;
  }

  flow.remembered.forEach((box) => hideVisuals(app.built.root, box));
  flow.onCleared = (box) => {
    hideVisuals(app.built.root, box);
    // The zombies' path grid still holds the box as a wall: forget it so the cleared way is used.
    app.game?.context.pathFinder?.invalidate();
  };
  app.mode?.levelFlowReady?.();

  if (from) flow.arriveFrom(from);

  let holding = false;
  const onKeyDown = (event) => { if (event.code === 'KeyE') holding = true; };
  const onKeyUp = (event) => { if (event.code === 'KeyE') holding = false; };
  const onBlur = () => { holding = false; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const prompt = app.mode ? createHudPrompt(app.events) : createPrompt();
  return {
    flow,
    update(dt) {
      if (app.mode?.updateLevelFlow) {
        app.mode.updateLevelFlow(dt, holding && app.player.locked);
        flow.cancelInteraction();
        prompt.show(null);
        return;
      }
      // The game mode decides (dead, downed, reviving, not started).
      const blocked = app.mode?.blocksLevelFlow() ?? false;
      if (blocked) {
        flow.cancelInteraction();
        prompt.show(null);
        return;
      }
      prompt.show(flow.update(dt, holding && app.player.locked));
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      prompt.remove();
    },
  };
}
