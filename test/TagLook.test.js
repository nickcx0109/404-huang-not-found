import test from 'node:test';
import assert from 'node:assert/strict';
import { TAG_LOOK, paintTag } from '../web/js/views/tags/TagLook.js';

/** A 2D context that measures 20 px a letter and writes down what it was asked to draw. */
function fakeCanvas() {
  const calls = [];
  const context = {
    font: '', fillStyle: '', textBaseline: '',
    measureText: text => ({ width: text.length * 20 - 0.5 }),
    fillRect: (...args) => calls.push(['rect', context.fillStyle, ...args]),
    fillText: (...args) => calls.push(['text', context.fillStyle, context.font, ...args]),
  };
  return { canvas: { width: 0, height: 0 }, context, calls };
}

test('the canvas fits the text with padding on both sides', () => {
  const { canvas, context } = fakeCanvas();
  const aspect = paintTag(canvas, context, 'Ava', '#4fa3ff');
  assert.equal(canvas.width, 60 + TAG_LOOK.padding * 2);
  assert.equal(canvas.height, TAG_LOOK.canvasHeight);
  assert.equal(aspect, canvas.width / canvas.height);
});

test('it draws the dark strip, then the text in the given colour', () => {
  const { canvas, context, calls } = fakeCanvas();
  paintTag(canvas, context, 'Ava', '#ffc233');
  assert.deepEqual(calls, [
    ['rect', TAG_LOOK.back, 0, 0, canvas.width, TAG_LOOK.canvasHeight],
    ['text', '#ffc233', TAG_LOOK.font, 'Ava', TAG_LOOK.padding, TAG_LOOK.baseline],
  ]);
});

test('the teammates keep their Courier New names', () => {
  assert.match(TAG_LOOK.font, /^bold 40px "Courier New"/);
});
