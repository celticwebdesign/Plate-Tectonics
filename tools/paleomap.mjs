// The PALEOMAP plate model (Scotese 2016): rotations and present-day plate shapes. Used by 4_relief and 6_future.
import fs from 'node:fs';
import zlib from 'node:zlib';
const R = Math.PI / 180;
const raw = process.argv[2];
export const vec = (lo, la) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
export const mul = (a, b) => [a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3], a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2], a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1], a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
export const rot = (q, v) => { const [w, x, y, z] = q, a = 2*(y*v[2]-z*v[1]), b = 2*(z*v[0]-x*v[2]), c = 2*(x*v[1]-y*v[0]); return [v[0]+w*a+y*c-z*b, v[1]+w*b+z*a-x*c, v[2]+w*c+x*b-y*a]; };

/* rotations */
export const seq = new Map();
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
export function plate(p, t, depth = 0) {
  if (p === 0) return [1, 0, 0, 0]; if (depth > 40) return null;
  const s = seq.get(p); if (!s) return null;
  for (let i = 0; i + 1 < s.length; i++) if (s[i].fix === s[i + 1].fix && s[i].t <= t && s[i + 1].t >= t && s[i + 1].t > s[i].t) {
    const up = plate(s[i].fix, t, depth + 1); return up && mul(up, slerp(s[i].q, s[i + 1].q, (t - s[i].t) / (s[i + 1].t - s[i].t)));
  }
  return null;
}

/* which plate each present-day grid point belongs to */
export const polys = [];
for (const f of zlib.gunzipSync(fs.readFileSync(raw + '/dl_pmodel/PALEOMAP_PlatePolygons.gpmlz')).toString().split('<gml:featureMember>').slice(1)) {
  const pid = +f.match(/reconstructionPlateId>[\s\S]*?<gpml:value>(\d+)</)[1], bt = f.match(/<gml:begin>[\s\S]*?timePosition[^>]*>([^<]+)</)?.[1] ?? '';
  for (const m of f.matchAll(/<gml:exterior>[\s\S]*?<gml:posList[^>]*>([^<]+)</g)) {
    const n = m[1].trim().split(/\s+/).map(Number), ring = []; for (let i = 0; i < n.length; i += 2) ring.push(vec(n[i + 1], n[i]));
    const c = ring.reduce((s, v) => s.map((k, i) => k + v[i]), [0, 0, 0]), L = Math.hypot(...c), C = c.map(k => k / L);
    polys.push({ pid, begin: /distantPast/.test(bt) ? 1e9 : +bt || 0, ring, C, near: Math.min(...ring.map(v => v[0]*C[0]+v[1]*C[1]+v[2]*C[2])) - .01 });
  }
}
export function winding(p, v) { // total turning of the ring seen from v: 2 pi inside, 0 outside
  if (p.near > -.5 && v[0]*p.C[0]+v[1]*p.C[1]+v[2]*p.C[2] < p.near) return false;
  let e = Math.abs(v[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; const x = [e[1]*v[2]-e[2]*v[1], e[2]*v[0]-e[0]*v[2], e[0]*v[1]-e[1]*v[0]], y = [v[1]*x[2]-v[2]*x[1], v[2]*x[0]-v[0]*x[2], v[0]*x[1]-v[1]*x[0]];
  let a = 0, last = null; const ang = r => Math.atan2(r[0]*y[0]+r[1]*y[1]+r[2]*y[2], r[0]*x[0]+r[1]*x[1]+r[2]*x[2]);
  for (const r of [...p.ring, p.ring[0]]) { const b = ang(r); if (last !== null) { let d = b - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; a += d; } last = b; }
  return Math.abs(a) > Math.PI;
}
