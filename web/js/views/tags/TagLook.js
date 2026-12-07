/**
 * How a name tag over someone's head looks: the dark strip with the text in one colour. Shared by
 * the teammates' names (RemotePlayerViews) and the chapter 3 freight lift tag, so they read as the
 * same kind of thing. No Three.js here: it only draws on a 2D canvas context, so it can be tested.
 */
export const TAG_LOOK = Object.freeze({
  // Courier New first, as the teammates' names have always been; the Chinese faces only fill in
  // the letters it does not have (the lift tag's 「貨梯」).
  font: 'bold 40px "Courier New", "Microsoft JhengHei", "Noto Sans TC", monospace',
  canvasHeight: 56,
  padding: 12,
  baseline: 30,
  back: 'rgba(8, 6, 5, 0.55)',
});

/**
 * Draws `text` in `color` on the tag's dark strip. The canvas is resized to fit the text.
 * @param {HTMLCanvasElement} canvas
 * @param {CanvasRenderingContext2D} context  canvas's 2D context
 * @param {string} text
 * @param {string} color  any CSS colour
 * @returns {number} the width over the height of what was drawn (to scale the sprite by)
 */
export function paintTag(canvas, context, text, color) {
  const { font, canvasHeight, padding, baseline, back } = TAG_LOOK;
  context.font = font;
  const width = Math.ceil(context.measureText(text).width) + padding * 2;
  canvas.width = width;
  canvas.height = canvasHeight;
  context.font = font; // resizing the canvas forgets it
  context.textBaseline = 'middle';
  context.fillStyle = back;
  context.fillRect(0, 0, width, canvasHeight);
  context.fillStyle = color;
  context.fillText(text, padding, baseline);
  return width / canvasHeight;
}
