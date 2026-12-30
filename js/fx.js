/* Particles, rings, floating text */
window.FX = (function () {
  const F = { parts: [], texts: [], rings: [] };
  const MAX = 1500;

  F.reset = function () { F.parts.length = 0; F.texts.length = 0; F.rings.length = 0; };

  function add(p) {
    if (F.parts.length >= MAX) F.parts.shift();
    F.parts.push(p);
  }

  F.spark = function (x, y, o) {
    o = o || {};
    const a = o.dir == null ? Math.random() * Math.PI * 2 : o.dir + (Math.random() - .5) * (o.spread == null ? 1.2 : o.spread);
    const sp = (o.speed == null ? 260 : o.speed) * (0.45 + Math.random() * 0.9);
    add({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: (o.life == null ? 0.55 : o.life) * (0.6 + Math.random() * 0.8),
      t: 0, size: (o.size == null ? 18 : o.size) * (0.6 + Math.random() * 0.9),
      c: o.c || [1, .7, .35], grav: o.grav == null ? 240 : o.grav, drag: o.drag == null ? 1.9 : o.drag,
      tex: o.tex || 0, rot: Math.random() * 6.28, rotV: (Math.random() - .5) * 8, glow: o.glow == null ? 1 : o.glow
    });
  };

  F.burst = function (x, y, n, o) {
    for (let i = 0; i < n; i++) F.spark(x, y, o);
  };

  F.ring = function (x, y, o) {
    o = o || {};
    F.rings.push({
      x, y, r0: o.r0 == null ? 10 : o.r0, r1: o.r1 == null ? 120 : o.r1,
      life: o.life == null ? .38 : o.life, t: 0, c: o.c || [1, .8, .5], a: o.a == null ? .9 : o.a,
      width: o.width == null ? 1 : o.width
    });
  };

  F.text = function (x, y, str, o) {
    o = o || {};
    if (F.texts.length > 40) F.texts.shift();
    F.texts.push({
      x, y, str, t: 0, life: o.life == null ? .85 : o.life,
      c: o.c || '#ffe4b0', size: o.size == null ? 30 : o.size,
      vy: o.vy == null ? -110 : o.vy, vx: o.vx == null ? (Math.random() - .5) * 40 : o.vx, weight: o.weight || 900
    });
  };

  F.update = function (dt) {
    const ps = F.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.t += dt;
      if (p.t >= p.life) { ps.splice(i, 1); continue; }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.rotV * dt;
    }
    for (let i = F.rings.length - 1; i >= 0; i--) {
      const r = F.rings[i]; r.t += dt;
      if (r.t >= r.life) F.rings.splice(i, 1);
    }
    for (let i = F.texts.length - 1; i >= 0; i--) {
      const t = F.texts[i]; t.t += dt;
      if (t.t >= t.life) { F.texts.splice(i, 1); continue; }
      t.y += t.vy * dt; t.x += t.vx * dt; t.vy *= Math.exp(-2.2 * dt);
    }
  };

  F.draw = function () {
    const ps = F.parts;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const k = 1 - p.t / p.life;
      const a = k * k;
      const tex = p.tex === 1 ? ART.soft : (p.tex === 2 ? ART.glow : ART.spark);
      const s = p.size * (0.45 + k * 0.9);
      R.quad(tex, p.x, p.y, s, s, p.rot, a * p.glow, p.c[0], p.c[1], p.c[2], 1);
    }
    for (let i = 0; i < F.rings.length; i++) {
      const r = F.rings[i];
      const k = r.t / r.life;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2.4));
      const a = (1 - k) * r.a;
      const s = rad * 2;
      R.quad(ART.ring, r.x, r.y, s, s, 0, a, r.c[0], r.c[1], r.c[2], 1);
    }
  };

  F.drawTexts = function (ctx) {
    for (let i = 0; i < F.texts.length; i++) {
      const t = F.texts[i];
      const k = t.t / t.life;
      const a = k < .12 ? k / .12 : 1 - Math.pow((k - .12) / .88, 2.2);
      const pop = k < .12 ? 1.35 - 0.35 * (k / .12) : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.font = t.weight + ' ' + t.size + 'px Cairo, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = t.size * 0.22;
      ctx.strokeStyle = 'rgba(0,0,0,.75)';
      ctx.strokeText(t.str, 0, 0);
      ctx.fillStyle = t.c;
      ctx.fillText(t.str, 0, 0);
      ctx.restore();
    }
  };

  return F;
})();
