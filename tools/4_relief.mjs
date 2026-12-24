// Usage: node 4_relief.mjs RAW_DIR   (RAW_DIR has dl_dem/nc/*.nc and dl_pmodel/PALEOMAP_*)
// Takes each ancient elevation map back to where that rock is today, using the plate model the maps were drawn with,
// so the app can carry it with its own plates. Writes RAW_DIR/relief.i16 (109 grids of 360 x 181, metres; -32768 = no data).
import fs from 'node:fs';
import zlib from 'node:zlib';
const raw = process.argv[2], R = Math.PI / 180, W = 360, H = 181;
const vec = (lo, la) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
const mul = (a, b) => [a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3], a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2], a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1], a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
const rot = (q, v) => { const [w, x, y, z] = q, a = 2*(y*v[2]-z*v[1]), b = 2*(z*v[0]-x*v[2]), c = 2*(x*v[1]-y*v[0]); return [v[0]+w*a+y*c-z*b, v[1]+w*b+z*a-x*c, v[2]+w*c+x*b-y*a]; };

/* elevation maps: each .nc holds two shuffled, deflated 181 x 181 float tiles */
const dem = new Map();
for (const f of fs.readdirSync(raw + '/dl_dem/nc')) {
  const b = fs.readFileSync(`${raw}/dl_dem/nc/${f}`), age = Math.round(parseFloat(f.match(/_([\d.]+)Ma\.nc$/)[1]) / 5) * 5, tiles = [];
  for (let i = 20000; i < b.length - 2 && tiles.length < 2; i++) {
    if (b[i] !== 0x78) continue;
    let o; try { o = zlib.inflateSync(b.subarray(i)); } catch { continue; }
    if (o.length !== 131044) continue;
    const n = 32761, u = Buffer.alloc(o.length); for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) u[k * 4 + j] = o[j * n + k];
    tiles.push(Float32Array.from({ length: n }, (_, k) => u.readFloatLE(k * 4))); i += 1000;
  }
  if (tiles.length !== 2) throw new Error('tiles in ' + f);
  dem.set(age, (r, c) => c < 181 ? tiles[0][r * 181 + c] : tiles[1][r * 181 + c - 181]); // row 0 = 90 S, column 0 = 180 W
}
const sample = (g, v) => {
  const la = Math.asin(Math.max(-1, Math.min(1, v[2]))) / R + 90, lo = Math.atan2(v[1], v[0]) / R + 180;
  const r = Math.min(179, Math.floor(la)), c = Math.min(359, Math.floor(lo)), fr = la - r, fc = lo - c;
  return (g(r, c) * (1 - fc) + g(r, c + 1) * fc) * (1 - fr) + (g(r + 1, c) * (1 - fc) + g(r + 1, c + 1) * fc) * fr;
};

/* rotations */
const seq = new Map();
for (const l of fs.readFileSync(raw + '/dl_pmodel/PALEOMAP_PlateModel.rot', 'utf8').split('\n')) {
  const m = l.trim().split(/\s+/); if (m.length < 6 || +m[0] === 999) continue;
  const [p, t, la, lo, an, fix] = m.map(Number); if ([p, t, la, lo, an, fix].some(Number.isNaN) || p === fix) continue;
  const v = vec(lo, la), s = Math.sin(an * R / 2);
  if (!seq.has(p)) seq.set(p, []); seq.get(p).push({ t, fix, q: [Math.cos(an * R / 2), v[0] * s, v[1] * s, v[2] * s] });
}
function slerp(a, b, f) {
  let d = a.reduce((n, k, i) => n + k * b[i], 0); if (d < 0) { b = b.map(k => -k); d = -d; }
  const th = Math.acos(Math.min(1, d)), s = Math.sin(th); return s < 1e-9 ? a : a.map((k, i) => (k * Math.sin((1 - f) * th) + b[i] * Math.sin(f * th)) / s);
}
function plate(p, t, depth = 0) {
  if (p === 0) return [1, 0, 0, 0]; if (depth > 40) return null;
  const s = seq.get(p); if (!s) return null;
  for (let i = 0; i + 1 < s.length; i++) if (s[i].fix === s[i + 1].fix && s[i].t <= t && s[i + 1].t >= t && s[i + 1].t > s[i].t) {
    const up = plate(s[i].fix, t, depth + 1); return up && mul(up, slerp(s[i].q, s[i + 1].q, (t - s[i].t) / (s[i + 1].t - s[i].t)));
  }
  return null;
}

/* which plate each present-day grid point belongs to */
const polys = [];
for (const f of zlib.gunzipSync(fs.readFileSync(raw + '/dl_pmodel/PALEOMAP_PlatePolygons.gpmlz')).toString().split('<gml:featureMember>').slice(1)) {
  const pid = +f.match(/reconstructionPlateId>[\s\S]*?<gpml:value>(\d+)</)[1], bt = f.match(/<gml:begin>[\s\S]*?timePosition[^>]*>([^<]+)</)?.[1] ?? '';
  for (const m of f.matchAll(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]+)</g)) {
    const n = m[1].trim().split(/\s+/).map(Number), ring = []; for (let i = 0; i < n.length; i += 2) ring.push(vec(n[i + 1], n[i]));
    const c = ring.reduce((s, v) => s.map((k, i) => k + v[i]), [0, 0, 0]), L = Math.hypot(...c), C = c.map(k => k / L);
    polys.push({ pid, begin: /distantPast/.test(bt) ? 1e9 : +bt || 0, ring, C, near: Math.min(...ring.map(v => v[0]*C[0]+v[1]*C[1]+v[2]*C[2])) - .01 });
  }
}
function winding(p, v) { // total turning of the ring seen from v: 2 pi inside, 0 outside
  if (p.near > -.5 && v[0]*p.C[0]+v[1]*p.C[1]+v[2]*p.C[2] < p.near) return false;
  let e = Math.abs(v[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; const x = [e[1]*v[2]-e[2]*v[1], e[2]*v[0]-e[0]*v[2], e[0]*v[1]-e[1]*v[0]], y = [v[1]*x[2]-v[2]*x[1], v[2]*x[0]-v[0]*x[2], v[0]*x[1]-v[1]*x[0]];
  let a = 0, last = null; const ang = r => Math.atan2(r[0]*y[0]+r[1]*y[1]+r[2]*y[2], r[0]*x[0]+r[1]*x[1]+r[2]*x[2]);
  for (const r of [...p.ring, p.ring[0]]) { const b = ang(r); if (last !== null) { let d = b - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; a += d; } last = b; }
  return Math.abs(a) > Math.PI;
}
const own = new Array(W * H).fill(null); let found = 0;
for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
  const v = vec(c - 180 + 1e-4, Math.max(-89.99, Math.min(89.99, r - 90 + 1e-4)));
  for (const p of polys) if ((!own[r * W + c] || p.begin > own[r * W + c].begin) && winding(p, v)) own[r * W + c] = p;
  if (own[r * W + c]) found++;
}
console.log('maps', dem.size, 'plates', seq.size, 'polygons', polys.length, 'grid points on a plate', (found / W / H * 100).toFixed(1) + '%');

const N = 109, out = new Int16Array(N * W * H).fill(-32768), now = dem.get(0);
for (let k = 0; k < N; k++) {
  const t = k * 5, g = dem.get(t), Q = new Map(); if (!g) throw new Error('no map at ' + t);
  let land = 0, cont = 0, wrong = 0, miss = 0;
  for (let i = 0; i < W * H; i++) {
    const p = own[i]; if (!p || p.begin < t) continue;
    if (!Q.has(p.pid)) Q.set(p.pid, plate(p.pid, t)); const q = Q.get(p.pid); if (!q) { miss++; continue; }
    const v = vec(i % W - 180, Math.floor(i / W) - 90); out[k * W * H + i] = Math.round(sample(g, rot(q, v)));
    if (now(Math.floor(i / W), i % W) > 100 && Math.abs(v[2]) < .98) { land++; if (out[k * W * H + i] > -400) cont++; if (sample(g, v) > -400) wrong++; }
  }
  if (k % 12 === 0) console.log(t, 'Ma: today\'s land on ancient continent', (cont / land * 100).toFixed(1) + '%', '| if not moved at all', (wrong / land * 100).toFixed(1) + '%', '| plates without a rotation', miss);
}
fs.writeFileSync(raw + '/relief.i16', Buffer.from(out.buffer));
const pt = (lo, la) => now(la + 90, lo + 180); console.log('today: Everest area', pt(87, 28), 'Sahara', pt(5, 23), 'mid-Pacific', pt(-150, 10), 'London', pt(0, 52));
