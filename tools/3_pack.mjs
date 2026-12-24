// Usage: node 3_pack.mjs RAW_DIR — simplifies and packs everything into data/plates.bin + data/plates.json
import fs from 'node:fs';
import path from 'node:path';
const raw = process.argv[2], out = path.join(import.meta.dirname, '../data');
const polys = JSON.parse(fs.readFileSync(raw + '/polys.json')), Q = JSON.parse(fs.readFileSync(raw + '/quats.json'));
const R = Math.PI / 180, vec = ([lo, la]) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
const d2 = (p, a, b) => { // squared distance from p to chord ab
  const ab = b.map((v, i) => v - a[i]), ap = p.map((v, i) => v - a[i]), L = ab.reduce((n, v) => n + v * v, 0);
  const t = L ? Math.max(0, Math.min(1, ab.reduce((n, v, i) => n + v * ap[i], 0) / L)) : 0;
  return ap.reduce((n, v, i) => n + (v - ab[i] * t) ** 2, 0);
};
function simplify(pts, tolDeg) {
  const v = pts.map(vec), keep = new Uint8Array(pts.length), tol = (tolDeg * R) ** 2, st = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) { const d = d2(v[i], v[a], v[b]); if (d > m) { m = d; k = i; } }
    if (k > 0 && (m > tol || b - a > 60)) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function continent(pid, lo, la) {
  if (pid === 501 || pid === 5011) return 3;
  if (la < -60) return 7;
  if (lo < -25 && !(lo < -168 && la > 50)) {
    if (la < 25 && lo < -120) return 6;
    return la > 12.6 || (la > 7.5 && lo < -77.4) ? 0 : 1;
  }
  if ((la < -10 && lo > 110) || (la < 0 && lo > 130.5) || (la < 25 && lo > 144)) return 6;
  if (lo < 52.5 && la < 37.4 && (la < 12 || (lo < 34 && la < 32) || (lo < 11.6 && lo > -20) || (la < 30 && lo < 43 - (la - 12.5) * 0.58))) return 2;
  if (la > 34.5 && lo > -30 && lo < (la > 47 ? 60 : la > 41 ? 48 : 27)) return 4;
  return 5;
}
const pidList = Object.keys(Q).map(Number), pidx = new Map(pidList.map((p, i) => [p, i]));
const names = [], nidx = new Map(), P = [], coords = [];
const push = pts => { for (const [lo, la] of pts) coords.push(Math.round(lo / 180 * 32767), Math.round(la / 90 * 32767)); };
let dropped = 0;
for (const p of polys) {
  let pts = p.pts; const a = pts[0], z = pts.at(-1);
  if (a[0] === z[0] && a[1] === z[1]) pts = pts.slice(0, -1);
  const v = pts.map(vec), far = v.reduce((m, q, i) => { const d = Math.hypot(...q.map((k, j) => k - v[0][j])); return d > m[0] ? [d, i] : m; }, [0, 0]);
  if (far[0] / R < 0.12 || p.begin < 1) { dropped++; continue; }
  // split the ring at its farthest point so both halves simplify properly
  const s = [...simplify(pts.slice(0, far[1] + 1), 0.04).slice(0, -1), ...simplify([...pts.slice(far[1]), pts[0]], 0.04).slice(0, -1)];
  if (s.length < 3) { dropped++; continue; }
  if (!nidx.has(p.name)) { nidx.set(p.name, names.length); names.push(p.name); }
  const c = v.reduce((m, q) => m.map((k, i) => k + q[i]), [0, 0, 0]), n = Math.hypot(...c);
  P.push([pidx.get(p.pid), Math.min(p.begin, 9999), Math.max(p.end, 0), nidx.get(p.name), continent(p.pid, Math.atan2(c[1], c[0]) / R, Math.asin(c[2] / n) / R), s.length]);
  push(s);
}
const nCoast = coords.length;
const TYPE = { MidOceanRidge: 0, ContinentalRift: 0, SubductionZone: 1 };
const snaps = [];
for (let t = 0; t <= 1000; t += 5) {
  const S = [];
  for (const f of JSON.parse(fs.readFileSync(`${raw}/snaps/${t}.json`)).features) {
    const g = f.geometry, lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates, pr = f.properties;
    for (const l of lines) {
      const s = simplify(l, 0.12); if (s.length < 2) continue;
      S.push(pidx.get(pr.pid), TYPE[pr.type] ?? 2, pr.polarity === 'Left' ? 1 : pr.polarity === 'Right' ? -1 : 0, s.length); push(s);
    }
  }
  snaps.push(S);
}
const rot = [];
for (const p of pidList) {
  let prev = null;
  for (let q of Q[p]) { // keep neighbouring samples in the same hemisphere so interpolation takes the short way
    if (prev && q.reduce((n, k, i) => n + k * prev[i], 0) < 0) q = q.map(k => -k);
    prev = q; for (const k of q) rot.push(Math.round(k * 32767));
  }
}
const bin = Buffer.from(Int16Array.from([...rot.values()].concat([])).buffer);
const bin2 = Buffer.from(Int16Array.from(coords).buffer);
fs.writeFileSync(out + '/plates.bin', Buffer.concat([bin, bin2]));
fs.writeFileSync(out + '/plates.json', JSON.stringify({ model: 'Merdith et al. 2021', step: 5, max: 1000, plates: pidList, names, polys: P, snaps, nRot: rot.length, nCoast }));
console.log({ polys: P.length, dropped, coastPts: nCoast / 2, boundaryPts: (coords.length - nCoast) / 2, binKB: (bin.length + bin2.length) >> 10, jsonKB: fs.statSync(out + '/plates.json').size >> 10 });
