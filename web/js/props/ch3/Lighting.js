import * as THREE from 'three';
import { DECAL } from '../Ch3Decals.js';
import { Palette } from '../../Palette.js';
import { lightCone } from '../ch1/Weather.js';
import { hash01, glowSpec, glowMaterial, warmLight, glowing, animate, seedParts, part, tube, lightOn, onFloor, flicker, stick, DEG, v3 } from './Shared.js';

/** How the roof's searchlights are aimed: degrees above level, and the beam's length and end radius in metres. */
const SEARCHLIGHT = { pitch: 34, reach: 15.5, spread: 2.1 };

/**
 * The dust a burning tube lights on its way down: a faint cone from the ceiling to the floor.
 * Faked like every other glow here (palette greybox.ch3TubeHaze is its strength; 0 turns it off).
 */
function tubeHaze(factory, key, height, share, levelAt) {
  const strength = typeof factory.greybox.ch3TubeHaze === 'number' ? factory.greybox.ch3TubeHaze : 0;
  const haze = new THREE.Group();
  if (!(strength > 0)) return haze;
  const spec = glowSpec(factory, key);
  const cone = lightCone(Palette.color(spec.color), height, 1.35, strength * spec.intensity * share);
  cone.rotation.x = -Math.PI / 2; // lightCone opens along -Z; a tube shines down
  cone.position.y = -0.12;
  if (levelAt) {
    const full = cone.material.color.clone();
    animate(factory, (time) => cone.material.color.copy(full).multiplyScalar(levelAt(time)));
  }
  haze.add(cone);
  return haze;
}

/** Lamps of the chapter: ceiling tubes, emergency lights, the exit sign and the work lamp. */
export class Lighting {
  /**
   * Strip light in the ceiling grid; the origin is at the ceiling. Most are dead. About one in
   * ten still burns, cold and weak, one in twenty stutters, and some hang by one end.
   * A burning tube is a glowing surface, a faked pool of light on the floor and a faint cone of
   * lit dust between the two: no real light. `forced` ('on' or 'flicker') is for the tubes a level
   * places on purpose (ch3_ceiling_lamp_on / ch3_ceiling_lamp_flicker); without it the tube draws
   * its state from where it hangs.
   */
  static ceilingLamp(ctx, forced) {
    const { factory, size, prop } = ctx;
    seedParts(prop);
    const lamp = new THREE.Group();
    const body = new THREE.Group();
    const housing = part(factory, 'ch3Cabinet', size.w, 0.06, size.d, 0, 0, 0);
    housing.castShadow = false;
    body.add(housing);
    const state = hash01(prop, 7);
    const lit = forced ? forced === 'on' : state < 0.11;
    const stutter = forced ? forced === 'flicker' : !lit && state < 0.17;
    // Two tubes that stutter are never in step: half of them run a few seconds behind.
    const late = hash01(prop, 9) < 0.5;
    const faint = late ? 'ch3TubeFaintB' : 'ch3TubeFaint';
    const beat = late ? (time) => flicker(time + 5.3) : flicker;
    const geometry = new THREE.BoxGeometry(size.w * 0.92, 0.025, size.d * 0.5);
    let strip;
    if (lit) strip = glowing(geometry, glowMaterial(factory, 'ch3Tube'));
    else if (stutter) strip = glowing(geometry, glowMaterial(factory, faint, (time) => 3 * beat(time)));
    else strip = new THREE.Mesh(geometry, factory.material('ch3Ceramic'));
    strip.position.y = -0.012;
    body.add(strip);
    if (!forced && hash01(prop, 1) < 0.16) {
      body.position.set(0, -size.w * 0.3, 0);
      body.rotation.z = (28 + 22 * hash01(prop, 2)) * DEG;
      lamp.add(stick(factory, 'ch3Cable', v3(size.w * 0.42, 0, 0), v3(size.w * 0.42, -0.12, 0), 0.008, 3));
    } else {
      body.position.y = -0.09;
    }
    lamp.add(body);
    if (lit) {
      lamp.add(onFloor(DECAL.glow, 7.5, 7.5, lightOn(factory, 'ch3Tube', 0.1), 0, 0, 0, 0.022 - prop.y));
      lamp.add(tubeHaze(factory, 'ch3Tube', prop.y - 0.12, 1));
    }
    if (stutter) {
      lamp.add(onFloor(DECAL.glow, 7.5, 7.5, lightOn(factory, faint, 0.32, beat), 0, 0, 0, 0.023 - prop.y));
      lamp.add(tubeHaze(factory, 'ch3Tube', prop.y - 0.12, 1, beat));
    }
    return lamp;
  }

  /** A tube that still burns, where the level wants light: over a way on. */
  static ceilingLampOn(ctx) {
    return Lighting.ceilingLamp(ctx, 'on');
  }

  /** A tube with a failing starter, where the level wants unease. */
  static ceilingLampFlicker(ctx) {
    return Lighting.ceilingLamp(ctx, 'flicker');
  }

  /**
   * Wall-mounted emergency lamp: its red lens pulses. Only the first few in a level (palette
   * alarm.light.count) carry a real turning light; the rest only glow. Front toward -Z.
   */
  static emergencyLight(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const lamp = new THREE.Group();
    lamp.add(part(factory, 'ch3Chair', w, h * 0.45, d, 0, 0, 0));
    const lens = glowing(new THREE.BoxGeometry(w * 0.8, h * 0.5, d * 0.8), factory.emitters.alarmMaterial());
    lens.position.set(0, h * 0.7, 0);
    lamp.add(lens);
    const rig = factory.emitters.alarmLight();
    if (rig) {
      rig.position.set(0, h * 0.7, -d);
      lamp.add(rig);
    }
    return lamp;
  }

  /** Battery work lamp on a tripod, pointing toward the front (-Z). Warm light 2 of 2. */
  static workLamp(ctx) {
    const { factory, size } = ctx;
    const h = size.h;
    const lamp = new THREE.Group();
    const top = v3(0, h * 0.86, 0);
    for (let i = 0; i < 3; i++) {
      const turn = (i / 3) * Math.PI * 2 + 0.5;
      lamp.add(stick(factory, 'ch3Chair', v3(Math.cos(turn) * size.w * 0.5, 0, Math.sin(turn) * size.w * 0.5), top, 0.02, 4));
    }
    lamp.add(part(factory, 'ch3Chair', 0.42, 0.26, 0.1, 0, h * 0.84, 0));
    const face = glowing(new THREE.BoxGeometry(0.36, 0.2, 0.02), glowMaterial(factory, 'ch3Lamp'));
    face.position.set(0, h * 0.84 + 0.13, -0.06);
    lamp.add(face);
    const light = warmLight(factory, 'ch3Lamp');
    if (light) {
      light.position.set(0, h * 0.9, -1.2);
      lamp.add(light);
    }
    return lamp;
  }

  /**
   * Searchlight on a low stand, thrown up at the rocket: a drum in a yoke, a lens too bright to
   * look at, and its beam standing in the haze. The beam is drawn, not cast: no real light.
   * Front toward -Z, tilted up by SEARCHLIGHT.pitch.
   */
  static searchlight(ctx) {
    const { factory, size } = ctx;
    const { w, h } = size;
    const light = new THREE.Group();
    light.add(part(factory, 'ch3Chair', w, 0.1, w, 0, 0, 0));
    light.add(part(factory, 'ch3Chair', w * 0.3, h * 0.5, w * 0.3, 0, 0.1, 0));
    [-1, 1].forEach((side) => light.add(part(factory, 'ch3Chair', 0.05, h * 0.45, 0.12, side * w * 0.42, h * 0.5, 0)));
    light.add(part(factory, 'ch3Chair', w * 0.89, 0.05, 0.12, 0, h * 0.5, 0));

    const head = new THREE.Group();
    head.position.y = h * 0.8;
    head.rotation.x = SEARCHLIGHT.pitch * DEG;
    const radius = w * 0.36;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.8, w * 0.7, 10), factory.material('ch3Chair'));
    drum.rotation.x = -Math.PI / 2;
    drum.castShadow = true;
    head.add(drum);
    const lens = glowing(new THREE.CylinderGeometry(radius * 0.9, radius * 0.9, 0.03, 10), glowMaterial(factory, 'ch3Searchlight'));
    lens.rotation.x = -Math.PI / 2;
    lens.position.z = -w * 0.36;
    head.add(lens);
    const spec = glowSpec(factory, 'ch3Searchlight');
    const beam = lightCone(Palette.color(spec.color), SEARCHLIGHT.reach, SEARCHLIGHT.spread, spec.beam ?? 0.5);
    beam.position.z = -w * 0.36;
    head.add(beam);
    light.add(head);
    return light;
  }

  /**
   * Emergency exit sign on its own battery: a green plate with a dark arrow, the one thing
   * still lit that says where the stairs are. It glows but lights nothing. Front toward -Z;
   * the arrow points down, at the door it hangs over.
   */
  static exitSign(ctx) {
    const { factory, size } = ctx;
    const { w, h, d } = size;
    const sign = new THREE.Group();
    sign.add(part(factory, 'ch3Chair', w, h, d, 0, 0, 0));
    const face = glowing(new THREE.BoxGeometry(w * 0.9, h * 0.8, 0.01), glowMaterial(factory, 'ch3Led'));
    face.position.set(0, h * 0.5, -d / 2 - 0.006);
    sign.add(face);
    [-1, 1].forEach((side) => {
      const stroke = part(factory, 'ch3LiftDark', w * 0.3, h * 0.16, 0.012, 0, 0, 0);
      stroke.position.set(side * w * 0.1, h * 0.36, -d / 2 - 0.014);
      stroke.rotation.z = side * 0.75;
      stroke.castShadow = false;
      sign.add(stroke);
    });
    return sign;
  }
}
