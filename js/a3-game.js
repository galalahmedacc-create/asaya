import * as THREE from './three.module.js';
import { A3 } from './a3-core.js';
import { loadCharacters, makePerson, animateWalk, playAttack, playDeath, playHit, setOutfitIndex } from './a3-people.js';
import { loadProps } from './a3-props.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
if (!A3.init(canvas)) throw new Error('no webgl');

const ELEM = {
  fire: { c: 0xff3d1a, name: 'النار', dmg: 26, reach: 3.4, arc: 2.2, cd: 0.36, desc: 'نار حمرا بتحرق العدو وبيفضل مولّع.' },
  ice: { c: 0x2fa8ff, name: 'التلج', dmg: 19, reach: 3.5, arc: 2.0, cd: 0.32, desc: 'تلج أزرق بيبطّأ العدو وبيجمّده.' },
  shadow: { c: 0x2fd97a, name: 'السُم', dmg: 22, reach: 3.4, arc: 2.1, cd: 0.34, desc: 'سُم أخضر بيشفط منه صحة ويديهالك.' },
  bolt: { c: 0x8a6bff, name: 'البرق', dmg: 21, reach: 3.3, arc: 1.8, cd: 0.25, desc: 'برق أزرق سريع، والضربة بتنط للعدو اللي جنبه.' }
};
const ORDER = ['fire', 'ice', 'shadow', 'bolt'];
const COST = { fire: 0, ice: 140, shadow: 300, bolt: 480 };

const S = {
  mode: 'menu', wave: 1, waveState: 'prep', timer: 0, queue: [], spawnT: 0,
  enemies: [], shots: [], hp: 100, maxHp: 100, combo: 0, comboT: 0, cd: 0, charge: 0,
  kills: 0, runEss: 0, ess: 0, best: 0, unlocked: { fire: true }, elem: 'fire',
  hitstop: 0, shake: 0, joy: { x: 0, y: 0 }, paused: false, t: 0, fpsAcc: 0, fpsN: 0, pendingStart: false
};
window.__g = S;
window.__spawn = (k) => spawnEnemy(k);
window.__swing = (x, z) => doSwing(x, z, false, 200);
window.__player = () => mage;
window.__scene = () => A3.scene;
window.__grant = (n) => { save.ess += n; hud(); return save.ess; };
window.__saveState = () => ({ ess: save.ess, elem: save.elem, unlocked: Object.keys(save.unlocked) });
window.__killAll = () => {
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    const e = S.enemies[i];
    if (!e.dead) { e.hp = 0; killEnemy(e); }
    A3.scene.remove(e.h.root);
  }
  S.enemies.length = 0;
  S.queue.length = 0;
};
window.__spawnO = (kind, outfit) => { setOutfitIndex(outfit); return spawnEnemy(kind); };
window.__start = () => { try { startRun(); return 'ok'; } catch (e) { return 'ERR ' + (e && e.message); } };
window.__snap = () => { if (A3.composer) A3.composer.render(); else A3.renderer.render(A3.scene, A3.camera); return A3.renderer.domElement.toDataURL('image/png'); };

/* ---------------- player ---------------- */
let mage = null;
const P = { pos: new THREE.Vector3(), yaw: Math.PI, r: 0.5, speed: 4.4, invuln: 0, walk: 0 };
let staffLight, staffGem, staffHalo;

async function boot() {
  try {
    await loadCharacters();
  } catch (e) {
    console.error('character load failed', e);
  }
  try {
    await loadProps();
  } catch (e) {
    console.error('prop load failed', e);
  }
  mage = makePerson({ outfit: 4, shirt: 0x4e6394, pants: 0x22293a, hair: 0x14100e, skin: 0x9c6a44, accent: ELEM.fire.c, weapon: 'staff' });
  A3.scene.add(mage.root);
  mage.root.position.set(0, 0, 0);
  P.pos = mage.root.position;
  staffLight = mage.weapon.userData.light;
  staffGem = mage.weapon.userData.gem;
  staffHalo = mage.weapon.userData.halo;
  setElem(save.elem);
  hud();
  if (S.pendingStart) {
    S.pendingStart = false;
    ['menu', 'shop', 'over'].forEach(k => $(k).classList.remove('show'));
    startRun();
  }
}

function setElem(id) {
  S.elem = id;
  const c = ELEM[id].c;
  if (!mage) return;
  staffGem.material.color.setHex(c);
  staffGem.material.emissive.setHex(c);
  staffHalo.material.color.setHex(c);
  staffLight.color.setHex(c);
}

/* ---------------- trail ribbon ---------------- */
const TRAIL_N = 16;
const trailGeo = new THREE.BufferGeometry();
const trailPos = new Float32Array(TRAIL_N * 2 * 3);
const trailUv = new Float32Array(TRAIL_N * 2 * 2);
for (let i = 0; i < TRAIL_N; i++) {
  const u = i / (TRAIL_N - 1);
  trailUv[i * 4] = u; trailUv[i * 4 + 1] = 0;
  trailUv[i * 4 + 2] = u; trailUv[i * 4 + 3] = 1;
}
const trailIdx = [];
for (let i = 0; i < TRAIL_N - 1; i++) {
  const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
  trailIdx.push(a, b, c, b, d, c);
}
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
trailGeo.setAttribute('uv', new THREE.BufferAttribute(trailUv, 2));
trailGeo.setIndex(trailIdx);
const trailMat = new THREE.MeshBasicMaterial({
  map: A3.texSoft, color: ELEM.fire.c, transparent: true, opacity: 0.8,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
});
const trail = new THREE.Mesh(trailGeo, trailMat);
trail.frustumCulled = false;
trail.visible = false;
A3.scene.add(trail);
const trailPts = [];
const tipWorld = new THREE.Vector3();
const baseWorld = new THREE.Vector3();

/* ---------------- enemies ---------------- */
const ENEMY_KINDS = {
  thug: { hp: 44, spd: 2.0, dmg: 9, ess: 8, scale: 1.0, weapon: 'club', shirt: 0x8a6640, pants: 0x232f42, accent: 0xff8a3a, hair: 0x120e0c, skin: 0x8a5a38 },
  fighter: { hp: 72, spd: 2.6, dmg: 13, ess: 12, scale: 1.06, weapon: 'club', shirt: 0x9c3c46, pants: 0x1c2230, accent: 0xff4a4a, hair: 0x0e0b0a, skin: 0x9c6a44 },
  staffer: { hp: 58, spd: 2.2, dmg: 11, ess: 10, scale: 1.0, weapon: 'staff', shirt: 0x3f6e80, pants: 0x18242e, accent: 0x5ad0ff, hair: 0x1a1210, skin: 0x7a4f33 },
  boss: { hp: 400, spd: 1.8, dmg: 20, ess: 150, scale: 1.35, weapon: 'staff', shirt: 0x6a2230, pants: 0x10131c, accent: 0xff3d1a, hair: 0x0a0808, skin: 0x6b4229 }
};

function spawnEnemy(kind) {
  const d = ENEMY_KINDS[kind];
  const h = makePerson({
    shirt: d.shirt, pants: d.pants, hair: d.hair, skin: d.skin, accent: d.accent,
    weapon: d.weapon, scale: d.scale, outfit: kind === 'boss' ? 12 : undefined
  });
  const a = Math.random() * Math.PI * 2;
  const r = 7.6 + Math.random() * 1.8;
  h.root.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  h.root.rotation.y = Math.atan2(-h.root.position.x, -h.root.position.z);
  A3.scene.add(h.root);
  const hpScale = 1 + (S.wave - 1) * 0.1;
  const e = {
    kind, h, hp: d.hp * hpScale, maxHp: d.hp * hpScale, spd: d.spd, dmg: d.dmg, ess: d.ess,
    wind: 0, cd: Math.random() * 0.8, flash: 0, vx: 0, vz: 0, walk: 0, dead: false,
    stagger: 0, dieT: 0, slow: 0
  };
  S.enemies.push(e);
  A3.burst(h.root.position.clone().setY(1.2), 12, d.accent, { speed: 3, life: 0.6, size: 0.4, gravity: -4 });
  return e;
}

/* ---------------- combat ---------------- */
const tmpV = new THREE.Vector3();
function swingDamage(e, dmg, dirX, dirZ, crit) {
  const el = ELEM[S.elem];
  e.hp -= dmg;
  e.flash = 0.16;
  e.stagger = 0.18;
  playHit(e.h);
  e.vx += dirX * 5.5; e.vz += dirZ * 5.5;
  const hitPos = e.h.root.position.clone().setY(1.3);
  A3.burst(hitPos, crit ? 30 : 20, el.c, { speed: crit ? 12 : 9, life: 0.5, size: 0.26, gravity: -8, up: 1.4 });
  A3.burst(hitPos, 10, 0xffffff, { speed: 8, life: 0.22, size: 0.18 });
  flashLight(hitPos, el.c, crit ? 12 : 8);
  ringAt(e.h.root.position.clone(), el.c, 1.4);
  if (S.elem === 'ice') { e.slow = 2.0; }
  if (S.elem === 'shadow') { S.hp = Math.min(S.maxHp, S.hp + dmg * 0.22); }
  if (S.elem === 'fire') { e.burn = 2.4; }
  if (S.elem === 'bolt') {
    for (const o of S.enemies) {
      if (o === e || o.dead) continue;
      if (o.h.root.position.distanceTo(e.h.root.position) < 4.2) {
        o.hp -= dmg * 0.5; o.flash = 0.14;
        A3.burst(o.h.root.position.clone().setY(1.2), 10, el.c, { speed: 5, life: 0.4, size: 0.4 });
      }
    }
  }
  S.combo++; S.comboT = 2.4;
  S.charge = Math.min(1, S.charge + 0.06);
  S.hitstop = Math.max(S.hitstop, crit ? 0.08 : 0.05);
  S.shake = Math.max(S.shake, crit ? 0.5 : 0.3);
  hitSound(S.elem, crit);
  if (navigator.vibrate) navigator.vibrate(crit ? [12, 18, 12] : 10);
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true; e.dieT = 0;
  playDeath(e.h);
  S.kills++; S.runEss += e.ess;
  dieSound();
  A3.burst(e.h.root.position.clone().setY(1.2), 40, ELEM[S.elem].c, { speed: 10, life: 0.7, size: 0.28, gravity: -9 });
  ringAt(e.h.root.position.clone(), ELEM[S.elem].c, 2.4);
  hud();
}

function flashLight(pos, color, power) {
  const l = new THREE.PointLight(color, power, 9, 2);
  l.position.copy(pos);
  A3.scene.add(l);
  A3.flashes = A3.flashes || [];
  A3.flashes.push({ l, t: 0, life: 0.28, power });
}
function ringAt(pos, color, size) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.3, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.copy(pos).setY(0.05);
  A3.scene.add(m);
  A3.rings = A3.rings || [];
  A3.rings.push({ m, t: 0, life: 0.45, size });
}

/* ---------------- swing ---------------- */
let swing = null;
function doSwing(dirX, dirZ, tap, len) {
  if (S.mode !== 'playing' || S.cd > 0 || S.paused) return;
  const el = ELEM[S.elem];
  const yaw = Math.atan2(dirX, dirZ);
  P.yaw = yaw;
  const arc = tap ? 1.0 : el.arc;
  swing = {
    t: 0, dur: tap ? 0.16 : 0.22, arc, yaw, reach: tap ? el.reach * 0.9 : el.reach,
    hit: [], dmg: el.dmg * (tap ? 0.62 : 1), tap
  };
  S.cd = el.cd * (tap ? 0.85 : 1);
  trailPts.length = 0;
  trail.visible = true;
  trailMat.color.setHex(el.c);
  staffLight.intensity = 7;
  playAttack(mage);
  swingSound(S.elem);
  if (navigator.vibrate) navigator.vibrate(8);
}

function updateSwing(dt) {
  if (!swing) return;
  swing.t += dt;
  const k = Math.min(1, swing.t / swing.dur);
  const a0 = swing.yaw - swing.arc / 2, a1 = swing.yaw + swing.arc / 2;
  const cur = a0 + (a1 - a0) * Math.pow(k, 0.62);
  // pose: body turns, arm sweeps
  mage.root.rotation.y = cur;


  // trail points from staff tip
  mage.weapon.updateWorldMatrix(true, false);
  staffGem.getWorldPosition(tipWorld);
  mage.hand.getWorldPosition(baseWorld);
  trailPts.push({ tip: tipWorld.clone(), base: baseWorld.clone(), k });
  if (trailPts.length > TRAIL_N) trailPts.shift();
  buildTrail();

  // hit window
  if (k > 0.18 && k < 0.9) {
    for (const e of S.enemies) {
      if (e.dead || swing.hit.indexOf(e) >= 0) continue;
      const dx = e.h.root.position.x - mage.root.position.x;
      const dz = e.h.root.position.z - mage.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > swing.reach + 0.5) continue;
      const ang = Math.atan2(dx, dz);
      let diff = ang - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > swing.arc * 0.62) continue;
      swing.hit.push(e);
      const crit = Math.random() < 0.12;
      swingDamage(e, swing.dmg * (crit ? 1.9 : 1) * (1 + Math.min(1, S.combo * 0.03)), dx / dist, dz / dist, crit);
    }
  }
  if (k >= 1) {
    swing = null;
    trail.visible = false;
  }
}

function buildTrail() {
  const n = trailPts.length;
  for (let i = 0; i < TRAIL_N; i++) {
    const p = trailPts[Math.min(n - 1, i)] || trailPts[n - 1];
    const fade = i / (TRAIL_N - 1);
    const a = p.tip.clone().lerp(p.base, 0.06 + 0.10 * (1 - fade));
    const b = p.base.clone().lerp(p.tip, 0.30 + 0.45 * (1 - fade));
    const idx = i * 6;
    trailPos[idx] = a.x; trailPos[idx + 1] = a.y; trailPos[idx + 2] = a.z;
    trailPos[idx + 3] = b.x; trailPos[idx + 4] = b.y; trailPos[idx + 5] = b.z;
    trailUv[i * 4 + 1] = 0; trailUv[i * 4 + 3] = 1;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.uv.needsUpdate = true;
}

/* ---------------- waves ---------------- */
function waveQueue(n) {
  const q = [];
  const thugs = 2 + Math.round(n * 0.9);
  const fighters = n >= 2 ? Math.floor(n / 2) : 0;
  const staffers = n >= 3 ? Math.floor((n - 1) / 2) : 0;
  for (let i = 0; i < thugs; i++) q.push('thug');
  for (let i = 0; i < fighters; i++) q.push('fighter');
  for (let i = 0; i < staffers; i++) q.push('staffer');
  for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = q[i]; q[i] = q[j]; q[j] = t; }
  if (n % 5 === 0) q.unshift('boss');
  return q;
}
function startWave(n) {
  S.wave = n; S.queue = waveQueue(n); S.waveState = 'fight'; S.spawnT = 0.3;
  banner('الموجة ' + n, n % 5 === 0 ? 'الزعيم جاي' : '');
  waveSound();
  hud();
}

/* ---------------- update ---------------- */
function updatePlayer(dt) {
  const j = S.joy;
  const mag = Math.hypot(j.x, j.y);
  let vx = 0, vz = 0;
  if (mag > 0.08) {
    const m = Math.min(1, mag);
    vx = (j.x / mag) * P.speed * m;
    vz = (j.y / mag) * P.speed * m;
    P.walk += dt * 8 * m;
  } else {
    P.walk += dt * 1.5;
  }
  const nx = mage.root.position.x + vx * dt;
  const nz = mage.root.position.z + vz * dt;
  const r = Math.hypot(nx, nz);
  const lim = 10.4;
  if (r < lim) { mage.root.position.x = nx; mage.root.position.z = nz; }
  else { mage.root.position.x = nx / r * lim; mage.root.position.z = nz / r * lim; }
  if (P.invuln > 0) P.invuln -= dt;
  if (!swing) {
    animateWalk(mage, P.walk, mag > 0.08 ? 1 : 0.15);
    mage.root.rotation.y += ((P.yaw - mage.root.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 12);
  }
  staffLight.intensity += (4.2 - staffLight.intensity) * Math.min(1, dt * 8);
}

const SHOT_GEO = new THREE.SphereGeometry(0.17, 8, 8);
function fireBolt(from, to, dmg, color) {
  const m = new THREE.Mesh(SHOT_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
  m.position.copy(from);
  A3.scene.add(m);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(0.9, 0.9, 1);
  m.add(halo);
  const dir = to.clone().sub(from).normalize();
  S.shots.push({ m, v: dir.multiplyScalar(8.5), t: 0, dmg, color });
  A3.burst(from.clone(), 6, color, { speed: 3, life: 0.3, size: 0.22 });
}

function updateShots(dt) {
  const pp = mage.root.position;
  for (let i = S.shots.length - 1; i >= 0; i--) {
    const s = S.shots[i];
    s.t += dt;
    s.m.position.addScaledVector(s.v, dt);
    if (Math.random() < dt * 26) A3.burst(s.m.position.clone(), 1, s.color, { speed: 0.5, life: 0.28, size: 0.2, gravity: 0 });
    const d = Math.hypot(s.m.position.x - pp.x, s.m.position.z - pp.z);
    if (d < 0.8) {
      hurtPlayer(s.dmg);
      A3.burst(s.m.position.clone(), 14, s.color, { speed: 5, life: 0.4, size: 0.3 });
      A3.scene.remove(s.m); S.shots.splice(i, 1); continue;
    }
    if (s.t > 2.6 || Math.hypot(s.m.position.x, s.m.position.z) > 13) { A3.scene.remove(s.m); S.shots.splice(i, 1); }
  }
}

function updateEnemies(dt) {
  const pp = mage.root.position;
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    const e = S.enemies[i];
    const root = e.h.root;
    if (e.dead) {
      e.dieT += dt;
      if (e.dieT > 1.6) { A3.scene.remove(root); S.enemies.splice(i, 1); }
      continue;
    }
    if (e.flash > 0) { e.flash -= dt; e.h.body.traverse(m => { if (m.isMesh && m.material.emissive) m.material.emissiveIntensity = 1.9; }); }
    else e.h.body.traverse(m => { if (m.isMesh && m.material.emissive && m.material.emissiveIntensity > 1.5) m.material.emissiveIntensity = 1.4; });
    if (e.stagger > 0) e.stagger -= dt;
    if (e.slow > 0) e.slow -= dt;
    if (e.burn > 0) {
      e.burn -= dt; e.hp -= 7 * dt;
      if (Math.random() < dt * 20) A3.burst(root.position.clone().setY(1.1), 1, ELEM.fire.c, { speed: 1.2, life: 0.5, size: 0.35, gravity: 2 });
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.cd > 0) e.cd -= dt;
    const dx = pp.x - root.position.x, dz = pp.z - root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist, nz = dz / dist;
    const face = Math.atan2(nx, nz);
    root.rotation.y += ((face - root.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 8);

    const ranged = e.kind === 'staffer' || e.kind === 'boss';
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) {
        if (ranged) {
          const from = root.position.clone().setY(1.28);
          fireBolt(from, pp.clone().setY(1.05), e.dmg * (e.kind === 'boss' ? 0.85 : 0.8), e.h.opt.accent);
          ringAt(from.clone().setY(0.05), e.h.opt.accent, 1.0);
          e.cd = e.kind === 'boss' ? 2.2 : 1.9;
        } else {
          if (dist < 2.4) hurtPlayer(e.dmg);
          const strike = root.position.clone().add(new THREE.Vector3(nx * 1.4, 1.1, nz * 1.4));
          A3.burst(strike, 14, e.h.opt.accent, { speed: 6, life: 0.35, size: 0.2 });
          ringAt(strike.clone().setY(0), e.h.opt.accent, 1.1);
          e.cd = 1.5;
        }
      }
    } else {
      const spd = e.spd * (e.slow > 0 ? 0.45 : 1) * (e.stagger > 0 ? 0.2 : 1);
      const keep = ranged ? 4.6 : 1.9;
      if (dist > keep + 0.5) {
        root.position.x += nx * spd * dt;
        root.position.z += nz * spd * dt;
        e.walk += dt * 7 * (spd / e.spd);
        animateWalk(e.h, e.walk, 1);
      } else if (ranged && dist < keep - 1.1) {
        root.position.x -= nx * spd * 0.8 * dt;
        root.position.z -= nz * spd * 0.8 * dt;
        e.walk += dt * 7 * (spd / e.spd);
        animateWalk(e.h, e.walk, 1);
      } else if (e.cd <= 0) {
        e.wind = ranged ? 0.5 : 0.55;
        playAttack(e.h);
      } else {
        animateWalk(e.h, e.walk, 0.1);
      }
    }
    // knockback
    root.position.x += e.vx * dt;
    root.position.z += e.vz * dt;
    e.vx *= Math.exp(-6 * dt); e.vz *= Math.exp(-6 * dt);
    const rr = Math.hypot(root.position.x, root.position.z);
    if (rr > 11) { root.position.x = root.position.x / rr * 11; root.position.z = root.position.z / rr * 11; }
  }
}

function hurtPlayer(dmg) {
  if (P.invuln > 0 || S.mode !== 'playing') return;
  S.hp -= dmg; P.invuln = 0.9;
  S.shake = Math.max(S.shake, 0.7);
  A3.burst(mage.root.position.clone().setY(1.2), 18, 0xff2a1a, { speed: 5, life: 0.6, size: 0.5 });
  hurtSound();
  if (navigator.vibrate) navigator.vibrate([28, 40, 28]);
  hud();
  if (S.hp <= 0) {
    S.hp = 0; S.mode = 'over';
    save.best = Math.max(save.best, S.wave);
    save.ess += S.runEss;
    persist();
    $('overWave').textContent = S.wave;
    $('overEss').textContent = S.runEss;
    $('overBest').textContent = save.best;
    setTimeout(() => show('over'), 600);
    S.runEss = 0;
  }
}

/* ---------------- loop ---------------- */
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
let last = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) last = ts;
  let dt = Math.min(0.05, (ts - last) / 1000) || 0.016;
  last = ts;
  S.t += dt;
  if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }

  const wdt = S.hitstop > 0 ? 0 : dt;
  S.hitstop = Math.max(0, S.hitstop - dt);
  if (!mage) { A3.renderer.render(A3.scene, A3.camera); return; }
  if (S.mode === 'playing' && !S.paused) {
    S.cd = Math.max(0, S.cd - dt);
    updatePlayer(wdt);
    updateSwing(wdt);
    updateEnemies(wdt);
    updateShots(wdt);
    if (S.waveState === 'fight') {
      S.spawnT -= wdt;
      if (S.queue.length && S.spawnT <= 0 && S.enemies.filter(e => !e.dead).length < 8) {
        spawnEnemy(S.queue.shift());
        S.spawnT = 0.65;
      }
      if (!S.queue.length && !S.enemies.length) {
        S.waveState = 'clear'; S.timer = 2.4;
        const bonus = 14 + S.wave * 5;
        S.runEss += bonus;
        S.hp = Math.min(S.maxHp, S.hp + 18);
        S.charge = Math.min(1, S.charge + 0.25);
        banner('خلصت الموجة', '+' + bonus + ' شرارة');
        hud();
      }
    } else if (S.waveState === 'clear') {
      S.timer -= wdt;
      if (S.timer <= 0) startWave(S.wave + 1);
    }
  }

  if (mage && mage.mixer) mage.mixer.update(dt * (S.hitstop > 0 ? 0.15 : 1));
  for (const e of S.enemies) if (e.h && e.h.mixer) e.h.mixer.update(dt * (S.hitstop > 0 ? 0.15 : 1));
  A3.updateParticles(dt);
  // flashes / rings
  if (A3.flashes) for (let i = A3.flashes.length - 1; i >= 0; i--) {
    const f = A3.flashes[i]; f.t += dt;
    f.l.intensity = f.power * (1 - f.t / f.life);
    if (f.t >= f.life) { A3.scene.remove(f.l); A3.flashes.splice(i, 1); }
  }
  if (A3.rings) for (let i = A3.rings.length - 1; i >= 0; i--) {
    const r = A3.rings[i]; r.t += dt;
    const k = r.t / r.life;
    r.m.scale.setScalar(0.3 + k * r.size * 3.2);
    r.m.material.opacity = Math.max(0, 0.42 * (1 - k));
    if (k >= 1) { A3.scene.remove(r.m); A3.rings.splice(i, 1); }
  }
  // braziers flicker
  for (const b of A3.braziers) {
    const f = 0.85 + Math.sin(S.t * 9 + b.group.position.x) * 0.1 + Math.sin(S.t * 21) * 0.05;
    b.light.intensity = b.base * f;
    b.flame.scale.set(2.4 * f, 3.2 * f, 1);
  }

  // camera follow with shake
  S.shake *= Math.exp(-7 * dt);
  const sh = S.shake;
  camTarget.set(mage.root.position.x * 0.25 + 0.34, 1.56, mage.root.position.z * 0.25 - 1.5);
  camPos.set(mage.root.position.x * 0.45 + 0.58 + (Math.random() - 0.5) * sh, 1.92 + (Math.random() - 0.5) * sh, mage.root.position.z * 0.4 + 3.60 + (Math.random() - 0.5) * sh);
  A3.camera.position.lerp(camPos, Math.min(1, dt * 6));
  A3.camera.lookAt(camTarget);

  if (A3.composer) A3.composer.render(); else A3.renderer.render(A3.scene, A3.camera);

  // adaptive resolution
  S.fpsAcc += dt; S.fpsN++;
  if (S.fpsAcc > 1.6) {
    const avg = S.fpsAcc / S.fpsN;
    if (avg > 0.028 && A3.renderer.getPixelRatio() > 1) {
      A3.renderer.setPixelRatio(Math.max(1, A3.renderer.getPixelRatio() - 0.25));
      A3.resize();
    }
    S.fpsAcc = 0; S.fpsN = 0;
  }
  if ((S.t % 0.12) < dt) hud();
}

/* ---------------- save / ui ---------------- */
const SAVE_KEY = 'asaya3.v1';
let save = { best: 0, ess: 0, unlocked: { fire: true }, elem: 'fire' };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) save = Object.assign(save, JSON.parse(raw));
} catch (e) { }
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }
S.ess = save.ess; S.best = save.best; S.unlocked = save.unlocked;

function hud() {
  const bossE = S.enemies.find(e => e.kind === 'boss' && !e.dead);
  const bb = $('bossbar');
  if (bb) {
    if (bossE) { bb.classList.add('on'); $('bossfill').style.width = Math.max(0, bossE.hp / bossE.maxHp * 100) + '%'; }
    else bb.classList.remove('on');
  }
  $('hpfill').style.width = Math.max(0, S.hp / S.maxHp * 100) + '%';
  $('hptext').textContent = Math.max(0, Math.round(S.hp));
  $('waveNum').textContent = S.wave;
  $('essNum').textContent = save.ess + S.runEss;
  const c = $('combo');
  if (S.combo >= 3) { c.classList.add('on'); $('comboNum').textContent = S.combo; } else c.classList.remove('on');
  $('novaRing').style.setProperty('--p', S.charge.toFixed(3));
  $('novaBtn').classList.toggle('ready', S.charge >= 1);
}
let bannerT = 0;
function banner(main, sub) {
  const b = $('banner');
  b.innerHTML = main + (sub ? '<small>' + sub + '</small>' : '');
  b.classList.add('on');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => b.classList.remove('on'), 1500);
}
function show(name) {
  ['menu', 'shop', 'over'].forEach(k => $(k).classList.toggle('show', k === name));
  if (name === 'menu') {
    $('menuBest').textContent = save.best;
    $('menuEss').textContent = save.ess;
    $('menuStaff').textContent = ELEM[save.elem].name;
  }
  if (name === 'shop') buildShop();
}
function buildShop() {
  $('shopEss').textContent = save.ess;
  const list = $('staffList');
  list.innerHTML = '';
  ORDER.forEach((id) => {
    const el = ELEM[id];
    const owned = !!save.unlocked[id];
    const sel = save.elem === id;
    const d = document.createElement('div');
    d.className = 'staff' + (sel ? ' sel' : '') + (owned ? '' : ' locked');
    d.style.setProperty('--c', '#' + el.c.toString(16).padStart(6, '0'));
    d.innerHTML = '<div class="orb"></div><div class="meta"><b>' + el.name + '</b><p>' + el.desc + '</p></div>' +
      '<div class="act ' + (owned ? (sel ? 'on' : 'use') : ('buy' + (save.ess < COST[id] ? ' no' : ''))) + '">' +
      (owned ? (sel ? 'مختارة' : 'اختار') : COST[id] + ' شرارة') + '</div>';
    d.addEventListener('click', () => {
      if (owned) { save.elem = id; persist(); setElem(id); buildShop(); }
      else if (save.ess >= COST[id]) {
        save.ess -= COST[id]; save.unlocked[id] = true; save.elem = id; persist(); setElem(id); buildShop();
        banner('فتحت عصاية ' + el.name, '');
      } else banner('مش كفاية', 'محتاج ' + (COST[id] - save.ess) + ' شرارة كمان');
    });
    list.appendChild(d);
  });
}
function startRun() {
  if (!mage) return;
  S.mode = 'playing'; S.hp = S.maxHp; S.wave = 1; S.enemies.forEach(e => A3.scene.remove(e.h.root));
  S.enemies = []; S.queue = []; S.shots.forEach(x => A3.scene.remove(x.m)); S.shots = []; S.kills = 0; S.runEss = 0; S.combo = 0; S.charge = 0; S.cd = 0;
  S.waveState = 'fight'; S.timer = 0;
  mage.root.position.set(0, 0, 0);
  setElem(save.elem);
  startWave(1);
  hud();
}

/* input */
const joyEl = $('joy');
let joy = { on: false, id: -1, sx: 0, sy: 0 };
let aim = { on: false, id: -1, sx: 0, sy: 0 };
window.addEventListener('pointerdown', (e) => {
  initAudio();
  if (S.mode !== 'playing') return;
  const W = window.innerWidth, H = window.innerHeight;
  if (e.clientX < W * 0.44 && e.clientY > H * 0.56 && !joy.on) {
    joy.on = true; joy.id = e.pointerId; joy.sx = e.clientX; joy.sy = e.clientY;
    joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px';
    joyEl.classList.add('on');
    return;
  }
  if (!aim.on) { aim.on = true; aim.id = e.pointerId; aim.sx = e.clientX; aim.sy = e.clientY; }
}, { passive: true });
window.addEventListener('pointermove', (e) => {
  if (joy.on && e.pointerId === joy.id) {
    let dx = e.clientX - joy.sx, dy = e.clientY - joy.sy;
    const d = Math.hypot(dx, dy), max = 62;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    S.joy.x = dx / max; S.joy.y = dy / max;
    joyEl.firstElementChild.style.transform = 'translate(' + dx / max * 30 + 'px,' + dy / max * 30 + 'px)';
    return;
  }
  if (aim.on && e.pointerId === aim.id) {
    const dx = e.clientX - aim.sx, dy = e.clientY - aim.sy;
    const d = Math.hypot(dx, dy);
    if (d > 60 && S.cd <= 0) {
      doSwing(dx / d, dy / d, false, d);
      aim.sx = e.clientX; aim.sy = e.clientY;
    }
  }
}, { passive: true });
function endPointer(e) {
  if (joy.on && e.pointerId === joy.id) {
    joy.on = false; S.joy.x = 0; S.joy.y = 0; joyEl.classList.remove('on');
    joyEl.firstElementChild.style.transform = '';
  }
  if (aim.on && e.pointerId === aim.id) {
    const dx = e.clientX - aim.sx, dy = e.clientY - aim.sy;
    const d = Math.hypot(dx, dy);
    aim.on = false;
    if (S.mode === 'playing' && d > 6) doSwing(dx / d, dy / d, d < 26, d);
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
document.addEventListener('visibilitychange', () => { S.paused = document.hidden; });

$('playBtn').addEventListener('click', () => {
  initAudio();
  if (!mage) { S.pendingStart = true; banner('بجهّز الملعب', 'ثانية واحدة بس...'); return; }
  ['menu', 'shop', 'over'].forEach(k => $(k).classList.remove('show'));
  startRun();
});
$('shopBtn').addEventListener('click', () => show('shop'));
$('shopBack').addEventListener('click', () => show('menu'));
$('retryBtn').addEventListener('click', () => { ['menu', 'shop', 'over'].forEach(k => $(k).classList.remove('show')); startRun(); });
$('menuBtn2').addEventListener('click', () => show('menu'));
$('novaBtn').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  if (S.mode !== 'playing' || S.charge < 1) return;
  S.charge = 0;
  const el = ELEM[S.elem];
  S.shake = 1.2;
  A3.burst(mage.root.position.clone().setY(1.2), 110, el.c, { speed: 14, life: 0.9, size: 0.3, gravity: -5 });
  ringAt(mage.root.position.clone(), el.c, 4);
  flashLight(mage.root.position.clone().setY(1.4), el.c, 40);
  novaSound();
  for (const e of S.enemies.slice()) {
    const d = e.h.root.position.distanceTo(mage.root.position);
    if (d < 8) {
      const dx = e.h.root.position.x - mage.root.position.x, dz = e.h.root.position.z - mage.root.position.z;
      const l = Math.hypot(dx, dz) || 1;
      swingDamage(e, 80 + S.wave * 6, dx / l, dz / l, true);
    }
  }
});

/* audio */
let ac = null;
function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  initAudio.ac = ac;
  A3.ac = ac;
}
function tone(freq, dur, type, vol, slideTo) {
  if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noiseSrc() {
  if (!ac) return null;
  if (!noiseBuf) {
    const n = Math.floor(ac.sampleRate * 1.2);
    noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}
function whoosh(dur, f0, f1, vol, q) {
  if (!ac) return;
  const src = noiseSrc(); if (!src) return;
  const t = ac.currentTime;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = q || 1.1;
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.16);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(ac.destination);
  src.start(t); src.stop(t + dur + 0.05);
}
function swingSound(id) {
  whoosh(0.22, 2200, 480, 0.085, 1.4);
  tone(id === 'bolt' ? 1500 : 760, 0.16, 'triangle', 0.035, 240);
}
function hitSound(id, crit) {
  whoosh(crit ? 0.16 : 0.12, 1100, 180, crit ? 0.17 : 0.12, 0.8);
  tone(125, crit ? 0.24 : 0.18, 'sine', crit ? 0.42 : 0.3, 44);
  tone(id === 'ice' ? 2300 : id === 'bolt' ? 1700 : 950, 0.12, 'square', 0.045, 320);
}
function hurtSound() { whoosh(0.26, 520, 110, 0.2, 0.7); tone(95, 0.32, 'sine', 0.26, 40); }
function novaSound() {
  whoosh(0.85, 3400, 130, 0.3, 0.6);
  tone(68, 0.9, 'sine', 0.46, 25);
  tone(880, 0.45, 'triangle', 0.07, 130);
}
function waveSound() {
  tone(392, 0.5, 'triangle', 0.12, 392);
  setTimeout(() => tone(587, 0.6, 'triangle', 0.1, 587), 140);
  whoosh(0.5, 900, 300, 0.08, 0.9);
}
function dieSound() { whoosh(0.4, 800, 120, 0.16, 0.7); tone(150, 0.5, 'sawtooth', 0.12, 48); }

show('menu');
hud();
requestAnimationFrame(frame);
boot();
