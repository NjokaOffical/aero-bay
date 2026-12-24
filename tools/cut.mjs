// Cuts sprites out of the reference pictures. Run: node tools/cut.mjs [name...]
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = path.join(path.dirname(ROOT), 'frutigaero');
const OUT = path.join(ROOT, 'build', 'cut');
const only = new Set(process.argv.slice(2));

function load(file, x, y, w, h) {
  const b = execFileSync('ffmpeg', ['-v', 'fatal', '-i', path.join(SRC, file), '-vf', `format=rgb24,crop=${w}:${h}:${x}:${y}:exact=1`,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
  if (b.length !== w * h * 3) throw new Error(`${file}: got ${b.length}, wanted ${w * h * 3}`);
  const c = new Float32Array(w * h * 3), a = new Float32Array(w * h).fill(1);
  for (let i = 0; i < c.length; i++) c[i] = b[i];
  return { x, y, w, h, c, a };
}
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function polyMask(im, polys, S = 4) { // union of polygons, source coords, anti-aliased
  const m = new Float32Array(im.w * im.h);
  for (const p of polys) {
    const pm = new Float32Array(im.w * im.h);
    for (let sy = 0; sy < im.h * S; sy++) {
      const Y = im.y + (sy + .5) / S, xs = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [x1, y1] = p[i], [x2, y2] = p[j];
        if ((y1 > Y) !== (y2 > Y)) xs.push((x2 - x1) * (Y - y1) / (y2 - y1) + x1 - im.x);
      }
      xs.sort((a, b) => a - b); const row = Math.floor(sy / S) * im.w;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, xs[k]), b = Math.min(im.w, xs[k + 1]);
        for (let x = Math.floor(a); x < b; x++) pm[row + x] += Math.max(0, Math.min(b, x + 1) - Math.max(a, x)) / S;
      }
    }
    for (let i = 0; i < m.length; i++) m[i] = Math.max(m[i], Math.min(1, pm[i]));
  }
  for (let i = 0; i < m.length; i++) im.a[i] *= m[i];
  return im;
}
function key(im, f) { // f(r,g,b,x,y) -> alpha
  for (let i = 0; i < im.a.length; i++) im.a[i] *= f(im.c[i * 3], im.c[i * 3 + 1], im.c[i * 3 + 2], im.x + i % im.w, im.y + (i / im.w | 0));
  return im;
}
function edgeBg(im) { // smooth background guessed from the crop's border
  const { w, h, c } = im, bg = new Float32Array(w * h * 3), at = (x, y, k) => c[(y * w + x) * 3 + k];
  const sm = (f, n) => { const o = []; for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j++) { s += f(j); m++; } o.push(s / m); } return o; };
  for (let k = 0; k < 3; k++) {
    const T = sm(x => at(x, 0, k), w), B = sm(x => at(x, h - 1, k), w), L = sm(y => at(0, y, k), h), R = sm(y => at(w - 1, y, k), h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / (w - 1), v = y / (h - 1);
      bg[(y * w + x) * 3 + k] = (1 - v) * T[x] + v * B[x] + (1 - u) * L[y] + u * R[y] - ((1 - u) * (1 - v) * T[0] + u * (1 - v) * T[w - 1] + (1 - u) * v * B[0] + u * v * B[w - 1]);
    }
  }
  return bg;
}
function keyBg(im, lo, hi, bg = edgeBg(im)) {
  im.bg = bg;
  for (let i = 0; i < im.a.length; i++) im.a[i] *= ss(lo, hi, Math.hypot(im.c[i * 3] - bg[i * 3], im.c[i * 3 + 1] - bg[i * 3 + 1], im.c[i * 3 + 2] - bg[i * 3 + 2]));
  return im;
}
function comps(im, test) {
  const { w, h } = im, lab = new Int32Array(w * h), out = []; let n = 0;
  for (let s = 0; s < w * h; s++) if (!lab[s] && test(s)) {
    lab[s] = ++n; const q = [s]; let edge = false;
    for (let k = 0; k < q.length; k++) { const p = q[k], x = p % w, y = p / w | 0; if (!x || !y || x == w - 1 || y == h - 1) edge = true;
      for (const t of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y ? p - w : -1, y < h - 1 ? p + w : -1]) if (t >= 0 && !lab[t] && test(t)) { lab[t] = n; q.push(t); } }
    out.push({ q, edge });
  }
  return out;
}
const fillHoles = (im, max = 1e9) => { for (const c of comps(im, i => im.a[i] < .6)) if (!c.edge && c.q.length < max) for (const i of c.q) im.a[i] = 1; return im; };
const keepBig = (im, min) => { const cs = comps(im, i => im.a[i] > .08); const big = Math.max(...cs.map(c => c.q.length)); for (const c of cs) if (c.q.length < (min ?? big)) for (const i of c.q) im.a[i] = 0; return im; };
function despill(im, bg = im.bg) { // recover edge colour from the known background
  for (let i = 0; i < im.a.length; i++) { const a = im.a[i]; if (a > .02 && a < .98) for (let k = 0; k < 3; k++) im.c[i * 3 + k] = Math.min(255, Math.max(0, (im.c[i * 3 + k] - (1 - a) * bg[i * 3 + k]) / Math.max(a, .15))); }
  return im;
}
function rowBg(im) { // per-row average of the pixels already keyed out
  const bg = new Float32Array(im.w * im.h * 3); let last = [120, 200, 245];
  for (let y = 0; y < im.h; y++) { const s = [0, 0, 0]; let n = 0; for (let x = 0; x < im.w; x++) { const i = y * im.w + x; if (im.a[i] < .02) { n++; for (let k = 0; k < 3; k++) s[k] += im.c[i * 3 + k]; } }
    if (n > 8) last = s.map(v => v / n); for (let x = 0; x < im.w; x++) for (let k = 0; k < 3; k++) bg[(y * im.w + x) * 3 + k] = last[k]; }
  return im.bg = bg;
}
function erode(im, r = 1) { const a = im.a.slice(); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { let m = 1; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; m = Math.min(m, X < 0 || Y < 0 || X >= im.w || Y >= im.h ? 1 : a[Y * im.w + X]); } im.a[y * im.w + x] = m; } return im; }
function close(im, r) { // bridge thin gaps
  const { w, h } = im, d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (im.a[y * w + x] > .5) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h && i * i + j * j <= r * r) d[Y * w + X] = 1; }
  for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) { let ok = 1; for (let j = -r; ok && j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && !d[(y + j) * w + x + i]) { ok = 0; break; } if (ok) im.a[y * w + x] = 1; }
  return im;
}
function soften(im) { const a = im.a.slice(); for (let y = 1; y < im.h - 1; y++) for (let x = 1; x < im.w - 1; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += a[(y + j) * im.w + x + i] * (2 - Math.abs(i)) * (2 - Math.abs(j)); im.a[y * im.w + x] = s / 16; } return im; }
function save(im, name, scale = 1, trim = true) {
  let x0 = 0, y0 = 0, x1 = im.w, y1 = im.h;
  if (trim) { x0 = im.w; y0 = im.h; x1 = y1 = 0; for (let i = 0; i < im.a.length; i++) if (im.a[i] > .03) { const x = i % im.w, y = i / im.w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } }
  const W = Math.max(1, Math.round((x1 - x0) * scale)), H = Math.max(1, Math.round((y1 - y0) * scale)), o = Buffer.alloc(W * H * 4), kx = (x1 - x0) / W, ky = (y1 - y0) / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0; const ax = x0 + x * kx, bx = ax + kx, ay = y0 + y * ky, by = ay + ky;
    for (let j = Math.floor(ay); j < by - 1e-6; j++) for (let i = Math.floor(ax); i < bx - 1e-6; i++) {
      const w = (Math.min(bx, i + 1) - Math.max(ax, i)) * (Math.min(by, j + 1) - Math.max(ay, j)), p = Math.min(im.h - 1, j) * im.w + Math.min(im.w - 1, i), A = im.a[p] * w;
      r += im.c[p * 3] * A; g += im.c[p * 3 + 1] * A; b += im.c[p * 3 + 2] * A; a += A; n += w; }
    const q = (y * W + x) * 4; if (a > 0) { o[q] = r / a; o[q + 1] = g / a; o[q + 2] = b / a; } o[q + 3] = Math.round(255 * a / n);
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', path.join(OUT, name + '.png')], { input: o, maxBuffer: 1 << 28 });
  console.log(name, W + 'x' + H);
}
const box = ps => { const X = ps.flat().map(p => p[0]), Y = ps.flat().map(p => p[1]); const x = Math.floor(Math.min(...X)) - 2, y = Math.max(0, Math.floor(Math.min(...Y)) - 2); return [x, y, Math.ceil(Math.max(...X)) + 2 - x, Math.ceil(Math.max(...Y)) + 2 - y]; };
const jobs = {};
const tower = (n, file, polys, scale, k) => jobs['t_' + n] = () => { const im = polyMask(load(file, ...box(polys)), polys); if (k) key(im, k); save(im, 't_' + n, scale); };

// ---------- towers ----------
const M28 = 'miscellaneous_28.jpg', A15 = 'asadal_stock_15.jpg';
tower('a', M28, [[[896, 586], [905, 584], [910, 582.5], [930, 583], [940, 586], [940, 700], [941, 742], [893, 742], [895, 700]]], 1);
tower('b', M28, [[[1000.5, 612], [1003, 601], [1010, 592], [1022, 575], [1032, 575.5], [1042, 592], [1046, 601], [1049.5, 612], [1049.5, 802], [998, 802], [1000, 700]]], 1);
tower('c', M28, [[[1132, 519], [1135, 515.5], [1177, 515.5], [1179, 519], [1177.5, 700], [1180, 701], [1211, 707], [1211, 792], [1140, 798], [1125, 798], [1125, 707], [1131, 700]]], 1);
tower('d', M28, [[[1284.5, 421], [1290, 412], [1296, 401], [1307, 404], [1308, 300], [1312, 272], [1317, 259], [1320, 262], [1321, 404], [1328, 408], [1341, 413.5], [1342.5, 440], [1346.5, 580], [1349.5, 700], [1352, 789], [1276, 789], [1278, 700], [1282, 580]]], 1,
  (r, g, b, x, y) => y < 410 ? ss(70, 170, r) : 1);
tower('e', M28, [[[1374, 586], [1382, 580], [1386, 566], [1390, 558], [1395, 568], [1397, 583], [1403, 593], [1434, 593], [1436, 587], [1444, 575], [1451, 557], [1457, 570], [1462, 583], [1464, 600], [1465, 788], [1374, 788]]], 1);
tower('f', M28, [[[1505.5, 685], [1537.5, 683], [1537.5, 647], [1542, 644], [1562, 646], [1571, 658], [1575, 672], [1576, 792], [1505.5, 792]]], 1);
tower('g', M28, [[[1623.5, 698], [1633, 695], [1634, 671], [1655, 670], [1656, 695], [1663, 698], [1666, 792], [1609, 792], [1609, 756], [1623, 749]]], 1);
const cyan = (r, g, b, x, y) => 1 - ss(225, 245, b) * ss(185, 200, g) * (1 - ss(120, 175, r));
tower('h1', A15, [[[138.5, 1015], [147, 1008], [172, 985], [171, 967], [225, 949], [258, 917.5], [264, 917.5], [300, 934], [320, 957], [325.5, 970], [322, 981], [328, 985], [329, 1060], [337, 1066], [340, 1285], [137, 1285]]], .6, cyan);
tower('h3', A15, [[[512.5, 674], [521, 667], [545, 645], [544, 625], [595, 612], [630, 576], [636, 576], [667, 590], [690, 612], [699, 629], [696, 638], [701, 645], [702, 718], [712.5, 724], [714, 860], [718, 1345], [509, 1345]]], .6, cyan);
tower('h4', A15, [[[717, 847], [745, 828], [775, 837], [794, 861], [796, 868], [795, 880], [804, 885], [805, 950], [813, 952], [819, 1355], [722, 1355], [718, 1200]]], .6, cyan);
tower('h5', A15, [[[835.5, 935], [843, 927], [868, 905], [867, 886], [918, 869], [952, 837], [957, 837], [990, 852], [1010, 874], [1021, 890], [1017, 900], [1022, 906], [1024, 980], [1034, 987], [1039, 1360], [833, 1360]]], .6, cyan);
const white = (r, g, b, x, y) => 1 - ss(238, 252, Math.min(r, g, b)) * .0;
tower('i', A15, [[[1465, 1086], [1467, 1078], [1489, 1077], [1491, 1084], [1501, 1078], [1501, 1063], [1516, 1051], [1525, 1041], [1545, 1031], [1560, 1023], [1577, 1020], [1582, 1031], [1591, 1044], [1591, 1385], [1465, 1385]], [[1590, 1142], [1605, 1147], [1620, 1160], [1624.5, 1175], [1631, 1380], [1590, 1380]]], .8);
tower('j', A15, [[[1635, 1101], [1643, 1083], [1660, 1089], [1680, 1104], [1699, 1126], [1700, 1142], [1711, 1140], [1722, 1138], [1727, 1146], [1729, 1380], [1635, 1380]]], .8);
tower('k', A15, [[[1169.5, 1080], [1172, 1080], [1174, 1160], [1177, 1213], [1187, 1229], [1191, 1249], [1191, 1264], [1180, 1271], [1178, 1330], [1165, 1330], [1163, 1271], [1151, 1262], [1151, 1246], [1157, 1229], [1166, 1213], [1168, 1160]]], .9);
tower('l', A15, [[[1217, 1203], [1228, 1200.5], [1240, 1203], [1245, 1211], [1246, 1228], [1260, 1230], [1262, 1241], [1268, 1233], [1284, 1231], [1284, 1213], [1298, 1207.5], [1311, 1216], [1315, 1385], [1217, 1390]]], .8);
tower('m', A15, [[[1319, 1251], [1335, 1244], [1332, 1234], [1350, 1231], [1362, 1229], [1370, 1206], [1385, 1196], [1386, 1188], [1400, 1183], [1425, 1182], [1428, 1191], [1435, 1201], [1454, 1216], [1454, 1378], [1319, 1378]]], .8);
tower('n', 'elijah_1.jpg', [[[1331, 330], [1333, 305], [1336, 330], [1347, 336], [1375, 359], [1400, 394], [1418, 430], [1431, 480], [1443, 520], [1446, 600], [1446, 700], [1314, 700], [1314, 490], [1332, 483], [1331, 400]]], .9);

// ---------- nature ----------
jobs.tree = () => { const im = load(A15, 640, 0, 2360, 1600); const bg = new Float32Array(im.c.length);
  for (let y = 0; y < im.h; y++) { const t = Math.min(1, y / 1250), r = Math.max(0, (t - .35) / .65) * 255; for (let x = 0; x < im.w; x++) { const q = (y * im.w + x) * 3; bg[q] = r; bg[q + 1] = 200 + 55 * t; bg[q + 2] = 255; } }
  key(im, (r, g, b, x, y) => (1 - ss(206, 250, b)) * (y > 1255 ? ss(2835, 2850, x) : 1) * (y > 1340 ? ss(2864, 2872, x - (y - 1340) * .03) : 1) * (y > 520 && x < 852 ? 0 : 1) * (y > 800 && x < 1062 ? 0 : 1) * (y > 960 && x < 2380 ? 0 : 1) * (y > 985 && x < 2560 ? 0 : 1));
  keepBig(im, 60); despill(im, bg); save(im, 'tree', .5, false); };
jobs.treeline = () => { const im = load(A15, 0, 1280, 2840, 180); key(im, (r, g, b, x, y) => y > 1448 ? 1 : ss(5, 16, g - b) * ss(-4, 6, g - r) * (1 - ss(212, 240, b)) * (y < 1372 && x > 1000 && x < 2350 ? 0 : 1) * (x < 1048 && y < 1296 ? 0 : 1));
  fillHoles(im, 4000); keepBig(im, 900); soften(im); save(im, 'treeline', .72, false); };
jobs.hill = () => { const im = load(M28, 962, 780, 958, 300); key(im, (r, g, b, x, y) => y > 850 ? 1 : ss(25, 60, g - b)); fillHoles(im); keepBig(im); save(im, 'hill', 1, false); };
jobs.bank = () => { const im = load('miscellaneous_1.jpg', 2170, 1686, 1230, 354); save(im, 'bank', 1, false); };
jobs.goldfish = () => { const im = load('elijah_15.jpg', 125, 375, 260, 230); key(im, (r, g, b) => ss(35, 75, r - b)); fillHoles(im); keepBig(im); soften(im); save(im, 'goldfish', 1); };
jobs.clown = () => { const P = [[[1801, 702], [1806, 692], [1825, 687], [1845, 686], [1855, 684], [1862, 677], [1880, 676], [1889, 688], [1886, 700], [1893, 706], [1908, 710], [1921, 716], [1923, 728], [1919, 738], [1945, 742], [1951, 752], [1947, 768], [1935, 782], [1921, 779], [1912, 766], [1906, 750], [1897, 752], [1880, 763], [1868, 752], [1855, 750], [1846, 748], [1844, 764], [1833, 758], [1829, 742], [1826, 728], [1812, 724]]]; save(soften(polyMask(load('elijah_15.jpg', ...box(P)), P)), 'clown', 1); };
jobs.gull1 = () => { const im = load('asadal_stock_10.jpg', 1950, 660, 610, 390); key(im, (r, g, b) => 1 - ss(238, 251, b)); keepBig(im, 900); close(im, 9); fillHoles(im, 1500); keepBig(im); erode(im); soften(im); const bg = new Float32Array(im.c.length); for (let i = 0; i < bg.length; i += 3) { bg[i] = 190; bg[i + 1] = 252; bg[i + 2] = 255; } despill(im, bg); save(im, 'gull1', .62); };
jobs.gull2 = () => { const im = load('asadal_stock_7.jpg', 736, 96, 270, 316); key(im, (r, g, b) => 1 - ss(48, 92, b - r)); fillHoles(im, 1200); keepBig(im); rowBg(im); despill(im); erode(im); soften(im); save(im, 'gull2', 1); };
jobs.plane = () => { const im = load(M28, 225, 40, 200, 90); keyBg(im, 40, 90); fillHoles(im); keepBig(im); despill(im); save(im, 'plane', 1); };
jobs.wing = () => { const P = [[[1250, 1056], [1236, 1068], [1212, 852], [1180, 760], [1100, 660], [1030, 462], [1000, 464], [960, 520], [930, 700], [900, 800], [905, 880], [870, 880], [820, 950], [800, 1040], [820, 1140], [900, 1210], [1000, 1220], [1120, 1200], [1200, 1140]]];
  const im = load('miscellaneous_1.jpg', 780, 440, 480, 800); key(im, (r, g, b) => Math.max(ss(20, 60, r - b), 1 - ss(70, 120, Math.max(r, g, b)))); fillHoles(im, 6000); polyMask(im, P); keepBig(im); soften(im); save(im, 'wing', .45); };
jobs.moon = () => { const im = load('elijah_1.jpg', 578, 8, 360, 362); key(im, (r, g, b, x, y) => 1 - ss(172, 175, Math.hypot(x - 757.5, y - 188.5))); save(im, 'moon', 1); };
jobs.leaf = () => { const im = load('elijah_1.jpg', 500, 490, 275, 232); key(im, (r, g, b) => ss(10, 34, g - Math.max(r, b * .92))); fillHoles(im); keepBig(im); soften(im); save(im, 'leaf', .7); };
jobs.balloon1 = () => { const P = [[[389, 235], [392, 215], [402, 198], [420, 187], [440, 182.5], [462, 182], [485, 187], [505, 199], [517, 215], [522.5, 238], [519, 260], [505, 281], [488, 299], [474, 312], [471, 322], [462, 325], [461, 344], [449, 344], [447, 325], [440, 317], [425, 299], [405, 279], [393, 260]]]; save(soften(polyMask(load('elijah_20.jpg', ...box(P)), P)), 'balloon1', 1); };
jobs.balloon2 = () => { const P = [[[570, 90], [573, 73], [584, 61], [600, 55.5], [620, 57], [635, 67], [643.5, 84], [641, 102], [630, 118], [616, 135], [610, 145], [609, 154], [602, 154], [601, 145], [590, 130], [576, 110]]]; save(soften(polyMask(load('elijah_20.jpg', ...box(P)), P)), 'balloon2', 1); };
jobs.gerbera = () => { const im = load('elijah_18.jpg', 1675, 770, 280, 320); key(im, (r, g, b) => ss(18, 55, r - g) * ss(30, 70, r - b)); fillHoles(im); keepBig(im); soften(im); save(im, 'gerbera', .8); };
jobs.sunflower = () => { const im = load('elijah_21.jpg', 60, 680, 500, 453); key(im, (r, g, b, x, y) => ss(-6, 14, r - g) * ss(20, 70, r - b) * (1 - ss(150, 170, r) * (1 - ss(85, 120, r - b))) * (1 - ss(222, 236, Math.hypot(x - 314, y - 915)))); fillHoles(im, 9000); erode(im); keepBig(im); soften(im); save(im, 'sunflower', .7); };

// ---------- clouds: blue sky -> transparent ----------
const cloud = (n, file, r, lo, hi, scale = 1, cut) => jobs['c_' + n] = () => { const im = load(file, ...r); const F = 46;
  key(im, (R, G, B, x, y) => ss(lo, hi, R) * ss(0, F, x - im.x) * ss(0, F, im.x + im.w - x) * ss(0, F, y - im.y + (r[1] == 0 ? F : 0)) * ss(0, F, im.y + im.h - y));
  for (let i = 0; i < im.a.length; i++) { const m = im.c[i * 3], t = Math.min(1, Math.max(0, (m - 105) / 135)), k = t * t * (3 - 2 * t) * .7 + t * .3; im.c[i * 3] = 192 + 63 * k; im.c[i * 3 + 1] = 216 + 39 * k; im.c[i * 3 + 2] = 240 + 15 * k; }
  if (cut) key(im, cut); keepBig(im, 400); save(im, 'c_' + n, scale); };
cloud('1', M28, [890, 310, 320, 200], 45, 185);
cloud('2', M28, [660, 0, 640, 215], 40, 185, 1, (r, g, b, x, y) => 1 - ss(1085, 1285, x + y * .35));
cloud('3', M28, [1170, 100, 330, 200], 45, 185);
cloud('4', 'elijah_1.jpg', [380, 200, 360, 330], 40, 200, 1.2, (r, g, b, x, y) => ss(196, 215, Math.hypot(x - 757, y - 188)) * ss(-2, 8, 500 - y) * (1 - ss(6, 24, g - b)));
cloud('6', 'elijah_16.jpg', [1600, 0, 416, 300], 60, 215, 1.1, (r, g, b, x, y) => ss(206, 224, Math.hypot(x - 1642, y - 322)) * ss(0, 40, y + (x - 1600) * 1.2 - 30) * ss(1612, 1630, x));
cloud('8', 'elijah_1.jpg', [1130, 0, 200, 260], 40, 200, 1.4, (r, g, b, x, y) => 1 - ss(4, 20, g - b));

// ---------- water: straighten the glass lip so it can be re-bent live ----------
jobs.lip = () => { const pts = [[0, 691], [50, 691], [75, 686], [110, 678], [130, 682], [165, 690], [200, 693], [250, 681.5], [300, 670.5], [350, 660.5], [400, 652], [450, 646], [500, 641.5], [550, 638.5], [600, 638], [650, 640], [690, 646], [703, 641.5], [715, 645], [725, 650], [775, 658], [825, 669], [875, 686], [900, 695], [930, 708], [955, 708], [985, 712], [1010, 728], [1040, 742], [1075, 765], [1100, 785]];
  const im = load('asadal_stock_7.jpg', 0, 600, 1100, 560), H = 340, U = 10, W = 1100, X = 90, PW = W - X, o = { x: 0, y: 0, w: PW, h: H, c: new Float32Array(PW * H * 3), a: new Float32Array(PW * H) };
  const top = x => { let i = 1; while (i < pts.length - 1 && pts[i][0] < x) i++; const [a, b] = [pts[i - 1], pts[i]], [p, q] = [pts[Math.max(0, i - 2)], pts[Math.min(pts.length - 1, i + 1)]], t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; };
  const S = new Float32Array(W * H * 3), Sa = new Float32Array(W * H);
  for (let x = 0; x < W; x++) { const ty = top(x) - 600 - U; for (let v = 0; v < H; v++) { const y = Math.min(558.9, Math.max(0, ty + v)), y0 = Math.floor(y), f = y - y0, d = (v * W + x) * 3; for (let k = 0; k < 3; k++) S[d + k] = im.c[(y0 * W + x) * 3 + k] * (1 - f) + im.c[((y0 + 1) * W + x) * 3 + k] * f;
      const [r, g, b] = [S[d], S[d + 1], S[d + 2]], sat = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, Math.max(r, g, b));
      const lip = 1 - ss(16, 44, v - U), glass = 1 - ss(.32, .56, sat), fade = 1 - ss(H - 90, H - 8, v); Sa[v * W + x] = ss(-1, 2.5, v - U) * Math.max(lip * .92, glass) * fade; } }
  for (let v = 0; v < H; v++) for (let x = 0; x < PW; x++) { const t = x < X ? ss(0, X, x) : 1, d = (v * PW + x) * 3, s = (v * W + x) * 3, e = (v * W + Math.min(W - 1, PW + x)) * 3; for (let k = 0; k < 3; k++) o.c[d + k] = x < X ? S[s + k] * t + S[e + k] * (1 - t) : S[s + k]; o.a[v * PW + x] = x < X ? Sa[v * W + x] * t + Sa[v * W + PW + x] * (1 - t) : Sa[v * W + x]; }
  save(o, 'lip', 1, false); };
jobs.body = () => { save(load('asadal_stock_7.jpg', 230, 880, 520, 320), 'body', 1, false); };

let bad = 0;
for (const [n, f] of Object.entries(jobs)) if (!only.size || only.has(n)) try { f(); } catch (e) { bad++; console.error('FAILED', n, e.message); }
process.exit(bad ? 1 : 0);
