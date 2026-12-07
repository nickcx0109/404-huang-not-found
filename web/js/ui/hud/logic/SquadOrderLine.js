/**
 * Which line the single-player HUD shows about the AI teammates' order (G74b), and for how long. While any AI is
 * told to hold, 「守在這裡」 stays up; when the squad is told to follow again, 「跟著我」 shows for a moment and goes;
 * before the person ever gave an order, and online (the records have no `order`), nothing shows. No DOM.
 */
export class SquadOrderLine {
  /** How long the follow line stays after a hold ends. */
  static FOLLOW_SECONDS = 2;

  constructor() {
    this._holding = false;
    this._followLeft = 0;
    this._result = { key: null, visible: false };
  }

  /**
   * @param {{order?: string|null}[]} mates  PlayerStatus.mates
   * @param {number} dt  seconds since the last call
   * @returns {{key: string|null, visible: boolean}} the same object every call
   */
  update(mates, dt) {
    let holding = false;
    for (const mate of mates ?? []) if (mate.order === 'hold') holding = true;
    if (this._holding && !holding) this._followLeft = SquadOrderLine.FOLLOW_SECONDS;
    else if (!holding) this._followLeft = Math.max(0, this._followLeft - dt);
    else this._followLeft = 0;
    this._holding = holding;
    const result = this._result;
    result.key = holding ? 'squad.order.hold' : this._followLeft > 0 ? 'squad.order.follow' : null;
    result.visible = result.key !== null;
    return result;
  }
}
