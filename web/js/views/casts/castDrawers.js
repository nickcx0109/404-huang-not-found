/**
 * Drawers of the ground warnings in CastViews, one per cast kind. A drawer is handed the THREE namespace (so
 * this file does not import three.js and tests can pass a fake), makes its geometry once and shares it, and
 * makes marks: `{object, draw(cast, record), dispose()}`. `draw` places the mark for this frame and returns
 * false when there is nothing to show. Each mark has its own materials, because how far an attack has wound
 * up is shown by how opaque it is. The meshes are unlit and see-through and do not write depth, so they never
 * hide a body; they float a few centimetres above the floor so they do not flicker against it.
 */

/** Metres above the record's floor height. */
export const CAST_LIFT = 0.04;
/** A charge with no radius is drawn this wide (about the boss's shoulders). */
export const CHARGE_WIDTH = 1.6;
const WARNING = '#ff3b1f';
/** A summon is not a blow to dodge but a horde on its way: sickly green, the colour of the boss's chips. */
export const SUMMON_GREEN = '#8fe04a';
/** How many times the summon ring beats while the roar winds up. */
export const SUMMON_BEATS = 5;

export const castProgress = cast => Math.min(1, Math.max(0, Number.isFinite(cast.progress) ? cast.progress : 0));

class CastDrawer {
  constructor(THREE) {
    this.THREE = THREE;
    this.geometries = [];
  }

  shared(geometry) {
    this.geometries.push(geometry);
    return geometry;
  }

  material(opacity, color = WARNING) {
    return new this.THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false,
      fog: false, toneMapped: false });
  }

  /** A flat mesh lying on the ground (the shapes are made facing +Z, so tip them onto their backs). */
  flat(geometry, material) {
    const mesh = new this.THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  dispose() {
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries = [];
  }
}

/** A slam: the edge of the danger circle, with a disc that grows from the centre and brightens until it lands. */
export class SlamCastDrawer extends CastDrawer {
  constructor(THREE) {
    super(THREE);
    this.edge = this.shared(new THREE.RingGeometry(0.9, 1, 48));
    this.disc = this.shared(new THREE.CircleGeometry(1, 48));
  }

  create() {
    const edgeMaterial = this.material(0.35);
    const fillMaterial = this.material(0.12);
    const object = new this.THREE.Group();
    const edge = this.flat(this.edge, edgeMaterial);
    const fill = this.flat(this.disc, fillMaterial);
    object.add(edge, fill);
    object.visible = false;
    return {
      object,
      draw(cast, record) {
        if (!(cast.radius > 0) || !Number.isFinite(cast.x) || !Number.isFinite(cast.z)) return false;
        const progress = castProgress(cast);
        object.position.set(cast.x, (record.y ?? 0) + CAST_LIFT, cast.z);
        edge.scale.setScalar(cast.radius);
        fill.scale.setScalar(cast.radius * Math.max(0.05, progress));
        edgeMaterial.opacity = 0.35 + 0.6 * progress;
        fillMaterial.opacity = 0.12 + 0.38 * progress;
        return true;
      },
      dispose() {
        edgeMaterial.dispose();
        fillMaterial.dispose();
      },
    };
  }
}

/**
 * A summon: the boss roars and a horde climbs onto the roof. A sickly green glow on the ground round the boss
 * that fills in as the roar winds up, an edge that beats, and a thin ring that keeps rippling outward from the
 * boss to the edge: told apart from the slam's red ring at a glance, by colour and by moving.
 */
export class SummonCastDrawer extends CastDrawer {
  constructor(THREE) {
    super(THREE);
    this.edge = this.shared(new THREE.RingGeometry(0.93, 1, 64));
    this.ripple = this.shared(new THREE.RingGeometry(0.96, 1, 64));
    this.disc = this.shared(new THREE.CircleGeometry(1, 64));
  }

  create() {
    const edgeMaterial = this.material(0.4, SUMMON_GREEN);
    const rippleMaterial = this.material(0.5, SUMMON_GREEN);
    const fillMaterial = this.material(0.1, SUMMON_GREEN);
    const object = new this.THREE.Group();
    const edge = this.flat(this.edge, edgeMaterial);
    const ripple = this.flat(this.ripple, rippleMaterial);
    const fill = this.flat(this.disc, fillMaterial);
    object.add(edge, ripple, fill);
    object.visible = false;
    return {
      object,
      draw(cast, record) {
        const x = Number.isFinite(cast.x) ? cast.x : record.x;
        const z = Number.isFinite(cast.z) ? cast.z : record.z;
        if (!(cast.radius > 0) || !Number.isFinite(x) || !Number.isFinite(z)) return false;
        const progress = castProgress(cast);
        const beat = progress * SUMMON_BEATS % 1;
        object.position.set(x, (record.y ?? 0) + CAST_LIFT, z);
        edge.scale.setScalar(cast.radius);
        ripple.scale.setScalar(cast.radius * Math.max(0.05, beat));
        fill.scale.setScalar(cast.radius);
        // The edge beats (brightest at the start of each beat) and grows brighter overall as the roar builds.
        edgeMaterial.opacity = 0.35 + 0.35 * progress + 0.25 * (1 - beat);
        rippleMaterial.opacity = 0.6 * (1 - beat);
        fillMaterial.opacity = 0.06 + 0.3 * progress;
        return true;
      },
      dispose() {
        edgeMaterial.dispose();
        rippleMaterial.dispose();
        fillMaterial.dispose();
      },
    };
  }
}

/** The acid's colour: the warning ring and the pool it announces (EffectViews) are the same yellow-green. */
export const ACID_GREEN = '#b8f02a';

/**
 * An acid spit: a ring the size of the pool where the glob will land (toX/toZ), its centre filling in as the
 * boss rears back, so the player it aims at sees where not to stand.
 */
export class SpitCastDrawer extends CastDrawer {
  constructor(THREE) {
    super(THREE);
    this.edge = this.shared(new THREE.RingGeometry(0.88, 1, 40));
    this.disc = this.shared(new THREE.CircleGeometry(1, 40));
  }

  create() {
    const edgeMaterial = this.material(0.4, ACID_GREEN);
    const fillMaterial = this.material(0.12, ACID_GREEN);
    const object = new this.THREE.Group();
    const edge = this.flat(this.edge, edgeMaterial);
    const fill = this.flat(this.disc, fillMaterial);
    object.add(edge, fill);
    object.visible = false;
    return {
      object,
      draw(cast, record) {
        if (!(cast.radius > 0) || !Number.isFinite(cast.toX) || !Number.isFinite(cast.toZ)) return false;
        const progress = castProgress(cast);
        object.position.set(cast.toX, (record.y ?? 0) + CAST_LIFT, cast.toZ);
        edge.scale.setScalar(cast.radius);
        fill.scale.setScalar(cast.radius * Math.max(0.05, progress));
        edgeMaterial.opacity = 0.4 + 0.55 * progress;
        fillMaterial.opacity = 0.12 + 0.33 * progress;
        return true;
      },
      dispose() {
        edgeMaterial.dispose();
        fillMaterial.dispose();
      },
    };
  }
}

/** A charge: a lane from where the dash starts to where it ends, filling toward the end as it winds up. */
export class ChargeCastDrawer extends CastDrawer {
  constructor(THREE) {
    super(THREE);
    this.plane = this.shared(new THREE.PlaneGeometry(1, 1));
  }

  create() {
    const laneMaterial = this.material(0.2);
    const fillMaterial = this.material(0.25);
    const object = new this.THREE.Group();
    const lane = this.flat(this.plane, laneMaterial);
    const fill = this.flat(this.plane, fillMaterial);
    object.add(lane, fill);
    object.visible = false;
    return {
      object,
      draw(cast, record) {
        const fromX = Number.isFinite(cast.x) ? cast.x : record.x;
        const fromZ = Number.isFinite(cast.z) ? cast.z : record.z;
        if (!Number.isFinite(cast.toX) || !Number.isFinite(cast.toZ)) return false;
        const dx = cast.toX - fromX;
        const dz = cast.toZ - fromZ;
        const length = Math.hypot(dx, dz);
        if (!(length > 0)) return false;
        const width = cast.radius > 0 ? cast.radius * 2 : CHARGE_WIDTH;
        const progress = castProgress(cast);
        object.position.set(fromX, (record.y ?? 0) + CAST_LIFT, fromZ);
        // Yaw 0 looks down -Z, as the enemy records do; a flat plane's +Y lies along -Z.
        object.rotation.y = Math.atan2(-dx, -dz);
        lane.scale.set(width, length, 1);
        lane.position.z = -length / 2;
        const reached = length * Math.max(0.02, progress);
        fill.scale.set(width, reached, 1);
        fill.position.z = -reached / 2;
        laneMaterial.opacity = 0.2 + 0.25 * progress;
        fillMaterial.opacity = 0.25 + 0.45 * progress;
        return true;
      },
      dispose() {
        laneMaterial.dispose();
        fillMaterial.dispose();
      },
    };
  }
}
