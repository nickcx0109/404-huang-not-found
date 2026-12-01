import test from 'node:test';
import assert from 'node:assert/strict';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { Katana } from '../web/js/weapons/Katana.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { arena, zombie } from './MeleeWeapons.test.js';

test('DamageInfo remembers which weapon dealt it, and keeps it through withAmount', () => {
  assert.equal(new DamageInfo({ amount: 1, targetId: 'z' }).weaponId, null);
  const info = new DamageInfo({ amount: 1, targetId: 'z', weaponId: 'katana' });
  assert.equal(info.weaponId, 'katana');
  assert.equal(info.withAmount(5).weaponId, 'katana');
});

test('every fire mode stamps the weapon id on the damage it asks for', () => {
  const cases = [
    [new Katana(), 'katana'], [new Bat(), 'bat'], [new Pistol(), 'pistol'], [new Shotgun(), 'shotgun'],
  ];
  for (const [weapon, id] of cases) {
    const { ctx, hits } = arena();
    ctx.rng = () => 0;
    const enemy = { ...zombie('z', 0, -1.5), hitVolume: { rayDistance: () => 1.2 }, headHeight: 1.4 };
    ctx.enemies.push(enemy);
    weapon.ownerId = 'p1';
    assert.equal(weapon.fire(ctx), true, id);
    assert.ok(hits.length >= 1, id);
    assert.ok(hits.every(info => info.weaponId === id), id);
  }
});
