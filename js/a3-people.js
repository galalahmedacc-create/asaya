import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as skClone } from './SkeletonUtils.js';
import { A3 } from './a3-core.js';

/* Real people: Quaternius "Universal Base Characters" (CC0) body with PBR skin,
   dressed by shelling the body mesh into a t-shirt / jeans / shoes that share the
   skeleton, animated by the Quaternius Universal Animation Library (CC0). */
let BODY = null;
let SRC = null;
const MENS = {};
const OUTFITS = ['Casual', 'Casual2', 'Worker', 'Farmer', 'Punk', 'Suit', 'W_Casual', 'W_Formal', 'W_Worker', 'W_Witch', 'W_Adventurer', 'Adventurer', 'King'];
const CLIPS = {};
const RT_MAP = {
  spine_01: 'Abdomen', spine_02: 'Torso', spine_03: 'Chest',
  neck_01: 'Neck', Head: 'Head',
  clavicle_l: 'ShoulderL', upperarm_l: 'UpperArmL', lowerarm_l: 'LowerArmL', hand_l: 'HandL',
  clavicle_r: 'ShoulderR', upperarm_r: 'UpperArmR', lowerarm_r: 'LowerArmR', hand_r: 'HandR',
  thigh_l: 'UpperLegL', calf_l: 'LowerLegL', foot_l: 'FootL',
  thigh_r: 'UpperLegR', calf_r: 'LowerLegR', foot_r: 'FootR'
};
const DST_TO_SRC = {};
for (const k in RT_MAP) DST_TO_SRC[RT_MAP[k]] = k;
let SRC_REST = null;
let OUTFIT_I = 0;
let BASE_H = 1.8;
let YMIN = 0;
let HAIR = null;

function relRest(scene) {
  scene.updateMatrixWorld(true);
  const inv = scene.getWorldQuaternion(new THREE.Quaternion()).invert();
  const out = {};
  scene.traverse((o) => { if (o.isBone) out[o.name] = inv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion())); });
  return out;
}
function retargetPose(srcRig, dstRoot, dstRest) {
  srcRig.updateMatrixWorld(true);
  const stack = [{ node: dstRoot, world: new THREE.Quaternion() }];
  while (stack.length) {
    const it = stack.pop(), node = it.node, world = it.world;
    let w = world.clone().multiply(node.quaternion);
    const srcName = node.isBone ? DST_TO_SRC[node.name] : null;
    const srcBone = srcName ? srcRig.getObjectByName(srcName) : null;
    if (srcBone && SRC_REST[srcName] && dstRest[node.name]) {
      const delta = srcBone.getWorldQuaternion(new THREE.Quaternion()).multiply(SRC_REST[srcName].clone().invert());
      w = delta.multiply(dstRest[node.name]);
      node.quaternion.copy(world.clone().invert().multiply(w));
    }
    for (const c of node.children) stack.push({ node: c, world: w });
  }
}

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
  // dressed people (Quaternius Modular Men, CC0): cloned per fighter, posed from the clip library
  const outfits = await Promise.all(OUTFITS.map(async (n) => {
    try { return [n, await loader.loadAsync('assets/models/men/' + n + '.glb')]; }
    catch (e) { return null; }
  }));
  for (const pair of outfits) if (pair) {
    const sc = pair[1].scene;
    sc.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(sc);
    MENS[pair[0]] = sc;
    MENS[pair[0] + '__h'] = Math.max(0.5, bb.max.y - bb.min.y);
    MENS[pair[0] + '__y'] = bb.min.y;
  }
  if (lib && Object.keys(MENS).length) {
    SRC = lib.scene;
    SRC_REST = relRest(SRC);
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
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d3f26, roughness: 0.82, metalness: 0.04 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x2e1d12, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8ad74, roughness: 0.28, metalness: 0.95 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.95 });

  // shaft: tapered with a subtle curve
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const r = 0.030 - t * 0.010 + Math.sin(t * Math.PI) * 0.004;
    pts.push(new THREE.Vector2(Math.max(0.012, r), t * 1.62));
  }
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), woodMat);
  shaft.castShadow = true;
  g.add(shaft);

  // leather grip wrap
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.0075, 6, 16), leather);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.36 + i * 0.042;
    g.add(ring);
  }
  // metal ferrules
  for (const y of [0.10, 1.44]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.035, 14), metal);
    f.position.y = y;
    g.add(f);
  }
  // butt cap
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 12), metal);
  cap.position.y = 0.045; cap.rotation.x = Math.PI;
  g.add(cap);

  // crown: three curved prongs cradling the gem
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const prong = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.0095, 6, 18, Math.PI * 0.85), metal);
    prong.position.set(Math.cos(a) * 0.045, 1.60, Math.sin(a) * 0.045);
    prong.rotation.set(Math.PI / 2, 0, a + Math.PI * 0.5);
    prong.castShadow = true;
    g.add(prong);
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.013, 8, 18), metal);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.575;
  g.add(collar);

  // gem: faceted crystal with a bright core
  const gemMat = new THREE.MeshPhysicalMaterial({
    color, emissive: color, emissiveIntensity: 2.6, roughness: 0.06, metalness: 0.0,
    transmission: 0.6, thickness: 0.3, ior: 1.7, transparent: true, opacity: 0.96, clearcoat: 1
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), gemMat);
  gem.position.y = 1.70;
  gem.scale.set(1, 1.35, 1);
  g.add(gem);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  core.position.y = 1.70;
  g.add(core);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: A3.texGlow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9
  }));
  halo.scale.set(0.34, 0.34, 1); halo.position.y = 1.70;
  const light = new THREE.PointLight(color, 0.6, 2.6, 2);
  light.position.set(0, 1.82, 0.05);
  g.add(halo, light);
  g.userData = { gem, halo, light, core };
  return g;
}

export function setOutfitIndex(i) { OUTFIT_I = i | 0; }

export function makePerson(cfg) {
  const o = Object.assign({
    shirt: 0x3f5d8c, pants: 0x1e2637, skin: 0xc99878, hair: 0x14100e,
    accent: 0xff4a1e, scale: 1, weapon: 'staff', title: ''
  }, cfg || {});

  const root = new THREE.Group();
  const outfitKeys = Object.keys(MENS).filter((k) => k.indexOf('__') < 0);
  const useOutfit = outfitKeys.length ? outfitKeys[(o.outfit != null ? o.outfit : OUTFIT_I++) % outfitKeys.length] : null;
  const model = skClone(useOutfit ? MENS[useOutfit] : BODY.scene);
  const dstRest = useOutfit ? relRest(model) : null;
  model.traverse((m) => {
    if (m.isMesh || m.isSkinnedMesh) {
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      if (m.material && m.material.normalMap) m.material.normalScale = new THREE.Vector2(0.35, 0.35);
      if (m.material && m.material.map && m.material.map.colorSpace === undefined) m.material.map.colorSpace = THREE.SRGBColorSpace;
      if (useOutfit && m.material && m.material.name === 'Skin') {
        m.material = m.material.clone();
        m.material.color = new THREE.Color(o.skin);
        m.material.roughness = 0.85;
      }
      if (!useOutfit && m.material && m.material.name && m.material.name.indexOf('Superhero') >= 0) {
        m.material.color = new THREE.Color(o.skin).lerp(new THREE.Color(0xffffff), 0.5);
        m.material.roughness = 0.82;
        m.material.metalness = 0.0;
      }
    }
  });
  const bodyMesh = pickBody(model);

  // clothes: t-shirt, jeans, shoes
  const shirtTex = fabricTex(o.shirt), jeansTex = fabricTex(o.pants);
  const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, bumpMap: shirtTex, bumpScale: 0.012, roughness: 0.96, metalness: 0.0 });
  const jeansMat = new THREE.MeshStandardMaterial({ map: jeansTex, bumpMap: jeansTex, bumpScale: 0.016, roughness: 0.98, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a20, roughness: 0.72, metalness: 0.05 });
  if (!useOutfit) {
    garment(bodyMesh, 0.578, 0.862, shirtMat, { offset: 0.011, maxX: 0.30 });
    garment(bodyMesh, 0.030, 0.578, jeansMat, { offset: 0.010 });
    garment(bodyMesh, 0.0, 0.038, shoeMat, { offset: 0.006 });
  }

  const s = (1.75 / (useOutfit ? MENS[useOutfit + '__h'] : BASE_H)) * o.scale;
  model.scale.setScalar(s);
  if (useOutfit) {
    model.rotation.y = Math.PI;
    model.position.y = -Math.min(0, MENS[useOutfit + '__y'] || 0) * s;
  }
  root.add(model);
  if (HAIR && !useOutfit) {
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

  // soft contact shadow so everyone sits on the floor
  if (A3.texSoft) {
    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      new THREE.MeshBasicMaterial({ map: A3.texSoft, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.015;
    blob.renderOrder = 1;
    root.add(blob);
  }

  let mixer, actions = {};
  if (useOutfit && SRC && SRC_REST) {
    const srcRig = skClone(SRC);
    const holder = new THREE.Group();
    holder.add(srcRig);
    holder.updateMatrixWorld(true);
    mixer = new THREE.AnimationMixer(srcRig);
    for (const k in CLIPS) actions[k] = mixer.clipAction(CLIPS[k]);
    const inner = mixer.update.bind(mixer);
    mixer.update = (dt) => { inner(dt); retargetPose(srcRig, model, dstRest); };
  } else {
    mixer = new THREE.AnimationMixer(model);
    for (const k in CLIPS) actions[k] = mixer.clipAction(CLIPS[k]);
  }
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
  const hand = model.getObjectByName('HandR') || model.getObjectByName('hand_r') || model.getObjectByName('RightHand') || model;
  const weapon = buildStaff(o.accent);
  weapon.rotation.set(Math.PI - 0.16, 0, -0.10);
  weapon.position.set(0, -0.02, 0.02);
  root.updateMatrixWorld(true);
  const handScale = useOutfit ? (hand.getWorldScale(new THREE.Vector3()).x || 1) : 1;
  weapon.scale.setScalar(0.62 / handScale);
  weapon.position.set(0.01 / handScale, -0.03 / handScale, 0.05 / handScale);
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

export function playAttack(h) { h.play('Sword', { once: true, restart: true, timeScale: 1.15 }); h.state = 'attack'; }
export function playDeath(h) { h.play('Death', { once: true, restart: true, timeScale: 1 }); h.state = 'dead'; }
export function playHit(h) { h.play('Hit', { once: true, restart: true, timeScale: 1.6 }); }

