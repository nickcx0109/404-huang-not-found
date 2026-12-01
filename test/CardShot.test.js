import test from 'node:test';
import assert from 'node:assert/strict';
import { RevealSchedule, circledNumber, parseMission, parseCharacter, CARD_HOLD_SECONDS } from '../web/js/cutscenes/logic/CardSpec.js';
import { CardLayouts, createCardLayouts } from '../web/js/cutscenes/CardLayouts.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { Shot } from '../web/js/cutscenes/Shot.js';
import { CardShot } from '../web/js/cutscenes/CardShot.js';
import { TitleShot } from '../web/js/cutscenes/TitleShot.js';
import { installFakeDom } from './support/FakeDom.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const assetUrl = file => '/cut/' + file;
const mission = (extra = {}) => ({ type: 'card', layout: 'mission', title: '任務', items: ['找到裝甲車', '衝進總部', '頂樓會合'], ...extra });
const character = (extra = {}) => ({ type: 'card', layout: 'character', image: 'a.webp', name: '角色 A', weapon: '球棒', line: '山上沒裝晶片。', ...extra });

test('circled numbers go from ① to ⑳, then plain', () => {
  assert.equal(circledNumber(1), '①');
  assert.equal(circledNumber(3), '③');
  assert.equal(circledNumber(20), '⑳');
  assert.equal(circledNumber(21), '21.');
});

test('reveal schedule brings elements in one after another', () => {
  const reveal = new RevealSchedule(3, { startDelay: 1, stagger: 0.5, fadeSeconds: 0.25 });
  assert.equal(reveal.progress(0, 0.9), 0);
  near(reveal.progress(0, 1.125), 0.5);
  assert.equal(reveal.progress(0, 1.25), 1);
  assert.equal(reveal.progress(1, 1.4), 0);
  assert.equal(reveal.progress(2, 99), 1);
  near(reveal.completeAt, 1 + 2 * 0.5 + 0.25);
  assert.equal(new RevealSchedule(2, { fadeSeconds: 0, stagger: 1, startDelay: 0 }).progress(1, 1), 1);
  assert.throws(() => new RevealSchedule(0), RangeError);
  assert.throws(() => new RevealSchedule(2, { stagger: -1 }), RangeError);
});

test('mission JSON needs a title and a list; character JSON needs a picture and a name', () => {
  const card = parseMission(mission({ kicker: 'MISSION' }));
  assert.equal(card.title, '任務');
  assert.equal(card.kicker, 'MISSION');
  assert.equal(card.items.length, 3);
  assert.equal(card.reveal.count, 4, 'the title and the three items');
  assert.equal(card.hold, CARD_HOLD_SECONDS);
  for (const bad of [{ items: ['a'] }, { title: 'T' }, { title: 'T', items: [] }, { title: 'T', items: [''] }, { title: 'T', items: 'a' },
    { title: 'T', items: ['a'], holdSeconds: -1 }]) {
    assert.throws(() => parseMission(bad), RangeError, JSON.stringify(bad));
  }
  const hero = parseCharacter(character());
  assert.deepEqual([hero.name, hero.weapon, hero.line, hero.tag], ['角色 A', '球棒', '山上沒裝晶片。', null]);
  assert.equal(hero.reveal.count, 4);
  assert.equal(parseCharacter({ image: 'a.webp', name: 'N' }).reveal.count, 2);
  for (const bad of [{ name: 'N' }, { image: 'a.webp' }, { image: 'a.webp', name: 'N', weapon: '' }, { image: '', name: 'N' }]) {
    assert.throws(() => parseCharacter(bad), RangeError, JSON.stringify(bad));
  }
});

test('card layouts are a registry: unknown and duplicate names are refused', () => {
  const layouts = createCardLayouts();
  assert.ok(layouts.has('mission') && layouts.has('character'));
  assert.throws(() => layouts.create({ layout: 'poster' }, assetUrl), /Unknown card layout "poster"/);
  assert.throws(() => layouts.create({}, assetUrl), RangeError);
  assert.throws(() => new CardLayouts().register('a', class {}).register('a', class {}), /already registered/);
});

test('the registry builds a CardShot for both layouts and lists the character picture', () => {
  const types = createShotTypes();
  const a = types.create(mission(), { assetUrl });
  const b = types.create(character(), { assetUrl });
  assert.ok(a instanceof Shot && a instanceof CardShot && !(a instanceof TitleShot));
  assert.deepEqual(a.pictures, []);
  assert.deepEqual(b.pictures, ['/cut/a.webp']);
  assert.throws(() => types.create({ type: 'card', layout: 'mission' }, { assetUrl }), RangeError);
});

test('a card lasts until everything is shown and held, unless the script or a voice decides', () => {
  const types = createShotTypes();
  const timeline = new CutsceneTimeline({ shots: [
    mission({ id: 'm', startDelay: 0.5, stagger: 1, fadeSeconds: 0.5, holdSeconds: 1 }),
    character({ id: 'c', duration: 4 }),
    mission({ id: 'v', voice: 'say.mp3' }),
  ] }, (spec, fallback) => types.durationFor(spec, fallback));
  near(timeline.entries[0].duration, 0.5 + 3 * 1 + 0.5 + 1); // last of 4 parts starts at 3.5, is in at 4, then held 1
  assert.equal(timeline.entries[1].duration, 4);
  assert.ok(timeline.entries[2].duration > 0);
});

test('a mission card draws the numbered list and reveals it entry by entry', t => {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  const shot = createShotTypes().create(mission({ kicker: 'MISSION', startDelay: 0, stagger: 1, fadeSeconds: 0.5 }), { assetUrl });
  const root = shot.build();
  const text = root.allText;
  for (const word of ['MISSION', '任務', '①', '找到裝甲車', '②', '衝進總部', '③', '頂樓會合']) assert.ok(text.includes(word), word);
  const rows = root.findAll('cs-card-item');
  assert.equal(rows.length, 3);
  shot.update(0, { time: 0.25 });
  assert.equal(rows[0].style.opacity, '0', 'the title comes first');
  shot.update(0, { time: 1.5 });
  assert.equal(rows[0].style.opacity, '1');
  assert.equal(rows[1].style.opacity, '0');
  shot.update(0, { time: 9 });
  assert.equal(rows[2].style.opacity, '1');
  shot.update(0);
  shot.unmount();
});

test('a character card draws the picture frame, name, weapon and line', t => {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  const shot = createShotTypes().create(character({ tag: 'A', startDelay: 0, stagger: 0.5 }), { assetUrl });
  const root = shot.build();
  const text = root.allText;
  for (const word of ['角色 A', '球棒', '山上沒裝晶片。', 'A']) assert.ok(text.includes(word), word);
  const [frame] = root.findAll('cs-card-portrait');
  assert.ok(frame);
  shot.update(0.1, { time: 0.1 });
  assert.ok(Number(frame.style.opacity) > 0 && Number(frame.style.opacity) < 1);
  shot.update(1, { time: 5 });
  assert.equal(frame.style.opacity, '1');
  assert.match(frame.style.transform, /rotate\(-2deg\)/);
});
