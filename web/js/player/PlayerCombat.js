import * as THREE from 'three';
import { EVENTS } from '../game/events.js';
import { WeaponTrigger } from '../weapons/WeaponTrigger.js';
import { AdsState } from './AdsState.js';

const ADS_FOV = 42;

const WHEEL_NOTCH = 50;

export class PlayerCombat {
  /** @param {RecoilKick|null} recoil  kicks the view when this player's gun fires */
  constructor(controller, camera, ctx, ownerId, recoil = null) {
    this.recoil = recoil;
    this.controller = controller;
    this.camera = camera;
    this.context = ctx;
    this.ownerId = ownerId;
    this._direction = new THREE.Vector3();
    this._ownerRequest = Object.freeze({ ownerId });
    this.ads = new AdsState();
    this.baseFov = camera.fov;
    this.aiming = false;
    this.trigger = new WeaponTrigger(ctx, ownerId);
    this._onMouseDown = event => {
      if (!this.controller.locked) return;
      if (event.button === 0) {
        this.updateAim();
        this.trigger.press();
      } else if (event.button === 2) {
        if (this.context.players[0]?.weapons?.current?.id === 'sniper') {
          this.ads.setRequested(true);
          this.syncAds();
        } else {
          // Right button remains the item's second use, e.g. bandaging the teammate in front.
          this.updateAim();
          ctx.events.emit(EVENTS.SECONDARY_REQUESTED, this._ownerRequest);
        }
      }
    };
    this._onContextMenu = event => { if (this.controller.locked) event.preventDefault(); };
    this._onMouseUp = event => {
      if (event.button === 0) this.trigger.release();
      if (event.button === 2) { this.ads.setRequested(false); this.syncAds(); }
    };
    this._onKeyUp = event => { if (event.code === 'KeyE') ctx.session?.revives.hold(ownerId, false); };
    this._onBlur = () => { this.trigger.release(); this.ads.setRequested(false); this.syncAds(); ctx.session?.revives.hold(ownerId, false); };
    this._onPointerLockChange = () => {
      if (!document.pointerLockElement) this._onBlur();
    };
    this._onKeyDown = event => {
      if (event.repeat || !this.controller.locked) return;
      if (event.code === 'KeyR') ctx.events.emit(EVENTS.RELOAD_REQUESTED, this._ownerRequest);
      else if (event.code === 'KeyE') {
        // E uses the nearest ground item or ammunition box.
        ctx.session.revives.hold(ownerId, true);
        ctx.events.emit(EVENTS.PICKUP_REQUESTED, this._ownerRequest);
      }
      else if (/^Digit[1-9]$/.test(event.code)) {
        ctx.events.emit(EVENTS.SWITCH_REQUESTED, { ownerId, index: Number(event.code.slice(-1)) - 1 });
      }
    };
    // The wheel moves one slot per notch; a trackpad's many small deltas are added up to one notch first.
    this._wheel = 0;
    this._onWheel = event => {
      if (!this.controller.locked) return;
      this._wheel += event.deltaY;
      if (Math.abs(this._wheel) < WHEEL_NOTCH) return;
      ctx.events.emit(EVENTS.CYCLE_REQUESTED, { ownerId, step: Math.sign(this._wheel) });
      this._wheel = 0;
    };
    window.addEventListener('wheel', this._onWheel, { passive: true });
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this._unsubscribeAds = [
      ctx.events.on(EVENTS.WEAPON_CHANGED, detail => { if (detail.ownerId === ownerId) this.syncAds(); }),
      ctx.events.on(EVENTS.WEAPON_RELOAD_STARTED, detail => {
        if (detail.ownerId === ownerId) { this.ads.setRequested(false); this.syncAds(); }
      }),
    ];
  }

  syncAds() {
    const player = this.context.players[0];
    const active = this.ads.update({ weaponId: player?.weapons?.current?.id,
      locked: this.controller.locked, canMove: this.context.session?.canMove !== false,
      reloading: Boolean(player?.weapons?.current?.reloading), downed: Boolean(player?.downed || (player?.damageable && !player.damageable.alive)) });
    if (active === this.aiming) return;
    this.aiming = active;
    this.camera.fov = active ? ADS_FOV : this.baseFov;
    this.camera.updateProjectionMatrix();
    this.context.events.emit(EVENTS.ADS_CHANGED, { ownerId: this.ownerId, active });
  }

  updateAim() {
    const aim = this.context.aim;
    const position = this.camera.position;
    this.camera.getWorldDirection(this._direction);
    aim.origin.x = position.x;
    aim.origin.y = position.y;
    aim.origin.z = position.z;
    aim.direction.x = this._direction.x;
    aim.direction.y = this._direction.y;
    aim.direction.z = this._direction.z;
  }

  update(dt = 0) {
    if (this.recoil) {
      const turn = this.recoil.update(dt);
      if (turn.pitch !== 0 || turn.yaw !== 0) {
        this.controller.nudge(turn.pitch, turn.yaw);
        this.controller._syncCamera();
      }
    }
    this.updateAim();
    this.syncAds();
    if (this.controller.locked) this.trigger.update();
    else this.trigger.release();
  }

  dispose() {
    this.trigger.release();
    this.ads.setRequested(false);
    this.syncAds();
    for (const unsubscribe of this._unsubscribeAds) unsubscribe();
    window.removeEventListener('wheel', this._onWheel);
    this.recoil?.dispose();
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.context.session?.revives.hold(this.ownerId, false);
  }
}
