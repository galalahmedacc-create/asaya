/* Procedural art: all sprites, staffs, backgrounds generated at load */
window.ART = (function () {
  const A = {};
  const S = 2; // authoring supersample

  A.col = {
    fire: [1.0, 0.46, 0.13],
    ice: [0.36, 0.86, 1.0],
    bolt: [0.72, 0.56, 1.0],
    shadow: [0.85, 0.33, 1.0]
  };

  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function noise(ctx, w, h, n, alpha, size) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = 'rgba(' + (Math.random() < .5 ? '255,255,255,' : '0,0,0,') + (Math.random() * alpha) + ')';
      const s = rnd(size * .4, size);
      ctx.fillRect(rnd(0, w), rnd(0, h), s, s);
    }
  }

  /* ---------------- generic glow / fx sprites ---------------- */
  function radial(size, stops) {
    const c = cv(size, size), x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return c;
  }

  A.buildCommon = function () {
    A.glow = R.tex(radial(128, [[0, 'rgba(255,255,255,1)'], [.22, 'rgba(255,255,255,.72)'], [.55, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]));
    A.soft = R.tex(radial(128, [[0, 'rgba(255,255,255,.85)'], [.5, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]));
    A.shadow = R.tex(radial(128, [[0, 'rgba(0,0,0,.85)'], [.45, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]));

    // spark: bright core with streak
    let c = cv(32, 32), x = c.getContext('2d');
    let g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,240,200,.7)'); g.addColorStop(1, 'rgba(255,180,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    A.spark = R.tex(c);

    // ring
    c = cv(128, 128); x = c.getContext('2d');
    x.strokeStyle = 'rgba(255,255,255,1)'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 14; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.stroke();
    A.ring = R.tex(c);

    // fog blob
    c = cv(256, 256); x = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const r = rnd(30, 90), px = rnd(40, 216), py = rnd(40, 216);
      const gg = x.createRadialGradient(px, py, 0, px, py, r);
      gg.addColorStop(0, 'rgba(190,205,235,' + rnd(.03, .07) + ')'); gg.addColorStop(1, 'rgba(190,205,235,0)');
      x.fillStyle = gg; x.fillRect(0, 0, 256, 256);
    }
    A.fog = R.tex(c);
    // solid white
    const wc = cv(8, 8); const wx = wc.getContext('2d');
    wx.fillStyle = '#fff'; wx.fillRect(0, 0, 8, 8);
    A.white = R.tex(wc);
  };

  /* ---------------- player ---------------- */
  function drawPlayerFrame(x, ox, oy, w, h, ph, colr) {
    const t = ph * Math.PI * 2;
    const breathe = Math.sin(t) * 2.0 * S;
    const cx = ox + w / 2, base = oy + h * 0.97;
    x.save();
    x.translate(0, 0);
    // cloak
    const hemW = w * 0.40 + Math.sin(t * 1.0) * 3 * S;
    const grad = x.createLinearGradient(cx - w * .3, base - h, cx + w * .3, base);
    grad.addColorStop(0, '#241d33');
    grad.addColorStop(.45, '#141020');
    grad.addColorStop(1, '#08060e');
    x.beginPath();
    x.moveTo(cx - w * .13, oy + h * .30 + breathe);
    x.bezierCurveTo(cx - w * .30, oy + h * .48, cx - hemW - w * .06, oy + h * .78, cx - hemW, base);
    x.quadraticCurveTo(cx, base + 8 * S + Math.sin(t + .6) * 2 * S, cx + hemW, base);
    x.bezierCurveTo(cx + hemW + w * .06, oy + h * .78, cx + w * .30, oy + h * .48, cx + w * .13, oy + h * .30 + breathe);
    x.closePath();
    x.fillStyle = grad; x.fill();
    // cloth folds
    x.save(); x.clip();
    for (let i = 0; i < 5; i++) {
      const fx = cx + (i - 2) * w * .085 + Math.sin(t + i) * 1.5 * S;
      const lg = x.createLinearGradient(fx - 6 * S, 0, fx + 6 * S, 0);
      lg.addColorStop(0, 'rgba(0,0,0,0)');
      lg.addColorStop(.5, 'rgba(120,110,150,' + (i % 2 ? .10 : .05) + ')');
      lg.addColorStop(1, 'rgba(0,0,0,.25)');
      x.fillStyle = lg;
      x.beginPath();
      x.moveTo(fx, oy + h * .34);
      x.quadraticCurveTo(fx + (i - 2) * 6 * S, oy + h * .7, fx + (i - 2) * 10 * S, base);
      x.lineTo(fx + (i - 2) * 10 * S + 9 * S, base);
      x.quadraticCurveTo(fx + (i - 2) * 6 * S + 9 * S, oy + h * .7, fx + 9 * S, oy + h * .34);
      x.closePath(); x.fill();
    }
    // rim light on cloak (element colored)
    const rim = x.createLinearGradient(cx - hemW, base, cx + hemW * .2, base - h * .5);
    rim.addColorStop(0, 'rgba(' + colr.map(v => Math.round(v * 255)).join(',') + ',.42)');
    rim.addColorStop(.45, 'rgba(' + colr.map(v => Math.round(v * 255)).join(',') + ',.06)');
    rim.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'lighter';
    x.fillStyle = rim; x.fillRect(ox, oy, w, h);
    x.restore();
    // belt / sash
    x.fillStyle = '#2b1f16';
    x.fillRect(cx - w * .14, oy + h * .52, w * .28, 7 * S);
    x.fillStyle = 'rgba(232,192,122,.55)';
    x.fillRect(cx - w * .045, oy + h * .52, 9 * S, 7 * S);

    // shoulder mantle
    const mg = x.createLinearGradient(cx, oy + h * .24, cx, oy + h * .42);
    mg.addColorStop(0, '#3a2f4d'); mg.addColorStop(1, '#120e1c');
    x.beginPath();
    x.moveTo(cx - w * .18, oy + h * .31 + breathe);
    x.quadraticCurveTo(cx, oy + h * .20 + breathe, cx + w * .18, oy + h * .31 + breathe);
    x.quadraticCurveTo(cx + w * .12, oy + h * .44, cx, oy + h * .44);
    x.quadraticCurveTo(cx - w * .12, oy + h * .44, cx - w * .18, oy + h * .31 + breathe);
    x.closePath(); x.fillStyle = mg; x.fill();
    x.strokeStyle = 'rgba(232,192,122,.35)'; x.lineWidth = 1.6 * S; x.stroke();

    // hood
    const hg = x.createLinearGradient(cx - w * .1, oy + h * .1, cx + w * .1, oy + h * .3);
    hg.addColorStop(0, '#3d3352'); hg.addColorStop(.55, '#1a1526'); hg.addColorStop(1, '#0a0810');
    x.beginPath();
    x.moveTo(cx - w * .115, oy + h * .31 + breathe);
    x.quadraticCurveTo(cx - w * .13, oy + h * .11 + breathe, cx, oy + h * .095 + breathe);
    x.quadraticCurveTo(cx + w * .13, oy + h * .11 + breathe, cx + w * .115, oy + h * .31 + breathe);
    x.quadraticCurveTo(cx, oy + h * .37 + breathe, cx - w * .115, oy + h * .31 + breathe);
    x.closePath(); x.fillStyle = hg; x.fill();
    // hood shadow + face void
    x.fillStyle = '#05040a';
    x.beginPath();
    x.ellipse(cx, oy + h * .215 + breathe, w * .072, h * .062, 0, 0, 7);
    x.fill();
    // eyes
    const cc = colr.map(v => Math.round(v * 255));
    x.globalCompositeOperation = 'lighter';
    for (const sx of [-1, 1]) {
      const eg = x.createRadialGradient(cx + sx * w * .028, oy + h * .212 + breathe, 0, cx + sx * w * .028, oy + h * .212 + breathe, w * .035);
      eg.addColorStop(0, 'rgba(255,255,255,1)');
      eg.addColorStop(.3, 'rgba(' + cc.join(',') + ',.95)');
      eg.addColorStop(1, 'rgba(' + cc.join(',') + ',0)');
      x.fillStyle = eg;
      x.beginPath(); x.arc(cx + sx * w * .028, oy + h * .212 + breathe, w * .035, 0, 7); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    x.restore();
  }

  A.buildPlayer = function (colr) {
    const w = 150, h = 210, fw = w * S, fh = h * S, n = 8;
    const sheet = cv(fw * n, fh);
    const x = sheet.getContext('2d');
    for (let i = 0; i < n; i++) drawPlayerFrame(x, i * fw, 0, fw, fh, i / n, colr);
    A.player = { tex: R.tex(sheet), w, h, n, fw, fh };
  };

  /* ---------------- staffs ---------------- */
  function buildStaff(kind) {
    const colr = A.col[kind];
    const W = 46, H = 300, fw = W * S, fh = H * S;
    const c = cv(fw, fh), x = c.getContext('2d');
    const cx = fw / 2;
    // shaft: tapered wood with grain
    const shaftTop = fh * .17, shaftBot = fh * .985;
    const g = x.createLinearGradient(cx - 10 * S, 0, cx + 10 * S, 0);
    g.addColorStop(0, '#2a1a10'); g.addColorStop(.22, '#6b4526'); g.addColorStop(.42, '#8a5c33');
    g.addColorStop(.62, '#573618'); g.addColorStop(.85, '#301d12'); g.addColorStop(1, '#180e08');
    x.beginPath();
    x.moveTo(cx - 7 * S, shaftBot); x.lineTo(cx - 5 * S, shaftTop);
    x.lineTo(cx + 5 * S, shaftTop); x.lineTo(cx + 7 * S, shaftBot);
    x.closePath(); x.fillStyle = g; x.fill();
    // grain lines
    x.save(); x.beginPath();
    x.moveTo(cx - 7 * S, shaftBot); x.lineTo(cx - 5 * S, shaftTop);
    x.lineTo(cx + 5 * S, shaftTop); x.lineTo(cx + 7 * S, shaftBot);
    x.closePath(); x.clip();
    for (let i = 0; i < 22; i++) {
      x.strokeStyle = 'rgba(' + (Math.random() < .5 ? '20,10,5,' : '150,110,70,') + rnd(.08, .22) + ')';
      x.lineWidth = rnd(.6, 1.8) * S;
      x.beginPath();
      const sx = cx + rnd(-7, 7) * S;
      x.moveTo(sx, shaftTop);
      x.bezierCurveTo(sx + rnd(-4, 4) * S, fh * .45, sx + rnd(-4, 4) * S, fh * .7, sx + rnd(-3, 3) * S, shaftBot);
      x.stroke();
    }
    // knots
    for (let i = 0; i < 3; i++) {
      const ky = rnd(shaftTop + 40 * S, shaftBot - 20 * S);
      x.strokeStyle = 'rgba(30,16,8,.5)'; x.lineWidth = 1.4 * S;
      x.beginPath(); x.ellipse(cx + rnd(-3, 3) * S, ky, 3 * S, 5 * S, 0, 0, 7); x.stroke();
    }
    x.restore();
    // metal bands
    for (const fy of [.30, .55, .86]) {
      const by = fh * fy;
      const mg = x.createLinearGradient(cx - 8 * S, by, cx + 8 * S, by);
      mg.addColorStop(0, '#2b2620'); mg.addColorStop(.35, '#b9a37a'); mg.addColorStop(.6, '#f0dfb8'); mg.addColorStop(1, '#4a3f2e');
      x.fillStyle = mg;
      x.beginPath(); x.roundRect ? x.roundRect(cx - 8 * S, by, 16 * S, 7 * S, 3 * S) : x.rect(cx - 8 * S, by, 16 * S, 7 * S); x.fill();
    }
    // head: claw cradle + gem
    const hy = fh * .115;
    const cg = x.createLinearGradient(cx - 18 * S, hy, cx + 18 * S, hy + 30 * S);
    cg.addColorStop(0, '#3a332a'); cg.addColorStop(.4, '#c9b184'); cg.addColorStop(.7, '#8a7550'); cg.addColorStop(1, '#2a241c');
    x.strokeStyle = cg; x.lineWidth = 5 * S; x.lineCap = 'round';
    x.beginPath();
    x.moveTo(cx - 4 * S, hy + 26 * S);
    x.quadraticCurveTo(cx - 22 * S, hy + 12 * S, cx - 13 * S, hy - 6 * S);
    x.moveTo(cx + 4 * S, hy + 26 * S);
    x.quadraticCurveTo(cx + 22 * S, hy + 12 * S, cx + 13 * S, hy - 6 * S);
    x.stroke();
    // gem
    const cc = colr.map(v => Math.round(v * 255));
    const gy = hy - 12 * S;
    const gg = x.createRadialGradient(cx - 2 * S, gy - 3 * S, 1, cx, gy, 12 * S);
    gg.addColorStop(0, 'rgba(255,255,255,1)');
    gg.addColorStop(.32, 'rgba(' + cc.join(',') + ',1)');
    gg.addColorStop(.75, 'rgba(' + cc.map(v => Math.round(v * .55)).join(',') + ',1)');
    gg.addColorStop(1, 'rgba(' + cc.map(v => Math.round(v * .18)).join(',') + ',1)');
    x.beginPath();
    x.moveTo(cx, gy - 14 * S); x.lineTo(cx + 9 * S, gy - 2 * S);
    x.lineTo(cx + 5 * S, gy + 12 * S); x.lineTo(cx - 5 * S, gy + 12 * S);
    x.lineTo(cx - 9 * S, gy - 2 * S); x.closePath();
    x.fillStyle = gg; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.2 * S; x.stroke();
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.beginPath(); x.moveTo(cx, gy - 12 * S); x.lineTo(cx + 4 * S, gy - 2 * S); x.lineTo(cx, gy + 2 * S); x.closePath(); x.fill();
    // grip wrap
    x.strokeStyle = 'rgba(28,18,12,.85)'; x.lineWidth = 2 * S;
    for (let i = 0; i < 9; i++) {
      const yy = fh * .66 + i * 6 * S;
      x.beginPath(); x.moveTo(cx - 6 * S, yy); x.lineTo(cx + 6 * S, yy + 3 * S); x.stroke();
    }
    return { tex: R.tex(c), w: W, h: H, pivot: 0.72 };
  }

  A.buildStaffs = function () {
    A.staff = { fire: buildStaff('fire'), ice: buildStaff('ice'), bolt: buildStaff('bolt'), shadow: buildStaff('shadow') };
  };

  /* ---------------- enemies ---------------- */
  function crawler(x, ox, oy, w, h, ph, colr) {
    const t = ph * Math.PI * 2, cx = ox + w / 2, cy = oy + h * .56;
    x.save(); x.translate(cx, cy);
    // legs
    x.strokeStyle = '#1a1620'; x.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * .55 + Math.sin(t + i * 1.3 + (s > 0 ? 1.6 : 0)) * .22;
        x.lineWidth = 4.5 * S;
        x.beginPath();
        x.moveTo(s * w * .10, -h * .04 + i * h * .06);
        x.quadraticCurveTo(s * w * .22, -h * .10 + i * h * .05 + Math.sin(a) * 6 * S, s * w * .27, h * .10 + i * h * .07 + Math.cos(a) * 7 * S);
        x.stroke();
      }
    }
    // tail
    const tw = Math.sin(t) * .18;
    x.strokeStyle = '#241c2a'; x.lineWidth = 7 * S;
    x.beginPath();
    x.moveTo(-w * .04, -h * .02);
    x.quadraticCurveTo(-w * .16, -h * .26, -w * .03 + tw * 30 * S, -h * .34);
    x.stroke();
    x.fillStyle = 'rgba(' + colr.map(v => Math.round(v * 255)).join(',') + ',.9)';
    x.beginPath(); x.arc(-w * .03 + tw * 30 * S, -h * .34, 3.5 * S, 0, 7); x.fill();
    // body
    const bg = x.createRadialGradient(-w * .05, -h * .10, 2, 0, 0, w * .30);
    bg.addColorStop(0, '#3d3348'); bg.addColorStop(.45, '#221b2b'); bg.addColorStop(1, '#0b0910');
    x.fillStyle = bg;
    x.beginPath(); x.ellipse(0, 0, w * .235, h * .155, 0, 0, 7); x.fill();
    x.beginPath(); x.ellipse(w * .15, -h * .035, w * .13, h * .105, 0, 0, 7); x.fill();
    // carapace plates
    x.strokeStyle = 'rgba(255,255,255,.09)'; x.lineWidth = 1.4 * S;
    for (let i = -1; i <= 2; i++) {
      x.beginPath(); x.ellipse(i * w * .05, 0, w * .05, h * .13, 0, -1.2, 1.2); x.stroke();
    }
    // glow core
    x.globalCompositeOperation = 'lighter';
    const cg = x.createRadialGradient(w * .16, -h * .045, 0, w * .16, -h * .045, w * .13);
    cg.addColorStop(0, 'rgba(255,255,255,.95)');
    cg.addColorStop(.35, 'rgba(' + colr.map(v => Math.round(v * 255)).join(',') + ',.75)');
    cg.addColorStop(1, 'rgba(' + colr.map(v => Math.round(v * 255)).join(',') + ',0)');
    x.fillStyle = cg; x.beginPath(); x.arc(w * .16, -h * .045, w * .13, 0, 7); x.fill();
    // eyes
    for (const s of [-1, 1]) {
      x.fillStyle = 'rgba(255,220,180,.95)';
      x.beginPath(); x.arc(w * .17 + s * 4.5 * S, -h * .06, 2.2 * S, 0, 7); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    // rim
    x.strokeStyle = 'rgba(' + colr.map(v => Math.round(v * 255)).join(',') + ',.35)';
    x.lineWidth = 2 * S;
    x.beginPath(); x.ellipse(0, 0, w * .235, h * .155, 0, 1.9, 4.4); x.stroke();
    x.restore();
  }

  function brute(x, ox, oy, w, h, ph, colr) {
    const t = ph * Math.PI * 2, cx = ox + w / 2, cy = oy + h * .58;
    const bob = Math.sin(t) * 3 * S;
    x.save(); x.translate(cx, cy + bob);
    const cc = colr.map(v => Math.round(v * 255)).join(',');
    // legs
    x.fillStyle = '#14111a';
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(s * w * .07, h * .06);
      x.lineTo(s * w * .20, h * .10);
      x.lineTo(s * w * .18, h * .30);
      x.lineTo(s * w * .06, h * .28);
      x.closePath(); x.fill();
    }
    // arms
    for (const s of [-1, 1]) {
      const sw = Math.sin(t + (s > 0 ? 1 : 0)) * .10;
      x.save(); x.translate(s * w * .20, -h * .06); x.rotate(s * sw);
      const ag = x.createLinearGradient(0, 0, 0, h * .34);
      ag.addColorStop(0, '#2a2434'); ag.addColorStop(1, '#0d0b12');
      x.fillStyle = ag;
      x.beginPath();
      x.moveTo(-w * .075, 0); x.lineTo(w * .075, 0);
      x.lineTo(w * .095, h * .30); x.lineTo(-w * .06, h * .33);
      x.closePath(); x.fill();
      // fist
      x.fillStyle = '#1b1724';
      x.beginPath(); x.ellipse(0, h * .34, w * .085, h * .075, 0, 0, 7); x.fill();
      // glowing seam
      x.strokeStyle = 'rgba(' + cc + ',.55)'; x.lineWidth = 2 * S;
      x.beginPath(); x.moveTo(-w * .03, h * .05); x.lineTo(-w * .01, h * .18); x.lineTo(-w * .04, h * .27); x.stroke();
      x.restore();
    }
    // torso
    const tg = x.createLinearGradient(-w * .2, -h * .3, w * .2, h * .2);
    tg.addColorStop(0, '#37303f'); tg.addColorStop(.4, '#1d1826'); tg.addColorStop(1, '#0a0810');
    x.beginPath();
    x.moveTo(-w * .19, -h * .26); x.lineTo(w * .19, -h * .26);
    x.lineTo(w * .21, h * .06); x.lineTo(w * .10, h * .12);
    x.lineTo(-w * .10, h * .12); x.lineTo(-w * .21, h * .06);
    x.closePath(); x.fillStyle = tg; x.fill();
    // cracks
    x.strokeStyle = 'rgba(' + cc + ',.7)'; x.lineWidth = 1.8 * S;
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      let px = rnd(-w * .14, w * .14), py = rnd(-h * .2, h * .05);
      x.moveTo(px, py);
      for (let k = 0; k < 3; k++) { px += rnd(-w * .05, w * .05); py += rnd(h * .02, h * .06); x.lineTo(px, py); }
      x.stroke();
    }
    // head
    x.fillStyle = '#241e2e';
    x.beginPath(); x.ellipse(0, -h * .33, w * .10, h * .085, 0, 0, 7); x.fill();
    x.globalCompositeOperation = 'lighter';
    const hg = x.createRadialGradient(0, -h * .33, 0, 0, -h * .33, w * .10);
    hg.addColorStop(0, 'rgba(' + cc + ',.55)'); hg.addColorStop(1, 'rgba(' + cc + ',0)');
    x.fillStyle = hg; x.beginPath(); x.arc(0, -h * .33, w * .10, 0, 7); x.fill();
    for (const s of [-1, 1]) {
      x.fillStyle = 'rgba(255,240,220,.95)';
      x.beginPath(); x.arc(s * w * .035, -h * .335, 2.4 * S, 0, 7); x.fill();
    }
    // chest core
    const cg = x.createRadialGradient(0, -h * .12, 0, 0, -h * .12, w * .11);
    cg.addColorStop(0, 'rgba(255,255,255,.9)'); cg.addColorStop(.3, 'rgba(' + cc + ',.8)'); cg.addColorStop(1, 'rgba(' + cc + ',0)');
    x.fillStyle = cg; x.beginPath(); x.arc(0, -h * .12, w * .11, 0, 7); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.restore();
  }

  function flyer(x, ox, oy, w, h, ph, colr) {
    const t = ph * Math.PI * 2, cx = ox + w / 2, cy = oy + h * .48;
    const cc = colr.map(v => Math.round(v * 255)).join(',');
    x.save(); x.translate(cx, cy + Math.sin(t) * 4 * S);
    // shroud
    x.beginPath();
    x.moveTo(-w * .16, -h * .10);
    x.quadraticCurveTo(0, -h * .28, w * .16, -h * .10);
    for (let i = 6; i >= 0; i--) {
      const px = -w * .16 + (w * .32) * (i / 6);
      const wave = Math.sin(t * 2 + i * .9) * h * .05;
      x.lineTo(px, h * .18 + wave + (i % 2 ? h * .04 : 0));
    }
    x.closePath();
    const sg = x.createLinearGradient(0, -h * .2, 0, h * .2);
    sg.addColorStop(0, 'rgba(60,54,80,.95)'); sg.addColorStop(.6, 'rgba(26,22,36,.85)'); sg.addColorStop(1, 'rgba(10,8,14,.15)');
    x.fillStyle = sg; x.fill();
    // core
    x.globalCompositeOperation = 'lighter';
    const cg = x.createRadialGradient(0, -h * .05, 0, 0, -h * .05, w * .13);
    cg.addColorStop(0, 'rgba(255,255,255,.95)'); cg.addColorStop(.3, 'rgba(' + cc + ',.85)'); cg.addColorStop(1, 'rgba(' + cc + ',0)');
    x.fillStyle = cg; x.beginPath(); x.arc(0, -h * .05, w * .13, 0, 7); x.fill();
    // hood shadow + eyes
    x.fillStyle = 'rgba(4,3,8,.9)';
    x.beginPath(); x.ellipse(0, -h * .12, w * .07, h * .06, 0, 0, 7); x.fill();
    for (const s of [-1, 1]) {
      x.fillStyle = 'rgba(' + cc + ',.95)';
      x.beginPath(); x.arc(s * w * .025, -h * .12, 2.6 * S, 0, 7); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    x.restore();
  }

  function boss(x, ox, oy, w, h, ph, colr) {
    const t = ph * Math.PI * 2, cx = ox + w / 2, cy = oy + h * .58;
    const cc = colr.map(v => Math.round(v * 255)).join(',');
    x.save(); x.translate(cx, cy + Math.sin(t) * 3 * S);
    // legs
    x.fillStyle = '#0e0b14';
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(s * w * .06, h * .04); x.lineTo(s * w * .22, h * .09);
      x.lineTo(s * w * .20, h * .34); x.lineTo(s * w * .04, h * .32);
      x.closePath(); x.fill();
    }
    // arms
    for (const s of [-1, 1]) {
      const sw = Math.sin(t + (s > 0 ? .8 : 0)) * .07;
      x.save(); x.translate(s * w * .24, -h * .10); x.rotate(s * sw);
      const ag = x.createLinearGradient(0, 0, 0, h * .38);
      ag.addColorStop(0, '#332b3f'); ag.addColorStop(1, '#0b0910');
      x.fillStyle = ag;
      x.beginPath();
      x.moveTo(-w * .06, 0); x.lineTo(w * .06, 0);
      x.lineTo(w * .08, h * .34); x.lineTo(-w * .05, h * .37);
      x.closePath(); x.fill();
      x.fillStyle = '#191524';
      x.beginPath(); x.ellipse(0, h * .38, w * .07, h * .065, 0, 0, 7); x.fill();
      x.restore();
    }
    // torso
    const tg = x.createLinearGradient(-w * .2, -h * .3, w * .2, h * .25);
    tg.addColorStop(0, '#3a3247'); tg.addColorStop(.45, '#1c1727'); tg.addColorStop(1, '#08070e');
    x.beginPath();
    x.moveTo(-w * .20, -h * .30); x.lineTo(w * .20, -h * .30);
    x.lineTo(w * .23, h * .04); x.lineTo(w * .09, h * .12);
    x.lineTo(-w * .09, h * .12); x.lineTo(-w * .23, h * .04);
    x.closePath(); x.fillStyle = tg; x.fill();
    // horns
    x.strokeStyle = '#4a4058'; x.lineWidth = 7 * S; x.lineCap = 'round';
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(s * w * .10, -h * .36);
      x.quadraticCurveTo(s * w * .22, -h * .48, s * w * .17, -h * .54);
      x.stroke();
    }
    // head
    x.fillStyle = '#241f30';
    x.beginPath(); x.ellipse(0, -h * .35, w * .095, h * .075, 0, 0, 7); x.fill();
    // glowing cracks
    x.strokeStyle = 'rgba(' + cc + ',.8)'; x.lineWidth = 2.2 * S;
    for (let i = 0; i < 7; i++) {
      x.beginPath();
      let px = rnd(-w * .17, w * .17), py = rnd(-h * .26, h * .08);
      x.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += rnd(-w * .06, w * .06); py += rnd(-h * .02, h * .05); x.lineTo(px, py); }
      x.stroke();
    }
    // core
    x.globalCompositeOperation = 'lighter';
    const cg = x.createRadialGradient(0, -h * .15, 0, 0, -h * .15, w * .14);
    cg.addColorStop(0, 'rgba(255,255,255,1)'); cg.addColorStop(.28, 'rgba(' + cc + ',.9)'); cg.addColorStop(1, 'rgba(' + cc + ',0)');
    x.fillStyle = cg; x.beginPath(); x.arc(0, -h * .15, w * .14, 0, 7); x.fill();
    for (const s of [-1, 1]) {
      x.fillStyle = 'rgba(255,240,220,.98)';
      x.beginPath(); x.arc(s * w * .035, -h * .35, 3 * S, 0, 7); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    x.restore();
  }

  A.buildEnemies = function (colr) {
    const defs = [
      ['crawler', 100, 96, crawler],
      ['brute', 150, 170, brute],
      ['flyer', 110, 118, flyer],
      ['boss', 260, 300, boss]
    ];
    A.enemy = {};
    defs.forEach(([name, w, h, fn]) => {
      const n = 8, fw = w * S, fh = h * S;
      const sheet = cv(fw * n, fh), x = sheet.getContext('2d');
      for (let i = 0; i < n; i++) fn(x, i * fw, 0, fw, fh, i / n, colr);
      A.enemy[name] = { tex: R.tex(sheet), w, h, n };
    });
  };

  /* ---------------- background ---------------- */
  A.buildBackground = function (W, H) {
    const c = cv(W, H), x = c.getContext('2d');
    const horizon = H * 0.20;
    // sky
    let g = x.createLinearGradient(0, 0, 0, horizon + H * .18);
    g.addColorStop(0, '#07060d'); g.addColorStop(.45, '#120e1e'); g.addColorStop(1, '#221a2e');
    x.fillStyle = g; x.fillRect(0, 0, W, horizon + H * .18);
    // moon glow
    g = x.createRadialGradient(W * .74, horizon * .5, 0, W * .74, horizon * .5, W * .55);
    g.addColorStop(0, 'rgba(160,180,255,.20)'); g.addColorStop(.4, 'rgba(120,130,220,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, horizon + H * .2);
    // distant temple silhouettes
    x.fillStyle = '#0b0813';
    for (let i = 0; i < 7; i++) {
      const bw = W * rnd(.05, .12), bx = W * (i / 7) + rnd(-10, 10);
      const bh = H * rnd(.06, .13);
      x.fillRect(bx, horizon - bh, bw, bh + 4);
      x.beginPath(); x.arc(bx + bw / 2, horizon - bh, bw * .5, Math.PI, 0); x.fill();
    }
    // floor
    g = x.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, '#1a1522'); g.addColorStop(.25, '#221a26'); g.addColorStop(.6, '#171219'); g.addColorStop(1, '#0a080d');
    x.fillStyle = g; x.fillRect(0, horizon, W, H - horizon);
    // perspective tiles
    x.strokeStyle = 'rgba(255,255,255,.045)'; x.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const y = horizon + Math.pow(i / 15, 1.9) * (H - horizon);
      x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke();
    }
    for (let i = -8; i <= 8; i++) {
      x.beginPath();
      x.moveTo(W / 2 + i * W * .07, horizon);
      x.lineTo(W / 2 + i * W * .34, H);
      x.stroke();
    }
    // stone speckle & cracks
    for (let i = 0; i < 2600; i++) {
      const y = horizon + Math.random() * (H - horizon);
      x.fillStyle = 'rgba(' + (Math.random() < .5 ? '255,255,255,' : '0,0,0,') + (Math.random() * .035) + ')';
      const s = rnd(.6, 2.4) * (1 + (y - horizon) / (H - horizon) * 2);
      x.fillRect(Math.random() * W, y, s, s);
    }
    x.strokeStyle = 'rgba(0,0,0,.35)';
    for (let i = 0; i < 26; i++) {
      x.lineWidth = rnd(.7, 2);
      x.beginPath();
      let px = Math.random() * W, py = horizon + Math.random() * (H - horizon);
      x.moveTo(px, py);
      for (let k = 0; k < 5; k++) { px += rnd(-30, 30); py += rnd(-14, 26); x.lineTo(px, py); }
      x.stroke();
    }
    // rubble
    for (let i = 0; i < 60; i++) {
      const px = Math.random() * W, py = horizon + Math.random() * (H - horizon), s = rnd(2, 9);
      x.fillStyle = 'rgba(40,34,46,.55)';
      x.beginPath(); x.ellipse(px, py, s, s * .6, rnd(0, 3), 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.05)';
      x.beginPath(); x.ellipse(px - s * .2, py - s * .2, s * .6, s * .35, rnd(0, 3), 0, 7); x.fill();
    }
    // columns left & right
    for (const s of [-1, 1]) {
      const cxp = s < 0 ? W * .07 : W * .93;
      const cw = W * .13;
      g = x.createLinearGradient(cxp - cw / 2, 0, cxp + cw / 2, 0);
      g.addColorStop(0, '#0a0810'); g.addColorStop(.35, '#221c2a'); g.addColorStop(.7, '#141019'); g.addColorStop(1, '#07060b');
      x.fillStyle = g;
      x.fillRect(cxp - cw / 2, 0, cw, H * .86);
      // flutes
      for (let i = 0; i < 5; i++) {
        x.fillStyle = 'rgba(0,0,0,.35)';
        x.fillRect(cxp - cw / 2 + cw * (i / 5) + cw * .03, 0, cw * .02, H * .86);
      }
      // capital
      x.fillStyle = '#191322';
      x.fillRect(cxp - cw * .7, H * .12, cw * 1.4, H * .035);
      x.fillRect(cxp - cw * .62, H * .155, cw * 1.24, H * .02);
    }
    // warm light pool in arena center
    g = x.createRadialGradient(W * .5, H * .58, 0, W * .5, H * .58, W * .72);
    g.addColorStop(0, 'rgba(255,170,90,.16)'); g.addColorStop(.45, 'rgba(190,110,60,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // braziers
    for (const s of [-1, 1]) {
      const bx = W * (s < 0 ? .16 : .84), by = H * .30;
      g = x.createRadialGradient(bx, by, 0, bx, by, W * .34);
      g.addColorStop(0, 'rgba(255,150,60,.22)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      x.fillStyle = g; x.fillRect(bx - W * .34, by - W * .34, W * .68, W * .68);
      x.fillStyle = '#141019';
      x.fillRect(bx - 4, by, 8, H * .10);
      x.beginPath(); x.ellipse(bx, by, 16, 7, 0, 0, 7); x.fill();
    }
    // atmospheric haze at horizon
    g = x.createLinearGradient(0, horizon - H * .06, 0, horizon + H * .16);
    g.addColorStop(0, 'rgba(120,140,200,0)');
    g.addColorStop(.45, 'rgba(120,140,200,.10)');
    g.addColorStop(1, 'rgba(120,140,200,0)');
    x.fillStyle = g; x.fillRect(0, horizon - H * .06, W, H * .22);
    noise(x, W, H, 4000, .05, 2);
    A.bg = { tex: R.tex(c), w: W, h: H };
  };

  A.init = function (W, H, colr) {
    A.buildCommon();
    A.buildBackground(W, H);
    A.buildPlayer(colr);
    A.buildStaffs();
    A.buildEnemies([1.0, 0.42, 0.22]);
  };
  A.rebuildFor = function (colr) {
    if (A.player) { /* old texture left to GC */ }
    A.buildPlayer(colr);
  };
  return A;
})();
