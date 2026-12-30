import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { A3 } from './a3-core.js';

/* Courtyard dressing: Quaternius medieval village / buildings packs (CC0), bundled offline. */
const NAMES = [
  'MarketStand_1', 'MarketStand_2', 'Barrel', 'Crate', 'Bags', 'Cart',
  'Bench_1', 'Bonfire_Lit', 'Well', 'Banner', 'Dummy', 'Target', 'WindowGothic', 'WoodenTorch'
];

const BUILDINGS = [
  'LargeSquareTower', 'PointyTower', 'WatchTowerWRoof', 'LargeSimpleTower',
  'LargeTower', 'TallWall', 'WallBricks', 'Simpletower'
];

const lib = {};

export async function loadProps() {
  const loader = new GLTFLoader();
  await Promise.all(NAMES.concat(BUILDINGS).map(async (n) => {
    try {
      const g = await loader.loadAsync('assets/props/' + n + '.glb');
      g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      lib[n] = g.scene;
    } catch (e) { /* prop missing is not fatal */ }
  }));

  const put = (name, x, z, ry, s, y, tint) => {
    const src = lib[name];
    if (!src) return null;
    const o = src.clone(true);
    o.position.set(x, y || 0, z);
    o.rotation.y = ry || 0;
    o.scale.setScalar(s || 1);
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true; m.receiveShadow = true;
        if (tint) { m.material = m.material.clone(); m.material.color = new THREE.Color(tint); }
      }
    });
    A3.scene.add(o);
    return o;
  };

  // stalls and clutter staged on the far side of the arena, inside the camera's view
  const far = [
    ['MarketStand_1', -6.6, -7.4, 0.35, 1.55],
    ['MarketStand_2', -2.6, -8.2, 0.12, 1.5],
    ['Cart', 1.8, -8.6, -0.25, 1.45],
    ['MarketStand_1', 5.8, -7.8, -0.4, 1.5],
    ['Well', 9.8, -5.0, 0, 1.3],
    ['MarketStand_2', -10.2, -4.0, 0.7, 1.4]
  ];
  for (const f of far) put(f[0], f[1], f[2], f[3], f[4]);

  const clutter = [
    ['Barrel', -5.6, -7.4, 0.4], ['Barrel', -4.9, -6.6, 0.9], ['Crate', -6.4, -6.4, 0.2],
    ['Crate', -6.0, -7.6, 0.6], ['Bags', -2.2, -7.9, 0.3], ['Barrel', 3.4, -8.6, 0.1],
    ['Crate', 4.4, -8.0, 0.5], ['Bags', 8.0, -7.2, 0.2], ['Barrel', 8.8, -6.4, 0.7],
    ['Bench_1', -9.2, -1.6, 0.45], ['Bench_1', 9.4, -1.2, -0.5],
    ['Target', -11.4, -8.8, 0.35], ['Dummy', 11.6, -8.4, -0.35],
    ['WoodenTorch', -8.6, -6.0, 0], ['WoodenTorch', 8.4, -5.6, 0],
    // foreground clutter near the camera, so the frame has depth layers
    ['Barrel', 2.85, 1.9, 0.35], ['Crate', 3.6, 2.5, 0.55], ['Bags', 2.3, 2.75, 0.65],
    ['Crate', -2.9, 2.15, 0.85], ['Barrel', -3.45, 1.45, 0.25], ['Crate', -2.35, 2.85, 0.45]
  ];
  for (const c of clutter) put(c[0], c[1], c[2], c[3], 1);

  // ---- skyline: real building models outside the wall, sized by their own bounds
  const box = new THREE.Box3(), sz = new THREE.Vector3();
  const skyline = [
    // name, angle (rad), radius, target height, tint
    ['LargeSquareTower', -2.62, 24.0, 13.0, 0x8f8577],
    ['PointyTower',      -2.28, 26.0, 15.0, 0x9a8f80],
    ['WatchTowerWRoof',  -1.92, 22.5, 11.0, 0x8a8175],
    ['LargeTower',       -1.52, 25.0, 13.5, 0x958b7c],
    ['Simpletower',      -1.12, 22.0, 10.0, 0x8f8577],
    ['LargeSimpleTower', -0.70, 24.5, 12.5, 0x9a8f80],
    ['LargeSquareTower', -0.28, 26.5, 14.0, 0x8a8175],
    ['PointyTower',       0.16, 23.5, 15.0, 0x958b7c],
    ['WatchTowerWRoof',   0.56, 22.8, 11.0, 0x8f8577],
    ['LargeTower',        0.96, 25.5, 13.0, 0x9a8f80]
  ];
  for (const [name, a, r, h, tint] of skyline) {
    const src = lib[name];
    if (!src) continue;
    const o = src.clone(true);
    box.setFromObject(o); box.getSize(sz);
    const k = h / Math.max(0.001, sz.y);
    o.scale.setScalar(k);
    o.position.set(Math.cos(a) * r, -0.4, Math.sin(a) * r);
    o.rotation.y = -a + Math.PI;
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = false; m.receiveShadow = false;
        m.material = m.material.clone();
        if (m.material.color) m.material.color.multiplyScalar(0.42);
        m.material.fog = true;
      }
    });
    A3.scene.add(o);
  }

  // banners on poles at ground level, flanking the arena
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1;
    const z = i % 2 === 0 ? -9.4 : 2.2;
    put('Banner', side * 13.6, z, side > 0 ? -0.5 : 0.5, 1.6, 0.2, i % 2 ? 0x8e2434 : 0x2f4b7a);
  }
  // warm light over the market so the props read
  for (const l of [[-6.5, -8.0], [2.0, -9.0], [9.0, -6.0]]) {
    const pl = new THREE.PointLight(0xffa869, 26, 16, 2);
    pl.position.set(l[0], 3.4, l[1]);
    A3.scene.add(pl);
  }
  // fires around the ring
  for (const f of [[-8.2, -3.0], [8.0, -2.6], [-6.0, 4.4], [6.2, 4.2]]) put('Bonfire_Lit', f[0], f[1], 0, 1.0);
  return lib;
}
