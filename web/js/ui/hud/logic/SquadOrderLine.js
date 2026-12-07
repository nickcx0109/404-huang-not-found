import { I18n } from '../../../i18n/I18n.js';

const SQUAD_KIND_KEY = Object.freeze({
  follow: 'squad.kind.follow', hold: 'squad.kind.hold', goto: 'squad.kind.goto', fetch: 'squad.kind.fetch',
});

/**
 * Which line the single-player HUD shows about the AI teammates' orders (G74b), and for how long. While every AI
 * told anything is told to hold, 「守在這裡」 stays up; when they are all told to follow again, 「跟著我」 shows for a
 * moment and goes; before the person ever gave an order, and online (the records have no `order`), nothing shows.
 * From G81, when the AIs do different things, one of them goes somewhere or fetches something, or T chose one AI for
 * the next order, the line names each AI and what it does instead (`squad.order.each`, the words from `text`). No DOM.
 */
export class SquadOrderLine {
  /** How long the follow line stays after a hold ends. */
  static FOLLOW_SECONDS = 2;
  static EACH = 'squad.order.each';

  constructor() {
    this._ordered = false;
    this._followLeft = 0;
    this._result = { key: null, visible: false };
    /** The AIs, for the `squad.order.each` line: { name, kind, addressed }. */
    this.parts = [];
    /** Changes whenever the words would. */
    this.signature = '';
  }

  /**
   * @param {{order?: string|null, name?: string, addressed?: boolean}[]} mates  PlayerStatus.mates
   * @param {number} dt  seconds since the last call
   * @returns {{key: string|null, visible: boolean}} the same object every call
   */
  update(mates, dt) {
    const parts = [];
    let addressed = false;
    for (const mate of mates ?? []) {
      if (!mate?.order) continue;
      parts.push({ name: mate.name ?? '', kind: mate.order, addressed: Boolean(mate.addressed) });
      if (mate.addressed) addressed = true;
    }
    const kinds = new Set(parts.map(part => part.kind));
    const ordered = parts.some(part => part.kind !== 'follow');
    const each = addressed || [...kinds].some(kind => kind !== 'follow' && kind !== 'hold')
      || (kinds.has('hold') && kinds.has('follow'));
    if (this._ordered && !ordered) this._followLeft = SquadOrderLine.FOLLOW_SECONDS;
    else if (!ordered) this._followLeft = Math.max(0, this._followLeft - dt);
    else this._followLeft = 0;
    this._ordered = ordered;
    const result = this._result;
    if (each) result.key = SquadOrderLine.EACH;
    else if (ordered) result.key = 'squad.order.hold';
    else result.key = this._followLeft > 0 ? 'squad.order.follow' : null;
    result.visible = result.key !== null;
    this.parts = result.key === SquadOrderLine.EACH ? parts : [];
    this.signature = result.key === SquadOrderLine.EACH
      ? result.key + JSON.stringify(parts.map(part => [part.name, part.kind, part.addressed]))
      : result.key ?? '';
    return result;
  }

  /** The words of the current line ('' when none): one fixed sentence, or each AI's name and order. */
  text(i18n = I18n.default) {
    const { key } = this._result;
    if (!key) return '';
    if (key !== SquadOrderLine.EACH) return i18n.t(key);
    const list = this.parts.map(part => i18n.t(part.addressed ? 'squad.part.addressed' : 'squad.part', {
      name: part.name, kind: i18n.t(SQUAD_KIND_KEY[part.kind] ?? SQUAD_KIND_KEY.follow),
    })).join(i18n.t('squad.part.separator'));
    return i18n.t(this.parts.some(part => part.addressed) ? 'squad.order.eachAddressed' : SquadOrderLine.EACH, { list });
  }
}
