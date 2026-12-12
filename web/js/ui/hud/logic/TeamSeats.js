/** How many players a team holds. The team room always shows this many seats. */
export const TEAM_SIZE = 3;

/**
 * The seats of a team room as plain records: one per place, taken or free.
 * A seat is { slot, state, name, host }:
 *   slot   1-based place in the room (the server's join order)
 *   state  'you' for the player this page belongs to, 'mate' for someone else, 'empty' when free
 *   name   what to print: the game ID when the player has one, else the name; '' when free
 *   host   true for the player who may start the game
 *   ready  true for a player who said ready while the team regroups after a lost game
 *   id     the server's player id ('p1'..'p3'), null when free (what 「移除」 sends for an AI)
 *   bot    true for an AI teammate
 */
export class TeamSeats {
  /**
   * @param {Array<{name?: string, displayId?: string, host?: boolean, you?: boolean, ready?: boolean}>|null|undefined} roster
   * @param {number} [size]  seats to return; players beyond it are left out
   */
  static arrange(roster, size = TEAM_SIZE) {
    const seats = [];
    for (let index = 0; index < size; index++) {
      const player = roster?.[index] ?? null;
      seats.push({
        slot: index + 1,
        state: !player ? 'empty' : player.you ? 'you' : 'mate',
        name: player ? String(player.name || '') : '',
        host: Boolean(player?.host),
        ready: Boolean(player?.ready),
        id: player?.id ?? null,
        bot: Boolean(player?.bot),
      });
    }
    return seats;
  }

  /** Whether the room still has a free seat an AI teammate could take. */
  static canAddBot(roster, size = TEAM_SIZE) {
    return (roster?.length ?? 0) < size;
  }

  /** AI controls are visible to the whole team, with editing reserved for the host in the lobby. */
  static botControls({ state, roster, isHost }, size = TEAM_SIZE) {
    const inLobby = state === 'team-lobby';
    const guest = isHost === false;
    const beforeGame = inLobby || state === 'starting';
    const showSkill = beforeGame && (roster ?? []).some(player => player.bot);
    return {
      inLobby,
      showAdd: inLobby && TeamSeats.canAddBot(roster, size),
      showSkill,
      showHostNote: guest && (inLobby || showSkill),
      canEdit: inLobby && !guest,
    };
  }

  /** How many of these seats nobody has taken. */
  static free(seats) {
    return seats.filter(seat => seat.state === 'empty').length;
  }
}
