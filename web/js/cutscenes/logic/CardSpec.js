/** Seconds a card stays after its last element has appeared, when the script gives no `duration`. */
export const CARD_HOLD_SECONDS = 1.6;

function text(value, label, required = false) {
  if (value === undefined && !required) return null;
  if (typeof value !== 'string' || !value.trim()) throw new RangeError(`card ${label} must be a non-empty string`);
  return value;
}

/** Number `n` (1 or more) as a circled digit like ①, up to 20; plain `n.` beyond that. */
export function circledNumber(n) {
  return n >= 1 && n <= 20 ? String.fromCodePoint(0x2460 + n - 1) : `${n}.`;
}

/**
 * Elements of a card appear one after another: element `i` starts at
 * `start + i * stagger` and takes `fade` seconds to come in.
 */
export class RevealSchedule {
  constructor(count, { startDelay = 0.25, stagger = 0.5, fadeSeconds = 0.3 } = {}) {
    if (!(Number.isInteger(count) && count > 0)) throw new RangeError('A reveal needs at least one element');
    for (const [name, value] of Object.entries({ startDelay, stagger, fadeSeconds })) {
      if (!(Number.isFinite(value) && value >= 0)) throw new RangeError(`card ${name} must be a number of seconds >= 0`);
    }
    this.count = count;
    this.start = startDelay;
    this.stagger = stagger;
    this.fade = fadeSeconds;
  }

  /** 0 to 1: how far element `index` has come in at `t`. */
  progress(index, t) {
    if (this.fade === 0) return t >= this.start + index * this.stagger ? 1 : 0;
    return Math.min(1, Math.max(0, (t - this.start - index * this.stagger) / this.fade));
  }

  /** When the last element is fully in. */
  get completeAt() {
    return this.start + (this.count - 1) * this.stagger + this.fade;
  }
}

function revealOptions(spec) {
  return { startDelay: spec.startDelay, stagger: spec.stagger, fadeSeconds: spec.fadeSeconds };
}

function holdOf(spec) {
  const hold = spec.holdSeconds ?? CARD_HOLD_SECONDS;
  if (!(Number.isFinite(hold) && hold >= 0)) throw new RangeError('card holdSeconds must be a number of seconds >= 0');
  return hold;
}

/**
 * Mission card: a title and a numbered list.
 * JSON: `{ type: "card", layout: "mission", title, items: [...], kicker?, startDelay?, stagger?, fadeSeconds?, holdSeconds? }`.
 */
export function parseMission(spec) {
  if (!Array.isArray(spec.items) || spec.items.length === 0) throw new RangeError('A mission card needs a list of items');
  const items = spec.items.map((item, index) => text(item, `item ${index}`, true));
  return {
    title: text(spec.title, 'title', true),
    kicker: text(spec.kicker, 'kicker'),
    items,
    reveal: new RevealSchedule(items.length + 1, revealOptions(spec)),
    hold: holdOf(spec),
  };
}

/**
 * Character card: a framed picture, a name, a weapon and one line.
 * JSON: `{ type: "card", layout: "character", image, name, weapon?, line?, tag?, move?, startDelay?, ... }`.
 */
export function parseCharacter(spec) {
  if (typeof spec.image !== 'string' || !spec.image.trim()) throw new RangeError('A character card needs an image');
  const name = text(spec.name, 'name', true);
  const weapon = text(spec.weapon, 'weapon');
  const line = text(spec.line, 'line');
  const tag = text(spec.tag, 'tag');
  const elements = 2 + (weapon ? 1 : 0) + (line ? 1 : 0); // picture, name, then what is given
  return { name, weapon, line, tag, reveal: new RevealSchedule(elements, revealOptions(spec)), hold: holdOf(spec) };
}
