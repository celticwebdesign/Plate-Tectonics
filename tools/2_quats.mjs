// Usage: node 2_quats.mjs RAW_DIR — absolute rotation (w,x,y,z) of every plate at 5 Myr steps.
import fs from 'node:fs';
const raw = process.argv[2], pids = fs.readFileSync(raw + '/pids.txt', 'utf8').trim().split('\n');
const times = Array.from({ length: 201 }, (_, i) => i * 5), jobs = [], out = {};
for (let i = 0; i < pids.length; i += 40) jobs.push(pids.slice(i, i + 40));
async function worker() {
  for (let j; (j = jobs.pop());) {
    const u = `https://gws.gplates.org/rotation/get_quaternions?model=MERDITH2021&times=${times}&pids=${j}`;
    let d;
    for (let a = 0; a < 3 && !d; a++) { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (r.ok) d = await r.json(); else console.log(r.status); }
    if (!d) throw new Error('failed batch ' + j);
    for (const t of times) for (const p of j) (out[p] ??= []).push(d[t.toFixed(1)]?.[p] ?? null);
  }
}
await Promise.all([1, 2, 3, 4].map(worker));
fs.writeFileSync(raw + '/quats.json', JSON.stringify(out));
const all = Object.values(out);
console.log(all.length, 'plates; missing samples', all.flat().filter(q => !q).length);
