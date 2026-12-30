import * as THREE from './three.module.js';
import { A3 } from './a3-core.js';

const mat = (color, rough, metal, emissive) => new THREE.MeshStandardMaterial({
  color, roughness: rough == null ? 0.85 : rough, metalness: metal || 0,
  emissive: emissive || 0x000000, emissiveIntensity: emissive ? 1.6 : 0
});

const GEO = {};
function geo(key, make) { if (!GEO[key]) GEO[key] = make(); return GEO[key]; }

export function makeWeapon(kind, color) {
  const g = new THREE.Group();
  if (kind === 'staff') {
    const shaft = new THREE.Mesh(geo('shaft', () => new THREE.CylinderGeometry(0.028, 0.038, 1.75, 8)), mat(0x4a3423, 0.9));
    shaft.position.y = 0.88; shaft.castShadow = true;
    const wrap = new THREE.Mesh(geo('wrap', () => new THREE.CylinderGeometry(0.042, 0.042, 0.22, 8)), mat(0x1a1410, 1));
    wrap.position.y = 0.6;
    const gem = new THREE.Mesh(geo('gem', () => new THREE.OctahedronGeometry(0.115, 0)),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 4, roughness: 0.15, metalness: 0.3 }));
    gem.position.y = 1.82;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(0.85, 0.85, 1); halo.position.y = 1.82;
    const light = new THREE.PointLight(color, 4.2, 6, 2);
    light.position.y = 1.82;
    g.add(shaft, wrap, gem, halo, light);
    g.userData = { gem, halo, light };
  } else {
    // a chair leg / bat-like club: an ordinary person's weapon
    const blade = new THREE.Mesh(geo('blade', () => new THREE.BoxGeometry(0.075, 1.05, 0.075)),
      new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.7, metalness: 0.15, emissive: 0x000000 }));
    blade.position.y = 0.72; blade.castShadow = true;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.25 }));
    halo.scale.set(0.5, 0.5, 1); halo.position.y = 0.9;
    g.add(blade, halo);
    g.userData = { gem: blade, halo };
  }
  return g;
}

/* ordinary human: shirt, jeans, shoes, hair, face */
export function makeHuman(opt) {
  const o = Object.assign({
    shirt: 0x2f3a52, pants: 0x1c2230, skin: 0x8a5f42, hair: 0x14100e,
    accent: 0xff4a1e, weapon: 'staff', scale: 1, bulk: 1, cap: false
  }, opt || {});
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shirtMat = mat(o.shirt, 0.9);
  const pantsMat = mat(o.pants, 0.92);
  const skinMat = mat(o.skin, 0.75);

  // legs (jeans)
  const legGeo = geo('leg', () => new THREE.CapsuleGeometry(0.105, 0.62, 4, 8));
  const legL = new THREE.Mesh(legGeo, pantsMat), legR = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.13, 0.46, 0); legR.position.set(0.13, 0.46, 0);
  legL.castShadow = legR.castShadow = true;
  // shoes
  const shoeGeo = geo('shoe', () => new THREE.BoxGeometry(0.17, 0.1, 0.3));
  const shoeMat = mat(0x101010, 0.6);
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat), shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(-0.13, 0.05, 0.04); shoeR.position.set(0.13, 0.05, 0.04);

  // torso: t-shirt
  const torso = new THREE.Mesh(geo('torso', () => new THREE.CapsuleGeometry(0.27, 0.5, 6, 12)), shirtMat);
  torso.position.y = 1.26; torso.castShadow = true;
  const hips = new THREE.Mesh(geo('hips', () => new THREE.CylinderGeometry(0.24, 0.22, 0.26, 12)), pantsMat);
  hips.position.y = 0.92;
  // neck
  const neck = new THREE.Mesh(geo('neck', () => new THREE.CylinderGeometry(0.07, 0.08, 0.12, 8)), skinMat);
  neck.position.y = 1.62;

  // head with face
  const head = new THREE.Mesh(geo('head', () => new THREE.SphereGeometry(0.155, 18, 14)), skinMat);
  head.position.y = 1.78; head.castShadow = true;
  head.scale.set(0.92, 1.05, 1);
  const hair = new THREE.Mesh(geo('hair', () => new THREE.SphereGeometry(0.163, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)), mat(o.hair, 0.95));
  hair.position.y = 1.8;
  hair.scale.set(0.95, 1.02, 1.02);
  const eyeGeo = geo('eye', () => new THREE.SphereGeometry(0.021, 8, 6));
  const eyeMat = mat(0x0a0a0c, 0.3);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat), eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.055, 1.795, 0.135); eyeR.position.set(0.055, 1.795, 0.135);
  const browGeo = geo('brow', () => new THREE.BoxGeometry(0.06, 0.012, 0.02));
  const browMat = mat(o.hair, 0.9);
  const browL = new THREE.Mesh(browGeo, browMat), browR = new THREE.Mesh(browGeo, browMat);
  browL.position.set(-0.055, 1.835, 0.14); browR.position.set(0.055, 1.835, 0.14);
  const nose = new THREE.Mesh(geo('nose', () => new THREE.ConeGeometry(0.028, 0.07, 6)), skinMat);
  nose.position.set(0, 1.765, 0.15); nose.rotation.x = Math.PI / 2;
  const mouth = new THREE.Mesh(geo('mouth', () => new THREE.BoxGeometry(0.07, 0.012, 0.01)), mat(0x4a2420, 0.7));
  mouth.position.set(0, 1.705, 0.142);
  const jaw = new THREE.Mesh(geo('jaw', () => new THREE.SphereGeometry(0.115, 12, 10)), skinMat);
  jaw.position.set(0, 1.735, 0.02); jaw.scale.set(1, 0.85, 0.95);
  const earGeo = geo('ear', () => new THREE.SphereGeometry(0.035, 8, 6));
  const earL = new THREE.Mesh(earGeo, skinMat), earR = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.145, 1.78, 0.01); earR.position.set(0.145, 1.78, 0.01);
  // fringe
  const fringe = new THREE.Mesh(geo('fringe', () => new THREE.BoxGeometry(0.2, 0.06, 0.09)), mat(o.hair, 0.95));
  fringe.position.set(0, 1.885, 0.10); fringe.rotation.x = 0.25;
  // collar + sleeves
  const collar = new THREE.Mesh(geo('collar', () => new THREE.TorusGeometry(0.1, 0.028, 6, 12)), shirtMat);
  collar.position.set(0, 1.585, 0); collar.rotation.x = Math.PI / 2;

  // arms
  const armGeo = geo('arm', () => new THREE.CapsuleGeometry(0.075, 0.48, 4, 8));
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.33, 1.45, 0); armR.position.set(0.33, 1.45, 0);
  const armLMesh = new THREE.Mesh(armGeo, shirtMat), armRMesh = new THREE.Mesh(armGeo, shirtMat);
  armLMesh.position.y = -0.28; armRMesh.position.y = -0.28;
  armLMesh.castShadow = armRMesh.castShadow = true;
  const foreGeo = geo('fore', () => new THREE.CapsuleGeometry(0.062, 0.26, 4, 8));
  const foreL = new THREE.Mesh(foreGeo, skinMat), foreR = new THREE.Mesh(foreGeo, skinMat);
  foreL.position.y = -0.44; foreR.position.y = -0.44;
  const sleeveGeo = geo('sleeve', () => new THREE.CylinderGeometry(0.098, 0.09, 0.16, 10));
  const sleeveL = new THREE.Mesh(sleeveGeo, shirtMat), sleeveR = new THREE.Mesh(sleeveGeo, shirtMat);
  sleeveL.position.y = -0.16; sleeveR.position.y = -0.16;
  const handL = new THREE.Mesh(geo('hand', () => new THREE.SphereGeometry(0.062, 10, 8)), skinMat);
  handL.position.y = -0.6;
  const handR = new THREE.Mesh(geo('hand', () => new THREE.SphereGeometry(0.062, 10, 8)), skinMat);
  handR.position.y = -0.6;
  armL.add(armLMesh, foreL, sleeveL, handL); armR.add(armRMesh, foreR, sleeveR, handR);

  const hand = new THREE.Group();
  hand.position.y = -0.6;
  hand.rotation.x = -0.35;
  const weapon = makeWeapon(o.weapon, o.accent);
  hand.add(weapon);
  armR.add(hand);

  body.add(legL, legR, shoeL, shoeR, hips, torso, neck, collar, head, jaw, earL, earR, hair, fringe, eyeL, eyeR, browL, browR, nose, mouth, armL, armR);
  body.scale.setScalar(o.scale);
  body.scale.x *= o.bulk;
  body.scale.z *= o.bulk;

  return { root, body, legL, legR, armL, armR, hand, weapon, head, eyes: eyeL, opt: o };
}

export function animateWalk(h, phase, speed) {
  const s = Math.sin(phase) * 0.55 * speed;
  h.legL.rotation.x = s;
  h.legR.rotation.x = -s;
  h.armL.rotation.x = -s * 0.8;
  h.body.position.y = Math.abs(Math.cos(phase)) * 0.03 * speed;
}
