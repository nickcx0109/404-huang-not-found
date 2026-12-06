import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeaponCatalog } from '../web/js/game/createSession.js';
import { en } from '../web/js/i18n/locales/en.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';

// The starting weapons never lie on the ground, but have names too.
const STARTING = ['pistol', 'bat'];

test('Every item in the weapon catalog is named in English and in Chinese', () => {
  const catalog = createWeaponCatalog();
  const ids = [...catalog.entries.keys(), ...STARTING];
  assert.ok(ids.length > STARTING.length);
  for (const id of ids) {
    const key = catalog.nameKeyOf(id);
    assert.equal(typeof zhTW[key], 'string', id + ' has a Chinese name');
    assert.notEqual(zhTW[key], en[key], id + ' is translated, not copied');
    assert.equal(en[key], catalog.nameOf(id), id + ' keeps its English name');
  }
});

test('The Chinese names are the ones agreed for the HUD', () => {
  const names = { rifle: '步槍', shotgun: '霰彈槍', smg: '衝鋒槍', revolver: '左輪', sniper: '狙擊槍', katana: '武士刀',
    chainsaw: '鏈鋸', grenade: '手榴彈', molotov: '燃燒瓶', bandage: '繃帶', adrenaline: '腎上腺素', pistol: '手槍', bat: '球棒' };
  const catalog = createWeaponCatalog();
  for (const [id, name] of Object.entries(names)) assert.equal(zhTW[catalog.nameKeyOf(id)], name, id);
});
