import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { HeldWeaponDriver } from '../web/js/views/weapons/views/HeldWeaponDriver.js';
import { RevolverView } from '../web/js/views/weapons/views/RevolverView.js';
import { ShotgunView } from '../web/js/views/weapons/views/ShotgunView.js';
import { LoadoutHolder } from '../web/js/weapons/LoadoutHolder.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';

const silent = { fire: () => null };

function setup(Gun, View) {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const holder = new LoadoutHolder('me', events);
  const gun = holder.add(new Gun(silent));
  holder.add(new StarterPistol(silent));
  const view = new View({ applyPose() {} });
  let held = null;
  const driver = new HeldWeaponDriver(events, 'me', holder, {
    equip(id) {
      held?.finishReload(true);
      held = id === gun.id ? view : null;
      held?.equip();
    },
    fire: () => held?.fire(true),
    reload: seconds => held?.reload(seconds, true) ?? false,
    loadRound: () => held?.loadRound() ?? false,
    finishReload: interrupted => held?.finishReload(interrupted),
    showProgress() {},
  });
  return {
    gun, holder, view, ctx,
    advanceTo(time) {
      ctx.time = time;
      holder.update(0, ctx);
      driver.update(time);
    },
  };
}

for (const [Gun, View, roundChannel] of [
  [Revolver, RevolverView, 'cylinder.rot.z'],
  [Shotgun, ShotgunView, 'gun.pos.x'],
]) {
  test(`${Gun.name}: an open pose, a motion per loaded round, then a close after the final round`, () => {
    const { gun, view, ctx, advanceTo } = setup(Gun, View);
    gun.ammo = gun.magazine - 2;
    assert.equal(gun.reload(ctx), true);
    advanceTo(0);
    assert.equal(view.update(0, 0)['gun.rot.z'], 0);
    const open = view.update(0.24, 0);
    assert.ok(open['gun.rot.z'] < -0.5);
    const first = gun.openSeconds + gun.roundSeconds;
    advanceTo(first - 0.01);
    assert.equal(view.update(0.2, 0)[roundChannel], open[roundChannel]);

    for (const detail of [
      { ownerId: 'teammate', weaponId: gun.id },
      { ownerId: 'me', weaponId: 'pistol' },
    ]) ctx.events.emit(EVENTS.ROUND_LOADED, detail);
    assert.equal(view.update(0.2, 0)[roundChannel], open[roundChannel]);

    advanceTo(first);
    assert.ok(view.update(0.055, 0)[roundChannel] > 0);
    assert.equal(view.update(0.2, 0)[roundChannel], open[roundChannel]);
    advanceTo(first + gun.roundSeconds);
    assert.equal(gun.reloading, false);
    assert.ok(view.update(0.055, 0)[roundChannel] > 0, 'completion preserves the final round motion');
    const closing = view.update(0.24, 0)['gun.rot.z'];
    assert.ok(closing < 0 && closing > open['gun.rot.z']);
    view.update(0.24, 0);
    assert.equal(view.state, view.states.idle);
  });
}

test('round cues before the first render are queued and played separately', () => {
  const { gun, view, ctx, advanceTo } = setup(Shotgun, ShotgunView);
  gun.ammo = 2;
  gun.reload(ctx);
  advanceTo(gun.openSeconds + 2 * gun.roundSeconds);
  assert.equal(gun.ammo, 4);
  assert.ok(view.update(0.24 + 0.055, 0)['gun.pos.x'] > 0, 'first shell');
  assert.ok(view.update(0.18, 0)['gun.pos.x'] > 0, 'second shell');
  assert.equal(view.update(0.18, 0)['gun.pos.x'], 0, 'waiting for the next cue');
});

test('firing after a round interrupts the animation and never plays the queued motion', () => {
  const { gun, view, ctx, advanceTo } = setup(Revolver, RevolverView);
  gun.ammo = 0;
  gun.reload(ctx);
  advanceTo(0);
  view.update(0.24, 0);
  assert.equal(gun.fire(ctx), false);
  assert.equal(view.state, view.states.reload);
  advanceTo(gun.openSeconds + gun.roundSeconds);
  assert.ok(view.update(0.055, 0)['cylinder.rot.z'] > 0);
  assert.equal(gun.fire(ctx), true);
  const shot = view.update(0, 0);
  assert.equal(view.state, view.states.fire);
  assert.equal(shot['cylinder.pos.x'], undefined);
  assert.equal(shot['cylinder.rot.z'], 0);
  view.update(RevolverView.clips.fire.duration, 0);
  assert.equal(view.state, view.states.idle);
});

test('switching clears the old pose and ignores rounds loaded while holstered', () => {
  const { gun, holder, view, ctx, advanceTo } = setup(Shotgun, ShotgunView);
  gun.ammo = 1;
  gun.reload(ctx);
  const first = gun.openSeconds + gun.roundSeconds;
  advanceTo(first);
  assert.ok(view.update(0.24 + 0.055, 0)['gun.pos.x'] > 0);
  holder.switchTo(1);
  assert.equal(view.state, view.states.idle);

  advanceTo(first + gun.roundSeconds);
  assert.equal(gun.ammo, 3, 'the holstered gun can still load');
  assert.equal(view.state, view.states.idle);
  holder.switchTo(0);
  assert.equal(view.state, view.states.equip);
  advanceTo(ctx.time);
  const pose = view.update(0.24, 0);
  assert.ok(pose['gun.rot.z'] < -0.5);
  assert.equal(pose['gun.pos.x'], 0, 'fresh open pose without a stale shell motion');
});
