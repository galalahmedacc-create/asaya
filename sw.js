const CACHE = 'asaya-v13';
const ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/three.module.js', './js/GLTFLoader.js', './js/SkeletonUtils.js',
  './js/a3-core.js', './js/a3-people.js', './js/a3-game.js', './js/a3-props.js',
  './assets/props/MarketStand_1.glb', './assets/props/MarketStand_2.glb', './assets/props/Barrel.glb',
  './assets/props/Crate.glb', './assets/props/Bags.glb', './assets/props/Cart.glb', './assets/props/Bench_1.glb',
  './assets/props/Bonfire_Lit.glb', './assets/props/Well.glb', './assets/props/Banner.glb',
  './assets/props/Dummy.glb', './assets/props/Target.glb', './assets/props/WindowGothic.glb',
  './assets/props/WoodenTorch.glb',
  './js/EffectComposer.js', './js/RenderPass.js', './js/ShaderPass.js',
  './js/UnrealBloomPass.js', './js/OutputPass.js', './js/Pass.js',
  './js/MaskPass.js', './js/CopyShader.js', './js/LuminosityHighPassShader.js', './js/OutputShader.js',
  './assets/models/human.glb',
  './assets/tex/cobblestone_floor_08_diff_1k.jpg', './assets/tex/cobblestone_floor_08_nor_gl_1k.jpg',
  './assets/tex/cobblestone_floor_08_rough_1k.jpg',
  './assets/tex/wall_diff_1k.jpg', './assets/tex/wall_nor_1k.jpg',
  './fonts/cairo-arabic.woff2', './fonts/cairo-latin.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-180.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => { });
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
