import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroPortrait } from '../web/js/ui/hud/menu/HeroPortrait.js';
import { addHeroBody } from '../web/js/play/bodies/heroBodies.js';
import { HERO_APPEARANCES } from '../web/js/play/heroAppearances.js';

test('a portrait is drawn from the same parts as the 3D model, far parts first', () => {
  for (const look of HERO_APPEARANCES) {
    let parts = 0;
    addHeroBody(look, () => { parts++; });
    const shapes = HeroPortrait.shapes(look);
    assert.equal(shapes.length, parts, look.id + ': one shape per part of the model');
    assert.ok(shapes.every(shape => shape.points.length === 4 && /^#[0-9a-f]{6}$/.test(shape.fill)));
    for (let index = 1; index < shapes.length; index++) {
      assert.ok(shapes[index - 1].depth >= shapes[index].depth, 'what is behind is drawn before what is in front');
    }
    const ys = shapes.flatMap(shape => shape.points.map(([, y]) => y));
    assert.ok(Math.min(...ys) >= -0.01 && Math.max(...ys) < 1.92, look.id + ' stands inside the frame');
    const xs = shapes.flatMap(shape => shape.points.map(([x]) => x));
    assert.ok(Math.min(...xs) > -0.6 && Math.max(...xs) < 0.6);
  }
});

test('the three heroes do not look alike and the picture faces the viewer', () => {
  const pictures = HERO_APPEARANCES.map(look => HeroPortrait.markup(look));
  assert.equal(new Set(pictures).size, 3);
  // Hero B carries the rifle on the right arm (x > 0 in the model): facing us it is on our left.
  const rifle = HeroPortrait.shapes(HERO_APPEARANCES[1]).find(shape => shape.fill === '#353f46');
  assert.ok(rifle.points.every(([x]) => x < 0), 'the model\'s right is the viewer\'s left');
});

test('markup is one svg; the head crop frames the face for the team HUD', () => {
  const look = HERO_APPEARANCES[0];
  const full = HeroPortrait.markup(look);
  assert.match(full, /^<svg [^>]*viewBox="-0.6 0 1.2 1.92"[^>]*aria-hidden="true"/);
  assert.equal(full.match(/<polygon /g).length, HeroPortrait.shapes(look).length);
  assert.match(HeroPortrait.markup(look, { crop: 'head' }), /viewBox="-0.26 0 0.52 0.52"/);
  assert.match(HeroPortrait.markup(look, { crop: 'no-such-crop' }), /viewBox="-0.6 0 1.2 1.92"/);
  const node = { innerHTML: 'old' };
  assert.equal(HeroPortrait.draw(node, look), node);
  assert.equal(HeroPortrait.imageUrl(look), 'assets/ui/hero-a.png');
  assert.match(node.innerHTML, /^<img src="assets\/ui\/hero-a\.png" alt="" draggable="false" aria-hidden="true">$/);
  const custom = { ...look, id: 'custom' };
  assert.equal(HeroPortrait.imageUrl(custom), null);
  HeroPortrait.draw(node, custom);
  assert.equal(node.innerHTML, HeroPortrait.markup(custom));
  HeroPortrait.draw(node, null);
  assert.equal(node.innerHTML, '', 'no look, no picture');
});
