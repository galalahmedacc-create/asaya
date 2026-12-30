/* Input, HUD, screens, shop, boot */
(function () {
  'use strict';
  const S = GAME.S;
  const $ = (id) => document.getElementById(id);
  const STAVES = GAME.STAVES;
  const SAVE_KEY = 'asaya.v1';

  const cvs = $('game');
  const overlay = document.createElement('canvas');
  overlay.id = 'overlay';
  overlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2';
  const app = $('app');
  app.insertBefore(overlay, $('vignette'));

  if (!R.init(cvs)) {
    document.body.innerHTML = '<div style="display:grid;place-items:center;height:100%;font-family:sans-serif;color:#fff;text-align:center;padding:24px">المتصفح ده مش شغال معاه الجرافيكس. جرّب تفتحه من Chrome.</div>';
    return;
  }

  /* ---------- persistence ---------- */
  let save = { best: 0, ess: 0, unlocked: { fire: true }, staff: 'fire', kills: 0 };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      save.best = o.best | 0;
      save.ess = o.ess | 0;
      save.kills = o.kills | 0;
      save.unlocked = Object.assign({ fire: true }, o.unlocked || {});
      save.staff = STAVES[o.staff] ? o.staff : 'fire';
    }
  } catch (e) { }
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { }
  }
  S.best = save.best; S.ess = save.ess; S.unlocked = save.unlocked; S.staffId = save.staff;

  /* ---------- hud ---------- */
  const hpfill = $('hpfill'), hptext = $('hptext'), waveNum = $('waveNum'), essNum = $('essNum');
  const comboEl = $('combo'), comboNum = $('comboNum');
  const novaBtn = $('novaBtn'), novaRing = $('novaRing');
  const banner = $('banner'), hint = $('hint'), joyEl = $('joy');

  function syncHud() {
    const p = S.player;
    if (p) {
      const f = Math.max(0, p.hp / p.maxHp);
      hpfill.style.width = (f * 100) + '%';
      hptext.textContent = Math.max(0, Math.round(p.hp));
    }
    waveNum.textContent = S.wave;
    essNum.textContent = save.ess + S.runEss;
    if (S.combo >= 3) {
      comboEl.classList.add('on');
      comboNum.textContent = S.combo;
    } else comboEl.classList.remove('on');
    novaRing.style.setProperty('--p', S.charge.toFixed(3));
    novaBtn.classList.toggle('ready', S.charge >= 1);
  }
  GAME.onHud = syncHud;

  let bannerT = 0;
  function showBanner(main, sub, ms) {
    banner.innerHTML = main + (sub ? '<small>' + sub + '</small>' : '');
    banner.classList.add('on');
    clearTimeout(bannerT);
    bannerT = setTimeout(() => banner.classList.remove('on'), ms || 1400);
  }
  function showHint(text, ms) {
    hint.textContent = text;
    hint.classList.add('on');
    setTimeout(() => hint.classList.remove('on'), ms || 4200);
  }

  GAME.onEvent = function (type, d) {
    if (type === 'wave') {
      showBanner('الموجة ' + d.wave, d.wave % 5 === 0 ? 'الزعيم جاي' : '', 1500);
    } else if (type === 'clear') {
      showBanner('خلصت الموجة', '+' + d.bonus + ' شرارة', 1800);
      S.runEss += 0;
    } else if (type === 'over') {
      save.best = Math.max(save.best, d.wave);
      save.ess += S.runEss;
      save.kills += S.kills;
      persist();
      $('overWave').textContent = d.wave;
      $('overEss').textContent = d.ess;
      $('overBest').textContent = save.best;
      setTimeout(() => showScreen('over'), 700);
      S.runEss = 0;
      syncHud();
    }
  };

  /* ---------- screens ---------- */
  const screens = { menu: $('menu'), shop: $('shop'), over: $('over') };
  function showScreen(name) {
    Object.keys(screens).forEach(k => screens[k].classList.toggle('show', k === name));
    if (name === 'menu') syncMenu();
    if (name === 'shop') buildShop();
  }
  function hideScreens() { Object.keys(screens).forEach(k => screens[k].classList.remove('show')); }

  function syncMenu() {
    $('menuBest').textContent = save.best;
    $('menuEss').textContent = save.ess;
    $('menuStaff').textContent = STAVES[save.staff].short;
  }

  function buildShop() {
    $('shopEss').textContent = save.ess;
    const list = $('staffList');
    list.innerHTML = '';
    Object.keys(STAVES).forEach((id) => {
      const st = STAVES[id];
      const owned = !!save.unlocked[id];
      const sel = save.staff === id;
      const el = document.createElement('div');
      el.className = 'staff' + (sel ? ' sel' : '') + (owned ? '' : ' locked');
      el.style.setProperty('--c', 'rgb(' + ART.col[id].map(v => Math.round(v * 255)).join(',') + ')');
      el.innerHTML =
        '<div class="orb"></div>' +
        '<div class="meta"><b>' + st.name + '</b><p>' + st.desc + '</p></div>' +
        '<div class="act ' + (owned ? (sel ? 'on' : 'use') : ('buy' + (save.ess < st.cost ? ' no' : ''))) + '">' +
        (owned ? (sel ? 'مختارة' : 'اختار') : st.cost + ' شرارة') + '</div>';
      el.addEventListener('click', () => {
        SFX.init(); SFX.resume(); SFX.ui();
        if (save.unlocked[id]) {
          save.staff = id; persist(); S.staffId = id;
          GAME.setStaff(id);
          buildShop(); syncMenu();
        } else if (save.ess >= st.cost) {
          save.ess -= st.cost; save.unlocked[id] = true; save.staff = id;
          persist(); S.staffId = id;
          GAME.setStaff(id);
          showBanner('فتحت ' + st.name, '', 1600);
          SFX.chime(true);
          buildShop(); syncMenu();
        } else {
          showBanner('مش كفاية', 'محتاج ' + (st.cost - save.ess) + ' شرارة كمان', 1500);
        }
      });
      list.appendChild(el);
    });
  }

  /* ---------- buttons ---------- */
  $('playBtn').addEventListener('click', () => {
    SFX.init(); SFX.resume(); SFX.ui();
    hideScreens();
    GAME.startRun();
    showHint('اسحب بصباعك على الشاشة عشان تضرب… والشمال تحت بيمشيك', 5200);
    syncHud();
  });
  $('shopBtn').addEventListener('click', () => { SFX.init(); SFX.resume(); SFX.ui(); showScreen('shop'); });
  $('shopBack').addEventListener('click', () => { SFX.ui(); showScreen('menu'); });
  $('retryBtn').addEventListener('click', () => {
    SFX.ui(); hideScreens(); GAME.startRun(); syncHud();
  });
  $('menuBtn2').addEventListener('click', () => { SFX.ui(); showScreen('menu'); });

  novaBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    SFX.init(); SFX.resume();
    GAME.nova();
  });

  /* ---------- input ---------- */
  const joyZone = () => ({ x: GAME.W * 0.44, y: GAME.H * 0.56 });
  let joy = { active: false, id: -1, sx: 0, sy: 0 };
  let aim = { active: false, id: -1, sx: 0, sy: 0, lx: 0, ly: 0 };

  function toWorld(e) {
    const r = cvs.getBoundingClientRect();
    const k = GAME.W / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  }

  window.addEventListener('pointerdown', (e) => {
    SFX.init(); SFX.resume();
    if (S.mode !== 'playing') return;
    const w = toWorld(e);
    const z = joyZone();
    if (w.x < z.x && w.y > z.y && !joy.active) {
      joy.active = true; joy.id = e.pointerId; joy.sx = w.x; joy.sy = w.y;
      joyEl.style.left = w.x + 'px';
      joyEl.style.top = w.y + 'px';
      joyEl.classList.add('on');
      e.preventDefault();
      return;
    }
    if (!aim.active) {
      aim.active = true; aim.id = e.pointerId;
      aim.sx = w.x; aim.sy = w.y; aim.lx = w.x; aim.ly = w.y;
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('pointermove', (e) => {
    const w = toWorld(e);
    if (joy.active && e.pointerId === joy.id) {
      let dx = w.x - joy.sx, dy = w.y - joy.sy;
      const d = Math.hypot(dx, dy);
      const max = 62;
      if (d > max) { dx = dx / d * max; dy = dy / d * max; }
      S.joy.x = dx / max; S.joy.y = dy / max;
      const knob = joyEl.firstElementChild;
      knob.style.transform = 'translate(' + (dx / max * 30) + 'px,' + (dy / max * 30) + 'px)';
      e.preventDefault();
      return;
    }
    if (aim.active && e.pointerId === aim.id) {
      aim.lx = w.x; aim.ly = w.y;
      const dx = aim.lx - aim.sx, dy = aim.ly - aim.sy;
      const d = Math.hypot(dx, dy);
      if (d > 130 && S.cd <= 0) {
        GAME.doSwing(Math.atan2(dy, dx), false, d);
        aim.sx = aim.lx; aim.sy = aim.ly;
      }
      e.preventDefault();
    }
  }, { passive: false });

  function endPointer(e) {
    if (joy.active && e.pointerId === joy.id) {
      joy.active = false; joy.id = -1; S.joy.x = 0; S.joy.y = 0;
      joyEl.classList.remove('on');
      joyEl.firstElementChild.style.transform = '';
    }
    if (aim.active && e.pointerId === aim.id) {
      const w = toWorld(e);
      const dx = w.x - aim.sx, dy = w.y - aim.sy;
      const d = Math.hypot(dx, dy);
      aim.active = false; aim.id = -1;
      if (S.mode !== 'playing') return;
      const p = S.player;
      if (d < 24) {
        const px = w.x - p.x, py = (w.y) - (p.y - 60);
        const a = Math.hypot(px, py) < 30 ? p.handAng : Math.atan2(py, px);
        GAME.doSwing(a, true, 0);
      } else {
        GAME.doSwing(Math.atan2(dy, dx), false, d);
      }
    }
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  document.addEventListener('visibilitychange', () => {
    GAME.pause(document.hidden);
  });

  /* ---------- boot ---------- */
  GAME.init(cvs, overlay);
  GAME.setStaff(save.staff);
  syncMenu();
  syncHud();
  showScreen('menu');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
  window.__ui = { showScreen, save, persist, syncHud };
})();
