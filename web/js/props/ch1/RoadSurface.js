import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { MARK, QuadSheet, markMaterial, waterMaterial } from './Decals.js';
import { forestOf } from './ForestProps.js';
import { emitterColor } from './Lighting.js';
import {
  animate, clamp01, cloud, colourTexture, dataTexture, hash01, makeCanvas, paintedOnce,
  scatter, seeded, smoothstep, tint, wetMaterial, wetSet,
} from './Shared.js';
import { buildWeather, mistTexture } from './Weather.js';

// ================================================================================================
// The wet road at night. Everything below is painted on canvases when the level loads, from fixed
// seeds: no image is downloaded and every load looks the same. Textures are at most 1024 px.
// ================================================================================================

// ---- asphalt: one image covers the full 7 m width and 14 m of length ---------------------------

const ROAD_TILE = 14;

function roadTextures() {
  return paintedOnce('road', () => {
    const W = 512;
    const H = 1024;
    const colour = makeCanvas(W, H);
    const rough = makeCanvas(W, H);
    const cg = colour.getContext('2d');
    const rg = rough.getContext('2d');
    const broad = cloud(W, H, 3, 6, 4, 101);
    const grain = cloud(W, H, 64, 128, 2, 102);
    const water = cloud(W, H, 2, 4, 4, 103);
    const dirt = cloud(W, H, 5, 10, 3, 104);
    const bite = cloud(W, H, 4, 8, 3, 105);
    const rnd = seeded(106);
    const cd = cg.createImageData(W, H);
    const rd = rg.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const u = x / W;
        const edge = Math.min(u, 1 - u) * 7; // metres to the nearer edge
        // where the wheels run the surface is worn smoother and holds water
        const lane = u < 0.5 ? u * 2 : (u - 0.5) * 2;
        const track = Math.exp(-Math.pow((lane - 0.3) / 0.07, 2)) + Math.exp(-Math.pow((lane - 0.72) / 0.07, 2));
        const speck = rnd();
        let grey = 92 + 36 * grain[i] + 26 * (broad[i] - 0.5) + 6 * track + (speck < 0.03 ? 34 : speck > 0.975 ? -26 : 0);
        const pool = smoothstep(0.58, 0.68, water[i] + 0.1 * (1 - clamp01(edge / 1.2)) + 0.05 * track);
        const damp = smoothstep(0.44, 0.6, water[i]);
        grey *= 1 - 0.42 * damp - 0.2 * pool;
        let r = grey;
        let g = grey;
        let b = grey + 3;
        // mud and rotting leaves creep in from the shoulder
        const mud = clamp01(1 - edge / (0.35 + 1.5 * dirt[i]));
        if (mud > 0) {
          const tone = 0.55 + 0.7 * grain[i];
          r += (88 * tone - r) * mud;
          g += (72 * tone - g) * mud;
          b += (52 * tone - b) * mud;
        }
        cd.data[i * 4] = r;
        cd.data[i * 4 + 1] = g;
        cd.data[i * 4 + 2] = b;
        // the edge of the tarmac is broken away, more in some places than in others
        const crumble = 0.03 + 0.5 * Math.pow(bite[i], 3) + (bite[i] > 0.74 ? 0.5 : 0);
        cd.data[i * 4 + 3] = edge > crumble ? 255 : 0;
        const dull = 0.6 - 0.12 * track + 0.3 * mud - 0.1 * damp;
        const value = 255 * (dull + (0.03 - dull) * pool);
        rd.data[i * 4] = rd.data[i * 4 + 1] = rd.data[i * 4 + 2] = value;
        rd.data[i * 4 + 3] = 255;
      }
    }
    cg.putImageData(cd, 0, 0);
    rg.putImageData(rd, 0, 0);

    // Everything painted on top goes through this, so it never fills in the broken edge.
    cg.globalCompositeOperation = 'source-atop';
    const line = seeded(107);

    // patches of newer tar, darker and smoother, with a seam around them
    for (let i = 0; i < 3; i++) {
      const px = 60 + line() * 300;
      const py = line() * H;
      const pw = 60 + line() * 120;
      const ph = 90 + line() * 200;
      [cg, rg].forEach((ctx, isRough) => {
        for (const shift of [-H, 0, H]) {
          ctx.fillStyle = isRough ? 'rgba(96, 96, 96, 0.75)' : 'rgba(22, 22, 24, 0.5)';
          ctx.fillRect(px, py + shift, pw, ph);
          ctx.strokeStyle = isRough ? 'rgba(40, 40, 40, 0.8)' : 'rgba(10, 10, 10, 0.6)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(px, py + shift, pw, ph);
        }
      });
    }

    // lane markings on their own layer, worn through before they go onto the road
    const marks = makeCanvas(W, H);
    const mg = marks.getContext('2d');
    mg.fillStyle = '#b79a3f'; // centre: double yellow
    mg.fillRect(W / 2 - 9, 0, 6, H);
    mg.fillRect(W / 2 + 3, 0, 6, H);
    mg.fillStyle = '#b9b7ad'; // edges: white
    mg.fillRect(15, 0, 7, H);
    mg.fillRect(W - 22, 0, 7, H);
    const md = mg.getImageData(0, 0, W, H);
    const wear = cloud(W, H, 6, 12, 4, 108);
    for (let i = 0; i < W * H; i++) {
      const u = (i % W) / W;
      const edge = Math.min(u, 1 - u) * 7;
      const mud = clamp01(1 - edge / (0.35 + 1.5 * dirt[i]));
      md.data[i * 4 + 3] *= clamp01((wear[i] - 0.36) * 4) * (0.35 + 0.4 * grain[i]) * (1 - mud);
    }
    mg.putImageData(md, 0, 0);
    cg.drawImage(marks, 0, 0);

    // cracks: long ones that wander along the road, and a patch of crazing
    const crack = (ctx, colourStyle, width) => {
      const walk = seeded(109);
      ctx.strokeStyle = colourStyle;
      ctx.lineCap = 'round';
      for (let n = 0; n < 9; n++) {
        let x = 40 + walk() * (W - 80);
        let y = walk() * H;
        let heading = Math.PI / 2 + (walk() - 0.5) * 1.2;
        const steps = 30 + Math.floor(walk() * 90);
        ctx.lineWidth = width * (0.6 + walk());
        for (const shift of [-H, 0, H]) {
          const local = seeded(1000 + n);
          let cx = x;
          let cy = y + shift;
          let h = heading;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let s = 0; s < steps; s++) {
            h += (local() - 0.5) * 0.7;
            cx += Math.cos(h) * 7;
            cy += Math.sin(h) * 7;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      }
      const craze = seeded(110);
      ctx.lineWidth = width * 0.6;
      for (let n = 0; n < 90; n++) {
        const x = 300 + craze() * 150;
        const y = 600 + craze() * 190;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (craze() - 0.5) * 44, y + (craze() - 0.5) * 44);
        ctx.lineTo(x + (craze() - 0.5) * 44, y + (craze() - 0.5) * 44);
        ctx.stroke();
      }
    };
    crack(cg, 'rgba(6, 6, 6, 0.85)', 1.6);
    crack(rg, 'rgba(20, 20, 20, 0.9)', 2.4); // water sits in the cracks
    cg.globalCompositeOperation = 'source-over';
    return { map: colourTexture(colour), roughnessMap: dataTexture(rough) };
  });
}

// ---- forest floor: one image covers 8 x 8 m -------------------------------------------------------

function groundTextures() {
  return paintedOnce('ground', () => {
    const S = 1024;
    const colour = makeCanvas(S, S);
    const rough = makeCanvas(S, S);
    const cg = colour.getContext('2d');
    const rg = rough.getContext('2d');
    const broad = cloud(S, S, 3, 3, 5, 201);
    const fine = cloud(S, S, 96, 96, 2, 202);
    const water = cloud(S, S, 3, 3, 4, 203);
    const moss = cloud(S, S, 5, 5, 4, 204);
    const cd = cg.createImageData(S, S);
    const rd = rg.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const tone = 0.55 + 0.55 * broad[i] + 0.35 * (fine[i] - 0.5);
      let r = 74 * tone;
      let g = 64 * tone;
      let b = 48 * tone;
      const green = smoothstep(0.56, 0.7, moss[i]);
      r += (52 * tone - r) * green * 0.8;
      g += (68 * tone - g) * green * 0.8;
      b += (40 * tone - b) * green * 0.8;
      const pool = smoothstep(0.62, 0.7, water[i]); // muddy water: brown and cloudy
      const damp = smoothstep(0.5, 0.64, water[i]);
      r *= 1 - 0.35 * damp;
      g *= 1 - 0.35 * damp;
      b *= 1 - 0.35 * damp;
      r += (38 - r) * pool * 0.6;
      g += (30 - g) * pool * 0.6;
      b += (20 - b) * pool * 0.6;
      cd.data[i * 4] = r;
      cd.data[i * 4 + 1] = g;
      cd.data[i * 4 + 2] = b;
      cd.data[i * 4 + 3] = 255;
      const dull = 0.9 - 0.25 * damp;
      const value = 255 * (dull + (0.12 - dull) * pool);
      rd.data[i * 4] = rd.data[i * 4 + 1] = rd.data[i * 4 + 2] = value;
      rd.data[i * 4 + 3] = 255;
    }
    cg.putImageData(cd, 0, 0);
    rg.putImageData(rd, 0, 0);
    // a layer of fallen leaves and twigs; anything near an edge is drawn again on the other side
    const rnd = seeded(205);
    const wrapped = (x, y, draw) => {
      for (const dx of [-S, 0, S]) {
        for (const dy of [-S, 0, S]) {
          if (x + dx < -40 || x + dx > S + 40 || y + dy < -40 || y + dy > S + 40) continue;
          draw(x + dx, y + dy);
        }
      }
    };
    const leafColours = ['#4a3a22', '#3d2f1c', '#55452a', '#34291a', '#5a4a30', '#2c2418', '#3f3a24'];
    for (let n = 0; n < 5200; n++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const w = 5 + rnd() * 7;
      const h = 2.5 + rnd() * 3;
      const turn = rnd() * Math.PI;
      const fill = leafColours[Math.floor(rnd() * leafColours.length)];
      const alpha = 0.55 + rnd() * 0.45;
      wrapped(x, y, (px, py) => {
        cg.save();
        cg.translate(px, py);
        cg.rotate(turn);
        cg.globalAlpha = alpha;
        cg.fillStyle = fill;
        cg.beginPath();
        cg.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
        cg.fill();
        cg.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        cg.lineWidth = 0.6;
        cg.beginPath();
        cg.moveTo(-w, 0);
        cg.lineTo(w, 0);
        cg.stroke();
        cg.restore();
      });
    }
    cg.globalAlpha = 1;
    cg.lineCap = 'round';
    for (let n = 0; n < 260; n++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const turn = rnd() * Math.PI * 2;
      const length = 14 + rnd() * 60;
      const width = 1 + rnd() * 2.6;
      wrapped(x, y, (px, py) => {
        cg.strokeStyle = 'rgba(18, 14, 10, 0.9)';
        cg.lineWidth = width;
        cg.beginPath();
        cg.moveTo(px, py);
        cg.lineTo(px + Math.cos(turn) * length, py + Math.sin(turn) * length);
        cg.stroke();
      });
    }
    return { map: colourTexture(colour), roughnessMap: dataTexture(rough) };
  });
}

/** Rings spreading from drops that fall into puddles: each quad waits, shows one widening ring, waits again. */
function rippleMaterial(factory) {
  const set = wetSet(factory);
  if (!set.has('ripples')) {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      uniforms: { uTime: { value: 0 }, uColor: { value: emitterColor(factory, 'ch1Mist', '#34423f').multiplyScalar(1.6) } },
      vertexShader: [
        'attribute vec2 aDrop; varying vec2 vUv; varying vec2 vDrop;',
        'void main() { vUv = uv; vDrop = aDrop; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec2 vDrop;',
        'void main() {',
        '  float cycle = fract( uTime * vDrop.y + vDrop.x );',   // most of the cycle nothing happens
        '  float t = cycle / 0.3;',
        '  float d = length( vUv - 0.5 ) * 2.0;',
        '  float ring = smoothstep( 0.09, 0.0, abs( d - t * 0.92 ) ) * ( 1.0 - t ) * step( cycle, 0.3 );',
        '  gl_FragColor = vec4( uColor * ring, 1.0 );',
        '}',
      ].join('\n'),
    });
    material.name = 'ch1:ripples';
    animate(factory, (time) => { material.uniforms.uTime.value = time; });
    set.set('ripples', material);
  }
  return set.get('ripples');
}

/** A bank of mist hanging over standing water; it shifts slowly. */
function poolMistMaterial(factory) {
  const set = wetSet(factory);
  if (!set.has('pool-mist')) {
    const texture = new THREE.CanvasTexture(mistTexture());
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    const material = new THREE.MeshBasicMaterial({
      map: texture, color: emitterColor(factory, 'ch1Mist', '#34423f'), transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
    });
    material.name = 'ch1:pool-mist';
    animate(factory, (time) => texture.offset.set(time * 0.012, time * 0.008));
    set.set('pool-mist', material);
  }
  return set.get('pool-mist');
}

export class RoadSurface {
  /** Worn paint on the road: a flat strip the size the level gives. */
  static laneMark(ctx) {
    const mark = ctx.factory.box(ctx.size, 'ch1RoadLine');
    mark.castShadow = false;
    return mark;
  }

  /**
   * One leg of the road, along the longer side of `size`: cracked, patched tarmac with worn
   * lines and a broken edge, half wet everywhere and standing water in the low places; pot holes,
   * drifts of leaves and muddy prints on top; leaves, grit and twigs along the shoulders.
   * Nothing here collides. Three draw calls for the surface and its marks, three for the litter.
   */
  static road(ctx) {
    const { factory, size, prop } = ctx;
    const alongX = size.w > size.d;
    const width = alongX ? size.d : size.w;
    const length = (alongX ? size.w : size.d) + 0.8; // legs overlap a little where they meet
    const half = width / 2;
    const rnd = seeded(Math.floor(hash01(prop, 1) * 1e6) + 17);
    const leg = new THREE.Group();
    // tell the forest where the road runs: trees, plants and far outlines are placed around it
    forestOf(factory).roads.push(alongX
      ? { x1: prop.x - size.w / 2, z1: prop.z, x2: prop.x + size.w / 2, z2: prop.z }
      : { x1: prop.x, z1: prop.z + size.d / 2, x2: prop.x, z2: prop.z - size.d / 2 });

    const textures = roadTextures();
    const asphalt = wetMaterial(factory, 'road', () => ({
      map: textures.map, roughnessMap: textures.roughnessMap, alphaTest: 0.5,
      color: tint(factory, 'ch1RoadTint'), envMapIntensity: 0.55,
    }));
    const geometry = new THREE.PlaneGeometry(width, length);
    geometry.rotateX(-Math.PI / 2);
    const uv = geometry.attributes.uv;
    const tile = ROAD_TILE * (0.9 + 0.3 * rnd()); // each leg repeats at its own length
    const start = rnd();
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * length) / tile + start);
    const surface = new THREE.Mesh(geometry, asphalt);
    surface.position.y = 0.03 + 0.004 * rnd();
    surface.receiveShadow = true;
    surface.userData.dynamic = true;
    leg.add(surface);

    const marks = new QuadSheet();
    const water = new QuadSheet();
    const holes = 1 + (rnd() < 0.4 ? 1 : 0);
    for (let i = 0; i < holes; i++) {
      const x = (rnd() - 0.5) * width * 0.6;
      const z = (rnd() - 0.5) * length * 0.7;
      const across = 0.9 + rnd() * 0.7;
      marks.floor(MARK.pothole, x, z, across, across * 0.8, rnd() * 6.28, 0.04);
      water.floor(MARK.puddleA, x, z, across * 0.75, across * 0.6, rnd() * 6.28, 0.044);
    }
    // standing water from the size of a hand to three metres, mostly at the edges and in the wheel tracks
    const bigPools = [];
    const pools = Math.round(length / 5);
    for (let i = 0; i < pools; i++) {
      const pick = rnd();
      const across = pick < 0.5 ? 0.15 + rnd() * 0.5 : pick < 0.88 ? 0.7 + rnd() * 1.1 : 2 + rnd() * 1.2;
      const x = rnd() < 0.65 ? (rnd() < 0.5 ? -1 : 1) * (half - 0.3 - rnd() * 0.9) : (rnd() - 0.5) * width * 0.7;
      const z = (rnd() - 0.5) * length;
      water.floor(rnd() < 0.5 ? MARK.puddleA : MARK.puddleB, x, z, across, across * (0.5 + rnd() * 0.6), rnd() * 6.28, 0.043);
      if (across > 0.6) bigPools.push({ x, z, across });
    }
    const drifts = Math.round(length / 9);
    for (let i = 0; i < drifts; i++) {
      const x = (rnd() < 0.5 ? -1 : 1) * (half - 0.2 + rnd() * 0.8);
      marks.floor(MARK.leaves, x, (rnd() - 0.5) * length, 1.4 + rnd() * 1.6, 0.9 + rnd(), rnd() * 6.28, 0.041);
    }
    for (let walker = 0; walker < 2; walker++) { // somebody came through here on foot, out of the mud
      let x = (rnd() - 0.5) * width * 0.7;
      let z = (rnd() - 0.5) * length * 0.8;
      let heading = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.8;
      const steps = 10 + Math.floor(rnd() * 8);
      for (let i = 0; i < steps; i++) {
        heading += (rnd() - 0.5) * 0.25;
        x += -Math.sin(heading) * 0.66;
        z += -Math.cos(heading) * 0.66;
        if (Math.abs(x) > half - 0.3) break;
        const side = (i % 2 ? 1 : -1) * 0.1;
        marks.floor(MARK.steps, x + Math.cos(heading) * side, z - Math.sin(heading) * side, 0.13, 0.3, heading, 0.042);
      }
    }
    const markMesh = marks.mesh(markMaterial(factory));
    markMesh.renderOrder = 1;
    const waterMesh = water.mesh(waterMaterial(factory));
    waterMesh.renderOrder = 2;
    leg.add(markMesh, waterMesh);

    // drops from the branches fall into the larger puddles: a ring spreads and is gone, now and then
    const rings = { positions: [], uvs: [], phases: [] };
    // and the mist lies thicker over standing water
    const fogBank = { positions: [], uvs: [] };
    bigPools.forEach((pool) => {
      const drops = pool.across > 1.5 ? 3 : 1;
      for (let i = 0; i < drops; i++) {
        const cx = pool.x + (rnd() - 0.5) * pool.across * 0.5;
        const cz = pool.z + (rnd() - 0.5) * pool.across * 0.3;
        const r = 0.16 + rnd() * 0.14;
        const phase = rnd();
        const rate = 0.12 + rnd() * 0.2;
        [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, 1, 0, 0], [1, -1, 1, 1], [-1, -1, 0, 1]].forEach(([sx, sz, u, v]) => {
          rings.positions.push(cx + sx * r, 0.05, cz + sz * r);
          rings.uvs.push(u, v);
          rings.phases.push(phase, rate);
        });
      }
      if (pool.across > 1.1) {
        const half = pool.across * 1.1;
        const turn = rnd() * 6.28;
        const y = 0.22 + rnd() * 0.25;
        const corner = (sx, sz) => [pool.x + (sx * Math.cos(turn) + sz * Math.sin(turn)) * half, y, pool.z + (-sx * Math.sin(turn) + sz * Math.cos(turn)) * half];
        [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, 1, 0, 0], [1, -1, 1, 1], [-1, -1, 0, 1]].forEach(([sx, sz, u, v]) => {
          fogBank.positions.push(...corner(sx, sz));
          fogBank.uvs.push(u, v);
        });
      }
    });
    if (rings.positions.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(rings.positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(rings.uvs, 2));
      geometry.setAttribute('aDrop', new THREE.Float32BufferAttribute(rings.phases, 2));
      const drops = new THREE.Mesh(geometry, rippleMaterial(factory));
      drops.userData.dynamic = true;
      drops.renderOrder = 8;
      leg.add(drops);
    }
    if (fogBank.positions.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(fogBank.positions, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(fogBank.uvs, 2));
      const bank = new THREE.Mesh(geometry, poolMistMaterial(factory));
      bank.userData.dynamic = true;
      bank.renderOrder = 11;
      leg.add(bank);
    }

    // litter along the shoulders: thick at the edge of the tarmac, thinning both ways
    const leafMaterial = wetMaterial(factory, 'leaf', () => ({
      color: Palette.color(typeof factory.greybox.ch1Leaf === 'string' ? factory.greybox.ch1Leaf : '#2e2416'),
      roughness: 0.45, side: THREE.DoubleSide, envMapIntensity: 0.3,
    }));
    const leaf = new THREE.PlaneGeometry(0.085, 0.05);
    leaf.rotateX(-Math.PI / 2);
    leg.add(scatter(leaf, leafMaterial, Math.round(length * 9), (o) => {
      const loose = rnd() < 0.12;
      const x = loose ? (rnd() - 0.5) * width : (rnd() < 0.5 ? -1 : 1) * (half - 0.7 + rnd() * rnd() * 3.2);
      o.position.set(x, 0.036 + rnd() * 0.02, (rnd() - 0.5) * length);
      o.rotation.set(rnd() * 0.5 - 0.25, rnd() * 6.28, rnd() * 0.5 - 0.25);
      o.scale.setScalar(0.7 + rnd() * 0.9);
    }));
    leg.add(scatter(new THREE.IcosahedronGeometry(0.03, 0), factory.material('ch1Rock'), Math.round(length * 5), (o) => {
      o.position.set((rnd() < 0.5 ? -1 : 1) * (half + (rnd() - 0.35) * 1.4), 0.03, (rnd() - 0.5) * length);
      o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      o.scale.set(0.5 + rnd() * 1.7, 0.4 + rnd() * 0.6, 0.5 + rnd() * 1.7);
    }));
    const twig = new THREE.CylinderGeometry(0.008, 0.012, 1, 4);
    twig.rotateZ(Math.PI / 2);
    leg.add(scatter(twig, factory.material('ch1Log'), Math.round(length * 1.4), (o) => {
      o.position.set((rnd() - 0.5) * width * 1.3, 0.045, (rnd() - 0.5) * length);
      o.rotation.set(0, rnd() * 6.28, (rnd() - 0.5) * 0.2);
      o.scale.set(0.15 + rnd() * 0.55, 1, 1);
    }));

    if (alongX) leg.rotation.y = Math.PI / 2;
    const placed = new THREE.Group();
    placed.add(leg);
    return placed;
  }

  /**
   * The forest floor under everything: wet earth, moss, a layer of leaves and twigs, brown water
   * standing in the hollows. One flat sheet; `size` is how much of the level it covers.
   */
  static ground(ctx) {
    const { factory, size } = ctx;
    const textures = groundTextures();
    const material = wetMaterial(factory, 'ground', () => ({
      map: textures.map, roughnessMap: textures.roughnessMap,
      color: tint(factory, 'ch1GroundTint'), envMapIntensity: 0.35,
    }));
    const geometry = new THREE.PlaneGeometry(size.w, size.d);
    geometry.rotateX(-Math.PI / 2);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size.w) / 8, (uv.getY(i) * size.d) / 8);
    const floor = new THREE.Mesh(geometry, material);
    floor.position.y = 0.012;
    floor.receiveShadow = true;
    floor.userData.dynamic = true;
    // the level has one ground, so this is also where its weather (mist, torch beam, specks) is hung
    const world = new THREE.Group();
    world.add(floor, buildWeather(factory));
    return world;
  }
}
