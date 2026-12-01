import { PicturePanel } from './PicturePanel.js';
import { parseCharacter } from './logic/CardSpec.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The character card: a framed comic-panel picture with name, weapon and one line beside it. */
export class CharacterLayout {
  constructor(spec, assetUrl) {
    this.card = parseCharacter(spec);
    this.panel = new PicturePanel(spec, assetUrl);
    this.parts = null;
  }

  get pictures() {
    return [this.panel.src];
  }

  get duration() {
    return this.card.reveal.completeAt + this.card.hold;
  }

  build() {
    const root = element('div', 'cs-card cs-card--character');
    const frame = element('figure', 'cs-card-portrait');
    frame.append(this.panel.build());
    if (this.card.tag) frame.append(element('figcaption', 'cs-card-tag', this.card.tag));
    const info = element('div', 'cs-card-info');
    const name = element('h2', 'cs-card-name', this.card.name);
    const weapon = this.card.weapon ? element('div', 'cs-card-weapon', this.card.weapon) : null;
    const line = this.card.line ? element('p', 'cs-card-line', this.card.line) : null;
    for (const part of [name, weapon, line]) if (part) info.append(part);
    root.append(frame, info);
    this.parts = [frame, name, weapon, line].filter(Boolean);
    return root;
  }

  update(time, progress) {
    this.panel.update(progress);
    this.parts?.forEach((part, index) => {
      const p = this.card.reveal.progress(index, time);
      part.style.opacity = String(p);
      // the picture lands with a small tilt-and-scale; the text slides in from the right
      part.style.transform = index === 0
        ? `rotate(-2deg) scale(${1.08 - 0.08 * p})`
        : `translateX(${(1 - p) * 4}cqh)`;
    });
  }

  unmount() {
    this.parts = null;
  }
}
