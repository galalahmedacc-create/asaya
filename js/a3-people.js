import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as skClone } from './SkeletonUtils.js';
import { A3 } from './a3-core.js';

/* Real rigged human (Quaternius "Animated Human", CC0) with vertex-coloured clothing */
let GLTF = null;
let BASE_H = 1.8;

export async function loadCharacters() {
  const loader = new GLTFLoader();
  GLTF = await loader.loadAsync('assets/models/human.glb');
  let h = 0;
  GLTF.scene.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry) {
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      h = Math.max(h, b.max.y - b.min.y);
    }
  });
  BASE_H = h || 1.8;
  window.__BASE_H = BASE_H;
  return GLTF;
}

const SKIN = [0x9c6a44, 0x8a5a38, 0x7a4f33, 0x6b4229, 0xa9764c];
const HAIR = [0x14100e, 0x1e140d, 0x0a0908, 0x2a1e14];

function colorize(mesh, cfg) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const n = pos.count;
  const colors = new Float32Array(n * 3);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const H = bb.max.y - bb.min.y;
  const cx = (bb.max.x + bb.min.x) / 2;
  const shirt = new THREE.Color(cfg.shirt).multiplyScalar(0.95);
  const pants = new THREE.Color(cfg.pants).multiplyScalar(0.9);
  const skin = new THREE.Color(cfg.skin);
  const shoe = new THREE.Color(0x121216);
  const hair = new THREE.Color(cfg.hair);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = (y - bb.min.y) / H;
    const side = Math.abs(x - cx);
    if (t < 0.055) c.copy(shoe);
    else if (t < 0.47) c.copy(pants);
    else if (t < 0.60 && side > H * 0.10) c.copy(skin);      // forearms / hands
    else if (t < 0.80) {
      if (side > H * 0.12) c.copy(shirt);                    // upper arms (sleeves)
      else c.copy(shirt);
    } else if (t < 0.875) c.copy(skin);                      // neck
    else if (t > 0.93 && z < 0.02) c.copy(hair);             // top / back of head
    else c.copy(skin);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.04, skinning: true });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
}

function buildStaff(color) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.78, metalness: 0.05 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x3a2517, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9a06a, roughness: 0.32, metalness: 0.9 });
  // turned shaft
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = 0.028 + Math.sin(t * Math.PI) * 0.016 + (t < 0.08 ? 0.012 : 0);
    pts.push(new THREE.Vector2(r, t * 1.55));
  }
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), woodMat);
  shaft.castShadow = true;
  // grip wrap
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.3, 10), darkWood);
  grip.position.y = 0.5;
  // ferrules
  for (const y of [0.12, 1.45]) {
    const f = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 14), metal);
    f.rotation.x = Math.PI / 2; f.position.y = y;
    g.add(f);
  }
  // claw cradle
  for (const s of [-1, 1]) {
    const claw = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 5, 12, Math.PI * 0.9), metal);
    claw.position.set(s * 0.02, 1.6, 0);
    claw.rotation.set(Math.PI / 2, 0, s * 0.5);
    g.add(claw);
  }
  // gem
  const gemMat = new THREE.MeshPhysicalMaterial({
    color, emissive: color, emissiveIntensity: 2.2, roughness: 0.08, metalness: 0.1,
    transmission: 0.55, thickness: 0.25, ior: 1.6, transparent: true, opacity: 0.95
  });
  const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0), gemMat);
  gem.position.y = 1.66;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(0.75, 0.75, 1); halo.position.y = 1.66;
  const light = new THREE.PointLight(color, 4.5, 6, 2);
  light.position.y = 1.66;
  g.add(shaft, grip, gem, halo, light);
  g.userData = { gem, halo, light };
  return g;
}

export function makePerson(cfg) {
  const o = Object.assign({
    shirt: 0x3a4a6a, pants: 0x1d2433, skin: SKIN[2], hair: HAIR[0],
    accent: 0xff4a1e, scale: 1, weapon: 'staff', title: ''
  }, cfg || {});

  const root = new THREE.Group();
  const model = skClone(GLTF.scene);
  model.traverse((m) => {
    if (m.isSkinnedMesh) colorize(m, o);
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
  });
  const s = (1.75 / BASE_H) * o.scale;
  model.scale.setScalar(s);
  root.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of GLTF.animations) actions[clip.name] = mixer.clipAction(clip);
  let current = null;
  function play(name, opt) {
    opt = opt || {};
    const a = actions[name];
    if (!a) return;
    if (current === a && !opt.restart) { if (opt.timeScale) a.timeScale = opt.timeScale; return; }
    if (current) current.fadeOut(0.15);
    a.reset();
    a.setLoop(opt.once ? THREE.LoopOnce : THREE.LoopRepeat, opt.once ? 1 : Infinity);
    a.clampWhenFinished = !!opt.once;
    a.timeScale = opt.timeScale || 1;
    a.fadeIn(0.15).play();
    current = a;
  }
  play('Idle');

  // weapon in the right hand
  const hand = model.getObjectByName('RightHand') || model;
  const weapon = buildStaff(o.accent);
  weapon.rotation.set(-0.35, 0, 0);
  weapon.position.set(0, -0.02, 0.02);
  hand.add(weapon);

  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: o.hair, roughness: 0.95 })
  );
  const headBone = model.getObjectByName('Head');
  if (headBone) { hairMesh.position.set(0, 0.055, -0.015); hairMesh.scale.set(1.02, 0.7, 1.08); headBone.add(hairMesh);
    const eyeGeo = new THREE.SphereGeometry(0.016, 8, 6);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x14121a, roughness: 0.35 });
    for (const sx of [-1, 1]) {
      const e2 = new THREE.Mesh(eyeGeo, eyeMat);
      e2.position.set(sx * 0.038, 0.025, 0.088);
      headBone.add(e2);
    }
  }

  return {
    root, model, body: root, mixer, actions, play, hand, weapon, opt: o,
    legL: { rotation: { x: 0 } }, legR: { rotation: { x: 0 } },
    armL: { rotation: { x: 0, z: 0 } }, armR: { rotation: { x: 0, z: 0 } },
    head: headBone, eyes: { material: { color: new THREE.Color(0) } },
    state: 'idle'
  };
}

export function animateWalk(h, phase, speed) {
  if (!h.play) return;
  if (speed > 0.6) { h.play('Run', { timeScale: 1.15 }); h.state = 'run'; }
  else if (speed > 0.05) { h.play('Walk', { timeScale: 1.0 }); h.state = 'walk'; }
  else { h.play('Idle'); h.state = 'idle'; }
}

export function playAttack(h) { h.play('Punch', { once: true, restart: true, timeScale: 1.5 }); h.state = 'attack'; }
export function playDeath(h) { h.play('Death', { once: true, restart: true, timeScale: 1 }); h.state = 'dead'; }
export function playHit(h) { h.play('Punch', { once: true, restart: true, timeScale: 2.2 }); }
