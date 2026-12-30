// Aero Bay: a Frutiger Aero scene where the skyline is the equaliser and the water is the waveform.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), A = window.AeroAudio, AS = window.AERO_ASSETS;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const cv = $('gl'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) { document.body.insertAdjacentHTML('beforeend', '<div id="oops">This wallpaper needs WebGL 2.</div>'); return; }

  // ------------------------------------------------------------------ settings
  const opt = { time: 0, scale: 1, fps: 0, bubbles: 1, creatures: true, card: true, parallax: true, halo: true, city: 1, waves: 1, bloom: .35, rays: .4, lines: 1, lineOp: 1 };
  if (Q.has('bloom')) opt.bloom = clamp(+Q.get('bloom') / 100, 0, 1); if (Q.has('rays')) opt.rays = clamp(+Q.get('rays') / 100, 0, 1);
  const TIMES = ['auto', 'day', 'dusk', 'night'];
  if (Q.has('tod')) opt.time = Math.max(0, TIMES.indexOf(Q.get('tod')));

  // ------------------------------------------------------------------ GL helpers
  const { HEAD, S } = window.AeroShaders, P = {};
  const shader = (type, src, name) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s)); return s; };
  for (const [n, [v, f]] of Object.entries(S)) {
    const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, HEAD + v, n + ' vertex')); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, HEAD + f, n + ' fragment')); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(n + ': ' + gl.getProgramInfoLog(p));
    const u = {}, c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < c; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); }
    P[n] = { p, u };
  }
  let cur; const use = n => { cur = P[n]; gl.useProgram(cur.p); const u = cur.u; gl.uniform1f(u.W, W); gl.uniform1f(u.T, T); gl.uniform4f(u.uMus, A.bass, A.mid, A.high, A.kick); gl.uniform4f(u.uTod, tod.day, tod.dusk, tod.night, A.energy); gl.uniform3fv(u.uGrade, tod.grade); gl.uniform2f(u.uSun, sun.x, sun.y); return u; };
  const f1 = (n, v) => gl.uniform1f(cur.u[n], v), f2 = (n, a, b) => gl.uniform2f(cur.u[n], a, b), f3 = (n, v) => gl.uniform3fv(cur.u[n], v), f4 = (n, a, b, c, d) => gl.uniform4f(cur.u[n], a, b, c, d);
  const tx = (n, t, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(cur.u[n], unit); };
  const emptyVao = gl.createVertexArray();
  const quad = (x, y, w, h) => { f4('uRect', x, y, w, h); gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const grid = (nx, ny) => { const v = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v.push(i / nx, j / ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); const ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); return { vb, ib, n: ix.length }; };
  const instanced = (g, vecs, max) => { // grid mesh + interleaved vec4 instance attributes
    const vao = gl.createVertexArray(), b = gl.createBuffer(), d = new Float32Array(max * vecs * 4); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < vecs; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, vecs * 16, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); gl.bindVertexArray(null);
    return { d, max, n: 0, push(...v) { if (this.n < max) this.d.set(v, this.n++ * vecs * 4); }, upload() { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, this.n * vecs * 4); }, draw() { if (this.n) { gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0, this.n); } } };
  };
  const tex = (o = {}) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); const w = o.wrap || gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.wrapT || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.near ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.near ? gl.NEAREST : o.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (o.lod) gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, o.lod); return t; };
  const fill = (t, img, mip) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (mip) gl.generateMipmap(gl.TEXTURE_2D); };
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image failed to load')); i.src = src; });

  // ------------------------------------------------------------------ view and render targets
  let W = 1920, T = 0, U = 1; const rt = {};
  const HDR = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8; // wide glows band in 8 bits
  const target = (w, h, f16) => { w = Math.max(1, w | 0); h = Math.max(1, h | 0); const t = tex(); gl.texStorage2D(gl.TEXTURE_2D, 1, f16 ? HDR : gl.RGBA8, w, h); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  function resize() {
    const d = window.devicePixelRatio || 1, w = Math.max(2, Math.round(innerWidth * d * opt.scale)), h = Math.max(2, Math.round(innerHeight * d * opt.scale));
    if (rt.a && cv.width === w && cv.height === h) return;
    cv.width = w; cv.height = h; W = 1080 * w / h; U = innerHeight / 1080;
    for (const r of Object.values(rt).flat()) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); }
    rt.a = target(w, h); rt.b = target(w, h); rt.g1 = target(w / 2, h / 2); rt.g2 = target(w / 2, h / 2); rt.r1 = target(w / 4, h / 4, 1); rt.r2 = target(w / 4, h / 4, 1); rt.m = [1, 2, 3, 4, 5, 6, 7].map(i => target(w / 2 ** i, h / 2 ** i, 1));
    layout();
  }
  const into = r => { gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null); gl.viewport(0, 0, r ? r.w : cv.width, r ? r.h : cv.height); };
  const snapshot = () => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.a.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.b.f); gl.blitFramebuffer(0, 0, rt.a.w, rt.a.h, 0, 0, rt.b.w, rt.b.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); into(rt.a); };
  const X = x => x * W / 1920; // design x (1920 wide) -> actual

  // ------------------------------------------------------------------ time of day
  const tod = { day: 1, dusk: 0, night: 0, grade: [1, 1, 1], top: [0, 0, 0], mid: [0, 0, 0], hor: [0, 0, 0] }, sun = { x: 560, y: 175 };
  const PAL = { day: [[.012, .30, .80], [.09, .62, .985], [.74, .955, 1]], dusk: [[.16, .20, .52], [.86, .47, .55], [1, .80, .52]], night: [[.008, .022, .085], [.022, .085, .235], [.085, .27, .47]] };
  function setTime(dt) {
    const m = TIMES[opt.time]; let d, k, n;
    if (m === 'auto') { const now = new Date(), h = now.getHours() + now.getMinutes() / 60; const up = smooth(6, 7.6, h) * (1 - smooth(16.6, 18, h)); n = 1 - smooth(5.2, 6.6, h) * (1 - smooth(18, 19.6, h)); d = up * (1 - n); k = Math.max(0, 1 - d - n); }
    else { d = +(m === 'day'); k = +(m === 'dusk'); n = +(m === 'night'); }
    const e = dt < 0 ? 1 : ease(1.1, dt); tod.day += (d - tod.day) * e; tod.dusk += (k - tod.dusk) * e; tod.night += (n - tod.night) * e;
    const s = tod.day + tod.dusk + tod.night; tod.day /= s; tod.dusk /= s; tod.night /= s;
    for (let i = 0; i < 3; i++) { tod.top[i] = PAL.day[0][i] * tod.day + PAL.dusk[0][i] * tod.dusk + PAL.night[0][i] * tod.night; tod.mid[i] = PAL.day[1][i] * tod.day + PAL.dusk[1][i] * tod.dusk + PAL.night[1][i] * tod.night; tod.hor[i] = PAL.day[2][i] * tod.day + PAL.dusk[2][i] * tod.dusk + PAL.night[2][i] * tod.night; }
    tod.grade = [tod.day + .96 * tod.dusk + .20 * tod.night, tod.day + .70 * tod.dusk + .33 * tod.night, tod.day + .66 * tod.dusk + .56 * tod.night];
    sun.x = X(585); sun.y = 172 + tod.dusk * 330;
  }

  // ------------------------------------------------------------------ the cast
  const R = AS.rect, [AW, AH] = AS.size, uvOf = (n, flip) => { const r = R[n]; return flip ? [(r[0] + r[2]) / AW, r[1] / AH, r[0] / AW, (r[1] + r[3]) / AH] : [r[0] / AW, r[1] / AH, (r[0] + r[2]) / AW, (r[1] + r[3]) / AH]; };
  // name, x, scale, band, layer (0 = far and hazy)
  const TOWERS = [['a', 418, 1.12, 2, 0], ['l', 486, 1.22, 5, 0], ['h1', 566, .98, 0, 1], ['b', 640, 1.16, 7, 0], ['c', 706, 1.02, 4, 0], ['h5', 786, .92, 1, 1], ['d', 878, .90, 3, 1], ['g', 948, 1.12, 11, 0], ['i', 1016, 1.12, 6, 1], ['e', 1124, 1.06, 8, 0], ['n', 1214, .96, 9, 1], ['f', 1300, 1.12, 13, 0], ['h3', 1378, .74, 10, 1], ['j', 1462, 1.08, 12, 1], ['m', 1546, 1.10, 14, 0], ['k', 1620, 1.18, 15, 0], ['h4', 1688, .70, 16, 0]]
    .map(([n, x, s, b, l], i) => ({ n: 't_' + n, x, s, b, l, y: .2, v: 0, seed: (i * .37) % 1 })).sort((a, b) => a.l - b.l);
  const CLOUDS = [['c_2', 250, 96, 1.10, 7, 0], ['c_1', 860, 236, 1.15, 10, 0], ['c_3', 1130, 118, 1.35, 8.5, 1], ['c_6', 1560, 250, 1.05, 6.5, 0], ['c_4', 60, 330, .95, 5, 1], ['c_8', 700, 392, .74, 5.5, 0], ['c_1', 1320, 410, .92, 6, 1], ['c_3', 360, 470, .82, 4.5, 0], ['c_2', 1800, 60, .9, 7.5, 1]].map(([n, x, y, s, v, f]) => ({ n, x, y, s, v, f }));
  const gulls = Array.from({ length: 5 }, (_, i) => ({ k: i % 2 ? 'gull2' : 'gull1', x: rand(-200, 1900), y: rand(120, 430), s: rand(.24, .5), v: rand(34, 62), dir: i % 2 ? 1 : -1, ph: rand(6), wait: 0, burst: 0 }));
  const balloons = [{ k: 'balloon1', x: 330, y: 330, s: .82, v: 3.2, ph: 0 }, { k: 'balloon2', x: 1010, y: 190, s: .72, v: 2.3, ph: 2 }];
  const flies = Array.from({ length: 4 }, (_, i) => ({ x: [420, 1000, 1480, 700][i], y: [700, 640, 560, 520][i], tx: 0, ty: 0, t: 0, ph: rand(6), s: [.19, .15, .21, .13][i], a: 0, vx: 0, vy: 0 }));
  const fish = [['goldfish', .52, 1], ['goldfish', .36, 1], ['clown', .56, -1], ['goldfish', .28, 1]].map(([k, s, face], i) => ({ k, s, face, x: rand(100, 1800), y: 950 + i * 22, v: rand(24, 46), dir: i % 2 ? 1 : -1, turn: i % 2 ? 1 : -1, ph: rand(6), dash: 0 }));
  const leaves = Array.from({ length: 13 }, () => ({ x: rand(0, 2100), y: rand(-200, 800), s: rand(.10, .26), a: rand(6), f: rand(6), va: rand(-1, 1), vf: rand(.8, 2.4), v: rand(16, 34) }));
  const twinkles = Array.from({ length: 74 }, () => ({ x: Math.random(), y: Math.pow(Math.random(), .8), s: rand(9, 30), p: rand(6), v: rand(.5, 1.7), hit: 0 }));
  const flowers = [['sunflower', 118, 768, .52, 118], ['sunflower', 236, 790, .38, 88], ['gerbera', 338, 800, .42, 62], ['gerbera', 1452, 792, .44, 70], ['sunflower', 1560, 776, .44, 104], ['gerbera', 1660, 800, .34, 54], ['sunflower', 1850, 782, .50, 112]].map(([k, x, y, s, h], i) => ({ k, x, y, s, h, a: 0, v: 0, ph: i * 1.7 }));
  const drops = [], bubbles = [], rings = [], plane = { x: -400, y: 120, next: rand(20, 50), on: false };
  const orb = { x: 1205, y: 790, r: 134, vy: 0, a: 0, va: 0, rot: 1.2 };
  const track = { has: 0, want: 0, tint: [.62, .93, 1], goal: [.62, .93, 1], aspect: 1 };
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -999, py: -999, over: false };

  // ------------------------------------------------------------------ water: swell + music + a small wave simulation
  const HN = 384, hf = new Float32Array(HN), hb = new Float32Array(HN), sim = new Float32Array(HN), vel = new Float32Array(HN), nv = new Float32Array(HN), htex = new Float32Array(HN * 4); let flow = 0;
  const bandAt = d => { const f = clamp(d, 0, 1) * 15.99, i = f | 0; return lerp(A.band[i], A.band[Math.min(16, i + 1)], smooth(0, 1, f - i)); };
  const push = (x, amount, width, jolt = 0) => { const c = x / W * HN; for (let i = Math.max(0, c - width * 3 | 0); i < Math.min(HN, c + width * 3); i++) { const g = amount * Math.exp(-(((i - c) / width) ** 2)); vel[i] += g; sim[i] += g * jolt; } }; // jolt: move the surface right now, not just its speed
  const heightAt = x => { const u = clamp(x / W, 0, 1) * (HN - 1), i = Math.min(HN - 2, u | 0); return lerp(hf[i], hf[i + 1], u - i); };
  function water(dt) {
    const steps = 6, h = Math.min(dt, .033) / steps, dx = W / HN, c2 = (430 / dx) ** 2;
    for (let s = 0; s < steps; s++) { for (let i = 0; i < HN; i++) { const l = sim[i ? i - 1 : 0], r = sim[i < HN - 1 ? i + 1 : i]; const lap = l + r - 2 * sim[i]; nv[i] = vel[i] + (lap * c2 - sim[i] * 5) * h + (vel[i ? i - 1 : 0] + vel[i < HN - 1 ? i + 1 : i] - 2 * vel[i]) * Math.min(.24, 26 * h); } vel.set(nv); const damp = Math.exp(-1.55 * h); for (let i = 0; i < HN; i++) { vel[i] *= damp; sim[i] = clamp(sim[i] + vel[i] * h, -80, 80); } }
    const ox = orb.x, far = Math.max(ox, W - ox);
    for (let i = 0; i < HN; i++) {
      const x = i / (HN - 1) * W, d = Math.sqrt((x - ox) ** 2 + 4900) - 70, e = bandAt(Math.pow(d / far, .85)), amp = e * (.35 + .65 * smooth(0, 260, d)) * opt.waves;
      const wave = Math.sin(d * .0185 - T * 4.6) * 25 * amp + Math.sin(d * .041 - T * 7.4 + 1) * 10 * amp + Math.sin(x * .0125 + T * 2.1) * 9 * amp;
      hf[i] = 848 + Math.sin(x * .0031 + T * .52) * 11 + Math.sin(x * .0069 - T * .74) * 6 - sim[i] - wave - e * 7 * opt.waves;
      hb[i] = 814 + Math.sin(x * .0036 + T * .41 + 1.3) * 7 + Math.sin(x * .0098 - T * .9) * 3.4 - sim[clamp(i + 9, 0, HN - 1)] * .55 - wave * .28;
      htex[i * 4] = hf[i]; htex[i * 4 + 1] = hb[i]; htex[i * 4 + 2] = e;
    }
    flow -= dt * (.0105 + A.energy * .030);
  }
  const splash = (x, n, power) => { for (let i = 0; i < n && drops.length < 170; i++) { const a = rand(-1, 1); drops.push({ x: x + a * orb.r * rand(.55, 1), y: heightAt(clamp(x + a * 90, 0, W)) - 4, vx: a * rand(60, 250) * power, vy: -rand(170, 520) * power, r: rand(2, 8.5) * (.7 + power * .4), l: 1 }); } };
  const blow = (x, y, r, fishy) => { if (bubbles.length < 44) bubbles.push({ x, y, r, seed: Math.random(), w: rand(6), t: 0, vx: rand(-9, 9), rise: rand(.8, 1.25), life: rand(9, 24), pop: 0, wob: 0, fish: fishy }); };
  const pop = b => { b.pop = 1; rings.push({ x: b.x, y: b.y, r: b.r, t: 0 }); for (let i = 0; i < 9; i++) if (drops.length < 170) { const a = rand(Math.PI * 2); drops.push({ x: b.x + Math.cos(a) * b.r * .8, y: b.y + Math.sin(a) * b.r * .8, vx: Math.cos(a) * rand(40, 150), vy: Math.sin(a) * rand(40, 150) - 40, r: rand(1.4, 3.8), l: 1 }); } };

  A.onKick = k => {
    push(orb.x, -430 * k * opt.waves, 12, .03); push(orb.x - 190, 270 * k * opt.waves, 10, .03); push(orb.x + 190, 270 * k * opt.waves, 10, .03); orb.vy += 60 * k; orb.va += rand(-.5, .5) * k;
    splash(orb.x, Math.round(4 + k * 9), .55 + k * .5); const x = rand(W); push(x, 240 * k * opt.waves, 6); splash(x, Math.round(1 + k * 3), .5);
    if (Math.random() < .8 * opt.bubbles) blow(rand(W), 1000, rand(16, 46)); for (const f of fish) if (Math.random() < .35) f.dash = 1; for (const g of gulls) if (Math.random() < .3) g.burst = 1;
  };
  A.onHat = h => { for (let i = 0; i < 5; i++) twinkles[Math.random() * twinkles.length | 0].hit = rand(.6, 1.1); if (Math.random() < .28 * opt.bubbles) blow(rand(W), 1010, rand(7, 18)); };

  // ------------------------------------------------------------------ grass
  let blades, stems, spr, bub, tree, HT; const GRASS = 2700;
  function layout() {
    blades.n = 0; const rows = []; for (let i = 0; i < GRASS; i++) { const z = Math.pow(Math.random(), .8); rows.push([rand(-70, W + 70), 764 + z * 90, lerp(12, 34, z) * rand(.7, 1.3), rand(-.45, .45), lerp(2.4, 5.4, z), Math.random(), rand(6.3), 0]); }
    rows.sort((a, b) => a[1] - b[1]); for (const r of rows) blades.push(...r); blades.upload();
    orb.x = X(1205);
  }

  // ------------------------------------------------------------------ simulation step
  function step(dt) {
    setTime(dt); const px = opt.parallax ? 1 : 0; mouse.sx += (mouse.x * px - mouse.sx) * ease(2.5, dt); mouse.sy += (mouse.y * px - mouse.sy) * ease(2.5, dt);
    for (const t of TOWERS) { const goal = clamp(.05 + A.band[t.b] * .98 * opt.city, 0, 1.08); const up = goal > t.y, n = Math.ceil(dt / .007), h = dt / n; for (let i = 0; i < n; i++) { t.v += ((goal - t.y) * (up ? 1500 : 170) - t.v * (up ? 62 : 21)) * h; t.y += t.v * h; } } // punch up, settle softly
    water(dt);
    // the orb floats: buoyancy, plus a tilt that follows the slope of the wave
    const wl = (heightAt(orb.x - 70) + heightAt(orb.x + 70) + heightAt(orb.x)) / 3 - orb.r * .50, slope = (heightAt(orb.x + 90) - heightAt(orb.x - 90)) / 180;
    orb.vy += ((wl - orb.y) * 34 - orb.vy * 5.2) * dt; orb.y += orb.vy * dt; orb.va += ((slope * .8 + Math.sin(T * .6) * .03 - orb.a) * 22 - orb.va * 4) * dt; orb.a += orb.va * dt; orb.rot += dt * (.10 + A.energy * .35);
    track.has += (track.want - track.has) * ease(2.6, dt); for (let i = 0; i < 3; i++) track.tint[i] += (track.goal[i] - track.tint[i]) * ease(1.6, dt);
    for (const c of CLOUDS) { c.x += c.v * (1 + A.energy * 1.6) * dt; if (c.x - R[c.n][2] * c.s > 2050) c.x = -R[c.n][2] * c.s - rand(20, 160); }
    for (const g of gulls) {
      if (g.wait > 0) { g.wait -= dt; continue; }
      g.burst *= Math.exp(-dt * .8); g.ph += dt * (2.1 + g.burst * 7 + A.energy * 2.4); g.x += g.dir * g.v * (1 + g.burst * .5) * dt; g.y += Math.sin(T * .35 + g.s * 20) * 7 * dt - g.burst * 7 * dt;
      if (g.x < -260 || g.x > 2180) { g.wait = rand(1, 14); g.x = g.dir > 0 ? -240 : 2160; g.y = rand(110, 440); g.s = rand(.22, .52); g.v = rand(32, 64); }
    }
    for (const b of balloons) { b.x += b.v * dt; if (b.x > 2050) b.x = -120; }
    if (plane.on) { plane.x += 82 * dt; if (plane.x > 2500) { plane.on = false; plane.next = rand(50, 130); } } else if ((plane.next -= dt) < 0) { plane.on = true; plane.x = -220; plane.y = rand(60, 170); }
    for (const f of flies) {
      if ((f.t -= dt) < 0) { f.t = rand(1.4, 4); const fl = flowers[Math.random() * flowers.length | 0]; if (Math.random() < .45) { f.tx = fl.x + rand(-30, 30); f.ty = fl.y - fl.h - rand(20, 60); } else { f.tx = rand(120, 1800); f.ty = rand(470, 740); } }
      f.vx += ((f.tx - f.x) * .6 - f.vx * 1.1 + Math.sin(T * 3.1 + f.ph) * 60) * dt; f.vy += ((f.ty - f.y) * .7 - f.vy * 1.2 + Math.cos(T * 4.3 + f.ph * 2) * 90) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += (clamp(f.vx * .006, -.7, .7) - f.a) * ease(3, dt); f.ph += dt * (11 + A.energy * 11);
    }
    for (const f of fish) { f.dash *= Math.exp(-dt * 1.7); f.ph += dt * (4.5 + f.dash * 14 + A.energy * 3); f.turn += (f.dir - f.turn) * ease(3.2, dt); f.x += f.turn * f.v * (1 + f.dash * 4) * dt; if (f.x < 60) f.dir = 1; if (f.x > 1860) f.dir = -1; if (Math.random() < dt * .035) f.dir *= -1; }
    for (const l of leaves) { l.a += l.va * dt * (1 + A.energy); l.f += l.vf * dt; l.y += l.v * (1 + .4 * Math.sin(l.f)) * dt; l.x -= (12 + 16 * Math.sin(T * .5 + l.f * .6) + A.energy * 26) * dt; if (l.y > 860 || l.x < -60) { l.x = rand(900, 2100); l.y = rand(-160, 200); l.s = rand(.10, .26); } }
    for (const t of twinkles) { t.p += dt * t.v; t.hit *= Math.exp(-dt * 4.5); }
    for (const f of flowers) { const g = Math.sin(T * 1.2 + f.ph) * .10 + Math.sin(T * Math.PI * 1.1 + f.ph) * A.bass * .20; f.v += ((g - f.a) * 60 - f.v * 6) * dt + A.kick * Math.sin(f.ph * 9) * dt * 5; f.a += f.v * dt; }
    for (let i = drops.length; i--;) { const d = drops[i]; d.vy += 980 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.vy > 0 && d.x > 0 && d.x < W && d.y > heightAt(d.x)) { push(d.x, d.r * 7, 1.6); drops.splice(i, 1); } else if (d.y > 1100 || d.x < -20 || d.x > W + 20) drops.splice(i, 1); }
    if (Math.random() < dt * (.55 + A.energy * 3.2) * opt.bubbles) blow(rand(W), 1015, Math.random() < .16 ? rand(48, 78) : rand(9, 38));
    for (let i = bubbles.length; i--;) {
      const b = bubbles[i]; b.t += dt; if (b.pop) { bubbles.splice(i, 1); continue; }
      const sub = b.x > 0 && b.x < W && b.y > heightAt(b.x), sp = (sub ? 88 : 30 + 900 / (b.r + 18)) * b.rise * (1 + A.energy * .55); b.y -= sp * dt; b.x += (b.vx + Math.sin(T * .9 + b.w) * 13 - A.energy * 10) * dt; b.wob += (A.kick * .07 - b.wob) * ease(8, dt);
      if (mouse.over) { const dx = b.x - mouse.px, dy = b.y - mouse.py, m = Math.hypot(dx, dy); if (m < b.r + 46) { b.x += dx / m * 80 * dt; b.y += dy / m * 50 * dt; b.wob = .09; } }
      if (b.t > b.life || b.y < -b.r - 10) b.y < -b.r ? bubbles.splice(i, 1) : pop(b);
    }
    for (let i = rings.length; i--;) if ((rings[i].t += dt * 3.2) > 1) rings.splice(i, 1);
  }

  // ------------------------------------------------------------------ drawing
  const blend = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  const NOUV = [0, 0, 0, 0], WHITE = [1, 1, 1, 1], ZERO = [0, 0, 0, 0];
  const sprite = (n, x, y, w, h, rot = 0, kind = 0, pu = .5, pv = .5, tint = WHITE, e = ZERO, flip = false) => spr.push(x, y, w, h, ...(n ? uvOf(n, flip) : NOUV), rot, kind, pu, pv, ...tint, ...e);
  const flush = () => { if (!spr.n) return; use('sprite'); tx('uTex', TX.atlas, 0); spr.upload(); spr.draw(); spr.n = 0; };
  const TX = {};

  function draw() {
    const mx = mouse.sx, my = mouse.sy, G = tod.grade; into(rt.a); gl.disable(gl.BLEND);
    use('sky'); f3('uTop', tod.top); f3('uMid', tod.mid); f3('uHor', tod.hor); quad(0, 0, W, 1080); blend();

    // sky layer
    if (tod.night > .01) sprite('moon', sun.x - mx * 3, sun.y - my * 2, 168 + A.bass * 5, 168 + A.bass * 5, -.2, 3, .5, .5, [1.02, 1.05, 1.12, tod.night]);
    const ct = [lerp(1, .26, tod.night) - tod.dusk * .02, lerp(1, .37, tod.night) - tod.dusk * .24, lerp(1, .62, tod.night) - tod.dusk * .22];
    if (plane.on) { sprite(null, X(plane.x) - 300, plane.y + 34, 560, 9, -.045, 11, .5, .5, [1, 1, 1, .5 * (1 - tod.night * .7)]); }
    for (const c of CLOUDS) { const r = R[c.n], w = r[2] * c.s, h = r[3] * c.s, lo = smooth(150, 480, c.y); sprite(c.n, X(c.x) - mx * (4 + c.s * 5), c.y - my * 3 - A.bass * 2, w, h, 0, 3, .5, .5, [ct[0], ct[1], ct[2], lerp(.97, .80, lo) * lerp(1, .62, tod.night)], ZERO, !!c.f); }
    { const g = tod.day + tod.dusk; if (g > .02) sprite(null, sun.x, sun.y, 250 + A.bass * 80, 250 + A.bass * 80, 0, 7, .5, .5, [1, lerp(.98, .74, tod.dusk), lerp(.90, .42, tod.dusk), g * .7]); }
    if (plane.on) sprite('plane', X(plane.x), plane.y, 116, 47, .02);
    for (const b of balloons) { const r = R[b.k]; sprite(b.k, X(b.x) - mx * 9, b.y - my * 5 + Math.sin(T * .5 + b.ph) * 9 - A.mid * 7, r[2] * b.s, r[3] * b.s, Math.sin(T * .43 + b.ph) * .05, 0, .5, .5, [1.05, 1.05, 1.05, 1]); if (tod.night > .3) sprite(null, X(b.x) - mx * 9, b.y + r[3] * b.s * .18, 90, 90, 0, 7, .5, .5, [1, .6, .2, tod.night * (.18 + A.mid * .5)]); }
    flush();
    const eq = opt.lineOp * [0, smooth(.55, .95, tod.night), smooth(.55, .95, tod.night + tod.dusk), 1][opt.lines]; if (eq > 0) { use('lines'); gl.uniform1fv(cur.u.uL, A.line); f1('uOn', eq * (.42 + .58 * A.playing) * lerp(1, .62, smooth(.4, 1, opt.bloom))); f3('uTint', track.tint); quad(0, 190 - my * 4, W, 490); }
    use('globe'); tx('uEarth', TX.earth, 1); const gr = 218 * (1 + A.bass * .022 + A.kick * .012), gx = X(228) - mx * 7, gy = 652 - my * 4; f3('uC', [gx, gy, gr]); f1('uRot', T * .055 + orb.rot * .35); quad(gx - gr * 1.6, gy - gr * 1.6, gr * 3.2, gr * 3.2);

    // skyline: each tower rises out of the trees with its own slice of the sound
    let haze = false;
    for (const t of TOWERS) {
      if (t.l && !haze) { haze = true; sprite(null, W / 2, 590, W, 260, 0, 13, .5, .5, [...tod.hor, .42 - tod.night * .1]); }
      const r = R[t.n], w = r[2] * t.s * 1.09, h = r[3] * t.s * 1.13, vis = lerp(t.l ? .50 : .56, 1, t.y), x = X(t.x) - mx * (t.l ? 11 : 8), top = 700 - h * vis - my * 4, d = t.l ? 1 : .94, lift = t.n === 't_n' ? 1.34 : 1.04;
      sprite(t.n, x, top, w, h, 0, 6, .5, 0, [d * lift, d * lift, d * lift * 1.01, 1], [clamp(t.y, 0, 1) * vis + (1 - vis), t.seed, 0, 0]);
    }
    sprite(null, W / 2, 640, W, 170, 0, 13, .5, .5, [...tod.hor, .26 - tod.night * .08]); flush();

    use('strip'); tx('uTex', TX.treeline, 0); f4('uMap', 1 / (2045 * .92), .02 + mx * .006, 1, 0); f4('uLook', .55, 0, .1, 0); quad(0, 580 - my * 5, W, 128);
    // creatures of the air, then the tree in front of them
    if (opt.creatures) for (const g of gulls) if (g.wait <= 0) { const r = R[g.k], one = g.k === 'gull1', flap = (Math.sin(g.ph) * (.42 + g.burst * .5) - .10); sprite(g.k, X(g.x) - mx * 14, g.y - my * 8, r[2] * g.s, r[3] * g.s, Math.sin(T * .4 + g.ph * .1) * .05, 1, .5, .5, [1.12, 1.12, 1.12, 1], one ? [.86, -.51, flap, .60] : [.62, -.80, flap, .60], one ? g.dir > 0 : g.dir < 0); }
    flush();
    use('tree'); tx('uTex', TX.tree, 0); f4('uRect', W - 978 - mx * 13, -34 - my * 7, 1090, 740); f1('uSway', Math.sin(T * 1.7) * A.bass * .75 + A.kick * .5); tree.draw();
    use('strip'); tx('uTex', TX.hill, 0); f4('uMap', 1 / (958 * 1.22), -.18 + mx * .012, 1, 0); f4('uLook', .12, 0, 0, 0); quad(0, 648 - my * 6, W, 330);
    use('strip'); tx('uTex', TX.bank, 0); f4('uMap', 1 / 1130, .06 + mx * .016, .56, .10); f4('uLook', .92, 20, .30, 0); quad(0, 752 - my * 7, W, 168);

    const sh = -mx * 18; use('blade'); f3('uOrb', [orb.x, orb.y, orb.r]); f1('uShift', sh); blades.draw();
    stems.n = 0; for (const f of flowers) stems.push(X(f.x), f.y + 34, f.h + 36, f.a * 1.25, 9 * f.s * 2, .18, 0, 1); stems.upload(); f1('uShift', sh); stems.draw();
    for (const f of flowers) { const H = f.h + 36, l = f.a * 1.25, r = R[f.k], s = f.s * (1 + A.kick * .07 + A.bass * .04); sprite(f.k, X(f.x) + sh + l * H, f.y + 34 - H * (1 - .18 * l * l), r[2] * s, r[3] * s * .96, f.a * 1.1 + Math.sin(T * .7 + f.ph) * .05, 0, .5, .5, [1.05 + tod.night * 1.1, 1.03 + tod.night * .75, 1 + tod.night * .5, 1]); }
    flush();

    // water
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, HT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HN, 1, gl.RGBA, gl.FLOAT, htex);
    snapshot(); use('water'); tx('uScene', rt.b.t, 0); tx('uBody', TX.body, 1); tx('uH', HT, 3); f3('uTop', tod.top); f3('uMid', tod.mid); f3('uHor', tod.hor); quad(0, 660, W, 420);
    if (opt.creatures) for (const f of fish) { const r = R[f.k], face = f.turn * f.face, w = r[2] * f.s * (Math.abs(face) * .85 + .15), top = heightAt(clamp(X(f.x), 0, W)), y = Math.max(f.y + Math.sin(T * .7 + f.ph * .05) * 14, top + 58); sprite(f.k, X(f.x), y, w, r[3] * f.s, Math.sin(T * .7 + f.ph * .05) * .07, 2, .5, .5, [1.10, 1.02, .97, 1], [f.ph * f.face, .10 + f.dash * .12, 1, 0], face < 0); }
    flush(); snapshot();
    use('orb'); tx('uScene', rt.b.t, 0); tx('uArt', TX.art, 1); tx('uEarth', TX.earth, 2); f4('uC', orb.x, orb.y, orb.r * (1 + A.bass * .03 + A.kick * .035), orb.a); f1('uHas', track.has); f1('uRot', orb.rot); f1('uAspect', track.aspect); const hb_ = opt.halo ? A.band : NOBANDS; gl.uniform1fv(cur.u.uBand, hb_); f3('uTint', opt.halo ? track.tint : [0, 0, 0]); quad(orb.x - orb.r * 1.75, orb.y - orb.r * 1.75, orb.r * 3.5, orb.r * 3.5);
    use('lip'); tx('uTex', TX.lip, 0); tx('uH', HT, 3); f1('uFlow', flow); quad(0, 690, W, 390);

    // in front of everything
    for (const d of drops) { const s = Math.hypot(d.vx, d.vy), k = clamp(s / 900, 0, .7); sprite(null, d.x, d.y, d.r * 2 * (1 + k), d.r * 2 * (1 - k * .4), Math.atan2(d.vy, d.vx), 9, .5, .5, [1, 1, 1, 1]); }
    for (const l of leaves) { const r = R.leaf, c = Math.cos(l.f * 1.6); sprite('leaf', X(l.x) - mx * 22, l.y, r[2] * l.s * c, r[3] * l.s, l.a, 0, .5, .5, [1.25, 1.75, .85, 1]); }
    if (opt.creatures) for (const f of flies) {
      const r = R.wing, w = r[2] * f.s, h = r[3] * f.s, o = .22 + .78 * Math.abs(Math.cos(f.ph)), x = X(f.x) - mx * 18, y = f.y; const n = tod.night, k = n > .5 ? 3 : 0, c = n > .5 ? [.78, .74, .95, 1] : WHITE; if (n > .05) sprite(null, x, y, 190 * f.s * 5, 190 * f.s * 5, 0, 7, .5, .5, [1, .55, .18, n * (.16 + A.mid * .45)]); sprite('wing', x, y, w * o, h, f.a - .12, k, .97, .76, c); sprite('wing', x, y, -w * o, h, f.a + .12, k, .97, .76, c); sprite(null, x, y - h * .02, 5 * f.s * 5, h * .42, f.a, 10, .5, .5, [.10, .08, .07, 1]);
    }
    for (const b of bubbles) if (b.fish) { const r = R.goldfish, k = b.r * 1.15 / r[2]; sprite('goldfish', b.x, b.y + 2, r[2] * k, r[3] * k, Math.sin(T * 1.3) * .12, 2, .5, .5, WHITE, [T * 6, .12, 1, 0]); }
    flush(); snapshot();
    bub.n = 0; for (const b of bubbles) { const inA = smooth(0, .5, b.t); bub.push(b.x, b.y, b.r * (.6 + .4 * inA), b.seed, Math.sin(T * 5.5 + b.w * 3) * (.018 + b.wob), b.w, inA, 0); }
    if (bub.n) { use('bubble'); tx('uScene', rt.b.t, 0); bub.upload(); bub.draw(); }

    // light: sparkles, pop rings, lens flare
    for (const r of rings) sprite(null, r.x, r.y, r.r * (2.1 + r.t * 1.5), r.r * (2.1 + r.t * 1.5), 0, 14, .5, .5, [.85, .97, 1, (1 - r.t) * .7]);
    const nt = tod.night; for (const t of twinkles) { const base = Math.pow(Math.max(0, Math.sin(t.p)), 6) * (.30 + A.high * .5) + t.hit * (.5 + A.high * .6), y = 90 + t.y * 800, s = t.s * (1 + t.hit * .9) * 2.3; if (base > .02) sprite(null, t.x * W - mx * 16, y - (t.p * 7) % 40, s, s, 0, 8, .5, .5, nt > .5 && y > 640 ? [.75, 1, .35, base * .8] : [.95, .99, 1, base]); }
    const fl = (tod.day + tod.dusk * .8) * (.5 + A.bass * .6 + A.kick * .4), cx = W * .56, cy = 560;
    if (fl > .02) for (const [k, s, c, a] of [[.42, 54, [.6, .95, 1], .10], [.66, 26, [.8, 1, .7], .13], [.95, 120, [.55, .85, 1], .05], [1.25, 40, [1, .8, .9], .10], [1.52, 78, [.6, 1, .9], .06]]) sprite(null, lerp(sun.x, cx, k), lerp(sun.y, cy, k), s * 2, s * 2, .3, 12, .5, .5, [...c, a * fl]);
    flush();

    light();
  }

  // ------------------------------------------------------------------ bloom, light shafts and the final grade
  function light() {
    const n = tod.night, b = opt.bloom, pulse = .92 + A.kick * .24 + A.bass * .12, full = (r, name) => { into(r); use(name); }; gl.disable(gl.BLEND); const M = rt.m;
    if (b > 0 || opt.rays > 0) {
      full(M[0], 'bright'); tx('uTex', rt.a.t, 0); f3('uKnee', [lerp(lerp(.90, .62, n), lerp(.66, .42, n), smooth(.25, 1, b)), lerp(.22, .40, b), 1.5 * b * b]); quad(0, 0, W, 1080);
      for (let i = 1; i < M.length; i++) { full(M[i], 'down'); tx('uTex', M[i - 1].t, 0); f2('uPx', 1 / M[i - 1].w, 1 / M[i - 1].h); quad(0, 0, W, 1080); }
    }
    if (opt.rays > 0) {
      full(rt.r1, 'rays'); tx('uTex', M[1].t, 0); f3('uRay', [.86, 1, lerp(420, 200, n)]); quad(0, 0, W, 1080);
      full(rt.r2, 'rays'); tx('uTex', rt.r1.t, 0); f3('uRay', [.075, 0, 0]); quad(0, 0, W, 1080);
    }
    let sum = 1; const spread = lerp(.62, 1.02, b);
    if (b > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = M.length - 1, k = 1; i > 0; i--) { full(M[i - 1], 'up'); tx('uTex', M[i].t, 0); f2('uPx', 1 / M[i].w, 1 / M[i].h); f1('uMul', spread); quad(0, 0, W, 1080); k *= spread; sum += k; } gl.disable(gl.BLEND); }
    const focus = smooth(.18, 1, b);
    if (focus > 0) { full(rt.g1, 'copy'); tx('uTex', rt.a.t, 0); quad(0, 0, W, 1080); for (let i = 0; i < 2; i++) { full(rt.g2, 'blur'); tx('uTex', rt.g1.t, 0); f2('uDir', (.7 + i) / rt.g1.w, 0); quad(0, 0, W, 1080); full(rt.g1, 'blur'); tx('uTex', rt.g2.t, 0); f2('uDir', 0, (.7 + i) / rt.g1.h); quad(0, 0, W, 1080); } }
    into(null); use('final'); tx('uTex', rt.a.t, 0); tx('uBloom', M[0].t, 1); tx('uSoft', rt.g1.t, 2); tx('uShaft', rt.r2.t, 3);
    f4('uFx', b > 0 ? (.10 + 1.15 * Math.pow(b, 1.1) + 1.15 * smooth(.5, 1, b)) * lerp(1, 1.1, n) * lerp(1, lerp(lerp(.46, .98, tod.dusk), .88, n), smooth(.3, 1, b)) * pulse * 1.15 / sum * lerp(1.9, 1, b) : 0, focus, smooth(.25, 1, b) * (1 - n * .88 - tod.dusk * .38), (.04 + .40 * b) * (1 - n * .65));
    const s = opt.rays * lerp(1.0, .9, n) * (.72 + A.bass * .5 + A.kick * .4); const gold = smooth(.25, 1, b); f3('uShaftTint', [s * lerp(1 + gold * .15, .55, n), s * lerp(lerp(.97 - gold * .09, .74, tod.dusk), .80, n), s * lerp(lerp(.86 - gold * .48, .44 - gold * .16, tod.dusk), 1.15, n)]); quad(0, 0, W, 1080);
  }
  const NOBANDS = new Float32Array(17);

  // ------------------------------------------------------------------ song panel
  const card = $('card'); let cardKey = '', cardW = 0;
  function placeCard() {
    const x = Math.min((orb.x + orb.r + 58) * U, innerWidth - cardW - 24 * U), y = (936 + (orb.y - 780) * .12) * U; card.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const g = A.kick.toFixed(2), k = g + (tod.night > .5);
    if (k !== cardKey) { cardKey = k; card.style.setProperty('--glow', g); card.classList.toggle('night', tod.night > .5); }
  }
  let artJob = 0, song = false;
  async function setTrack(t) {
    const job = ++artJob, title = t && (t.Title || ''), show = !!title;
    if (show) { $('title').textContent = title; $('artist').textContent = [t.Artist || t.AlbumArtist, t.AlbumTitle].filter(Boolean).join(' \u2022 '); }
    song = show; cardW = card.offsetWidth; card.classList.toggle('on', show && opt.card);
    if (!show || !t.Thumbnail) { track.want = 0; track.goal = [.62, .93, 1]; return; }
    try {
      const img = await loadImg(t.Thumbnail.startsWith('data:') ? t.Thumbnail : 'data:image/png;base64,' + t.Thumbnail.trim()); if (job !== artJob) return;
      const s = 512, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d', { willReadFrequently: true }), k = Math.max(s / img.width, s / img.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, (s - img.width * k) / 2, (s - img.height * k) / 2, img.width * k, img.height * k);
      fill(TX.art, c, true); track.want = 1; track.goal = vivid(g, s); A.onKick(1); if (opt.bubbles) { for (let i = 0; i < 9; i++) blow(orb.x + rand(-170, 170), rand(880, 1010), rand(10, 40)); blow(X(rand(500, 900)), 1040, 62, true); }
    } catch { if (job === artJob) track.want = 0; }
  }
  function vivid(g, s) { // liveliest colour on the cover, lifted so it still reads as light
    const d = g.getImageData(0, 0, s, s).data, bins = {}; for (let i = 0; i < d.length; i += 4 * 97) { const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), sat = mx - Math.min(r, gg, b); if (sat < 40) continue; const k = (r >> 5) + ',' + (gg >> 5) + ',' + (b >> 5), o = bins[k] || (bins[k] = [0, 0, 0, 0]); o[0] += r; o[1] += gg; o[2] += b; o[3] += 1; }
    let best, sc = 0; for (const o of Object.values(bins)) { const r = o[0] / o[3], gg = o[1] / o[3], b = o[2] / o[3], v = Math.pow(o[3], .55) * (Math.max(r, gg, b) - Math.min(r, gg, b)); if (v > sc) { sc = v; best = [r, gg, b]; } }
    if (!best) return [.75, .95, 1]; const m = Math.max(...best); return best.map(v => lerp(v / m, 1, .22));
  }

  // ------------------------------------------------------------------ Lively hooks
  window.livelyAudioListener = a => { if (!Q.has('demo')) A.feed(a); };
  window.livelyCurrentTrack = d => { let t = null; try { t = JSON.parse(d); } catch { } setTrack(t); };
  let paused = false; window.livelyWallpaperPlaybackChanged = d => { try { paused = !!JSON.parse(d).IsPaused; } catch { } };
  window.livelyPropertyListener = (n, v) => {
    if (typeof v !== 'boolean' && !Number.isFinite(+v)) return; // never let a broken value into the shaders
    if (n === 'timeOfDay') opt.time = clamp(+v | 0, 0, 3); else if (n === 'sensitivity') A.sensitivity = +v / 100; else if (n === 'city') opt.city = +v / 100; else if (n === 'waves') opt.waves = +v / 100; else if (n === 'bubbles') opt.bubbles = +v / 100;
    else if (n === 'creatures') opt.creatures = !!v; else if (n === 'songCard') { opt.card = !!v; card.classList.toggle('on', opt.card && song); } else if (n === 'halo') opt.halo = !!v; else if (n === 'bloom') opt.bloom = clamp(+v / 100, 0, 1); else if (n === 'rays') opt.rays = clamp(+v / 100, 0, 1); else if (n === 'linesWhen') opt.lines = clamp(+v | 0, 0, 3); else if (n === 'linesOpacity') opt.lineOp = clamp(+v / 100, 0, 1); else if (n === 'predict') A.predict = !!v; else if (n === 'parallax') opt.parallax = !!v;
    else if (n === 'quality') { opt.scale = [.5, .75, 1][clamp(+v | 0, 0, 2)]; if (ready) resize(); } else if (n === 'fps') opt.fps = [30, 60, 0][clamp(+v | 0, 0, 2)];
  };
  addEventListener('mousemove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; const nx = e.clientX / U, ny = e.clientY / U; if (mouse.over && ny > hf[HN / 2 | 0] - 70 && ny < 1000) push(clamp(nx, 0, W), clamp((nx - mouse.px) * 1.6, -70, 70), 5); mouse.px = nx; mouse.py = ny; mouse.over = true; });
  document.addEventListener('mouseleave', () => { mouse.over = false; mouse.x = mouse.y = 0; });
  addEventListener('mousedown', e => { const x = e.clientX / U, y = e.clientY / U; for (let i = bubbles.length; i--;) if (Math.hypot(bubbles[i].x - x, bubbles[i].y - y) < bubbles[i].r) { pop(bubbles[i]); return; } if (y > heightAt(clamp(x, 0, W)) - 40) { push(x, 420, 8); splash(x, 9, .8); } });
  addEventListener('resize', () => { if (ready) resize(); cardW = card.offsetWidth; });

  // ------------------------------------------------------------------ go
  let ready = false, last = 0, due = 0; const stats = window.AeroStats = { frames: 0, cpu: 0, orb, tod, opt, bubbles, drops, TOWERS };
  // test helpers (never used by Lively): fast-forward the scene, and time real GPU work
  stats.run = (sec, feed) => { for (let i = 0; i < sec * 60; i++) { T += 1 / 60; if (feed) feed(T); else A.demo(T); A.update(1 / 60); step(1 / 60); } placeCard(); };
  stats.bench = (n = 60) => { const px = new Uint8Array(4), sync = () => { into(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; stats.run(.1); draw(); sync(); const a = performance.now(); for (let i = 0; i < n; i++) { stats.run(1 / 60); draw(); } sync(); return (performance.now() - a) / n; };
  stats.grab = (name, port = 8799) => { draw(); return new Promise(ok => cv.toBlob(b => fetch(`http://127.0.0.1:${port}/${name}`, { method: 'POST', mode: 'no-cors', body: b }).then(() => ok(b.size)), 'image/jpeg', .93)); };
  function frame(now) {
    requestAnimationFrame(frame); if (paused || gl.isContextLost()) { last = now; return; }
    if (opt.fps) { if (now < due - 1) return; due = Math.max(due + 1000 / opt.fps, now); } const el = now - last; last = now; const dt = clamp(el / 1000, .001, .05); T += dt;
    const t0 = performance.now(); if (Q.has('demo')) A.demo(T); A.update(dt); step(dt); draw(); placeCard(); stats.frames++; stats.cpu += (performance.now() - t0 - stats.cpu) * .05;
  }
  cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => location.reload());
  (async () => {
    const im = Object.fromEntries(await Promise.all(Object.entries(AS.img).map(async ([k, v]) => [k, await loadImg(v)]))), M = gl.MIRRORED_REPEAT, C = gl.CLAMP_TO_EDGE;
    for (const [k, o] of Object.entries({ atlas: { mip: 1, lod: 2 }, earth: { wrap: gl.REPEAT }, tree: { mip: 1 }, treeline: { mip: 1, wrap: M }, hill: { wrap: M }, bank: { mip: 1, wrap: M, wrapT: M }, lip: { wrap: gl.REPEAT, wrapT: C }, body: { wrap: M, wrapT: M } })) { TX[k] = tex(o); fill(TX[k], im[k], o.mip); }
    TX.art = tex({ mip: 1 }); const blank = document.createElement('canvas'); blank.width = blank.height = 4; fill(TX.art, blank, true);
    HT = tex({ near: 1 }); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, HN, 1);
    spr = instanced(grid(12, 6), 5, 700); bub = instanced(grid(1, 1), 2, 60); blades = instanced(grid(1, 6), 2, GRASS); stems = instanced(grid(1, 10), 2, 12);
    const tg = grid(44, 30); tree = { vao: gl.createVertexArray(), draw() { gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, tg.n, gl.UNSIGNED_SHORT, 0); } }; gl.bindVertexArray(tree.vao); gl.bindBuffer(gl.ARRAY_BUFFER, tg.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tg.ib); gl.bindVertexArray(null);
    setTime(-1); resize(); for (let i = 0; i < 9; i++) { blow(rand(W), rand(120, 780), rand(14, 62)); bubbles[i].t = 1; } ready = true; stats.ready = true;
    if (Q.has('track')) { const c = document.createElement('canvas'); c.width = c.height = 300; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 300, 300); l.addColorStop(0, '#ff7a3d'); l.addColorStop(.5, '#e0307a'); l.addColorStop(1, '#3a1c8c'); g.fillStyle = l; g.fillRect(0, 0, 300, 300); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(150, 130, 62, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 34px Segoe UI'; g.textAlign = 'center'; g.fillText('TEST ALBUM', 150, 250); setTrack({ Title: 'A Test Song With A Rather Long Name', Artist: 'Some Artist', AlbumTitle: 'Test Album', Thumbnail: c.toDataURL() }); }
    requestAnimationFrame(frame);
  })().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<div id="oops"></div>'); $('oops').textContent = 'Aero Bay could not start: ' + e.message; });
})();
