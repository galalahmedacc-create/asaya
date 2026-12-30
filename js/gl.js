/* WebGL renderer: sprite batching + bloom / tonemap post pipeline */
window.R = (function () {
  const R = {};
  let gl, canvas, W = 1, H = 1, scale = 1;
  let progSprite, progPost, quadBuf, vbo, ibo, maxQuads = 6000;
  let sceneFBO, bloomA, bloomB, bloomC, bloomD;
  let curTex = null, curBlend = -1, vcount = 0, fdata;
  let fbW = 1, fbH = 1;

  const VS = `
  attribute vec2 aPos; attribute vec2 aUV; attribute vec4 aCol;
  uniform vec2 uRes; uniform vec2 uOff; uniform float uZoom;
  varying vec2 vUV; varying vec4 vCol;
  void main(){
    vec2 p = aPos / uRes;
    vec2 c = vec2(p.x*2.0-1.0, 1.0-p.y*2.0);
    c = c * uZoom + uOff;
    gl_Position = vec4(c, 0.0, 1.0);
    vUV = aUV; vCol = aCol;
  }`;
  const FS = `
  precision mediump float;
  uniform sampler2D uTex; varying vec2 vUV; varying vec4 vCol;
  void main(){
    vec4 t = texture2D(uTex, vUV);
    gl_FragColor = vec4(t.rgb * t.a * vCol.rgb * vCol.a, t.a * vCol.a);
  }`;
  const POST_VS = `
  attribute vec2 aPos; varying vec2 vUV;
  void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;
  const BRIGHT_FS = `
  precision mediump float;
  uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThresh;
  varying vec2 vUV;
  void main(){
    vec3 c = texture2D(uTex, vUV + uTexel*vec2(-1.0,-1.0)).rgb;
    c += texture2D(uTex, vUV + uTexel*vec2( 1.0,-1.0)).rgb;
    c += texture2D(uTex, vUV + uTexel*vec2(-1.0, 1.0)).rgb;
    c += texture2D(uTex, vUV + uTexel*vec2( 1.0, 1.0)).rgb;
    c *= 0.25;
    float br = max(c.r, max(c.g, c.b));
    float knee = 0.3;
    float soft = clamp(br - uThresh + knee, 0.0, 2.0*knee);
    soft = soft*soft/(4.0*knee + 0.0001);
    float k = max(soft, br - uThresh)/max(br, 0.0001);
    gl_FragColor = vec4(c*k, 1.0);
  }`;
  const BLUR_FS = `
  precision mediump float;
  uniform sampler2D uTex; uniform vec2 uDir;
  varying vec2 vUV;
  void main(){
    vec3 s = texture2D(uTex, vUV).rgb * 0.2270;
    s += (texture2D(uTex, vUV + uDir*1.3846).rgb + texture2D(uTex, vUV - uDir*1.3846).rgb) * 0.3162;
    s += (texture2D(uTex, vUV + uDir*3.2308).rgb + texture2D(uTex, vUV - uDir*3.2308).rgb) * 0.0702;
    gl_FragColor = vec4(s, 1.0);
  }`;
  const COMP_FS = `
  precision mediump float;
  uniform sampler2D uScene, uB1, uB2;
  uniform vec2 uRes; uniform float uTime, uFlash, uHurt, uVig, uBloom;
  varying vec2 vUV;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 glowAt(vec2 uv, float th){
    vec3 c = texture2D(uScene, uv).rgb;
    return max(c - vec3(th), vec3(0.0));
  }
  void main(){
    vec2 uv = vUV; vec2 d = uv - 0.5; float r2 = dot(d, d);
    float ca = 0.0026 * r2;
    vec3 sc;
    sc.r = texture2D(uScene, uv + d*ca).r;
    sc.g = texture2D(uScene, uv).g;
    sc.b = texture2D(uScene, uv - d*ca).b;
    if (uBloom < 0.0) { gl_FragColor = vec4(sc, 1.0); return; }

    // tight, cheap bloom: two rings of taps around each pixel
    vec2 p1 = 1.7 / uRes, p2 = 4.6 / uRes;
    vec3 g = glowAt(uv, 0.62) * 0.26;
    g += glowAt(uv + vec2(p1.x, 0.0), 0.62) * 0.12;
    g += glowAt(uv - vec2(p1.x, 0.0), 0.62) * 0.12;
    g += glowAt(uv + vec2(0.0, p1.y), 0.62) * 0.12;
    g += glowAt(uv - vec2(0.0, p1.y), 0.62) * 0.12;
    g += glowAt(uv + vec2(p1.x, p1.y), 0.62) * 0.065;
    g += glowAt(uv + vec2(-p1.x, p1.y), 0.62) * 0.065;
    g += glowAt(uv + vec2(p1.x, -p1.y), 0.62) * 0.065;
    g += glowAt(uv + vec2(-p1.x, -p1.y), 0.62) * 0.065;
    g += glowAt(uv + vec2(p2.x, 0.0), 0.78) * 0.05;
    g += glowAt(uv - vec2(p2.x, 0.0), 0.78) * 0.05;
    g += glowAt(uv + vec2(0.0, p2.y), 0.78) * 0.05;
    g += glowAt(uv - vec2(0.0, p2.y), 0.78) * 0.05;

    vec3 col = sc + g * uBloom;
    float m = max(col.r, max(col.g, col.b));
    float knee = 0.78;
    if (m > knee) col *= (knee + (m - knee) * 0.30) / m;
    col = mix(col, col * vec3(1.06, 1.0, 0.94), 0.6);
    col += vec3(0.006, 0.008, 0.014);
    col *= mix(1.0, smoothstep(1.06, 0.10, r2), uVig);
    col += uFlash * vec3(1.0, 0.93, 0.80);
    col = mix(col, vec3(0.42, 0.02, 0.02), uHurt * 0.55);
    col += (hash(uv*uRes + fract(uTime)*97.0) - 0.5) * 0.028;
    gl_FragColor = vec4(col, 1.0);
  }`;

  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
    return s;
  }
  function program(vs, fs, attrs) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  function fbo(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo: f, w, h };
  }

  R.init = function (cv) {
    canvas = cv;
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' })
      || cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    progSprite = program(VS, FS);
    progPost = program(POST_VS, BRIGHT_FS);
    // fullscreen quad
    quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    // sprite batch
    vbo = gl.createBuffer();
    fdata = new Float32Array(maxQuads * 4 * 8);
    const idx = new Uint16Array(maxQuads * 6);
    for (let i = 0, v = 0; i < maxQuads * 6; i += 6, v += 4) {
      idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2;
      idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3;
    }
    ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    R.progs = { bright: progPost, blur: program(POST_VS, BLUR_FS), comp: program(POST_VS, COMP_FS) };
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  };

  R.resize = function (cssW, cssH, dpr) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    fbW = Math.max(2, Math.round(canvas.width * scale));
    fbH = Math.max(2, Math.round(canvas.height * scale));
    sceneFBO = fbo(fbW, fbH);
    bloomA = fbo(Math.max(2, fbW >> 2), Math.max(2, fbH >> 2));
    bloomB = fbo(Math.max(2, fbW >> 2), Math.max(2, fbH >> 2));
    bloomC = fbo(Math.max(2, fbW >> 3), Math.max(2, fbH >> 3));
    bloomD = fbo(Math.max(2, fbW >> 3), Math.max(2, fbH >> 3));
  };
  R.setScale = function (s) { scale = s; R.resize(canvas.clientWidth, canvas.clientHeight, canvas.width / canvas.clientWidth || 1); };

  R.tex = function (src) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  let camOff = [0, 0], camZoom = 1;
  R.cam = function (ox, oy, zoom) { camOff = [ox || 0, oy || 0]; camZoom = zoom == null ? 1 : zoom; };

  R.begin = function (worldW, worldH) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO.fbo);
    gl.viewport(0, 0, fbW, fbH);
    gl.clearColor(0.02, 0.017, 0.03, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // drop any textures left bound to units that are render targets this frame
    for (let u = 0; u < 3; u++) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(progSprite);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const st = 8 * 4;
    const aPos = gl.getAttribLocation(progSprite, 'aPos');
    const aUV = gl.getAttribLocation(progSprite, 'aUV');
    const aCol = gl.getAttribLocation(progSprite, 'aCol');
    gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(aUV); gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, st, 8);
    gl.enableVertexAttribArray(aCol); gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, st, 16);
    gl.uniform2f(gl.getUniformLocation(progSprite, 'uRes'), worldW || fbW, worldH || fbH);
    gl.uniform2f(gl.getUniformLocation(progSprite, 'uOff'), camOff[0], camOff[1]);
    gl.uniform1f(gl.getUniformLocation(progSprite, 'uZoom'), camZoom);
    vcount = 0; curTex = null; curBlend = -1;
  };

  function flush() {
    if (!vcount) return;
    gl.bindTexture(gl.TEXTURE_2D, curTex);
    gl.bufferData(gl.ARRAY_BUFFER, fdata.subarray(0, vcount * 8), gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, (vcount / 4) * 6, gl.UNSIGNED_SHORT, 0);
    vcount = 0;
  }

  // blend: 0 normal, 1 additive
  R.quad = function (tex, cx, cy, w, h, rot, a, tr, tg, tb, blend, u0, v0, u1, v1) {
    if (a <= 0.003) return;
    if (u0 == null) { u0 = 0; v0 = 0; u1 = 1; v1 = 1; }
    if (tex !== curTex || blend !== curBlend) {
      flush();
      if (blend !== curBlend) {
        curBlend = blend;
        if (blend === 1) gl.blendFunc(gl.ONE, gl.ONE);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      curTex = tex;
    }
    if (vcount + 4 > maxQuads * 4) flush();
    const s = Math.sin(rot || 0), c = Math.cos(rot || 0);
    const hw = w * 0.5, hh = h * 0.5;
    let o = vcount * 8;
    const d = fdata;
    const xs = [-hw, hw, hw, -hw], ys = [-hh, -hh, hh, hh];
    const us = [u0, u1, u1, u0], vs = [v0, v0, v1, v1];
    for (let i = 0; i < 4; i++) {
      const x = xs[i], y = ys[i];
      d[o++] = cx + x * c - y * s;
      d[o++] = cy + x * s + y * c;
      d[o++] = us[i];
      d[o++] = vs[i];
      d[o++] = tr; d[o++] = tg; d[o++] = tb; d[o++] = a;
    }
    vcount += 4;
  };

  function postPass(prog, target, setup) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
    gl.useProgram(prog);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    setup(prog);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function bindTex(prog, name, tex, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(prog, name), unit);
  }

  R.end = function (opts) {
    flush();
    const o = opts || {};
    postPass(R.progs.comp, null, p => {
      bindTex(p, 'uScene', sceneFBO.tex, 0);
      bindTex(p, 'uB1', sceneFBO.tex, 1);
      bindTex(p, 'uB2', sceneFBO.tex, 2);
      gl.uniform2f(gl.getUniformLocation(p, 'uRes'), fbW, fbH);
      gl.uniform1f(gl.getUniformLocation(p, 'uTime'), o.time || 0);
      gl.uniform1f(gl.getUniformLocation(p, 'uFlash'), o.flash || 0);
      gl.uniform1f(gl.getUniformLocation(p, 'uHurt'), o.hurt || 0);
      gl.uniform1f(gl.getUniformLocation(p, 'uVig'), o.vignette == null ? 1 : o.vignette);
      gl.uniform1f(gl.getUniformLocation(p, 'uBloom'), o.bloom == null ? 1 : o.bloom);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  R.lost = () => gl && gl.isContextLost && gl.isContextLost();
  return R;
})();
