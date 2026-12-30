import * as THREE from './three.module.js';
import { GLTFLoader } from './GLTFLoader.js';
import { A3 } from './a3-core.js';

/* Courtyard dressing: Quaternius medieval village / buildings packs (CC0), bundled offline. */
const NAMES = [
  'MarketStand_1', 'MarketStand_2', 'Barrel', 'Crate', 'Bags', 'Cart',
  'Bench_1', 'Bonfire_Lit', 'Well', 'Banner', 'Dummy', 'Target', 'WindowGothic', 'WoodenTorch'
];

const lib = {};

export async function loadProps() {
  const loader = new GLTFLoader();
  await Promise.all(NAMES.map(async (n) => {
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
    ['WoodenTorch', -8.6, -6.0, 0], ['WoodenTorch', 8.4, -5.6, 0]
  ];
  for (const c of clutter) put(c[0], c[1], c[2], c[3], 1);

  // banners high on the far wall
  for (let i = 0; i < 7; i++) {
    const a = -2.55 + i * 0.28;
    put('Banner', Math.cos(a) * 16.2, Math.sin(a) * 16.2, -a + Math.PI / 2, 1.9, 4.6, i % 2 ? 0x8e2434 : 0x2f4b7a);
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
