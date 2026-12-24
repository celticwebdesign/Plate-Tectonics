// Usage: node 4_relief.mjs RAW_DIR   (RAW_DIR has dl_dem/nc/*.nc and dl_pmodel/PALEOMAP_*)
// Takes each ancient elevation map back to where that rock is today, using the plate model the maps were drawn with,
// so the app can carry it with its own plates. Writes RAW_DIR/relief.i16 (109 grids of 360 x 181, metres; -32768 = no data).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { vec, rot, seq, plate, polys, winding } from './paleomap.mjs';
const raw = process.argv[2], R = Math.PI / 180, W = 360, H = 181;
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

/* which plate each present-day grid point belongs to */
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
