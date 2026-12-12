/** Keep the lobby and its socket alive on selection; load the run's scene after its opening. */
export class RoomLevelNavigation {
  static required(room, pageLevel) {
    return Boolean(room?.level && room.level !== pageLevel
      && (room.state === 'playing' || room.state === 'regroup'));
  }
}
