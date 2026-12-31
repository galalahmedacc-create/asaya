import * as THREE from './three.module.js';
import { EffectComposer } from './EffectComposer.js';
import { RenderPass } from './RenderPass.js';
import { UnrealBloomPass } from './UnrealBloomPass.js';
import { OutputPass } from './OutputPass.js';

export const A3 = {};

A3.colors = {
  fire: 0xff4a1e,
  ice: 0x36b6ff,
  bolt: 0x9a7bff,
  shadow: 0x3ddc84
};

function tex(draw, w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function radialTex(inner, outer) {
  return tex((x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, inner);
    g.addColorStop(1, outer);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }, 128, 128);
}

A3.init = function (canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.20;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  A3.renderer = renderer;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x22243a);
  scene.fog = new THREE.FogExp2(0x3f3a58, 0.030);
  A3.scene = scene;

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 120);
  camera.position.set(0.85, 1.9, 2.75);
  A3.camera = camera;

  // ---- lights
  const hemi = new THREE.HemisphereLight(0xc8d6ff, 0x53483f, 0.62);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0xffe4c8, 0.2));

  const moon = new THREE.DirectionalLight(0xdfe6ff, 1.45);
  moon.position.set(-7, 13, 6);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.left = -11; moon.shadow.camera.right = 11;
  moon.shadow.camera.top = 11; moon.shadow.camera.bottom = -11;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 40;
  moon.shadow.bias = -0.0016;
  moon.shadow.normalBias = 0.03;
  scene.add(moon);
  A3.moon = moon;

  A3.rim = new THREE.DirectionalLight(0xffa870, 0.95);
  A3.rim.position.set(6, 4, -8);
  scene.add(A3.rim);

  const key = new THREE.DirectionalLight(0xfff4e6, 1.15);
  key.position.set(4, 6, 7);
  scene.add(key);

  // soft pool of moonlight over the arena so people read against the floor
  const pool = new THREE.PointLight(0xc8d2ff, 26, 26, 2);
  pool.position.set(0, 8.5, 2.5);
  scene.add(pool);
  const fill = new THREE.PointLight(0xffc79a, 6, 16, 2);
  fill.position.set(0, 2.2, 6.5);
  scene.add(fill);
  const wallWash = new THREE.PointLight(0xffb98a, 26, 24, 2);
  wallWash.position.set(0, 5.5, -6);
  scene.add(wallWash);
  const wallWash2 = new THREE.PointLight(0x9fb4ff, 10, 18, 2);
  wallWash2.position.set(-6, 5, -1);
  scene.add(wallWash2);

  // ---- textures
  A3.texGlow = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  A3.texSoft = radialTex('rgba(255,255,255,0.75)', 'rgba(255,255,255,0)');

  const stone = tex((x, w, h) => {
    x.fillStyle = '#171320'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const v = Math.random();
      x.fillStyle = 'rgba(' + (v < 0.5 ? '255,255,255,' : '0,0,0,') + (Math.random() * 0.06) + ')';
      const s = 1 + Math.random() * 3;
      x.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    // slabs
    x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      x.beginPath(); x.moveTo(0, i * h / 4); x.lineTo(w, i * h / 4); x.stroke();
      x.beginPath(); x.moveTo(i * w / 4, 0); x.lineTo(i * w / 4, h); x.stroke();
    }
    x.strokeStyle = 'rgba(160,150,190,0.07)'; x.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      x.beginPath();
      let px = Math.random() * w, py = Math.random() * h;
      x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 40; py += (Math.random() - 0.5) * 40; x.lineTo(px, py); }
      x.stroke();
    }
  }, 512, 512);
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.repeat.set(6, 6);

  // ---- PBR textures (Poly Haven, CC0)
  const tl = new THREE.TextureLoader();
  function loadTex(url, srgb, rep) {
    const t = tl.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (rep) t.repeat.set(rep, rep);
    t.anisotropy = 4;
    return t;
  }
  const fDiff = loadTex('assets/tex/cobblestone_floor_08_diff_1k.jpg', true, 7);
  const fNor = loadTex('assets/tex/cobblestone_floor_08_nor_gl_1k.jpg', false, 7);
  const fRough = loadTex('assets/tex/cobblestone_floor_08_rough_1k.jpg', false, 7);
  const wDiff = loadTex('assets/tex/wall_diff_1k.jpg', true, 8);
  const wNor = loadTex('assets/tex/wall_nor_1k.jpg', false, 8);

  // ---- floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: fDiff, normalMap: fNor, roughnessMap: fRough, color: 0x8e88a6,
    roughness: 1.0, metalness: 0.04, normalScale: new THREE.Vector2(0.9, 0.9)
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // arena ring inlay
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(11.2, 11.7, 64),
    new THREE.MeshBasicMaterial({ color: 0x8f6a3a, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
  scene.add(ring);

  // ---- hall: columns
  const colMat = new THREE.MeshStandardMaterial({ color: 0x7b7396, roughness: 0.85, metalness: 0.08 });
  const colGeo = new THREE.CylinderGeometry(0.75, 0.9, 11, 14);
  const capGeo = new THREE.BoxGeometry(2.2, 0.5, 2.2);
  const columns = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const r = 13.2;
    const g = new THREE.Group();
    const c = new THREE.Mesh(colGeo, colMat);
    c.position.y = 5.5; c.castShadow = true; c.receiveShadow = true;
    const cap = new THREE.Mesh(capGeo, colMat);
    cap.position.y = 10.8; cap.castShadow = true;
    g.add(c, cap);
    g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    scene.add(g);
    columns.push(g);
  }

  // ---- walls (dark, far)
  const wallMat = new THREE.MeshStandardMaterial({ map: wDiff, normalMap: wNor, color: 0xc9bda7, emissive: 0x7d6c53, emissiveMap: wDiff, emissiveIntensity: 1.30, roughness: 1, metalness: 0.02 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 8.5, 40, 1, true), wallMat);
  wall.position.y = 4.25;
  wall.material.side = THREE.BackSide;
  scene.add(wall);
  // crenellations: alternating merlons along the wall crown
  const merGeo = new THREE.BoxGeometry(1.05, 0.95, 0.7);
  const mer = new THREE.InstancedMesh(merGeo, wallMat, 40);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    v.set(Math.cos(a) * 16.85, 8.55, Math.sin(a) * 16.85);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
    mtx.compose(v, q, sc);
    mer.setMatrixAt(i, mtx);
  }
  mer.castShadow = false; mer.receiveShadow = true;
  scene.add(mer);
  const torchMat0 = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.75, metalness: 0.35 });
  // ---- buttress ribs give the wall scale and parallax
  const ribMat = new THREE.MeshStandardMaterial({ map: wDiff, normalMap: wNor, color: 0x9a8d79, roughness: 1, metalness: 0.02 });
  const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 8.6, 0.8), ribMat, 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    v.set(Math.cos(a) * 16.62, 4.3, Math.sin(a) * 16.62);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
    mtx.compose(v, q, sc);
    ribs.setMatrixAt(i, mtx);
  }
  ribs.receiveShadow = true;
  scene.add(ribs);

  // ---- hanging banners between the ribs
  function bannerTex(base, trim) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = base; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.09) + ')';
      x.fillRect(Math.random() * 128, Math.random() * 256, 1, 3 + Math.random() * 6);
    }
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(0.35, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 256);
    x.strokeStyle = trim; x.lineWidth = 4;
    x.strokeRect(2, 2, 124, 252);
    x.fillStyle = trim; x.fillRect(0, 0, 128, 12); x.fillRect(0, 236, 128, 20);
    x.strokeStyle = trim; x.lineWidth = 5;
    x.beginPath(); x.arc(64, 96, 26, 0.6, 5.2); x.stroke();
    x.beginPath(); x.moveTo(64, 136); x.lineTo(72, 152); x.lineTo(64, 168); x.lineTo(56, 152); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(64, 176); x.lineTo(70, 186); x.lineTo(64, 196); x.lineTo(58, 186); x.closePath(); x.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  // ---- stone string courses, so the upper wall is not a flat slab
  const courseMat = new THREE.MeshStandardMaterial({ map: wDiff, normalMap: wNor, color: 0xb3a48c, roughness: 1, metalness: 0.02 });
  for (const [yy, hh, dd] of [[6.35, 0.34, 0.55], [8.15, 0.26, 0.42]]) {
    const band = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, hh, dd), courseMat, 40);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + (Math.PI / 40);
      const w = 2 * Math.PI * 16.6 / 40 * 1.04;
      v.set(Math.cos(a) * 16.6, yy, Math.sin(a) * 16.6);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
      sc.set(w / 0.9, 1, 1);
      mtx.compose(v, q, sc);
      band.setMatrixAt(i, mtx);
    }
    band.receiveShadow = true;
    scene.add(band);
  }
  sc.set(1, 1, 1);

  // ---- lit windows set into the wall, for depth and warmth
  const winCan = document.createElement('canvas'); winCan.width = 64; winCan.height = 128;
  const wx = winCan.getContext('2d');
  const wg = wx.createRadialGradient(32, 74, 4, 32, 74, 74);
  wg.addColorStop(0, '#ffd9a0'); wg.addColorStop(0.45, '#f0a44e'); wg.addColorStop(1, '#3a1e12');
  wx.fillStyle = wg; wx.fillRect(0, 0, 64, 128);
  wx.fillStyle = 'rgba(20,12,10,0.92)';
  wx.fillRect(29, 0, 6, 128); wx.fillRect(0, 58, 64, 6);
  wx.fillRect(0, 0, 64, 5); wx.fillRect(0, 123, 64, 5);
  const winTex = new THREE.CanvasTexture(winCan);
  winTex.colorSpace = THREE.SRGBColorSpace;
  const winMat = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, opacity: 0.95, fog: true });
  const winFrame = new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 1 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.72;
    const wgrp = new THREE.Group();
    wgrp.position.set(Math.cos(a) * 16.7, 5.75, Math.sin(a) * 16.7);
    wgrp.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    const surround = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.85, 0.12), winFrame);
    surround.position.z = 0.04;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.5), winMat);
    pane.position.z = 0.11;
    wgrp.add(surround, pane);
    scene.add(wgrp);
  }

  const banTexA = bannerTex('#7a1c2b', '#d9b56a');
  const banTexB = bannerTex('#22395f', '#c8d4ea');

  const banGeo = new THREE.PlaneGeometry(1.5, 3.2, 1, 1);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.31;
    const tx0 = i % 2 ? banTexA : banTexB;
    const bm = new THREE.Mesh(banGeo, new THREE.MeshStandardMaterial({
      map: tx0, emissiveMap: tx0, emissive: 0xffffff, emissiveIntensity: 0.30,
      roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide
    }));
    bm.position.set(Math.cos(a) * 16.45, 5.4, Math.sin(a) * 16.45);
    bm.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    bm.castShadow = false;
    scene.add(bm);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), torchMat0);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(Math.cos(a) * 16.45, 7.0, Math.sin(a) * 16.45);
    rod.lookAt(0, 7.0, 0);
    rod.rotateY(Math.PI / 2);
    scene.add(rod);
  }

  // ---- sky dome above the wall
  const skyCan = document.createElement('canvas'); skyCan.width = 64; skyCan.height = 256;
  const sx = skyCan.getContext('2d');
  const grd = sx.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#0b0a1e');
  grd.addColorStop(0.45, '#221b47');
  grd.addColorStop(0.78, '#4a3568');
  grd.addColorStop(1, '#7a5470');
  sx.fillStyle = grd; sx.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 220; i++) {
    const y = Math.random() * 170;
    sx.fillStyle = 'rgba(255,255,255,' + (0.25 + Math.random() * 0.6) * (1 - y / 190) + ')';
    sx.fillRect(Math.random() * 64, y, 1, 1);
  }
  const skyTex = new THREE.CanvasTexture(skyCan);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(58, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(sky);

  // ---- torches around the wall
  const torchMat = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.7, metalness: 0.4 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const tx = Math.cos(a) * 16.4, tz = Math.sin(a) * 16.4;
    const bg = new THREE.Group();
    bg.position.set(tx, 3.9, tz);
    bg.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.13), torchMat);
    plate.position.set(0, 0.02, -0.14);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.62), torchMat);
    arm.position.set(0, 0.33, 0.14);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.11, 0.34, 8, 1, true), torchMat);
    cup.position.set(0, 0.6, 0.4);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.95, 6), torchMat);
    stick.position.set(0, 0.72, 0.4);
    bg.add(plate, arm, cup, stick);
    scene.add(bg);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color: 0xffa050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl.scale.set(0.55, 0.8, 1);
    fl.position.set(tx * 0.985, 4.7, tz * 0.985);
    const fl2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: A3.texGlow, color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl2.scale.set(0.22, 0.34, 1);
    fl2.position.copy(fl.position);
    scene.add(fl, fl2);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    const tl = new THREE.PointLight(0xff9a55, 16, 18, 2);
    tl.position.set(Math.cos(a) * 15.4, 4.6, Math.sin(a) * 15.4);
    scene.add(tl);
  }

  // ---- braziers with fire light
  A3.braziers = [];
  const bowlGeo = new THREE.CylinderGeometry(0.6, 0.35, 0.5, 12);
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.6, metalness: 0.5 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.4, 8), ironMat);
    pole.position.y = 1.7; pole.castShadow = true;
    const bowl = new THREE.Mesh(bowlGeo, ironMat);
    bowl.position.y = 3.5; bowl.castShadow = true;
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: A3.texGlow, color: 0xff8a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    flame.scale.set(1.7, 2.4, 1);
    flame.position.y = 4.1;
    const light = new THREE.PointLight(0xff8a3a, 30, 20, 2);
    light.position.set(0, 4.2, 0);
    g.add(pole, bowl, flame, light);
    g.position.set(s * 5.6, 0, -1.2);
    scene.add(g);
    A3.braziers.push({ group: g, flame, light, base: 30 });
  }

  // ---- particles (pooled points)
  const pGeo = new THREE.BufferGeometry();
  const MAXP = 1200;
  const pos = new Float32Array(MAXP * 3);
  const col = new Float32Array(MAXP * 3);
  const siz = new Float32Array(MAXP);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  pGeo.setAttribute('size', new THREE.BufferAttribute(siz, 1));
  const pMat = new THREE.PointsMaterial({
    size: 0.32, map: A3.texGlow, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, opacity: 0.95
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  A3.points = points;
  A3.parts = { n: MAXP, pos, col, siz, live: [] };

  // ---- post processing: bloom for spell glow
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.48, 0.7, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  A3.composer = composer;
  A3.bloom = bloom;

  A3.resize = function () {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (A3.composer) A3.composer.setSize(w, h);
  };
  A3.resize();
  window.addEventListener('resize', A3.resize);
  return A3;
};

/* particle helpers */
A3.burst = function (v, n, color, opt) {
  opt = opt || {};
  const P = A3.parts;
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    if (P.live.length >= P.n) P.live.shift();
    const sp = (opt.speed || 4) * (0.4 + Math.random());
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * (opt.up || 1), Math.random() - 0.5).normalize();
    P.live.push({
      p: v.clone(),
      v: dir.multiplyScalar(sp).add(opt.base || new THREE.Vector3()),
      life: (opt.life || 0.7) * (0.6 + Math.random() * 0.8),
      t: 0,
      s: (opt.size || 0.5) * (0.5 + Math.random()),
      c: c.clone().offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.1),
      g: opt.gravity == null ? -9 : opt.gravity
    });
  }
};

A3.updateParticles = function (dt) {
  const P = A3.parts;
  const pos = P.pos, col = P.col, siz = P.siz;
  let i = 0;
  for (let k = P.live.length - 1; k >= 0; k--) {
    const p = P.live[k];
    p.t += dt;
    if (p.t >= p.life) { P.live.splice(k, 1); continue; }
    p.v.y += p.g * dt;
    p.v.multiplyScalar(1 - 1.6 * dt);
    p.p.addScaledVector(p.v, dt);
  }
  for (const p of P.live) {
    const k = 1 - p.t / p.life;
    pos[i * 3] = p.p.x; pos[i * 3 + 1] = p.p.y; pos[i * 3 + 2] = p.p.z;
    col[i * 3] = p.c.r * k; col[i * 3 + 1] = p.c.g * k; col[i * 3 + 2] = p.c.b * k;
    siz[i] = p.s * (0.4 + k * 0.9);
    i++;
  }
  A3.points.geometry.setDrawRange(0, i);
  A3.points.geometry.attributes.position.needsUpdate = true;
  A3.points.geometry.attributes.color.needsUpdate = true;
  A3.points.geometry.attributes.size.needsUpdate = true;
};
