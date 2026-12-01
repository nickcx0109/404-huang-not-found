import * as THREE from 'three';
import { makeCanvas, paintedOnce, seeded, wetMaterial } from './Shared.js';

// ---- marks on the road: one image, 4 x 4 cells --------------------------------------------------

export const MARK = Object.freeze({
  pothole: 0, puddleA: 1, puddleB: 2, skid: 3,
  blood: 4, steps: 5, oil: 6, glass: 7,
  claw: 8, hand: 9, moss: 10, holes: 11,
  splash: 12, leaves: 13, cracks: 14, soft: 15,
});

export function markTexture() {
  return paintedOnce('marks', () => {
    const canvas = makeCanvas(1024, 1024);
    const g = canvas.getContext('2d');
    const blob = (rnd, x, y, radius, points, wobble) => {
      g.beginPath();
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const r = radius * (1 - wobble / 2 + wobble * rnd());
        if (i === 0) g.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
        else g.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      }
      g.closePath();
    };
    const painters = [];
    painters[MARK.pothole] = (rnd) => { // broken rim, gravel, a dark hole
      g.fillStyle = 'rgba(30, 29, 27, 0.9)';
      blob(rnd, 128, 128, 112, 26, 0.35);
      g.fill();
      for (let i = 0; i < 500; i++) {
        const angle = rnd() * 6.28;
        const out = 30 + rnd() * 80;
        const tone = 30 + rnd() * 60;
        g.fillStyle = 'rgb(' + tone + ',' + tone + ',' + (tone - 4) + ')';
        g.fillRect(128 + Math.cos(angle) * out, 128 + Math.sin(angle) * out, 1 + rnd() * 5, 1 + rnd() * 4);
      }
      g.fillStyle = 'rgba(6, 6, 6, 0.95)';
      blob(rnd, 128, 128, 74, 20, 0.4);
      g.fill();
    };
    const puddle = (rnd) => { // water: only its shape matters, the material makes it shine
      g.fillStyle = 'rgba(10, 12, 12, 0.55)';
      blob(rnd, 128, 128, 116, 24, 0.5);
      g.fill();
      g.fillStyle = 'rgba(6, 8, 8, 0.9)';
      blob(rnd, 128, 128, 98, 24, 0.45);
      g.fill();
      for (let i = 0; i < 5; i++) {
        blob(rnd, 128 + (rnd() - 0.5) * 150, 128 + (rnd() - 0.5) * 150, 14 + rnd() * 26, 12, 0.5);
        g.fill();
      }
    };
    painters[MARK.puddleA] = puddle;
    painters[MARK.puddleB] = puddle;
    painters[MARK.skid] = (rnd) => { // two tyre marks bending to one side as the car left the road
      g.strokeStyle = 'rgba(6, 6, 6, 0.75)';
      g.lineCap = 'round';
      [70, 150].forEach((x) => {
        for (let pass = 0; pass < 5; pass++) {
          g.lineWidth = 5 + rnd() * 9;
          g.globalAlpha = 0.25 + rnd() * 0.3;
          g.beginPath();
          g.moveTo(x + (rnd() - 0.5) * 6, 250);
          g.bezierCurveTo(x, 170, x + 10, 90, x + 60 + (rnd() - 0.5) * 8, 8);
          g.stroke();
        }
      });
    };
    painters[MARK.blood] = (rnd) => { // something dragged: streaks top to bottom with gaps
      g.strokeStyle = '#3f0e0a';
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        let x = 60 + rnd() * 136;
        g.lineWidth = 2 + rnd() * rnd() * 22;
        g.globalAlpha = 0.3 + rnd() * 0.6;
        g.beginPath();
        g.moveTo(x, -8);
        for (let y = 20; y <= 266; y += 24) {
          x += (rnd() - 0.5) * 12;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 1;
      for (let i = 0; i < 22; i++) {
        g.beginPath();
        g.ellipse(20 + rnd() * 216, rnd() * 256, 20 + rnd() * 50, 3 + rnd() * 9, (rnd() - 0.5) * 0.4, 0, 6.28);
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    };
    painters[MARK.steps] = () => { // one muddy boot print, toe up
      g.fillStyle = 'rgba(46, 36, 24, 0.85)';
      g.beginPath();
      g.ellipse(128, 96, 34, 62, 0, 0, 6.28);
      g.fill();
      g.beginPath();
      g.ellipse(128, 198, 27, 32, 0, 0, 6.28);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let y = 44; y < 230; y += 13) g.fillRect(84, y, 88, 4.5);
      g.fillRect(84, 156, 88, 12);
      g.globalCompositeOperation = 'source-over';
    };
    painters[MARK.oil] = (rnd) => { // what leaked out from under a car
      for (let i = 0; i < 30; i++) {
        const x = 128 + (rnd() - 0.5) * 150;
        const y = 128 + (rnd() - 0.5) * 150;
        const radius = 20 + rnd() * 60;
        const stain = g.createRadialGradient(x, y, 0, x, y, radius);
        stain.addColorStop(0, 'rgba(4, 4, 5, 0.5)');
        stain.addColorStop(1, 'rgba(4, 4, 5, 0)');
        g.fillStyle = stain;
        g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    };
    painters[MARK.glass] = (rnd) => { // splinters of a car window
      for (let i = 0; i < 260; i++) {
        const out = Math.pow(rnd(), 0.7) * 112;
        const angle = rnd() * 6.28;
        g.save();
        g.translate(128 + Math.cos(angle) * out, 128 + Math.sin(angle) * out);
        g.rotate(rnd() * 6.28);
        g.fillStyle = 'rgba(' + (150 + rnd() * 70) + ',' + (170 + rnd() * 60) + ',' + (170 + rnd() * 60) + ',' + (0.5 + rnd() * 0.5) + ')';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(2 + rnd() * 7, 1 + rnd() * 3);
        g.lineTo(1 + rnd() * 3, 3 + rnd() * 6);
        g.closePath();
        g.fill();
        g.restore();
      }
    };
    painters[MARK.claw] = (rnd) => { // four gouges through bark, pale wood underneath
      for (let i = 0; i < 4; i++) {
        const x = 62 + i * 42 + (rnd() - 0.5) * 10;
        g.strokeStyle = 'rgba(8, 6, 4, 0.9)';
        g.lineWidth = 11;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x, 30 + rnd() * 20);
        g.quadraticCurveTo(x + 14, 128, x + 30 + (rnd() - 0.5) * 10, 216 + rnd() * 20);
        g.stroke();
        g.strokeStyle = 'rgba(150, 128, 92, 0.8)';
        g.lineWidth = 4;
        g.stroke();
      }
    };
    painters[MARK.hand] = (rnd) => { // a hand pressed on and dragged down
      g.fillStyle = '#4a100c';
      g.globalAlpha = 0.9;
      g.beginPath();
      g.ellipse(128, 86, 27, 30, 0, 0, 6.28);
      g.fill();
      [[-25, 26, -0.22], [-9, 34, -0.07], [8, 35, 0.06], [24, 28, 0.2]].forEach(([dx, length, lean]) => {
        g.save();
        g.translate(128 + dx, 62);
        g.rotate(lean);
        g.beginPath();
        g.ellipse(0, -length / 2, 6.5, length / 2 + 4, 0, 0, 6.28);
        g.fill();
        g.restore();
      });
      g.save();
      g.translate(96, 92);
      g.rotate(-0.9);
      g.beginPath();
      g.ellipse(0, -10, 7, 17, 0, 0, 6.28);
      g.fill();
      g.restore();
      g.lineCap = 'round';
      [-22, -8, 6, 20].forEach((dx) => {
        const slide = g.createLinearGradient(0, 100, 0, 246);
        slide.addColorStop(0, 'rgba(74, 16, 12, 0.8)');
        slide.addColorStop(1, 'rgba(74, 16, 12, 0)');
        g.strokeStyle = slide;
        g.lineWidth = 5 + rnd() * 9;
        g.beginPath();
        g.moveTo(128 + dx, 100);
        g.lineTo(128 + dx + (rnd() - 0.5) * 16, 180 + rnd() * 66);
        g.stroke();
      });
    };
    painters[MARK.moss] = (rnd) => {
      for (let i = 0; i < 70; i++) {
        const x = 30 + rnd() * 196;
        const y = 30 + rnd() * 196;
        const radius = 8 + rnd() * 30;
        const patch = g.createRadialGradient(x, y, 0, x, y, radius);
        patch.addColorStop(0, 'rgba(38, 50, 28, 0.55)');
        patch.addColorStop(1, 'rgba(38, 50, 28, 0)');
        g.fillStyle = patch;
        g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    };
    painters[MARK.holes] = (rnd) => { // bullet holes through painted metal: bare ring, dark hole
      for (let i = 0; i < 6; i++) {
        const x = 50 + rnd() * 156;
        const y = 50 + rnd() * 156;
        g.fillStyle = 'rgba(150, 150, 146, 0.9)';
        blob(rnd, x, y, 10 + rnd() * 6, 9, 0.5);
        g.fill();
        g.fillStyle = '#030303';
        g.beginPath();
        g.arc(x, y, 4.5 + rnd() * 2, 0, 6.28);
        g.fill();
      }
    };
    painters[MARK.splash] = (rnd) => { // mud thrown up behind a wheel: thick low down, thin above
      for (let i = 0; i < 420; i++) {
        const y = 250 - Math.pow(rnd(), 2.2) * 230;
        const x = 128 + (rnd() - 0.5) * (236 - (250 - y) * 0.5);
        g.fillStyle = 'rgba(' + (48 + rnd() * 20) + ',' + (38 + rnd() * 14) + ',' + (26 + rnd() * 10) + ',' + (0.35 + rnd() * 0.5) + ')';
        g.beginPath();
        g.ellipse(x, y, 1 + rnd() * 5 * (y / 250), 2 + rnd() * 9 * (y / 250), 0, 0, 6.28);
        g.fill();
      }
    };
    painters[MARK.leaves] = (rnd) => { // a drift of wet leaves
      const colours = ['#4a3a22', '#3d2f1c', '#55452a', '#34291a', '#5a4a30', '#2c2418'];
      for (let i = 0; i < 520; i++) {
        const out = Math.pow(rnd(), 0.8) * 112;
        const angle = rnd() * 6.28;
        g.save();
        g.translate(128 + Math.cos(angle) * out, 128 + Math.sin(angle) * out * 0.8);
        g.rotate(rnd() * 3.14);
        g.fillStyle = colours[Math.floor(rnd() * colours.length)];
        g.globalAlpha = 0.6 + rnd() * 0.4;
        g.beginPath();
        g.ellipse(0, 0, 5 + rnd() * 6, 2.5 + rnd() * 2.5, 0, 0, 6.28);
        g.fill();
        g.restore();
      }
    };
    painters[MARK.cracks] = (rnd) => { // glass hit at one point: rays to the edge, rings between them
      g.strokeStyle = 'rgba(214, 226, 226, 0.85)';
      g.lineCap = 'round';
      const cx = 110 + rnd() * 36;
      const cy = 110 + rnd() * 36;
      for (let i = 0; i < 15; i++) {
        let x = cx;
        let y = cy;
        let heading = (i / 15) * 6.28 + (rnd() - 0.5) * 0.3;
        g.lineWidth = 0.8 + rnd() * 1.2;
        g.beginPath();
        g.moveTo(x, y);
        for (let step = 0; step < 9; step++) {
          heading += (rnd() - 0.5) * 0.3;
          x += Math.cos(heading) * 17;
          y += Math.sin(heading) * 17;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.lineWidth = 0.8;
      [24, 50, 82].forEach((radius) => {
        for (let i = 0; i < 15; i++) {
          if (rnd() < 0.3) continue;
          const a0 = (i / 15) * 6.28;
          const a1 = ((i + 1) / 15) * 6.28;
          g.beginPath();
          g.moveTo(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius);
          g.lineTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius);
          g.stroke();
        }
      });
    };
    painters[MARK.soft] = () => { // a soft round patch, for faked light and mist
      const light = g.createRadialGradient(128, 128, 0, 128, 128, 124);
      light.addColorStop(0, 'rgba(255, 255, 255, 1)');
      light.addColorStop(0.4, 'rgba(255, 255, 255, 0.4)');
      light.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = light;
      g.fillRect(0, 0, 256, 256);
    };
    painters.forEach((paint, index) => {
      g.save();
      g.beginPath();
      g.rect((index % 4) * 256 + 3, Math.floor(index / 4) * 256 + 3, 250, 250);
      g.clip();
      g.translate((index % 4) * 256, Math.floor(index / 4) * 256);
      paint(seeded(7919 * (index + 1)));
      g.restore();
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 4;
    return texture;
  });
}

/** Marks that lie on a surface and take light and fog like it. */
export function markMaterial(factory) {
  return wetMaterial(factory, 'marks', () => ({
    map: markTexture(), roughness: 0.85, transparent: true, depthWrite: false, envMapIntensity: 0.15,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
}

/** Standing water: almost a mirror, dark, showing the foggy sky. Only its outline comes from the image. */
export function waterMaterial(factory) {
  return wetMaterial(factory, 'water', () => ({
    map: markTexture(), color: new THREE.Color(0.5, 0.56, 0.56), roughness: 0.02, transparent: true, depthWrite: false,
    envMapIntensity: 1.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }));
}

/**
 * Collects flat quads (each showing one cell of the marks image) and turns them into ONE mesh,
 * so any number of marks costs a single draw call.
 */
export class QuadSheet {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
  }

  /** Quad through four corners (counter-clockwise seen from its front), showing one cell. */
  add(cell, a, b, c, d, normal) {
    const column = cell % 4;
    const row = Math.floor(cell / 4);
    const u0 = column / 4;
    const u1 = (column + 1) / 4;
    const v0 = 1 - (row + 1) / 4;
    const v1 = 1 - row / 4;
    const corners = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]];
    corners.forEach(([p, u, v]) => {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(normal[0], normal[1], normal[2]);
      this.uvs.push(u, v);
    });
    return this;
  }

  /** Quad lying on the ground around (x, z); with turn 0 the top of the image points to -Z. */
  floor(cell, x, z, width, depth, turn, y) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const corner = (dx, dz) => [x + dx * cos + dz * sin, y, z - dx * sin + dz * cos];
    const w = width / 2;
    const d = depth / 2;
    return this.add(cell, corner(-w, d), corner(w, d), corner(w, -d), corner(-w, -d), [0, 1, 0]);
  }

  get empty() {
    return this.positions.length === 0;
  }

  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.userData.dynamic = true; // already one mesh: keep it out of the engine's batching
    return mesh;
  }
}
