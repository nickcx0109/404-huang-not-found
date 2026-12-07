import * as THREE from 'three';
import { emitterColor } from './Lighting.js';
import { DEG, animate, cloud, makeCanvas, paintedOnce, seeded, smoothstep } from './Shared.js';

// ================================================================================================
// Fog and light you can see. Three.js fog only fades things with distance; what makes the night
// thick is added here: a low mist that drifts, banks of mist that the wind carries past at eye
// height, a paler sky behind a far ridge, a faint cone in front of the flashlight, damp specks
// that show only inside the beam, and cones in front of the lamps that still burn.
//
// These things have to follow the camera, and a prop builder is never told about the camera.
// The driver below is a mesh that draws nothing; Three.js calls its onBeforeRender with the
// camera every frame, and that is where everything is moved.
// ================================================================================================

/** Soft clouds with holes, as a white image whose alpha is the mist. Tiles in both directions. */
export function mistTexture() {
  return paintedOnce('mist', () => {
    const S = 256;
    const canvas = makeCanvas(S, S);
    const g = canvas.getContext('2d');
    const broad = cloud(S, S, 2, 2, 5, 401);
    const patch = cloud(S, S, 1, 1, 2, 402);
    const data = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      // thick in some places, almost gone in others: the road closes in and opens up again
      const alpha = smoothstep(0.34, 0.72, broad[i] * 0.75 + patch[i] * 0.4);
      data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = 255;
      data.data[i * 4 + 3] = 255 * alpha;
    }
    g.putImageData(data, 0, 0);
    return canvas;
  });
}

/** A beam seen from the side: bright at the lamp (top of the image), fading along and toward the rim. */
function beamTexture() {
  return paintedOnce('beam', () => {
    const canvas = makeCanvas(64, 256);
    const g = canvas.getContext('2d');
    const along = g.createLinearGradient(0, 0, 0, 256);
    along.addColorStop(0, 'rgba(255, 255, 255, 0)');
    along.addColorStop(0.12, 'rgba(255, 255, 255, 0.9)');
    along.addColorStop(0.4, 'rgba(255, 255, 255, 0.4)');
    along.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = along;
    g.fillRect(0, 0, 64, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  });
}

/** How wide each nested shell of a light cone is, as a share of the cone's radius. */
const SHELLS = [1, 0.89, 0.78, 0.67, 0.56, 0.45, 0.34, 0.23];

/**
 * A cone of lit fog in front of a lamp. It opens along -Z from the origin; `reach` and `radius`
 * in metres. Purely additive: it never darkens anything and costs no real light.
 */
export function lightCone(color, reach, radius, strength) {
  // Eight cones inside one another, each very faint: where they overlap the fog is brighter,
  // so the beam is densest along its axis and has no hard rim. Four were enough for a beam seen
  // from far off, but from beside a street lamp they showed as four separate wedges; eight steps of
  // half the brightness add up to the same beam and read as one gradient.
  const positions = [];
  const uvs = [];
  SHELLS.forEach((share) => {
    const shell = new THREE.ConeGeometry(radius * share, reach, 24, 1, true).toNonIndexed();
    shell.translate(0, -reach / 2, 0); // tip at the origin
    shell.rotateX(Math.PI / 2);        // opening toward -Z
    positions.push(...shell.attributes.position.array);
    uvs.push(...shell.attributes.uv.array);
    shell.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  const material = new THREE.MeshBasicMaterial({
    map: beamTexture(), color: color.clone().multiplyScalar(strength * 4 / SHELLS.length), transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  material.name = 'ch1:beam';
  const cone = new THREE.Mesh(geometry, material);
  cone.userData.dynamic = true;
  cone.renderOrder = 20;
  return cone;
}

/** One bank of mist: a soft-edged patch of cloud, as brightness (it is drawn additively). */
function bankTexture() {
  return paintedOnce('fog-bank', () => {
    const S = 128;
    const canvas = makeCanvas(S, S);
    const g = canvas.getContext('2d');
    const noise = cloud(S, S, 2, 2, 4, 733);
    const data = g.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const edge = 1 - smoothstep(0.3, 1, Math.hypot((x / S - 0.5) * 2, (y / S - 0.5) * 2.2));
        const value = 255 * edge * (0.3 + 0.7 * smoothstep(0.3, 0.72, noise[i]));
        data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = value;
        data.data[i * 4 + 3] = 255;
      }
    }
    g.putImageData(data, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  });
}

/**
 * The far side of the valley, as brightness: black up to a ridge line with a fringe of treetops,
 * then a glow that is strongest just above the ridge and gone before the top of the image.
 * The ridge is a sum of whole waves, so the image closes on itself when wrapped around a ring.
 */
function ridgeTexture() {
  return paintedOnce('far-ridge', () => {
    const W = 1024;
    const H = 128;
    const canvas = makeCanvas(W, H);
    const g = canvas.getContext('2d');
    const rnd = seeded(211);
    const waves = [1, 2, 3, 5, 8, 13, 21].map((count) => ({ count, phase: rnd() * Math.PI * 2, size: 1 / count }));
    const data = g.createImageData(W, H);
    for (let x = 0; x < W; x++) {
      const turn = (x / W) * Math.PI * 2;
      let ridge = 0;
      waves.forEach((wave) => { ridge += Math.sin(turn * wave.count + wave.phase) * wave.size; });
      // 0.4..0.58 of the image height, plus firs standing on the crest
      const fir = Math.abs(((x * 0.37 + Math.sin(x * 0.11) * 3) % 5) / 5 - 0.5) * 0.035;
      const line = 0.49 + ridge * 0.045 + fir;
      for (let y = 0; y < H; y++) {
        const up = 1 - y / H; // 0 at the bottom of the image, 1 at the top
        const above = up - line;
        const glow = above <= 0 ? 0 : Math.exp(-above / 0.16) * smoothstep(0, 0.012, above) * (1 - smoothstep(0.78, 1, up));
        const i = (y * W + x) * 4;
        data.data[i] = data.data[i + 1] = data.data[i + 2] = 255 * glow;
        data.data[i + 3] = 255;
      }
    }
    g.putImageData(data, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
  });
}

/** Banks of mist: how many, the side of the square around the camera they live in, the wind (m/s). */
const BANKS = { count: 14, box: 46, windX: 0.42, windZ: 0.13 };
/** The ring the far ridge is painted on: radius and height in metres. It must stay inside the camera's far plane. */
const RIDGE = { radius: 31, height: 17, sunk: 2 };

/**
 * Builds the weather of the level: mist layers, banks of mist carried by the wind, the far ridge,
 * the flashlight's cone and the specks in it.
 * Returns a group to add to the scene once.
 */
export function buildWeather(factory) {
  const weather = new THREE.Group();
  weather.name = 'ch1:weather';
  const state = { time: 0 };
  animate(factory, (time) => { state.time = time; });

  // ---- low mist: six sheets between ankle and waist, each drifting its own way ------------------
  const SPAN = 80;
  const mistColor = emitterColor(factory, 'ch1Mist', '#5a6b68');
  const sheets = [];
  for (let i = 0; i < 6; i++) {
    const texture = new THREE.CanvasTexture(mistTexture());
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(SPAN / (34 + i * 9), SPAN / (34 + i * 9));
    const material = new THREE.MeshBasicMaterial({
      map: texture, color: mistColor, transparent: true, opacity: 0.17 - i * 0.018, depthWrite: false,
    });
    material.name = 'ch1:mist';
    const geometry = new THREE.PlaneGeometry(SPAN, SPAN);
    geometry.rotateX(-Math.PI / 2);
    const sheet = new THREE.Mesh(geometry, material);
    sheet.position.y = 0.14 + i * 0.13;
    sheet.frustumCulled = false;
    sheet.matrixAutoUpdate = false;
    sheet.userData.dynamic = true;
    sheet.renderOrder = 12 + i;
    const angle = i * 1.9 + 0.4;
    sheets.push({ sheet, texture, scale: 34 + i * 9, driftX: Math.cos(angle) * (0.05 + i * 0.012), driftZ: Math.sin(angle) * (0.05 + i * 0.012) });
    weather.add(sheet);
  }

  // ---- the flashlight in the fog: a faint cone and damp specks that only show inside it -----------
  const torchColor = emitterColor(factory, 'ch1Torch', '#cfd8d2');
  // Seen from behind the torch a cone would show its rim, so the beam is built from soft round
  // patches standing across it, one behind the other, each as wide as the beam is there.
  const haze = { positions: [], uvs: [], colors: [] };
  [2.2, 3.6, 5.2, 7, 9, 11.5, 14.5].forEach((ahead) => {
    const r = Math.tan(17 * DEG) * ahead * 1.3;
    // Each patch stops just above the road and fades out toward that edge (dark vertices add
    // nothing), so the lit fog does not end in a straight line where it meets the ground.
    const low = Math.max(-r, -1.5);
    const fade = Math.min(r, low + 0.7);
    const rows = [[low, 0], [fade, 1], [r, 1]];
    for (let i = 0; i < rows.length - 1; i++) {
      const [y0, c0] = rows[i];
      const [y1, c1] = rows[i + 1];
      [[-r, y0, c0], [r, y0, c0], [r, y1, c1], [-r, y0, c0], [r, y1, c1], [-r, y1, c1]].forEach(([x, y, c]) => {
        haze.positions.push(x, y, -ahead);
        haze.uvs.push((x / r + 1) / 2, (y / r + 1) / 2);
        haze.colors.push(c, c, c);
      });
    }
  });
  const hazeGeometry = new THREE.BufferGeometry();
  hazeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(haze.positions, 3));
  hazeGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(haze.uvs, 2));
  hazeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(haze.colors, 3));
  const soft = paintedOnce('soft-disc', () => {
    const canvas = makeCanvas(128, 128);
    const g = canvas.getContext('2d');
    const glow = g.createRadialGradient(64, 64, 0, 64, 64, 62);
    glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
    glow.addColorStop(0.5, 'rgba(255, 255, 255, 0.45)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  });
  const cone = new THREE.Mesh(hazeGeometry, new THREE.MeshBasicMaterial({
    map: soft, color: torchColor.clone().multiplyScalar(0.012), transparent: true, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  cone.material.name = 'ch1:torch-haze';
  cone.userData.dynamic = true;
  cone.renderOrder = 20;
  cone.frustumCulled = false;
  cone.matrixAutoUpdate = false;
  weather.add(cone);

  const SPECKS = 1400;
  const BOX = 26;
  const positions = new Float32Array(SPECKS * 3);
  const rnd = seeded(77);
  for (let i = 0; i < SPECKS; i++) {
    positions[i * 3] = (rnd() - 0.5) * BOX;
    positions[i * 3 + 1] = rnd() * 4.2;
    positions[i * 3 + 2] = (rnd() - 0.5) * BOX;
  }
  const speckGeometry = new THREE.BufferGeometry();
  speckGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const speckMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBeam: { value: 0 },                       // 1 while the flashlight is on
      uColor: { value: torchColor.clone() },
      uCell: { value: new THREE.Vector3() },     // camera position, so the cloud of specks wraps around it
      uBox: { value: BOX },
    },
    vertexShader: [
      'uniform float uTime; uniform vec3 uCell; uniform float uBox;',
      'varying float vLit;',
      'void main() {',
      '  vec3 p = position;',
      '  p.x += sin( uTime * 0.21 + position.y * 3.1 ) * 0.35 + uTime * 0.05;',
      '  p.y += sin( uTime * 0.17 + position.x * 2.3 ) * 0.2 - uTime * 0.02;',
      '  p.z += cos( uTime * 0.19 + position.y * 2.7 ) * 0.35;',
      // wrap the cloud around the camera so there are always specks ahead
      '  p.xz = mod( p.xz - uCell.xz + uBox * 0.5, uBox ) - uBox * 0.5 + uCell.xz;',
      '  p.y = mod( p.y, 4.2 );',
      '  vec4 mv = viewMatrix * vec4( p, 1.0 );',
      '  float dist = -mv.z;',
      '  float along = dot( normalize( mv.xyz ), vec3( 0.0, 0.0, -1.0 ) );',
      // inside the beam (it leaves the camera along -Z) and not too far away
      '  vLit = smoothstep( 0.95, 0.985, along ) * smoothstep( 13.0, 2.0, dist ) * step( 0.4, dist );',
      '  gl_PointSize = clamp( 16.0 / max( dist, 0.4 ), 1.0, 3.5 );',
      '  gl_Position = projectionMatrix * mv;',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uColor; uniform float uBeam;',
      'varying float vLit;',
      'void main() {',
      '  vec2 c = gl_PointCoord - 0.5;',
      '  float round = smoothstep( 0.5, 0.1, length( c ) );',
      '  gl_FragColor = vec4( uColor * 0.32 * vLit * uBeam * round, 1.0 );',
      '}',
    ].join('\n'),
  });
  speckMaterial.name = 'ch1:specks';
  const specks = new THREE.Points(speckGeometry, speckMaterial);
  specks.frustumCulled = false;
  specks.userData.dynamic = true;
  specks.renderOrder = 21;
  weather.add(specks);

  // ---- mist that moves at eye height: banks carried across the road by the wind ----------------------
  // The sheets above lie flat, so they only show when you look down. These stand up and face the
  // camera. They are fixed in the world, drift with the wind and wrap around the camera; all of
  // them are one mesh whose corners are rewritten every frame. Additive: brightness is the fade.
  const bankColor = emitterColor(factory, 'ch1FogBank', '#000000');
  const bankCount = factory.greybox.ch1FogBank ? BANKS.count : 0;
  const bankRnd = seeded(31);
  const banks = [];
  const bankUvs = [];
  for (let i = 0; i < bankCount; i++) {
    banks.push({
      x: bankRnd() * BANKS.box, z: bankRnd() * BANKS.box, y: 0.5 + bankRnd() * 1.4,
      w: 7 + bankRnd() * 6, h: 2.6 + bankRnd() * 1.8, phase: bankRnd() * 6.28, speed: 0.7 + bankRnd() * 0.6,
    });
    const u0 = i % 2;
    bankUvs.push(u0, 0, 1 - u0, 0, 1 - u0, 1, u0, 0, 1 - u0, 1, u0, 1);
  }
  const bankGeometry = new THREE.BufferGeometry();
  const bankPositions = new THREE.BufferAttribute(new Float32Array(bankCount * 18), 3);
  const bankFades = new THREE.BufferAttribute(new Float32Array(bankCount * 18), 3);
  bankGeometry.setAttribute('position', bankPositions);
  bankGeometry.setAttribute('color', bankFades);
  bankGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(bankUvs, 2));
  const bankMesh = new THREE.Mesh(bankGeometry, new THREE.MeshBasicMaterial({
    map: bankTexture(), color: bankColor, transparent: true, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  bankMesh.material.name = 'ch1:fog-bank';
  bankMesh.userData.dynamic = true;
  bankMesh.renderOrder = 19;
  bankMesh.frustumCulled = false;
  bankMesh.matrixAutoUpdate = false;
  bankMesh.visible = bankCount > 0;
  weather.add(bankMesh);
  const wrap = (value, centre) => centre + ((((value - centre + BANKS.box / 2) % BANKS.box) + BANKS.box) % BANKS.box) - BANKS.box / 2;

  // ---- far away: the ridge across the valley, against a sky one shade paler than the fog -----------
  // The camera sees no further than the fog (about 37 m), so the ridge cannot be a real mountain.
  // It is painted on a ring that travels with the camera and never turns with it: a skybox with
  // one row. Only the sky above the ridge is drawn, as a faint glow; the ridge itself is the fog.
  const ridge = new THREE.Mesh(
    new THREE.CylinderGeometry(RIDGE.radius, RIDGE.radius, RIDGE.height, 48, 1, true),
    new THREE.MeshBasicMaterial({
      map: ridgeTexture(), color: emitterColor(factory, 'ch1Sky', '#000000'), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.BackSide,
    })
  );
  ridge.material.name = 'ch1:far-ridge';
  ridge.userData.dynamic = true;
  ridge.renderOrder = 5;
  ridge.frustumCulled = false;
  ridge.matrixAutoUpdate = false;
  ridge.visible = Boolean(factory.greybox.ch1Sky);
  weather.add(ridge);

  // ---- the driver: draws nothing, but is told about the camera every frame -------------------------
  const driver = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
  );
  driver.frustumCulled = false;
  driver.userData.dynamic = true;
  driver.renderOrder = -100;
  const aim = new THREE.Matrix4();
  driver.onBeforeRender = (renderer, scene, camera) => {
    const eye = camera.position;
    sheets.forEach(({ sheet, texture, scale, driftX, driftZ }) => {
      // the sheet follows the player; its pattern stays where it is in the world and drifts slowly
      sheet.matrixWorld.makeTranslation(eye.x, sheet.position.y, eye.z);
      texture.offset.set(eye.x / scale + driftX * state.time, -eye.z / scale + driftZ * state.time);
    });
    ridge.matrixWorld.makeTranslation(eye.x, RIDGE.height / 2 - RIDGE.sunk, eye.z);
    // The corners below are world positions; whatever the weather hangs under must not move them.
    bankMesh.matrixWorld.identity();
    banks.forEach((bank, i) => {
      const x = wrap(bank.x + BANKS.windX * bank.speed * state.time, eye.x);
      const z = wrap(bank.z + BANKS.windZ * bank.speed * state.time, eye.z);
      const dx = x - eye.x;
      const dz = z - eye.z;
      const dist = Math.hypot(dx, dz) || 1;
      // gone before it reaches the face, gone before it wraps to the other side of the square
      const fade = smoothstep(3, 8, dist) * (1 - smoothstep(14, 22, dist)) * (0.75 + 0.25 * Math.sin(state.time * 0.21 + bank.phase));
      const rx = (-dz / dist) * bank.w / 2;
      const rz = (dx / dist) * bank.w / 2;
      const y0 = bank.y;
      const y1 = bank.y + bank.h;
      const corners = [[x - rx, y0, z - rz], [x + rx, y0, z + rz], [x + rx, y1, z + rz], [x - rx, y0, z - rz], [x + rx, y1, z + rz], [x - rx, y1, z - rz]];
      corners.forEach((corner, k) => {
        bankPositions.setXYZ(i * 6 + k, corner[0], corner[1], corner[2]);
        bankFades.setXYZ(i * 6 + k, fade, fade, fade);
      });
    });
    bankPositions.needsUpdate = true;
    bankFades.needsUpdate = true;
    let torch = null;
    for (const child of camera.children) if (child.isSpotLight) torch = child;
    const lit = torch && torch.intensity > 0 ? 1 : 0;
    cone.visible = lit === 1;
    // tip a little below the eye, where the hand holding the torch is
    cone.matrixWorld.copy(camera.matrixWorld);
    speckMaterial.uniforms.uTime.value = state.time;
    speckMaterial.uniforms.uBeam.value = lit;
    speckMaterial.uniforms.uCell.value.copy(eye);
  };
  weather.add(driver);
  return weather;
}
