/** The verb of a revive offer (ReviveInteraction#offerFor), as the server's snapshot `offer` carries it. */
export const REVIVE_OFFER_VERB = 'HOLD TO REVIVE';

/**
 * Where the boarding prompt (chapter 1's 「按 E 上車」, ObjectiveBeacon) sees the local player. E revives a downed
 * teammate before it boards, so while the player could revive someone the prompt stands aside, as it does while
 * they cannot move: `locate` gives null then.
 */
export class BoardingStand {
  /**
   * Single player: the session decides who can be revived.
   * @returns {() => object|null}  the ObjectivePrompt's `locate`
   */
  static local(session, player) {
    return () => (session.canMove && !session.revives?.targetFor(player) ? player : null);
  }

  /** Online: does the server offer this player (a snapshot record) a revive on E? */
  static revivesFirst(record) {
    return record?.offer?.verb === REVIVE_OFFER_VERB;
  }
}
