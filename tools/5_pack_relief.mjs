// Usage: node 5_pack_relief.mjs RAW_DIR   (after 3_pack and 4_relief)
// Keeps the grid points on or near land, stores heights on a square-root scale and writes data/relief.bin (deflated):
//   header Int32 [grids, points, cells], points as row*360+col, cells as [row*360+col, outline index], then heights as change since the previous grid.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const raw = process.argv[2], data = path.join(import.meta.dirname, '../data'), W = 360, H = 181, N = 109, R = Math.PI / 180;
const b = fs.readFileSync(raw + '/relief.i16'), E = new Int16Array(b.buffer, b.byteOffset, b.length / 2);
const M = JSON.parse(fs.readFileSync(data + '/plates.json')), pb = fs.readFileSync(data + '/plates.bin'), I = new Int16Array(pb.buffer, pb.byteOffset, pb.length / 2);
const vec = (lo, la) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
let at = M.nRot; const polys = M.polys.map((p, i) => { const ring = []; for (let k = 0; k < p[5]; k++, at += 2) ring.push(vec(I[at] / 32767 * 180, I[at + 1] / 32767 * 90)); const s = ring.reduce((a, v) => a.map((k, j) => k + v[j]), [0, 0, 0]), L = Math.hypot(...s), C = s.map(k => k / L); return { i, begin: p[1], end: p[2], ring, C, rad: Math.acos(Math.min(...ring.map(v => dot(v, C)))) }; });
// distance in radians from v to a polygon: 0 when inside
function gap(p, v, best) {
  if (Math.acos(Math.min(1, dot(v, p.C))) - p.rad > best) return 9;
  const e = Math.abs(v[2]) > .9 ? [1, 0, 0] : [0, 0, 1], x = [e[1]*v[2]-e[2]*v[1], e[2]*v[0]-e[0]*v[2], e[0]*v[1]-e[1]*v[0]], y = [v[1]*x[2]-v[2]*x[1], v[2]*x[0]-v[0]*x[2], v[0]*x[1]-v[1]*x[0]];
  let a = 0, last = null, d = -1;
  for (const r of [...p.ring, p.ring[0]]) { d = Math.max(d, dot(r, v)); const g = Math.atan2(dot(r, y), dot(r, x)); if (last !== null) { let k = g - last; if (k > Math.PI) k -= 2 * Math.PI; if (k < -Math.PI) k += 2 * Math.PI; a += k; } last = g; }
  return Math.abs(a) > Math.PI ? 0 : Math.acos(Math.min(1, d));
}
const live = polys.filter(p => p.end === 0), near = v => { let best = 9, k = null; for (const p of live) { const g = gap(p, v, best); if (g < best || (g === best && k && p.begin > k.begin)) { best = g; k = p; } } return [best, k]; };
const keep = new Uint8Array(W * H), cells = [], REACH = 7 * R;
const wet = i => E[i] > -2500; // continental shelf and slope today
for (let r = 0; r < H - 1; r++) for (let c = 0; c < W; c++) {
  const n = [r * W + c, r * W + (c + 1) % W, (r + 1) * W + c, (r + 1) * W + (c + 1) % W], [g, p] = near(vec(c - 179.5, r - 89.5));
  if (g > REACH || (g > 0 && !n.some(wet))) continue;
  for (const i of n) keep[i] = 1; if (g === 0 && [[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, d]) => near(vec(c - 180 + a, Math.max(-89.9, Math.min(89.9, r - 90 + d))))[0] === 0)) continue; // wholly inside today's coastline
  cells.push(r * W + c, p.i);
}
const pts = [...keep.keys()].filter(i => keep[i]);
const code = e => { if (e === -32768) return 1; const s = Math.sign(e || 1) * Math.sqrt(Math.min(1, Math.abs(e) / 6000)); return Math.max(1, Math.min(255, 128 + Math.round(s * 126 / 4) * 4 + (s >= 0 ? 1 : -2))); };
const h = new Uint8Array(N * pts.length);
for (let j = 0; j < pts.length; j++) { let prev = 0; for (let k = 0; k < N; k++) { const v = code(E[k * W * H + pts[j]]); h[k * pts.length + j] = v - prev; prev = v; } }
const body = Buffer.concat([Buffer.from(Int32Array.from([N, pts.length, cells.length / 2]).buffer), Buffer.from(Int32Array.from(pts).buffer), Buffer.from(Int32Array.from(cells).buffer), Buffer.from(h.buffer)]);
const z = zlib.deflateSync(body, { level: 9 }); fs.writeFileSync(data + '/relief.bin', z);
console.log({ points: pts.length, shelfCells: cells.length / 2, rawKB: body.length >> 10, packedKB: z.length >> 10 });
