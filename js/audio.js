/* Tiny WebAudio synth: no external assets */
window.SFX = (function () {
  const S = { on: true };
  let ac = null, master = null, noise = null;

  S.init = function () {
    if (ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.55;
    master.connect(ac.destination);
    const len = ac.sampleRate * 1.2;
    noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  };
  S.resume = function () { if (ac && ac.state === 'suspended') ac.resume(); };

  function now() { return ac.currentTime; }
  function gain(v) { const g = ac.createGain(); g.gain.value = v; g.connect(master); return g; }
  function noiseSrc() {
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; return s;
  }
  function filt(type, f, q) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }

  S.swing = function (kind) {
    if (!ac || !S.on) return;
    const t = now(), n = noiseSrc(), bp = filt('bandpass', 500, 1.1), g = gain(0);
    n.connect(bp); bp.connect(g); g.connect(master);
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + .10);
    bp.frequency.exponentialRampToValueAtTime(700, t + .24);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(.16, t + .03);
    g.gain.exponentialRampToValueAtTime(.001, t + .26);
    n.start(t); n.stop(t + .28);
  };

  S.hit = function (kind, power) {
    if (!ac || !S.on) return;
    const t = now();
    const p = Math.min(1.5, power || 1);
    // thump
    const o = ac.createOscillator(), g = gain(0);
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(52, t + .16);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(.42 * p, t + .008);
    g.gain.exponentialRampToValueAtTime(.001, t + .2);
    o.connect(g); o.start(t); o.stop(t + .22);
    // crack
    const n = noiseSrc(), hp = filt('highpass', 900), g2 = gain(0);
    n.connect(hp); hp.connect(g2); g2.connect(master);
    g2.gain.setValueAtTime(.22 * p, t);
    g2.gain.exponentialRampToValueAtTime(.001, t + .12);
    n.start(t); n.stop(t + .14);
    if (kind === 'ice') {
      const o2 = ac.createOscillator(), g3 = gain(0);
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(2200, t);
      o2.frequency.exponentialRampToValueAtTime(1200, t + .18);
      g3.gain.setValueAtTime(.10, t);
      g3.gain.exponentialRampToValueAtTime(.001, t + .2);
      o2.connect(g3); o2.start(t); o2.stop(t + .22);
    } else if (kind === 'bolt') {
      const n2 = noiseSrc(), bp = filt('bandpass', 3200, 6), g4 = gain(0);
      n2.connect(bp); bp.connect(g4); g4.connect(master);
      g4.gain.setValueAtTime(.2, t);
      g4.gain.exponentialRampToValueAtTime(.001, t + .16);
      n2.start(t); n2.stop(t + .18);
    } else if (kind === 'fire') {
      const n3 = noiseSrc(), lp = filt('lowpass', 1400), g5 = gain(0);
      n3.connect(lp); lp.connect(g5); g5.connect(master);
      g5.gain.setValueAtTime(.18, t);
      g5.gain.exponentialRampToValueAtTime(.001, t + .3);
      n3.start(t); n3.stop(t + .32);
    }
  };

  S.hurt = function () {
    if (!ac || !S.on) return;
    const t = now();
    const o = ac.createOscillator(), g = gain(0);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(48, t + .32);
    g.gain.setValueAtTime(.28, t);
    g.gain.exponentialRampToValueAtTime(.001, t + .35);
    o.connect(g); o.start(t); o.stop(t + .36);
  };

  S.die = function () {
    if (!ac || !S.on) return;
    const t = now();
    for (let i = 0; i < 3; i++) {
      const n = noiseSrc(), bp = filt('bandpass', 300 + i * 400, 1.4), g = gain(0);
      n.connect(bp); bp.connect(g); g.connect(master);
      g.gain.setValueAtTime(.14, t + i * .03);
      g.gain.exponentialRampToValueAtTime(.001, t + .3 + i * .05);
      n.start(t + i * .03); n.stop(t + .4);
    }
  };

  S.nova = function () {
    if (!ac || !S.on) return;
    const t = now();
    const o = ac.createOscillator(), g = gain(0);
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(28, t + .7);
    g.gain.setValueAtTime(.5, t);
    g.gain.exponentialRampToValueAtTime(.001, t + .8);
    o.connect(g); o.start(t); o.stop(t + .82);
    const n = noiseSrc(), lp = filt('lowpass', 2600), g2 = gain(0);
    n.connect(lp); lp.connect(g2); g2.connect(master);
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(300, t + .7);
    g2.gain.setValueAtTime(.3, t);
    g2.gain.exponentialRampToValueAtTime(.001, t + .8);
    n.start(t); n.stop(t + .82);
  };

  S.chime = function (up) {
    if (!ac || !S.on) return;
    const t = now();
    [0, 1].forEach((i) => {
      const o = ac.createOscillator(), g = gain(0);
      o.type = 'sine';
      o.frequency.value = (up ? 660 : 440) * (i ? 1.5 : 1);
      g.gain.setValueAtTime(0, t + i * .1);
      g.gain.linearRampToValueAtTime(.13, t + i * .1 + .02);
      g.gain.exponentialRampToValueAtTime(.001, t + i * .1 + .5);
      o.connect(g); o.start(t + i * .1); o.stop(t + i * .1 + .55);
    });
  };

  S.ui = function () {
    if (!ac || !S.on) return;
    const t = now();
    const o = ac.createOscillator(), g = gain(0);
    o.type = 'triangle'; o.frequency.value = 880;
    g.gain.setValueAtTime(.09, t);
    g.gain.exponentialRampToValueAtTime(.001, t + .09);
    o.connect(g); o.start(t); o.stop(t + .1);
  };
  return S;
})();
