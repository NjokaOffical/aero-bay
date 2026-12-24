// Turns Lively's 128-value spectrum into things the scene can use:
// 17 levelled bands (one per tower), bass / mid / high, kicks and treble hits.
(() => {
  'use strict';
  const N = 128, NB = 17, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const raw = new Float32Array(N), prev = new Float32Array(N);
  const bmax = new Float32Array(NB).fill(.05), bavg = new Float32Array(NB), band = new Float32Array(NB), slow = new Float32Array(NB);
  const edges = Array.from({ length: NB + 1 }, (_, i) => Math.round(Math.pow(i / NB, 1.45) * 112));
  for (let i = 1; i <= NB; i++) edges[i] = Math.max(edges[i], edges[i - 1] + 1);

  const A = window.AeroAudio = {
    band, slow, bass: 0, mid: 0, high: 0, energy: 0, kick: 0, hat: 0, playing: 0, sensitivity: 1,
    onKick: null, onHat: null, NB,
  };
  let lastAt = -1e9, fresh = false, gmax = .05, fluxAvg = 0, hatAvg = 0, lastKick = 0, lastHat = 0, clock = 0;

  A.feed = arr => {
    if (!arr || !arr.length) return;
    const n = Math.min(N, arr.length);
    for (let i = 0; i < n; i++) { const v = +arr[i]; raw[i] = Number.isFinite(v) ? clamp(v, 0, 4) : 0; }
    for (let i = n; i < N; i++) raw[i] = 0;
    lastAt = performance.now(); fresh = true;
  };

  A.update = dt => {
    clock += dt;
    const stale = performance.now() - lastAt > 500;
    if (stale) for (let i = 0; i < N; i++) raw[i] *= Math.exp(-dt * 6);
    let peak = 0; for (let i = 0; i < N; i++) if (raw[i] > peak) peak = raw[i];
    // Slow automatic gain, with a floor so near-silence is not blown up into movement.
    gmax = Math.max(peak, gmax * Math.exp(-dt / 14), .035);
    const loud = clamp((peak - .006) / .03, 0, 1);
    A.playing += (loud - A.playing) * (1 - Math.exp(-dt * (loud > A.playing ? 5 : .9)));

    for (let b = 0; b < NB; b++) {
      let m = 0, s = 0; const a = edges[b], e = edges[b + 1];
      for (let i = a; i < e; i++) { s += raw[i]; if (raw[i] > m) m = raw[i]; }
      const v = m * .6 + s / (e - a) * .4;
      bmax[b] = Math.max(v, bmax[b] * Math.exp(-dt / 16), gmax * (.13 - .10 * b / (NB - 1))); // treble is always quieter, so it gets a lower floor
      const norm = v / bmax[b];
      bavg[b] += (norm - bavg[b]) * (1 - Math.exp(-dt / 1.6));
      // Sustained sound holds a band up; changes push it further, so it dances rather than sits.
      const idle = (1 - A.playing) * (.10 + .07 * Math.sin(clock * .7 + b * .9) + .05 * Math.sin(clock * .31 - b * .5));
      const t = clamp((Math.pow(norm, 1.25) * .62 + (norm - bavg[b]) * 1.15) * A.sensitivity * loud + idle, 0, 1.2);
      band[b] += (t - band[b]) * (1 - Math.exp(-dt * (t > band[b] ? 26 : 6.5)));
      slow[b] += (t - slow[b]) * (1 - Math.exp(-dt * 2.2));
    }
    const mean = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += band[i]; return s / (b - a); };
    A.bass = mean(0, 3); A.mid = mean(5, 10); A.high = mean(11, 17); A.energy = mean(0, NB);

    if (fresh) {
      fresh = false;
      let f = 0, h = 0;
      for (let i = 0; i < 16; i++) f += Math.max(0, raw[i] - prev[i]);
      for (let i = 60; i < 112; i++) h += Math.max(0, raw[i] - prev[i]);
      prev.set(raw); f /= gmax; h /= gmax;
      if (f > fluxAvg * 2.1 + .22 && clock - lastKick > .2 && loud > .5) {
        lastKick = clock; const k = clamp(.45 + f * .28, .4, 1) * Math.min(1.25, A.sensitivity);
        A.kick = Math.max(A.kick, k); if (A.onKick) A.onKick(k);
      }
      if (h > hatAvg * 2 + .12 && clock - lastHat > .09 && loud > .5) { lastHat = clock; A.hat = 1; if (A.onHat) A.onHat(clamp(h * .4, .3, 1)); }
      fluxAvg += (f - fluxAvg) * .06; hatAvg += (h - hatAvg) * .06;
    }
    A.kick *= Math.exp(-dt * 5.5); A.hat *= Math.exp(-dt * 9);
  };

  // Fake music, only used by the ?demo test page.
  A.demo = t => {
    const o = new Float32Array(N), beat = t * 124 / 60, b = beat % 1, bar = beat % 16;
    const kick = Math.exp(-b * 7), snare = Math.floor(beat) % 2 ? Math.exp(-b * 9) : 0, hat = Math.exp(-(beat * 2 % 1) * 12);
    const note = [22, 27, 31, 34, 27, 38, 31, 24][Math.floor(beat * 2) % 8], pad = [18, 21, 25, 16][Math.floor(beat / 4) % 4];
    for (let i = 0; i < N; i++) {
      const g = (c, w) => Math.exp(-(((i - c) / w) ** 2));
      o[i] = kick * g(5, 5) * 1.0 + .35 * g(9 + Math.sin(beat * .8) * 2, 3) * (.5 + .5 * Math.sin(beat * Math.PI * 2) ** 2)
        + .5 * g(note, 2.2) * Math.exp(-(beat * 2 % 1) * 2.5) + .28 * g(note * 1.9, 2.6) * Math.exp(-(beat * 2 % 1) * 3) + .22 * (g(pad, 3) + g(pad * 2, 3))
        + snare * .4 * g(52, 20) + hat * .22 * g(92, 18) + Math.random() * .02;
      if (bar > 14) o[i] *= .5;
    }
    A.feed(o);
  };
})();
