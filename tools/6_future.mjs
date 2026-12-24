// Usage: node 6_future.mjs RAW_DIR   (after 3_pack; RAW_DIR has dl_pmodel/PALEOMAP_*)
// Scotese's forecast to 250 million years ahead, for the Merdith plates: each takes the motion of the PALEOMAP plate that covers most of it today.
// Writes data/future.bin: Int16 quaternions (w,x,y,z), 51 samples (0 to 250, every 5) per plate, in plates.json order.
import fs from 'node:fs';
import path from 'node:path';
import { vec, plate, polys, winding } from './paleomap.mjs';
const data = path.join(import.meta.dirname, '../data'), M = JSON.parse(fs.readFileSync(data + '/plates.json')), b = fs.readFileSync(data + '/plates.bin'), I = new Int16Array(b.buffer, b.byteOffset, b.length / 2), R = Math.PI / 180;
const at0 = polys.filter(p => p.begin >= 0), under = v => { let k = null; for (const p of at0) if ((!k || p.begin > k.begin) && winding(p, v)) k = p; return k?.pid; };
let at = M.nRot; const share = new Map();
for (const [p, , end, , , n] of M.polys) {
  const lo = [], la = []; for (let k = 0; k < n; k++, at += 2) { lo.push(I[at] / 32767 * 180); la.push(I[at + 1] / 32767 * 90); }
  if (end > 0) continue;
  // sample the outline on a grid; weight by area
  const ring = lo.map((x, i) => vec(x, la[i])), c = ring.reduce((s, v) => s.map((k, i) => k + v[i]), [0, 0, 0]), L = Math.hypot(...c), C = c.map(k => k / L);
  const poly = { ring, C, near: Math.min(...ring.map(v => v[0]*C[0]+v[1]*C[1]+v[2]*C[2])) - .01 }, votes = []; const wide = Math.max(...lo) - Math.min(...lo) > 180;
  for (let y = Math.floor(Math.min(...la)); y <= Math.max(...la); y += 2) for (let x = wide ? -180 : Math.floor(Math.min(...lo)); x <= (wide ? 180 : Math.max(...lo)); x += 2) { const v = vec(x + .01, Math.max(-89.9, Math.min(89.9, y + .01))); if (winding(poly, v)) votes.push([v, Math.cos(y * R) || .01]); }
  if (!votes.length) votes.push([C, .1]);
  for (const [v, w] of votes) { const q = under(v); if (!q) continue; if (!share.has(p)) share.set(p, new Map()); share.get(p).set(q, (share.get(p).get(q) ?? 0) + w); }
}
const out = new Int16Array(M.plates.length * 51 * 4); let agree = 0, total = 0, none = 0; const split = [];
M.plates.forEach((pid, p) => {
  const s = [...(share.get(p) ?? [])].filter(([q]) => plate(q, -250)).sort((a, b) => b[1] - a[1]), sum = s.reduce((n, k) => n + k[1], 0); let prev = [1, 0, 0, 0];
  if (s.length) { agree += s[0][1]; total += sum; if (sum - s[0][1] > 40) split.push(`${pid}: ` + s.slice(0, 4).map(k => k[0] + ' ' + Math.round(k[1] / sum * 100) + '%').join(', ')); } else none++;
  for (let k = 0; k <= 50; k++) { let q = s.length ? plate(s[0][0], -k * 5) : [1, 0, 0, 0]; if (q.reduce((n, v, i) => n + v * prev[i], 0) < 0) q = q.map(v => -v); prev = q; q.forEach((v, i) => out[(p * 51 + k) * 4 + i] = Math.round(v * 32767)); }
});
fs.writeFileSync(data + '/future.bin', Buffer.from(out.buffer));
console.log('land moving with its own forecast plate:', (agree / total * 100).toFixed(1) + '%', '| plates with no land today', none, '\nlargest splits:\n' + split.join('\n'));
