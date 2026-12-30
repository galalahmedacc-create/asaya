/* Core game: state, combat, waves, rendering */
window.GAME = (function () {
  'use strict';
  const GAME = {};

  const STAVES = {
    fire: {
      id: 'fire', name: 'عصاية النار', short: 'النار', cost: 0,
      desc: 'ضربة واسعة وحرق. العدو بيفضل مولّع بعد الضربة.',
      dmg: 25, arc: 2.25, reach: 182, cd: .36
    },
    ice: {
      id: 'ice', name: 'عصاية التلج', short: 'التلج', cost: 120,
      desc: 'بتجمّد العدو وبتبطّأ حركته، وساعات بتثبّته في مكانه.',
      dmg: 18, arc: 2.05, reach: 186, cd: .31
    },
    bolt: {
      id: 'bolt', name: 'عصاية البرق', short: 'البرق', cost: 260,
      desc: 'أسرع عصاية، والضربة بتنط للعدو اللي جنبه.',
      dmg: 20, arc: 1.75, reach: 176, cd: .24
    },
    shadow: {
      id: 'shadow', name: 'عصاية الضل', short: 'الضل', cost: 480,
      desc: 'بتشفط صحة من العدو مع كل ضربة، وضرباتها القاتلة كتير.',
      dmg: 27, arc: 2.15, reach: 182, cd: .37
    }
  };
  GAME.STAVES = STAVES;

  const ETYPES = {
    crawler: { hp: 34, spd: 84, r: 26, dmg: 9, ess: 6, w: 100, h: 96, reach: 62, wind: .42, cd: 1.0 },
    brute: { hp: 125, spd: 50, r: 40, dmg: 16, ess: 15, w: 150, h: 170, reach: 78, wind: .62, cd: 1.3, kb: .32 },
    flyer: { hp: 48, spd: 62, r: 26, dmg: 8, ess: 10, w: 110, h: 118, reach: 430, wind: .55, cd: 1.9, ranged: true },
    boss: { hp: 560, spd: 42, r: 62, dmg: 22, ess: 150, w: 260, h: 300, reach: 120, wind: .8, cd: 1.5, kb: .15 }
  };
  GAME.ETYPES = ETYPES;

  const S = {
    mode: 'menu', t: 0, wave: 1, waveState: 'prep', waveTimer: 0,
    queue: [], spawnT: 0, enemies: [], projectiles: [], kills: 0,
    runEss: 0, ess: 0, staffId: 'fire', cd: 0, swing: null,
    combo: 0, comboT: 0, charge: 0, hitstop: 0, slowT: 0, timeScale: 1,
    shake: 0, zoom: 1, flash: 0, hurtFlash: 0, joy: { x: 0, y: 0 },
    player: null, qScale: 1, frameAcc: 0, frameN: 0, paused: false,
    best: 0, unlocked: { fire: true }, tutorial: 0
  };
  GAME.S = S;
  window.__g = S;

  let canvas, overlay, octx, scaleW = 1, dpr = 1, lastTs = 0;

  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  const CO = (k) => ART.col[k];
  const cc255 = (c) => 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',';

  /* ---------------- layout ---------------- */
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    GAME.W = 720;
    scaleW = vw / GAME.W;
    GAME.H = Math.round(vh / scaleW);
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    R.resize(vw, vh, dpr);
    if (overlay) {
      overlay.width = Math.round(vw * dpr);
      overlay.height = Math.round(vh * dpr);
      overlay.style.width = vw + 'px';
      overlay.style.height = vh + 'px';
    }
  }
  GAME.layout = layout;

  /* ---------------- player / run ---------------- */
  function makePlayer() {
    return {
      x: GAME.W / 2, y: GAME.H * 0.62, r: 30, hp: 100, maxHp: 100,
      vx: 0, vy: 0, invuln: 0, face: -Math.PI / 2, handAng: -Math.PI / 2, anim: 0
    };
  }

  GAME.setStaff = function (id) {
    if (!STAVES[id]) return;
    S.staffId = id;
    ART.rebuildFor(CO(id));
  };

  GAME.startRun = function () {
    S.player = makePlayer();
    S.enemies = []; S.projectiles = [];
    S.kills = 0; S.runEss = 0; S.combo = 0; S.comboT = 0; S.charge = 0;
    S.cd = 0; S.swing = null; S.hitstop = 0; S.slowT = 0; S.timeScale = 1;
    S.shake = 0; S.zoom = 1; S.flash = 0; S.hurtFlash = 0;
    S.mode = 'playing'; S.tutorial = 6;
    FX.reset();
    ART.rebuildFor(CO(S.staffId));
    startWave(1);
    if (GAME.onHud) GAME.onHud();
  };

  GAME.pause = function (p) { S.paused = !!p; };

  /* ---------------- waves ---------------- */
  function waveQueue(n) {
    const q = [];
    const crawlers = 3 + Math.round(n * 1.25);
    const brutes = n >= 3 ? Math.floor((n - 1) / 2) : 0;
    const flyers = n >= 2 ? Math.floor(n / 2) : 0;
    for (let i = 0; i < crawlers; i++) q.push('crawler');
    for (let i = 0; i < brutes; i++) q.push('brute');
    for (let i = 0; i < flyers; i++) q.push('flyer');
    // shuffle
    for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = q[i]; q[i] = q[j]; q[j] = t; }
    if (n % 5 === 0) q.unshift('boss');
    return q;
  }

  function startWave(n) {
    S.wave = n;
    S.queue = waveQueue(n);
    S.waveState = 'fight';
    S.spawnT = 0.2;
    if (GAME.onEvent) GAME.onEvent('wave', { wave: n });
    if (GAME.onHud) GAME.onHud();
  }
  GAME.startWave = startWave;

  function spawnPos() {
    const cx = GAME.W / 2, cy = GAME.H * 0.55;
    const a = Math.random() * Math.PI * 2;
    const rx = GAME.W * 0.62, ry = GAME.H * 0.52;
    let x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    x = clamp(x, 50, GAME.W - 50);
    y = clamp(y, GAME.H * 0.16, GAME.H - 90);
    return { x, y };
  }

  function spawnEnemy(type) {
    const d = ETYPES[type];
    const p = spawnPos();
    const hpScale = 1 + (S.wave - 1) * 0.11;
    const e = {
      type, x: p.x, y: p.y, r: d.r, hp: d.hp * hpScale, maxHp: d.hp * hpScale,
      spd: d.spd, dmg: d.dmg, ess: d.ess, w: d.w, h: d.h,
      wind: 0, cd: Math.random() * .6, flash: 0, hitT: 0, vx: 0, vy: 0,
      slow: 0, frozen: 0, burn: 0, burnDps: 0, born: 0, anim: Math.random() * 6,
      dead: false, slam: 0, phase: 1
    };
    S.enemies.push(e);
    FX.ring(e.x, e.y, { r0: 6, r1: 68, life: .45, c: [1, .5, .25], a: .35 });
    FX.burst(e.x, e.y, 10, { c: [1, .45, .2], speed: 150, life: .5, size: 16, grav: 60 });
  }
  GAME.spawnEnemy = spawnEnemy;

  /* ---------------- combat ---------------- */
  function mult() { return 1 + Math.min(1, S.combo * 0.035); }

  function doSwing(dir, isTap, swipeLen) {
    if (S.mode !== 'playing' || S.cd > 0 || S.paused) return;
    const st = STAVES[S.staffId];
    const arc = isTap ? 0.95 : st.arc;
    const dur = isTap ? 0.13 : 0.19;
    S.swing = {
      ang: dir, arc, t: 0, dur, reach: isTap ? st.reach * 0.88 : st.reach,
      tap: isTap, hit: [], kind: S.staffId, dmgBase: st.dmg * (isTap ? .62 : 1)
    };
    S.cd = isTap ? st.cd * 0.85 : st.cd;
    S.player.handAng = dir;
    SFX.swing(S.staffId);
    if (navigator.vibrate) navigator.vibrate(isTap ? 6 : 9);
  }
  GAME.doSwing = doSwing;

  function hitEnemy(e, dmg, dir, crit, fromNova) {
    const kind = S.staffId;
    e.hp -= dmg;
    e.flash = 0.14;
    e.hitT = 0.2;
    const kb = (ETYPES[e.type].kb == null ? 1 : ETYPES[e.type].kb);
    e.vx += Math.cos(dir) * 300 * kb;
    e.vy += Math.sin(dir) * 300 * kb;
    const hx = e.x + Math.cos(dir + Math.PI) * e.r * 0.5;
    const hy = e.y - e.h * 0.35 + Math.sin(dir + Math.PI) * e.r * 0.5;

    // element flavour
    if (kind === 'fire') {
      e.burn = 2.6; e.burnDps = 8 + S.wave * 0.6;
      FX.burst(hx, hy, 14, { c: [1, .52, .12], speed: 260, life: .7, size: 22, grav: -60, dir, spread: 2.0 });
      FX.ring(hx, hy, { r0: 8, r1: 72, life: .3, c: [1, .55, .18], a: .5 });
    } else if (kind === 'ice') {
      e.slow = 2.2;
      if (Math.random() < 0.22) e.frozen = 0.85;
      FX.burst(hx, hy, 16, { c: [.5, .9, 1], speed: 300, life: .6, size: 18, grav: 320, dir, spread: 1.9 });
      FX.ring(hx, hy, { r0: 8, r1: 78, life: .32, c: [.5, .9, 1], a: .55 });
    } else if (kind === 'bolt') {
      FX.burst(hx, hy, 12, { c: [.8, .65, 1], speed: 420, life: .4, size: 20, grav: 0, dir, spread: 2.4 });
      FX.ring(hx, hy, { r0: 6, r1: 68, life: .24, c: [.85, .7, 1], a: .6 });
    } else {
      FX.burst(hx, hy, 14, { c: [.9, .4, 1], speed: 300, life: .6, size: 22, grav: -40, dir, spread: 2.0 });
      FX.ring(hx, hy, { r0: 8, r1: 74, life: .3, c: [.85, .35, 1], a: .55 });
      const heal = dmg * 0.22;
      const p = S.player;
      p.hp = Math.min(p.maxHp, p.hp + heal);
      FX.spark(p.x, p.y - 60, { c: [.6, 1, .7], speed: 80, life: .7, size: 22, grav: -120, dir: -Math.PI / 2, spread: .6 });
    }
    // chain lightning
    if (kind === 'bolt' && !fromNova) {
      let n = 0;
      for (const o of S.enemies) {
        if (o === e || o.dead || n >= 2) continue;
        const dx = o.x - e.x, dy = o.y - e.y;
        if (dx * dx + dy * dy < 230 * 230) {
          n++;
          o.hp -= dmg * 0.55; o.flash = 0.12; o.hitT = 0.18;
          FX.text(o.x, o.y - o.h * .6, Math.round(dmg * .55), { c: '#c9b3ff', size: 24 });
          boltFX(e.x, e.y - e.h * .35, o.x, o.y - o.h * .35);
          if (o.hp <= 0) killEnemy(o);
        }
      }
    }

    S.combo++; S.comboT = 2.4;
    S.charge = Math.min(1, S.charge + (crit ? .085 : .06));
    FX.text(hx, hy - 12, Math.round(dmg) + (crit ? '!' : ''), {
      c: crit ? '#ffd76a' : '#ffe6bd', size: crit ? 42 : 32
    });
    FX.burst(hx, hy, crit ? 12 : 7, { c: [1, .95, .8], speed: 320, life: .35, size: 14, grav: 120, dir, spread: 1.6 });
    FX.ring(hx, hy, { r0: 4, r1: crit ? 92 : 62, life: .2, c: [1, .92, .75], a: .6 });
    S.hitstop = crit ? 0.085 : 0.055;
    S.shake = Math.max(S.shake, crit ? 20 : 12);
    S.zoom = Math.max(S.zoom, crit ? 1.045 : 1.022);
    SFX.hit(kind, crit ? 1.3 : 1);
    if (navigator.vibrate) navigator.vibrate(crit ? [14, 20, 14] : 12);
    if (e.hp <= 0) killEnemy(e);
  }

  function boltFX(x1, y1, x2, y2) {
    const seg = 7;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const jx = (Math.random() - .5) * 26, jy = (Math.random() - .5) * 26;
      const ax = lerp(x1, x2, t0) + (i ? jx : 0), ay = lerp(y1, y2, t0) + (i ? jy : 0);
      const bx = lerp(x1, x2, t1) + (i < seg - 1 ? jx : 0), by = lerp(y1, y2, t1) + (i < seg - 1 ? jy : 0);
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const len = Math.hypot(bx - ax, by - ay);
      const ang = Math.atan2(by - ay, bx - ax);
      for (let k = 0; k < 2; k++)
        R.quad(ART.glow, mx, my, len * 1.1, (k ? 26 : 12), ang, k ? .35 : .95, .8, .68, 1, 1);
    }
    FX.spark(x2, y2, { c: [.85, .7, 1], speed: 200, life: .4, size: 26 });
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    const i = S.enemies.indexOf(e);
    if (i >= 0) S.enemies.splice(i, 1);
    S.kills++;
    S.runEss += e.ess;
    const col = e.type === 'boss' ? [1, .45, .2] : [1, .55, .28];
    FX.burst(e.x, e.y - e.h * .35, e.type === 'boss' ? 60 : 22, {
      c: col, speed: e.type === 'boss' ? 520 : 340, life: .9, size: 26, grav: 210
    });
    FX.ring(e.x, e.y - e.h * .3, { r0: 10, r1: e.type === 'boss' ? 300 : 130, life: .55, c: col, a: .9 });
    FX.text(e.x, e.y - e.h * .7, '+' + e.ess, { c: '#9fe6ff', size: 26, life: 1.1 });
    SFX.die();
    S.shake = Math.max(S.shake, e.type === 'boss' ? 26 : 10);
    if (GAME.onHud) GAME.onHud();
  }

  function hurtPlayer(dmg) {
    const p = S.player;
    if (!p || p.invuln > 0 || S.mode !== 'playing') return;
    p.hp -= dmg;
    p.invuln = 0.95;
    S.hurtFlash = 1;
    S.shake = Math.max(S.shake, 22);
    S.flash = Math.max(S.flash, .18);
    SFX.hurt();
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    FX.burst(p.x, p.y - 70, 16, { c: [1, .25, .2], speed: 300, life: .6, size: 22, grav: 200 });
    if (GAME.onHud) GAME.onHud();
    if (p.hp <= 0) {
      p.hp = 0;
      S.mode = 'over';
      FX.burst(p.x, p.y - 70, 50, { c: [1, .5, .3], speed: 460, life: 1.1, size: 30, grav: 260 });
      if (GAME.onEvent) GAME.onEvent('over', { wave: S.wave, ess: S.runEss, kills: S.kills });
    }
  }
  GAME.hurtPlayer = hurtPlayer;

  GAME.nova = function () {
    if (S.mode !== 'playing' || S.charge < 1) return false;
    S.charge = 0;
    const p = S.player, kind = S.staffId, col = CO(kind);
    const R0 = 440;
    FX.ring(p.x, p.y - 40, { r0: 20, r1: R0 * 1.1, life: .7, c: col, a: 1, width: 2 });
    FX.ring(p.x, p.y - 40, { r0: 10, r1: R0 * .7, life: .5, c: [1, 1, 1], a: .8 });
    FX.burst(p.x, p.y - 40, 70, { c: col, speed: 700, life: 1.0, size: 30, grav: 0, drag: 1.2 });
    S.flash = .55; S.shake = 30; S.zoom = 1.09; S.slowT = .55;
    SFX.nova();
    if (navigator.vibrate) navigator.vibrate([20, 30, 60]);
    const dmg = 75 + S.wave * 5;
    const list = S.enemies.slice();
    for (const e of list) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > R0) continue;
      const dir = Math.atan2(e.y - p.y, e.x - p.x);
      if (kind === 'fire') { e.burn = 3; e.burnDps = 12 + S.wave; }
      if (kind === 'ice') { e.frozen = 1.3; e.slow = 3; }
      hitEnemy(e, dmg, dir, true, true);
    }
    if (GAME.onHud) GAME.onHud();
    return true;
  };

  /* ---------------- update ---------------- */
  function updatePlayer(dt) {
    const p = S.player;
    const sp = 340;
    const j = S.joy;
    const mag = Math.hypot(j.x, j.y);
    if (mag > 0.08) {
      p.vx = (j.x / Math.max(1, mag)) * sp * Math.min(1, mag);
      p.vy = (j.y / Math.max(1, mag)) * sp * Math.min(1, mag);
      p.anim += dt * 6;
    } else {
      p.vx *= Math.exp(-9 * dt); p.vy *= Math.exp(-9 * dt);
      p.anim += dt * 1.6;
    }
    p.x = clamp(p.x + p.vx * dt, 44, GAME.W - 44);
    p.y = clamp(p.y + p.vy * dt, GAME.H * 0.20, GAME.H - 76);
    if (p.invuln > 0) p.invuln -= dt;
    // staff settles toward facing
    const want = S.swing ? p.handAng : -Math.PI / 2 + Math.sin(S.t * 1.1) * .12;
    p.handAng = lerp(p.handAng, want, 1 - Math.exp(-10 * dt));
  }

  function updateSwing(dt) {
    if (!S.swing) return;
    const sw = S.swing;
    sw.t += dt;
    const k = sw.t / sw.dur;
    const p = S.player;
    // hit window
    if (k > 0.2 && k < 0.85) {
      const a0 = sw.ang - sw.arc / 2, a1 = sw.ang + sw.arc / 2;
      const cur = lerp(a0, a1, Math.pow(clamp((k - .2) / .65, 0, 1), .55));
      for (const e of S.enemies) {
        if (e.dead || sw.hit.indexOf(e) >= 0) continue;
        const dx = e.x - p.x, dy = (e.y - e.h * .35) - (p.y - 60);
        const d = Math.hypot(dx, dy);
        if (d > sw.reach + e.r) continue;
        const ea = Math.atan2(dy, dx);
        if (Math.abs(angDiff(ea, cur)) > sw.arc * 0.55 + Math.atan2(e.r, Math.max(60, d))) continue;
        sw.hit.push(e);
        const kind = S.staffId;
        let dmg = sw.dmgBase * mult();
        let crit = false;
        if (kind === 'shadow' && Math.random() < .24) { dmg *= 2; crit = true; }
        if (Math.random() < .06) { dmg *= 1.8; crit = true; }
        hitEnemy(e, dmg, Math.atan2(dy, dx), crit);
      }
    }
    if (sw.t >= sw.dur) S.swing = null;
  }

  function updateEnemies(dt) {
    const p = S.player;
    if (!p) return;
    for (let i = S.enemies.length - 1; i >= 0; i--) {
      const e = S.enemies[i];
      e.born = Math.min(1, e.born + dt * 3);
      if (e.flash > 0) e.flash -= dt;
      if (e.hitT > 0) e.hitT -= dt;
      if (e.slow > 0) e.slow -= dt;
      if (e.frozen > 0) e.frozen -= dt;
      if (e.burn > 0) {
        e.burn -= dt;
        e.hp -= e.burnDps * dt;
        if (Math.random() < dt * 22) FX.spark(e.x + (Math.random() - .5) * e.r, e.y - e.h * .4, { c: [1, .5, .12], speed: 40, life: .5, size: 18, grav: -140 });
        if (e.hp <= 0) { killEnemy(e); continue; }
      }
      if (e.cd > 0) e.cd -= dt;
      const dx = p.x - e.x, dy = (p.y - 30) - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist, ny = dy / dist;
      const spd = e.spd * (e.slow > 0 ? .45 : 1) * (e.frozen > 0 ? 0 : 1);
      e.anim += dt * (2 + spd / 60);

      if (e.wind > 0) {
        e.wind -= dt;
        if (e.wind <= 0) {
          // strike
          if (e.type === 'flyer') {
            S.projectiles.push({
              x: e.x, y: e.y - e.h * .3, vx: nx * 330, vy: ny * 330, r: 16,
              dmg: e.dmg, life: 3, c: [1, .5, .3]
            });
            SFX.swing('fire');
          } else if (e.type === 'boss') {
            // ground slam
            FX.ring(e.x, e.y, { r0: 20, r1: 250, life: .5, c: [1, .4, .2], a: 1 });
            S.shake = Math.max(S.shake, 18);
            if (Math.hypot(p.x - e.x, p.y - e.y) < 250) hurtPlayer(e.dmg);
            FX.burst(e.x, e.y, 30, { c: [1, .45, .2], speed: 420, life: .8, size: 26, grav: 240 });
          } else {
            if (Math.hypot(p.x - e.x, p.y - e.y) < ETYPES[e.type].reach * 1.35) hurtPlayer(e.dmg);
            FX.burst(e.x + nx * e.r, e.y + ny * e.r, 10, { c: [1, .35, .25], speed: 240, life: .4, size: 18, grav: 120, dir: Math.atan2(ny, nx), spread: 1.4 });
          }
          e.cd = ETYPES[e.type].cd;
        }
      } else {
        // movement
        let mvx = 0, mvy = 0;
        if (e.type === 'flyer') {
          const want = 300;
          const k = dist > want ? 1 : -0.8;
          mvx = nx * k; mvy = ny * k;
          mvx += -ny * 0.5; mvy += nx * 0.5;
        } else {
          mvx = nx; mvy = ny;
        }
        // separation
        for (const o of S.enemies) {
          if (o === e) continue;
          const ox = e.x - o.x, oy = e.y - o.y;
          const od = Math.hypot(ox, oy);
          if (od > 0 && od < e.r + o.r) {
            mvx += (ox / od) * .9; mvy += (oy / od) * .9;
          }
        }
        const ml = Math.hypot(mvx, mvy) || 1;
        e.x += (mvx / ml) * spd * dt;
        e.y += (mvy / ml) * spd * dt;
        // windup trigger
        const reach = ETYPES[e.type].reach;
        const canHit = e.type === 'flyer' ? (dist < reach && e.cd <= 0) : (dist < reach && e.cd <= 0);
        if (canHit) {
          e.wind = ETYPES[e.type].wind;
          if (e.type === 'boss') { FX.ring(e.x, e.y, { r0: 250, r1: 20, life: ETYPES.boss.wind, c: [1, .3, .2], a: .55 }); }
        }
      }
      // knockback
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.vx *= Math.exp(-7 * dt); e.vy *= Math.exp(-7 * dt);
      e.x = clamp(e.x, 40, GAME.W - 40);
      e.y = clamp(e.y, GAME.H * .14, GAME.H - 60);
    }
  }

  function updateProjectiles(dt) {
    const p = S.player;
    for (let i = S.projectiles.length - 1; i >= 0; i--) {
      const pr = S.projectiles[i];
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      if (Math.random() < dt * 30) FX.spark(pr.x, pr.y, { c: pr.c, speed: 30, life: .35, size: 16, grav: 0 });
      const d = Math.hypot(pr.x - p.x, pr.y - (p.y - 50));
      if (d < pr.r + 26) {
        hurtPlayer(pr.dmg);
        FX.burst(pr.x, pr.y, 12, { c: pr.c, speed: 260, life: .45, size: 20, grav: 100 });
        S.projectiles.splice(i, 1); continue;
      }
      if (pr.life <= 0 || pr.x < -40 || pr.x > GAME.W + 40 || pr.y < -40 || pr.y > GAME.H + 40) S.projectiles.splice(i, 1);
    }
  }

  function updateWaves(dt) {
    if (S.waveState === 'fight') {
      S.spawnT -= dt;
      const alive = S.enemies.length;
      const cap = Math.min(11, 5 + Math.floor(S.wave / 2));
      if (S.queue.length && S.spawnT <= 0 && alive < cap) {
        spawnEnemy(S.queue.shift());
        S.spawnT = Math.max(.28, .95 - S.wave * .04);
      }
      if (!S.queue.length && !S.enemies.length) {
        S.waveState = 'clear';
        S.waveTimer = 2.6;
        const bonus = 12 + S.wave * 4;
        S.runEss += bonus;
        const p = S.player;
        p.hp = Math.min(p.maxHp, p.hp + 20);
        S.charge = Math.min(1, S.charge + .25);
        if (GAME.onEvent) GAME.onEvent('clear', { wave: S.wave, bonus });
        SFX.chime(true);
        if (GAME.onHud) GAME.onHud();
      }
    } else if (S.waveState === 'clear') {
      S.waveTimer -= dt;
      if (S.waveTimer <= 0) startWave(S.wave + 1);
    }
  }

  function step(dt) {
    S.t += dt;
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    if (S.mode !== 'playing' || S.paused) {
      FX.update(dt);
      S.flash *= Math.exp(-4 * dt); S.hurtFlash *= Math.exp(-3 * dt);
      S.shake *= Math.exp(-6 * dt);
      return;
    }
    if (S.tutorial > 0) S.tutorial -= dt;
    if (S.slowT > 0) { S.slowT -= dt; S.timeScale = lerp(S.timeScale, .38, 1 - Math.exp(-14 * dt)); }
    else S.timeScale = lerp(S.timeScale, 1, 1 - Math.exp(-6 * dt));

    const wdt = (S.hitstop > 0 ? 0 : dt) * S.timeScale;
    S.hitstop = Math.max(0, S.hitstop - dt);
    S.cd = Math.max(0, S.cd - dt);
    updatePlayer(wdt);
    updateSwing(wdt);
    updateEnemies(wdt);
    updateProjectiles(wdt);
    updateWaves(wdt);
    FX.update(dt);
    S.flash *= Math.exp(-4.5 * dt);
    S.hurtFlash *= Math.exp(-3.5 * dt);
    S.shake *= Math.exp(-7 * dt);
    S.zoom = lerp(S.zoom, 1, 1 - Math.exp(-9 * dt));
    if (GAME.onHud && (S.t % 0.1) < dt) GAME.onHud();
  }

  /* ---------------- rendering ---------------- */
  function drawBackground(t) {
    R.quad(ART.bg.tex, GAME.W / 2, GAME.H / 2, GAME.W, GAME.H, 0, 1, 1, 1, 1, 0);
    // drifting fog
    const f1 = (t * 12) % (GAME.W + 600) - 300;
    const f2 = -(t * 7) % (GAME.W + 700) - 350;
    if (!window.__noFog) {
      R.quad(ART.fog, f1, GAME.H * .62, GAME.W * 1.5, GAME.H * .5, 0, .5, .7, .75, .95, 1);
      R.quad(ART.fog, f2, GAME.H * .78, GAME.W * 1.7, GAME.H * .55, 0, .4, .8, .8, 1, 1);
    }
    // brazier flames
    for (const s of [-1, 1]) {
      const bx = GAME.W * (s < 0 ? .16 : .84), by = GAME.H * .30;
      const fl = 1 + Math.sin(t * 9 + s) * .12 + Math.sin(t * 21 + s * 2) * .06;
      R.quad(ART.glow, bx, by - 14 * fl, 96 * fl, 130 * fl, 0, .40, 1, .5, .18, 1);
      R.quad(ART.glow, bx, by - 6, 44, 44, 0, .55, 1, .72, .38, 1);
    }
  }

  function drawShadow(x, y, w, a) {
    R.quad(ART.shadow, x, y, w, w * .38, 0, a == null ? .55 : a, 0, 0, 0, 0);
  }

  function drawPlayer(t) {
    const p = S.player;
    if (!p) return;
    const col = CO(S.staffId);
    drawShadow(p.x, p.y + 6, 120, .6);
    // aura
    const auraPulse = 1 + Math.sin(t * 2.2) * .06;
    R.quad(ART.glow, p.x, p.y - 80, 210 * auraPulse, 210 * auraPulse, 0, .22, col[0], col[1], col[2], 1);
    // body
    const pl = ART.player;
    const fr = Math.floor((p.anim * 2) % pl.n);
    const flick = p.invuln > 0 ? (Math.sin(t * 40) > 0 ? .45 : 1) : 1;
    R.quad(pl.tex, p.x, p.y - pl.h * .45, pl.w, pl.h, 0, flick, 1, 1, 1, 0,
      fr / pl.n, 0, (fr + 1) / pl.n, 1);
    // rotating rune ring at feet
    R.quad(ART.ring, p.x, p.y + 2, 190, 70, t * .5, .18, col[0], col[1], col[2], 1);

    // staff
    const sw = ART.staff[S.staffId];
    const hs = 198, ws = 31;
    let ang = p.handAng;
    if (S.swing) {
      const k = clamp(S.swing.t / S.swing.dur, 0, 1);
      const a0 = S.swing.ang - S.swing.arc / 2;
      const a1 = S.swing.ang + S.swing.arc / 2;
      const e = Math.pow(k, .55);
      ang = lerp(a0, a1, e);
    }
    const handX = p.x + 20, handY = p.y - 86;
    const rot = ang + Math.PI / 2;
    const off = (0.72 - 0.5) * hs;
    const cxs = handX + Math.sin(rot) * off;
    const cys = handY - Math.cos(rot) * off;
    R.quad(sw.tex, cxs, cys, ws, hs, rot, 1, 1, 1, 1, 0);
    // gem glow at tip
    const tipX = handX + Math.cos(ang) * hs * .55;
    const tipY = handY + Math.sin(ang) * hs * .55;
    const gp = 1 + Math.sin(t * 6) * .1;
    R.quad(ART.glow, tipX, tipY, 90 * gp, 90 * gp, 0, .75, col[0], col[1], col[2], 1);
    R.quad(ART.glow, tipX, tipY, 34, 34, 0, .95, 1, 1, 1, 1);

    // slash trail
    if (S.swing) {
      const k = clamp(S.swing.t / S.swing.dur, 0, 1);
      const a0 = S.swing.ang - S.swing.arc / 2;
      const a1 = S.swing.ang + S.swing.arc / 2;
      const cur = lerp(a0, a1, Math.pow(k, .55));
      const N = 16;
      for (let i = 0; i < N; i++) {
        const f = i / (N - 1);
        const aa = lerp(a0, cur, f);
        const fade = Math.pow(f, 1.6) * (1 - Math.pow(k, 3));
        const rad = S.swing.reach * (0.55 + 0.45 * f);
        const x = p.x + Math.cos(aa) * rad;
        const y = (p.y - 60) + Math.sin(aa) * rad;
        const s = (58 + 40 * f) * (0.7 + 0.3 * fade);
        R.quad(ART.spark, x, y, s * 1.5, s, aa + Math.PI / 2, fade * .55, col[0], col[1], col[2], 1);
      }
      // bright leading edge
      const rad2 = S.swing.reach * .95;
      R.quad(ART.spark, p.x + Math.cos(cur) * rad2, (p.y - 60) + Math.sin(cur) * rad2,
        130, 46, cur + Math.PI / 2, (1 - k) * .9, 1, .96, .88, 1);
    }
  }

  function drawEnemy(e, t) {
    const def = ART.enemy[e.type];
    const fr = Math.floor((e.anim * 1.4) % def.n);
    const h = e.h * (e.born < 1 ? .5 + .5 * e.born : 1);
    const w = e.w * (e.born < 1 ? .5 + .5 * e.born : 1);
    const cy = e.y - h * .42;
    drawShadow(e.x, e.y + 2, w * .85, .5);
    const tint = e.frozen > 0 ? [0.65, 0.9, 1.25] : [1, 1, 1];
    R.quad(def.tex, e.x, cy, w, h, 0, 1, tint[0], tint[1], tint[2], 0, fr / def.n, 0, (fr + 1) / def.n, 1);
    // element state glow
    if (e.burn > 0) R.quad(ART.glow, e.x, cy, w * 1.5, h * 1.2, 0, .35, 1, .45, .1, 1);
    if (e.frozen > 0) R.quad(ART.glow, e.x, cy, w * 1.4, h * 1.2, 0, .35, .5, .85, 1, 1);
    // hit flash
    if (e.flash > 0) {
      R.quad(def.tex, e.x, cy, w, h, 0, e.flash * 5, 1.6, 1.5, 1.4, 1, fr / def.n, 0, (fr + 1) / def.n, 1);
    }
    // windup telegraph
    if (e.wind > 0) {
      const k = 1 - e.wind / ETYPES[e.type].wind;
      const rr = (e.type === 'boss' ? 250 : ETYPES[e.type].reach * 1.3) * (1.25 - k * .35);
      R.quad(ART.ring, e.x, e.y, rr * 2, rr * 2 * .5, 0, .25 + k * .5, 1, .25, .15, 1);
      R.quad(ART.glow, e.x, cy, w * 1.3, h * 1.3, 0, .18 + k * .35, 1, .2, .1, 1);
    }
    // hp bar for big ones
    if (e.type === 'brute' || e.type === 'boss') {
      const bw = e.type === 'boss' ? 170 : 90, bh = 7;
      const yy = cy - h * .58;
      R.quad(ART.white, e.x, yy, bw, bh, 0, .55, 0, 0, 0, 0);
      const frac = clamp(e.hp / e.maxHp, 0, 1);
      R.quad(ART.white, e.x - bw * (1 - frac) / 2, yy, bw * frac, bh * .8, 0, .95, 1, .35, .2, 1);
    }
  }

  function drawProjectiles() {
    for (const pr of S.projectiles) {
      R.quad(ART.glow, pr.x, pr.y, 90, 90, 0, .85, pr.c[0], pr.c[1], pr.c[2], 1);
      R.quad(ART.glow, pr.x, pr.y, 34, 34, 0, 1, 1, .9, .8, 1);
    }
  }

  function render(t) {
    const shakeX = (Math.random() - .5) * S.shake;
    const shakeY = (Math.random() - .5) * S.shake;
    R.cam(shakeX * 2 / GAME.W, -shakeY * 2 / GAME.H, S.zoom);
    R.begin(GAME.W, GAME.H);
    drawBackground(t);
    const list = S.enemies.slice().sort((a, b) => a.y - b.y);
    let playerDrawn = false;
    for (const e of list) {
      if (!playerDrawn && S.player && e.y > S.player.y) { drawPlayer(t); playerDrawn = true; }
      drawEnemy(e, t);
    }
    if (!playerDrawn) drawPlayer(t);
    drawProjectiles();
    if (window.__dbgStaff) {
      R.quad(ART.staff.fire.tex, 200, 300, 31 * 4, 198 * 4, 0, 1, 1, 1, 1, 0);
      R.quad(ART.player.tex, 560, 300, 150 * 2, 210 * 2, 0, 1, 1, 1, 1, 0, 0, 0, 1 / 8, 1);
    }
    FX.draw();
    R.end({
      time: t,
      flash: S.flash,
      hurt: S.hurtFlash * .8,
      bloom: 1.0,
      threshold: .92,
      vignette: 1
    });
    // text overlay
    if (octx) {
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, overlay.width, overlay.height);
      octx.setTransform(dpr * scaleW, 0, 0, dpr * scaleW, dpr * scaleW * shakeX, dpr * scaleW * shakeY);
      FX.drawTexts(octx);
    }
  }

  /* ---------------- loop ---------------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.06) dt = 0.06;
    if (dt <= 0) dt = 0.016;
    // adaptive quality
    S.frameAcc += dt; S.frameN++;
    if (S.frameAcc > 1.5) {
      const avg = S.frameAcc / S.frameN;
      if (avg > 0.027 && S.qScale > 0.6) { S.qScale = Math.max(0.6, S.qScale - 0.12); R.setScale(S.qScale); }
      S.frameAcc = 0; S.frameN = 0;
    }
    step(dt);
    render(S.t);
  }

  GAME.init = function (cv, ov) {
    canvas = cv; overlay = ov;
    octx = ov.getContext('2d');
    layout();
    ART.init(GAME.W, GAME.H, CO(S.staffId));
    S.player = makePlayer();
    window.addEventListener('resize', () => {
      const oldH = GAME.H;
      layout();
      if (Math.abs(GAME.H - oldH) > 40) ART.buildBackground(GAME.W, GAME.H);
      if (S.player) { S.player.x = clamp(S.player.x, 44, GAME.W - 44); S.player.y = clamp(S.player.y, GAME.H * .2, GAME.H - 76); }
    });
    requestAnimationFrame(frame);
  };

  return GAME;
})();
