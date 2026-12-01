import { parseMission, circledNumber } from './logic/CardSpec.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The mission card: a title and a numbered list, one entry coming in after the other. */
export class MissionLayout {
  constructor(spec) {
    this.card = parseMission(spec);
    this.parts = null;
  }

  get pictures() {
    return [];
  }

  /** Seconds until everything has appeared and been held. */
  get duration() {
    return this.card.reveal.completeAt + this.card.hold;
  }

  build() {
    const root = element('div', 'cs-card cs-card--mission');
    const head = element('div', 'cs-card-head');
    if (this.card.kicker) head.append(element('div', 'cs-card-kicker', this.card.kicker));
    head.append(element('h2', 'cs-card-title', this.card.title));
    const list = element('ol', 'cs-card-list');
    const rows = this.card.items.map((text, index) => {
      const row = element('li', 'cs-card-item');
      row.append(element('span', 'cs-card-no', circledNumber(index + 1)), element('span', 'cs-card-text', text));
      list.append(row);
      return row;
    });
    root.append(head, list);
    this.parts = [head, ...rows];
    return root;
  }

  update(time) {
    this.parts?.forEach((part, index) => {
      const p = this.card.reveal.progress(index, time);
      part.style.opacity = String(p);
      part.style.transform = `translateY(${(1 - p) * 3}cqh)`;
    });
  }

  unmount() {
    this.parts = null;
  }
}
