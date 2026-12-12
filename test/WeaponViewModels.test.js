import test from 'node:test';
import assert from 'node:assert/strict';
import { WeaponView } from '../web/js/views/weapons/WeaponView.js';
import { BatView } from '../web/js/views/weapons/views/BatView.js';
import { standardViewModels, VIEWS } from '../web/js/views/weapons/views/standardViewModels.js';
import { KatanaView } from '../web/js/views/weapons/views/KatanaView.js';
import { ClipKit } from '../web/js/views/weapons/views/ClipKit.js';
import { ChainsawView } from '../web/js/views/weapons/views/ChainsawView.js';
import { MolotovView } from '../web/js/views/weapons/views/MolotovView.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { SubmachineGun } from '../web/js/weapons/SubmachineGun.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Katana } from '../web/js/weapons/Katana.js';
import { Chainsaw } from '../web/js/weapons/Chainsaw.js';
import { Grenade } from '../web/js/weapons/Grenade.js';
import { Molotov } from '../web/js/weapons/Molotov.js';
import { Bandage } from '../web/js/weapons/Bandage.js';

const silent = { fire: () => null };
const GAME_WEAPONS = () => [new StarterPistol(silent), new Bat(silent), new Rifle(silent), new Shotgun(silent),
  new SubmachineGun(silent), new Revolver(silent), new Katana(silent), new Chainsaw({ fireMode: silent }),
  new Grenade(), new Molotov(), new Bandage()];

const noModel = () => ({ applyPose() {} });
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} != ${expected}`);

test('ClipKit clips end where they start, so the weapon settles back into its hold', () => {
  const clips = [
    ClipKit.raise(), ClipKit.shot({ parts: { 'bolt.pos.z': [[0, 0], [0.05, 0.02], [0.1, 0]] } }),
    ClipKit.magazineSwap(), ClipKit.swing({ from: [0.2, -0.5, 0], to: [-0.4, 1, 0.5] }), ClipKit.toss(),
  ];
  for (const clip of clips) {
    const end = clip.sample(clip.duration);
    for (const [channel, value] of Object.entries(end)) near(value, 0, `${clip.name} ${channel} at the end`);
  }
  assert.deepEqual(ClipKit.shot().eventsBetween(-1, 0), ['shot'], 'a shot lights the muzzle flash at once');
  assert.ok(ClipKit.magazineSwap().tracks.has('magazine.pos.y'), 'the magazine moves');
});


test('every weapon in the game has a first-person view whose ids and clips fit together', () => {
  const models = Object.fromEntries(Object.keys(VIEWS).map(id => [id, noModel]));
  const registry = standardViewModels(models);
  for (const weapon of GAME_WEAPONS()) {
    const entry = registry.get(weapon.id);
    assert.ok(entry, weapon.id + ' has a view');
    assert.equal(entry.View.id, weapon.id);
    assert.ok(entry.View.prototype instanceof WeaponView);
    assert.ok(entry.View.clips.equip, weapon.id + ' can be brought up');
    if (weapon.usesAmmo) assert.ok(entry.View.clips.reload, weapon.id + ' reloads');
    const view = new entry.View(noModel(), null);
    view.equip();
    view.update(0.016, 0);
  }
  assert.throws(() => standardViewModels({}), /No model/);
});

test('only guns light the muzzle flash; blades swing without one', () => {
  for (const [id, View] of Object.entries(VIEWS)) {
    const shot = View.clips.fire?.events.some(e => e.name === 'shot') ?? false;
    const gun = ['pistol', 'revolver', 'rifle', 'smg', 'shotgun', 'sniper'].includes(id);
    assert.equal(shot, gun, id);
  }
});

test('ADS view poses quiet the handling sway and keep the shot animation', () => {
  const motion = { yawRate: 3, pitchRate: -2, speed: 3, sprinting: false };
  for (const [id, View] of Object.entries(VIEWS)) {
    assert.equal(Boolean(View.ads), ['rifle', 'smg', 'pistol'].includes(id), id);
    if (!View.ads) continue;
    const view = new View(noModel());
    const ready = view.update(0.14, 0.14, motion, 1);
    assert.equal(ready['gun.pos.x'], 0, id);
    assert.equal(ready['gun.rot.x'], 0, id);
    view.fire(true);
    const shot = view.update(0.03, 0.17, motion, 1);
    assert.ok(shot['gun.pos.z'] > 0, id);
  }
});

test('BatView draws back with wind-up progress and follows through from the contact pose', () => {
  const view = new BatView(noModel());
  view.showProgress(0.75);
  const drawn = view.update(0, 0);
  assert.ok(drawn['gun.pos.z'] > 0.08);
  assert.ok(drawn['gun.rot.y'] < -0.15);
  assert.deepEqual(BatView.clips.use.sample(1), BatView.clips.fire.sample(0));
  view.showProgress(null);
  const ready = view.update(0, 0);
  assert.equal(ready['gun.pos.z'], undefined, 'cancelling returns the bat to its held pose');
  view.fire(true);
  assert.ok(view.update(0.09, 0)['gun.rot.y'] > 1);
  const yaw = BatView.clips.use.sample(0.73)['gun.rot.y'];
  assert.ok(BatView.clips.fire.sample(0.13)['gun.rot.y'] - yaw > 2.5, 'the swing sweeps a wide arc');
});

test('KatanaView takes the side and sweep timing from the four alternating cuts', () => {
  const view = new KatanaView(noModel(), null);
  const order = [['fire', 1], ['fireBack', -1], ['fire', 1], ['fireBack', -1]];
  for (const [clip, side] of order) {
    const hit = side < 0 ? { targetId: 'z1' } : null;
    view.fire(true, { hit });
    assert.equal(view.state.clip.name, clip);
    view.update(0.059, 0);
    assert.equal(view.swingCue, null, 'the wind-up has no trail');
    view.update(0.001, 0);
    assert.equal(view.swingCue.side, side);
    assert.equal(view.swingCue.hit, hit !== null);
    near(view.swingCue.elapsed, 0, 'the cue starts at the swing marker');
    near(view.swingCue.sweepSeconds, 0.08, 'the cue uses the duration to the cut marker');
    view.update(0.02, 0);
    near(view.swingCue.elapsed, 0.02, 'cue and clip advance together');
    view.update(0.42, 0);
  }
  assert.ok(KatanaView.clips.fire.sample(0.06)['gun.rot.y'] < 0, 'drawn back to the right first');
  assert.ok(KatanaView.clips.fireBack.sample(0.06)['gun.rot.y'] > 0, 'the return cut starts on the left');
});

test('KatanaView resets on equip and a swing interrupted during wind-up leaves the next side available', () => {
  const view = new KatanaView(noModel());
  view.fire(true, { hit: { targetId: 'z1' } });
  view.update(0.03, 0);
  view.fire(true);
  view.update(0.06, 0);
  assert.equal(view.swingCue.side, 1);
  assert.equal(view.swingCue.hit, false);

  view.equip();
  assert.equal(view.swingCue, null);
  view.fire(true);
  view.update(0.06, 0);
  assert.equal(view.swingCue.side, 1, 'equipping again resets the cached view');
});

test('the chainsaw engine and the molotov flame keep moving while held', () => {
  const still = { yawRate: 0, pitchRate: 0, speed: 0, sprinting: false };
  const saw = new ChainsawView(noModel(), null);
  const pose = time => {
    const channels = {};
    saw.addHandling(channels, 0, time, still);
    return channels['gun.pos.y'];
  };
  assert.notEqual(pose(1.0), pose(1.01));
  const bottle = new MolotovView(noModel(), null);
  const channels = {};
  bottle.addHandling(channels, 0.016, 0.3, still);
  assert.ok(channels['flame.rot.x'] !== 0 && 'flame.rot.x' in channels);
});

test('a gun fired while sprinting comes back up to the crosshair, then drops again', () => {
  const sprinting = { yawRate: 0, pitchRate: 0, speed: 7, sprinting: true };
  const view = new VIEWS.pistol(noModel(), null);
  view.equip();
  const lowered = () => {
    const channels = {};
    view.addHandling(channels, 0, 0, sprinting);
    return channels['gun.rot.x'];
  };
  for (let i = 0; i < 60; i++) view.addHandling({}, 0.016, 0, sprinting);
  assert.ok(lowered() < -0.2, 'sprinting lowers the gun');
  view.fire(true);
  for (let i = 0; i < 10; i++) view.addHandling({}, 0.016, 0, sprinting);
  assert.ok(Math.abs(lowered()) < 0.02, 'a shot raises it at once');
  for (let i = 0; i < 90; i++) view.addHandling({}, 0.016, 0, sprinting);
  assert.ok(lowered() < -0.2, 'still sprinting a while later: lowered again');
});
