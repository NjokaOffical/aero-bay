// Turns Lively's 128-value spectrum into things the scene can use:
// 17 levelled bands (one per tower), bass / mid / high, kicks and treble hits.
(() => {
  'use strict';
  const N = 128, NB = 17, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const raw = new Float32Array(N), est = new Float32Array(N), prev = new Float32Array(N);
  const bmax = new Float32Array(NB).fill(.05), bavg = new Float32Array(NB), band = new Float32Array(NB), slow = new Float32Array(NB);
  const edges = Array.from({ length: NB + 1 }, (_, i) => Math.round(Math.pow(i / NB, 1.45) * 112));
  for (let i = 1; i <= NB; i++) edges[i] = Math.max(edges[i], edges[i - 1] + 1);

  const A = window.AeroAudio = {
    band, slow, bass: 0, mid: 0, high: 0, energy: 0, kick: 0, hat: 0, playing: 0, sensitivity: 1,
    predict: true, onKick: null, onHat: null, NB, line: new Float32Array(72),
  };
  const lmax = new Float32Array(72).fill(.05);

  // Beat tracker. Lively only reports sound about 18 times a second, so a kick is always known late.
  // When recent beats sit on a steady grid, the next one is fired LEAD seconds early, which cancels that wait.
  // Trust goes up one step per beat on the grid and drops two for a missing or misplaced one; it predicts from 4 up.
  // A beat reported a little late changes nothing: that is Lively being busy, not the music.
  const LEAD = .055, SLOP = .06, beats = [];
  let period = 0, anchor = 0, nextAt = 0, trust = 0, preAt = -9, heardAt = -9, usual = .8;
  const off = (x, p, a) => { const n = (x - a) / p; return (n - Math.round(n)) * p; };
  function learn(t, k) {
    if (period) { const d = off(t, period, anchor); if (Math.abs(d) < SLOP) trust = Math.min(5, trust + 1); else if (d < 0 || d > .15) trust = Math.max(0, trust - 2); }
    usual += (k - usual) * .3; beats.push(t); if (beats.length > 14) beats.shift(); const L = beats.length; if (L < 5) return;
    // Long spans: 56 ms of rounding over eight beats is only 7 ms per beat. Several anchors, so one late beat cannot spoil the grid.
    const cand = []; let top = 0;
    for (let i = L - 3; i < L; i++) for (let j = 0; j < i - 1; j++) for (let m = 2; m <= 28; m++) {
      const p = (beats[i] - beats[j]) / m; if (p <= .29 || p >= 1) continue;
      let s = 0; for (const x of beats) s += Math.max(0, 1 - Math.abs(off(x, p, beats[i])) / SLOP); cand.push([p, s, beats[i]]); if (s > top) top = s;
    }
    if (top >= L * .45) {
      let [p, , a] = cand.filter(c => c[1] > top * .88).reduce((b, c) => c[0] > b[0] ? c : b);
      for (let r = 0; r < 2; r++) { // least squares over all the beats that fit
        let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (const x of beats) if (Math.abs(off(x, p, a)) < SLOP) { const q = Math.round((x - a) / p), y = x - a; n++; sx += q; sy += y; xx += q * q; xy += q * y; }
        const d = n * xx - sx * sx; if (n < 4 || !d) break; const np = (n * xy - sx * sy) / d; a += (sy - np * sx) / n; p = np;
      }
      period = p; anchor = a;
    } else if (!trust) period = nextAt = 0;
    if (period) nextAt = anchor + Math.ceil((t + Math.min(.22, period * .5) - anchor) / period) * period;
  }
  const strike = k => { A.kick = Math.max(A.kick, k); if (A.onKick) A.onKick(k); };
  A.beat = () => ({ bpm: period ? 60 / period : 0, streak: trust });

  let lastAt = -1e9, fresh = false, gmax = .05, fluxAvg = 0, hatAvg = 0, lastKick = 0, lastHat = 0, clock = 0;

  A.feed = arr => {
    if (!arr || !arr.length) return;
    const n = Math.min(N, arr.length);
    // Lively averages every block with the one before it, which smears a hit over two deliveries (about 110 ms).
    // That is a plain mean, so it can be undone: this block = 2 x mean - last block. The .85 lets any error die out.
    for (let i = 0; i < N; i++) { const x = i < n ? +arr[i] : 0, v = Number.isFinite(x) ? clamp(x, 0, 4) : 0; raw[i] = est[i] = clamp(2 * v - .85 * est[i], 0, 2 * v) * .925; }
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
      band[b] += (t - band[b]) * (1 - Math.exp(-dt * (t > band[b] ? 90 : 7.5)));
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
        learn(clock, k); if (clock - preAt > .22) strike(k); // already shown if it was predicted
      }
      if (h > hatAvg * 2 + .12 && clock - lastHat > .09 && loud > .5) { lastHat = clock; A.hat = 1; if (A.onHat) A.onHat(clamp(h * .4, .3, 1)); }
      fluxAvg += (f - fluxAvg) * .06; hatAvg += (h - hatAvg) * .06;
    }
    if (loud > .5) heardAt = clock;
    if (nextAt) {
      if (A.predict && trust >= 4 && preAt < nextAt - LEAD - .1 && clock >= nextAt - LEAD && clock - heardAt < period * 1.1) { preAt = clock; strike(usual * .95); }
      if (clock > nextAt + .17) { trust = Math.max(0, trust - 2); nextAt += period; } // nothing came
    }
    // Fine, levelled spectrum for the night skyline lines.
    for (let p = 0; p < 72; p++) {
      const x = 1 + Math.pow(p / 71, 1.3) * 112, i = x | 0, v = raw[i] + (raw[i + 1] - raw[i]) * (x - i);
      lmax[p] = Math.max(v, lmax[p] * Math.exp(-dt / 9), gmax * (.12 - .09 * p / 71));
      const t = Math.min(1, Math.pow(v / lmax[p], 1.25) * loud * A.sensitivity); A.line[p] += (t - A.line[p]) * (1 - Math.exp(-dt * (t > A.line[p] ? 90 : 8)));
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
