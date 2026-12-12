import { NetClient } from '../net/NetClient.js';
import { TeamConnector } from '../net/TeamConnector.js';
import { TeamCode } from '../net/TeamCode.js';
import { TeamLinks } from '../net/TeamLinks.js';
import { CreateIntent } from '../net/CreateIntent.js';
import { ChapterCatalog } from '../level/ChapterCatalog.js';
import { PlayerName } from '../net/PlayerName.js';
import { PlayerProfile } from '../core/PlayerProfile.js';
import { RejoinTickets } from '../net/RejoinTickets.js';
import { teamErrorText } from '../net/teamErrors.js';
import { MenuHud } from '../ui/hud/MenuHud.js';
import { OnlineLobbyScreen } from '../ui/hud/OnlineLobbyScreen.js';
import { OnlineMode } from './OnlineMode.js';

/**
 * Loaded only when a server is configured (`?server=` or DEFAULT_SERVER_URL). It gives the
 * single-player start screen its team buttons and, once the server confirms a team, switches
 * the page from LocalMode to OnlineMode; leaving the team switches back.
 *
 * A link with `&join=CODE` joins that team on load. When the team plays another level than the
 * page shows, the page reloads on that level and joins again. A reloaded tab that was in a team
 * joins it again with the rejoin token kept in sessionStorage, taking its seat back mid-game.
 */
export class OnlineHost {
  /** @param {App} app  @param {ModeSwitch} modes */
  constructor(app, modes) {
    this.app = app;
    this.modes = modes;
    this.url = app.options.server;
    this.names = new PlayerName(OnlineHost.storage());
    this.profile = app.profile ?? new PlayerProfile(OnlineHost.storage());
    this.tickets = new RejoinTickets(OnlineHost.tabStorage());
    this.intent = new CreateIntent(OnlineHost.tabStorage());
    this.lobby = null;
    this.busy = false;
    this._return = () => {};
    this._notice = null;
  }

  /** localStorage, or null where the browser refuses it (private windows, blocked site data). */
  static storage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }

  /** sessionStorage (this tab only), or null where the browser refuses it. */
  static tabStorage() {
    try {
      return globalThis.sessionStorage ?? null;
    } catch {
      return null;
    }
  }

  /** Options for createGameplayRun: the main menu with the wired multiplayer entry. */
  localRunOptions() {
    return {
      lobbyScreen: doc => {
        const lobby = new OnlineLobbyScreen(doc, {
          names: this.names,
          profile: this.profile,
          i18n: this.app.i18n,
          chapters: this.app.chapters?.catalog ?? ChapterCatalog.standard(),
          level: this.app.options.level,
        });
        lobby.onTeam({
          create: (name, displayId, level) => this.create(name, displayId, level),
          join: (name, code, displayId) => this.join(name, code, displayId),
        });
        const notice = this._notice;
        // Taken here, also when it will not be shown, so it cannot turn up later in the same visit.
        const intro = this.app.intro?.take() ?? false;
        const invited = this.invitation();
        if (invited) lobby.prefill(invited);
        if (notice) lobby.setStatus(i18n => teamErrorText(notice, i18n), { error: true });
        this._notice = null;
        this.lobby = lobby;
        return new MenuHud(doc, lobby, {
          openMultiplayer: Boolean(notice) || Boolean(invited) || this.intent.pending(this.app.options.level),
          settings: this.app.settings,
          qualityOverride: this.app.options.quality,
          i18n: this.app.i18n,
          profile: this.profile,
          // Coming back from a team with something to say is not the moment for the title sequence.
          intro: intro && !notice,
          chapters: this.app.chapters ?? null,
          // 「單人模式」 asks how many AI teammates come along here too (G70): this menu is the one a served page shows.
          soloSquad: this.app.settings ? { settings: this.app.settings } : null,
        });
      },
    };
  }

  /** @param {() => void} playAlone  puts the single-player run back (installGameplay) */
  onReturn(playAlone) {
    this._return = playAlone;
  }

  /** The team this page joins on load: `&join=CODE` in the link, else the team this tab was in; null for none. */
  joinCode() {
    const linked = TeamCode.normalize(new URLSearchParams(globalThis.location?.search ?? '').get('join'));
    const code = TeamCode.isValid(linked) ? linked : this.tickets.load()?.code;
    return TeamCode.isValid(code) ? code : null;
  }

  /** The page is about to join or create a team, so the title sequence is skipped. */
  startsOnline() {
    return Boolean(this.joinCode()) || this.intent.pending(this.app.options.level);
  }

  /** A room choice or seat carried into this page from an earlier visit in this tab. */
  continuesOnline() {
    return this.intent.pending(this.app.options.level) || Boolean(this.tickets.tokenFor(this.joinCode()));
  }

  /**
   * The code of an invite link (`&join=CODE`) whose guest has no name yet, else null. Joining at
   * once would seat them as PLAYER without their knowing; the menu asks for the name first and
   * then opens the multiplayer entry with the code filled in.
   */
  invitation() {
    const linked = TeamCode.normalize(new URLSearchParams(globalThis.location?.search ?? '').get('join'));
    return TeamCode.isValid(linked) && !this.profile.hasName ? linked : null;
  }

  autoJoin() {
    if (this.intent.take(this.app.options.level)) {
      const identity = this.profile.resolve(this.profile.name);
      this.create(identity.name, identity.displayId);
      return;
    }
    if (this.invitation()) return;
    const code = this.joinCode();
    if (code) {
      const identity = this.profile.resolve(this.profile.name);
      this.join(identity.name, code, identity.displayId);
    }
  }

  create(name, displayId = this.profile.format(name), level = this.app.options.level) {
    // A room must be created by a page already on its level: reloading after creating would empty the lobby and delete it.
    if (level && level !== this.app.options.level) return this._createOn(level);
    return this._connect(team => team.create(name, this.app.options.level, displayId), i18n => i18n.t('online.creating'));
  }

  join(name, code, displayId = this.profile.format(name)) {
    return this._connect(team => team.join(name, code, this.tickets.tokenFor(code), displayId), i18n => i18n.t('online.joining', { code }));
  }

  /** Opens the page of `level`; the intent makes that page create the team once it has loaded. */
  _createOn(level) {
    if (this.busy) return Promise.resolve(false);
    this.busy = true;
    this.intent.save(level);
    this.lobby?.setStatus(i18n => i18n.t('online.creating'), { busy: true });
    globalThis.location.href = TeamLinks.openLevel(globalThis.location.href, level);
    return Promise.resolve(false);
  }

  async _connect(request, message) {
    if (this.busy) return false;
    this.busy = true;
    this.lobby?.setStatus(message, { busy: true });
    const client = new NetClient({ url: this.url });
    try {
      const room = await request(new TeamConnector(client));
      this.tickets.save(room);
      if (room.level && room.level !== this.app.options.level) {
        this._reloadOn(room);
        // Not leave(): during a game the server holds the seat for the reloaded page's token.
        client.disconnect();
        return false;
      }
      this.busy = false;
      this._play(client, room);
      return true;
    } catch (error) {
      client.disconnect();
      this.tickets.clear();
      this.busy = false;
      const code = error?.code ?? 'connection-failed';
      if (!error?.code) console.warn('[net] ' + (error?.message ?? error));
      this.lobby?.setStatus(i18n => teamErrorText(code, i18n), { error: true });
      return false;
    }
  }

  /** Plays online with this client; a new player id after a rejoin builds the mode again. */
  _play(client, room, initialLook = null) {
    this.modes.use(() => new OnlineMode(this.app, {
      client, room, initialLook,
      onLeave: notice => this._leave(notice),
      onRoom: next => this.tickets.save(next),
      onRenamed: (next, look) => this._play(client, next, look),
      // The team lost and regrouped: the same client, a fresh mode in the team room.
      onRegroup: next => this._play(client, next),
      onLevel: next => {
        this.tickets.save(next);
        this._reloadOn(next);
        client.disconnect();
      },
    }));
  }

  _leave(notice) {
    this.tickets.clear();
    // The page was opened (or reloaded on a level change) with `&join=CODE`: drop it, or the next reload or level
    // exit of the single-player run would join the team just left.
    const href = TeamLinks.left(globalThis.location?.href ?? '');
    if (href && href !== globalThis.location.href) {
      try {
        globalThis.history?.replaceState(globalThis.history.state, '', href);
      } catch {
        // A browser that refuses: the old behaviour, nothing worse.
      }
    }
    this._notice = notice;
    this._return();
  }

  /** The team plays another level: open it and join the same team there. */
  _reloadOn(room) {
    const params = new URLSearchParams(globalThis.location.search);
    params.set('level', room.level);
    params.set('join', room.code);
    params.delete('from');
    params.delete('spawn');
    globalThis.location.search = params.toString();
  }
}
