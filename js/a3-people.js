import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as skClone } from './SkeletonUtils.js';
import { A3 } from './a3-core.js';

/* Real people: Quaternius "Universal Base Characters" (CC0) body with PBR skin,
   dressed by shelling the body mesh into a t-shirt / jeans / shoes that share the
   skeleton, animated by the Quaternius Universal Animation Library (CC0). */
let BODY = null;
const CLIPS = {};
let BASE_H = 1.8;
let YMIN = 0;
let HAIR = null;

export async function loadCharacters() {
  const loader = new GLTFLoader();
  BODY = await loader.loadAsync('assets/models/uc/Superhero_Male_FullBody.gltf');
  let lib = null;
  try { lib = await loader.loadAsync('assets/models/uc/UAL1.glb'); } catch (e) { console.warn('anim lib missing', e); }
  const want = {
    Idle: 'Idle_Loop', Walk: 'Jog_Fwd_Loop', Run: 'Sprint_Loop',
    Punch: 'Spell_Simple_Shoot', Death: 'Death01', Jump: 'Jump_Loop',
    Hit: 'Hit_Chest', Cast: 'Spell_Simple_Idle_Loop', Sword: 'Sword_Attack', Roll: 'Roll'
  };
  if (lib) {
    const byName = {};
    for (const c of lib.animations) byName[c.name] = c;
    for (const k in want) if (byName[want[k]]) CLIPS[k] = byName[want[k]];
  }
  try {
    const hg = await loader.loadAsync('assets/models/uc/Hair_SimpleParted.gltf');
    let hm = null;
    hg.scene.traverse((o) => { if (o.isMesh && !hm) hm = o; });
    if (hm) {
      const g = hm.geometry.clone();
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new THREE.Vector3());
      g.translate(-c.x, -c.y, -c.z);
      g.computeBoundingBox();
      HAIR = { geo: g, center: c, mat: hm.material };
    }
  } catch (e) { console.warn('hair missing', e); }
  const body = pickBody(BODY.scene);
  const pos = body.geometry.attributes.position;
  let ymin = 1e9, ymax = -1e9;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
  YMIN = ymin; BASE_H = ymax - ymin || 1.8;
  window.__BASE_H = BASE_H;
  return BODY;
}

function pickBody(scene) {
  let body = null;
  scene.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o;
  });
  return body;
}

const fabricCache = new Map();
function fabricTex(hex) {
  if (fabricCache.has(hex)) return fabricCache.get(hex);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const col = new THREE.Color(hex);
  x.fillStyle = '#' + col.getHexString(); x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) { x.fillStyle = 'rgba(0,0,0,' + (0.05 + Math.random() * 0.05) + ')'; x.fillRect(0, i, 128, 1); }
  for (let i = 0; i < 128; i += 2) { x.fillStyle = 'rgba(255,255,255,' + (0.03 + Math.random() * 0.04) + ')'; x.fillRect(i, 0, 1, 128); }
  for (let i = 0; i < 1400; i++) { x.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.06) + ')'; x.fillRect(Math.random() * 128, Math.random() * 128, 1, 1); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.anisotropy = 4;
  fabricCache.set(hex, t);
  return t;
}

/* shell the body mesh into a garment: keep the triangles inside a height band and
   push their vertices out along the normals */
function garment(bodyMesh, lo, hi, mat, opt) {
  opt = opt || {};
  const g = bodyMesh.geometry;
  const p = g.attributes.position, n = g.attributes.normal;
  const idx = g.index.array;
  const H = BASE_H;
  const keep = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - YMIN) / H;
    if (t < lo || t > hi) continue;
    if (opt.maxX !== undefined && Math.abs(p.getX(i)) > opt.maxX) continue;
    keep[i] = 1;
  }
  const out = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (keep[a] && keep[b] && keep[c]) out.push(a, b, c);
  }
  if (!out.length) return null;
  const geo = new THREE.BufferGeometry();
  const P = p.clone(), N = n.clone();
  const off = opt.offset || 0.01;
  for (let i = 0; i < P.count; i++) {
    if (!keep[i]) continue;
    P.setXYZ(i, P.getX(i) + N.getX(i) * off, P.getY(i) + N.getY(i) * off, P.getZ(i) + N.getZ(i) * off);
  }
  geo.setAttribute('position', P);
  geo.setAttribute('normal', N);
  if (g.attributes.uv) geo.setAttribute('uv', g.attributes.uv.clone());
  geo.setAttribute('skinIndex', g.attributes.skinIndex.clone());
  geo.setAttribute('skinWeight', g.attributes.skinWeight.clone());
  geo.setIndex(out);
  const m = new THREE.SkinnedMesh(geo, mat);
  m.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
  m.bindMode = bodyMesh.bindMode;
  m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
  bodyMesh.parent.add(m);
  return m;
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
    const r = 0.042 + Math.sin(t * Math.PI) * 0.024 + (t < 0.08 ? 0.016 : 0);
    pts.push(new THREE.Vector2(r, t * 1.55));
  }
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), woodMat);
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
  const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 1), gemMat);
  gem.position.y = 1.66;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(1.05, 1.05, 1); halo.position.y = 1.66;
  const light = new THREE.PointLight(color, 0.9, 3.4, 2);
  light.position.set(0, 1.86, 0.16);
  g.add(shaft, grip, gem, halo, light);
  g.userData = { gem, halo, light };
  return g;
}


export function makePerson(cfg) {
  const o = Object.assign({
    shirt: 0x3f5d8c, pants: 0x1e2637, skin: 0xc99878, hair: 0x14100e,
    accent: 0xff4a1e, scale: 1, weapon: 'staff', title: ''
  }, cfg || {});

  const root = new THREE.Group();
  const model = skClone(BODY.scene);
  model.traverse((m) => {
    if (m.isMesh || m.isSkinnedMesh) {
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      if (m.material && m.material.normalMap) m.material.normalScale = new THREE.Vector2(0.35, 0.35);
      if (m.material && m.material.map && m.material.map.colorSpace === undefined) m.material.map.colorSpace = THREE.SRGBColorSpace;
      if (m.material && m.material.name && m.material.name.indexOf('Superhero') >= 0) {
        m.material.color = new THREE.Color(o.skin).lerp(new THREE.Color(0xffffff), 0.62);
        m.material.roughness = 0.72;
      }
    }
  });
  const bodyMesh = pickBody(model);

  // clothes: t-shirt, jeans, shoes
  const shirtMat = new THREE.MeshStandardMaterial({ map: fabricTex(o.shirt), roughness: 0.92, metalness: 0.0 });
  const jeansMat = new THREE.MeshStandardMaterial({ map: fabricTex(o.pants), roughness: 0.95, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a20, roughness: 0.72, metalness: 0.05 });
  garment(bodyMesh, 0.558, 0.862, shirtMat, { offset: 0.011, maxX: 0.30 });
  garment(bodyMesh, 0.030, 0.558, jeansMat, { offset: 0.010 });
  garment(bodyMesh, 0.0, 0.038, shoeMat, { offset: 0.006 });

  const s = (1.75 / BASE_H) * o.scale;
  model.scale.setScalar(s);
  root.add(model);
  if (HAIR) {
    const hb = model.getObjectByName('Head');
    if (hb) {
      model.updateMatrixWorld(true);
      const hmat = HAIR.mat.clone();
      hmat.color = new THREE.Color(o.hair);
      if (hmat.map) hmat.map = null;
      hmat.roughness = 0.82;
      const hair = new THREE.Mesh(HAIR.geo, hmat);
      hair.position.copy(hb.worldToLocal(HAIR.center.clone()));
      hair.scale.setScalar(1.08 / s);
      hair.castShadow = true;
      hb.add(hair);
    }
  }

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const k in CLIPS) actions[k] = mixer.clipAction(CLIPS[k]);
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
  const hand = model.getObjectByName('hand_r') || model.getObjectByName('RightHand') || model;
  const weapon = buildStaff(o.accent);
  weapon.rotation.set(Math.PI - 0.35, 0, 0);
  weapon.position.set(0, -0.02, 0.02);
  weapon.scale.setScalar(0.62);
  hand.add(weapon);

  const headBone = model.getObjectByName('Head') || null;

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

export function playAttack(h) { h.play('Punch', { once: true, restart: true, timeScale: 1.25 }); h.state = 'attack'; }
export function playDeath(h) { h.play('Death', { once: true, restart: true, timeScale: 1 }); h.state = 'dead'; }
export function playHit(h) { h.play('Hit', { once: true, restart: true, timeScale: 1.6 }); }
