{
const $ = id => document.getElementById(id), RAD = Math.PI / 180;
const M = JSON.parse($('meta').textContent);
const raw = Uint8Array.from(atob($('bin').textContent), c => c.charCodeAt(0));
const I16 = new Int16Array(raw.buffer), COORD = M.nRot, NP = M.plates.length, NS = M.max / M.step + 1;
const FUT = new Int16Array(Uint8Array.from(atob($('future').textContent), c => c.charCodeAt(0)).buffer), NF = FUT.length / 4 / NP; M.min = -(NF - 1) * M.step; // times below 0 are the forecast
THREE.ColorManagement.enabled = false; // colours below are plain screen values
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- maths: unit vectors with z towards the north pole, quaternions as w,x,y,z ---------- */
const vec = (lo, la) => { const c = Math.cos(la * RAD); return [c * Math.cos(lo * RAD), c * Math.sin(lo * RAD), Math.sin(la * RAD)]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const rot = (q, v) => {
  const [w, x, y, z] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
const inv = q => [q[0], -q[1], -q[2], -q[3]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
function plateQ(p, t) { // samples were made sign-continuous in the pack step
  const Q = t < 0 ? FUT : I16, N = t < 0 ? NF : NS, x = Math.abs(t) / M.step, s = Math.min(N - 2, Math.floor(x)), f = x - s, o = (p * N + s) * 4, q = [0, 0, 0, 0];
  let n = 0; for (let k = 0; k < 4; k++) { q[k] = Q[o + k] * (1 - f) + Q[o + 4 + k] * f; n += q[k] * q[k]; }
  n = Math.sqrt(n); return q.map(k => k / n);
}
const toWorld = v => new THREE.Vector3(v[0], v[2], -v[1]), toGeo = w => [w.x, -w.z, w.y];

/* ---------- unpack outlines and turn each into triangles (present-day positions; motion is rigid) ---------- */
let at = COORD;
const readLine = n => { const out = []; for (let i = 0; i < n; i++, at += 2) out.push(vec(I16[at] / 32767 * 180, I16[at + 1] / 32767 * 90)); return out; };
const polys = M.polys.map(([plate, begin, end, name, cont, n]) => ({ plate, begin, end: end || -1e4, name: M.names[name], cont, ring: readLine(n) }));
const land = { pos: [], plate: [], life: [], col: [], idx: [] };
for (const p of polys) {
  // flat equal-area projection about the outline's centre
  const c = p.c = unit(p.ring.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]], [0, 0, 0]));
  const e = p.e = unit(cross(Math.abs(c[2]) > .9 ? [1, 0, 0] : [0, 0, 1], c)), n = p.n = cross(c, e);
  p.flat = v => { const k = Math.sqrt(2 / Math.max(1e-6, 1 + dot(v, c))); return new THREE.Vector2(dot(v, e) * k, dot(v, n) * k); };
  const lift = u => { const r2 = u.x * u.x + u.y * u.y, k = Math.sqrt(Math.max(0, 1 - r2 / 4)), z = 1 - r2 / 2; return [0, 1, 2].map(i => e[i] * u.x * k + n[i] * u.y * k + c[i] * z); };
  p.uv = p.ring.map(p.flat); p.minDot = Math.min(...p.ring.map(v => dot(v, c))) - .002;
  const pts = p.uv.slice(), V = p.ring.slice(), mids = new Map();
  if (THREE.ShapeUtils.isClockWise(pts)) { pts.reverse(); V.reverse(); }
  const mid = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (!mids.has(k)) { const m = pts[a].clone().add(pts[b]).multiplyScalar(.5); pts.push(m); V.push(lift(m)); mids.set(k, pts.length - 1); } return mids.get(k); };
  const long = (a, b) => dot(V[a], V[b]) < .9962; // edges over 5 degrees are split so triangles follow the sphere
  const base = land.pos.length / 3, todo = THREE.ShapeUtils.triangulateShape(pts.slice(), []).map(t => [...t]);
  while (todo.length) {
    let [a, b, d] = todo.pop();
    if (long(a, b)) { const m = mid(a, b); todo.push([a, m, d], [m, b, d]); }
    else if (long(b, d)) { const m = mid(b, d); todo.push([b, m, a], [m, d, a]); }
    else if (long(d, a)) { const m = mid(d, a); todo.push([d, m, b], [m, a, b]); }
    else land.idx.push(base + a, base + b, base + d);
  }
  const col = new THREE.Color(CONT_COL[p.cont]);
  for (const v of V) { land.pos.push(...v); land.plate.push(p.plate); land.life.push(p.begin, p.end); land.col.push(col.r, col.g, col.b); }
}
const snapLines = M.snaps.map(S => { const out = []; for (let i = 0; i < S.length; i += 4) out.push({ plate: S[i], type: S[i + 1], pol: S[i + 2], pts: readLine(S[i + 3]) }); return out; });

/* ---------- scene ---------- */
const stage = $('stage'), canvas = $('globe');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
catch (err) { $('fail').hidden = false; $('fail').textContent = 'The globe needs WebGL, which this browser has switched off or does not support.'; throw err; }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
const orbit = new OrbitControls(cam, canvas);
Object.assign(orbit, { enablePan: false, enableDamping: !calm, dampingFactor: .08, minDistance: 1.6, maxDistance: 7, rotateSpeed: .55 });
const tex = () => { const t = new THREE.DataTexture(new Float32Array((NP + 1) * 4), NP + 1, 1, THREE.RGBAFormat, THREE.FloatType); t.image.data.set([0, 0, 0, 1], NP * 4); return t; };
const qNow = tex(), qRel = tex(); // slot NP is "does not move"
const U = { time: { value: 0 }, res: { value: new THREE.Vector2() }, dpr: { value: 1 }, byCont: { value: 1 }, show: { value: new THREE.Vector4(1, 1, 1, 1) }, relief: { value: null }, rl: { value: new THREE.Vector2(0, 0) } }; // rl: which height map, how strongly shown
const RW = 360, RH = 181, RMAX = 540; // height maps: 1 degree grid, 5 million year steps back to 540
const GL = `
uniform highp sampler2D quats; uniform float time;
vec3 turn(vec3 v, float p){ vec4 q = texelFetch(quats, ivec2(int(p + .5), 0), 0); vec3 r = v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); return vec3(r.x, r.z, -r.y); }`;
// Everything sits on the sphere, so there is no depth buffer: layers draw in order and the far side is discarded.
const FAR = 'if (dot(vP, cameraPosition) < 1.) discard;';
const mat = (q, vertexShader, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, quats: { value: q }, ...extra }, vertexShader: GL + vertexShader, fragmentShader: 'uniform float time;\n' + fragmentShader, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide });
const LIGHT = 'float lit(vec3 n){ vec3 f = normalize(cameraPosition), r = normalize(cross(vec3(0.,1.,0.), f)), u = cross(f, r); return .5 + .5 * dot(n, normalize(f * 1. - r * .55 + u * .6)); }';
const SURFACE = `uniform highp sampler2DArray relief; uniform vec2 rl;
  float metres(vec3 o){ vec3 n = normalize(o); vec2 uv = vec2((degrees(atan(n.y, n.x)) + 180.5) / 360., (degrees(asin(clamp(n.z, -1., 1.))) + 90.5) / 181.);
    float k = floor(rl.x), s = (mix(texture(relief, vec3(uv, k)).r, texture(relief, vec3(uv, min(k + 1., 108.))).r, rl.x - k) * 255. - 127.5) / 126.; return sign(s) * s * s * 6000.; }
  vec4 surface(vec3 o, vec3 p, vec3 ground){ float e = metres(o);
    vec2 slope = vec2(dFdx(e) / max(1e-6, length(dFdx(p))), dFdy(e) / max(1e-6, length(dFdy(p))));
    vec3 hill = mix(mix(ground, vec3(.47,.33,.22), .8 * smoothstep(600., 2000., e)), vec3(.98,.95,.89), smoothstep(2300., 4200., e)) * (1. + clamp(dot(slope, vec2(1., -1.)) * 5e-6, -.28, .22));
    vec3 sea = mix(vec3(.20,.47,.55), vec3(.42,.72,.75), smoothstep(-400., 0., e));
    float w = clamp(fwidth(e), 1., 60.), shore = smoothstep(-w, w, e); // never 0: smoothstep is undefined there and some drivers draw flat sea floor as land
    return vec4(mix(sea, hill, shore), max(shore, .92 * smoothstep(-2400., -300., e))); }`;
const add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); return o; };

add(new THREE.SphereGeometry(1, 128, 64), new THREE.ShaderMaterial({
  uniforms: U, side: THREE.FrontSide, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 vP; ${LIGHT}
  float rule(float a, float step_){ float d = abs(fract(a / step_ + .5) - .5) * step_; return 1. - smoothstep(0., 1.5 * fwidth(a), d); }
  void main(){ vec3 n = normalize(vP); float la = degrees(asin(n.y)), lo = degrees(atan(-n.z, n.x));
    vec3 c = mix(vec3(.02,.10,.16), vec3(.09,.33,.42), pow(lit(n), 1.6));
    float g = max(rule(la, 30.) * step(abs(la), 80.), abs(lo) > 178. || abs(la) > 80. ? 0. : rule(lo, 30.));
    c += .075 * g + .13 * (1. - smoothstep(0., 1.6 * fwidth(la), abs(la)));
    gl_FragColor = vec4(c, 1.); }`,
}), 0);

const lg = new THREE.BufferGeometry();
const attr = (g, n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
attr(lg, 'position', land.pos, 3); attr(lg, 'plate', land.plate, 1); attr(lg, 'life', land.life, 2); attr(lg, 'col', land.col, 3); lg.setIndex(land.idx);
add(lg, mat(qNow, `attribute float plate; attribute vec2 life; attribute vec3 col; varying vec3 vP, vC, vO;
  void main(){ vP = turn(position, plate); vC = col; vO = position; gl_Position = time > life.x || time < life.y ? vec4(2.,2.,2.,1.) : projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
`uniform float byCont; varying vec3 vP, vC, vO; ${LIGHT} ${SURFACE}
  float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
  void main(){ ${FAR} float g = noise(vO * 9.) * .6 + noise(vO * 26.) * .4;
    vec4 c = vec4(mix(vec3(.80,.76,.62), vC, byCont) * (.88 + .2 * g), 1.);
    if (rl.y > 0.) c = mix(c, surface(vO, vP, c.rgb), rl.y);
    gl_FragColor = vec4(c.rgb * mix(.42, 1.06, smoothstep(.1, .95, lit(normalize(vP)))), c.a); }`), 1);

/* ---------- ancient shorelines: heights stored at each rock's present-day position, so they ride the plates too ---------- */
let heights = null;
async function loadRelief() {
  const z = Uint8Array.from(atob($('relief').textContent), c => c.charCodeAt(0));
  const b = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const [n, np, nc] = new Int32Array(b, 0, 3), pts = new Int32Array(b, 12, np), cells = new Int32Array(b, 12 + np * 4, nc * 2), step = new Uint8Array(b, 12 + np * 4 + nc * 8);
  heights = new Uint8Array(n * RW * RH);
  for (let k = 0; k < n; k++) for (let j = 0; j < np; j++) heights[k * RW * RH + pts[j]] = (k ? heights[(k - 1) * RW * RH + pts[j]] : 0) + step[k * np + j];
  const t = new THREE.DataArrayTexture(heights, RW, RH, n);
  Object.assign(t, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true }); U.relief.value = t;
  // the shelf beyond today's coastline, carried by the nearest piece of land
  const s = { pos: [], plate: [], life: [], col: [], idx: [] };
  for (let i = 0; i < nc; i++) {
    const la = Math.floor(cells[i * 2] / RW) - 90, lo = cells[i * 2] % RW - 180, p = polys[cells[i * 2 + 1]], c = new THREE.Color(CONT_COL[p.cont]), o = i * 4;
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { s.pos.push(...vec(lo + x, la + y)); s.plate.push(p.plate); s.life.push(p.begin, p.end); s.col.push(c.r, c.g, c.b); }
    s.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry(); attr(g, 'position', s.pos, 3); attr(g, 'plate', s.plate, 1); attr(g, 'life', s.life, 2); attr(g, 'col', s.col, 3); g.setIndex(s.idx);
  add(g, mat(qNow, `attribute float plate; attribute vec2 life; attribute vec3 col; uniform vec2 rl; varying vec3 vP, vC, vO;
  void main(){ vP = turn(position, plate); vC = col; vO = position; gl_Position = rl.y <= 0. || time > life.x || time < life.y ? vec4(2.,2.,2.,1.) : projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  `uniform float byCont; varying vec3 vP, vC, vO; ${LIGHT} ${SURFACE}
  void main(){ ${FAR} vec4 c = surface(vO, vP, mix(vec3(.80,.76,.62), vC, byCont) * .98); gl_FragColor = vec4(c.rgb * mix(.42, 1.06, smoothstep(.1, .95, lit(normalize(vP)))), c.a * rl.y); }`), .5);
  setTime(time, true);
}
function heightAt(v, t) { // metres above sea level at time t of a present-day position
  if (!heights || t > RMAX || t < 0) return null;
  const at = (Math.round(Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD) + 90) * RW + (Math.round(Math.atan2(v[1], v[0]) / RAD) + 180) % RW, h = heights[Math.round(t / 5) * RW * RH + at], s = (h - 127.5) / 126;
  return h ? Math.sign(s) * s * s * 6000 : null;
}

/* Lines are screen-space ribbons so they keep a constant width. */
function lineGeo(lines) { // {pts, plate, type, life}
  const a = [], b = [], info = [], life = [];
  for (const l of lines) for (let i = 0; i + 1 < l.pts.length; i++) { a.push(...l.pts[i]); b.push(...l.pts[i + 1]); info.push(l.plate, l.type); life.push(...(l.life || [1e5, 0])); }
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = info.length / 2;
  attr(g, 'position', [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3); g.setIndex([0, 1, 2, 0, 2, 3]);
  const ia = (n, d, s) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(d), s));
  ia('a', a, 3); ia('b', b, 3); ia('info', info, 2); ia('life', life, 2); return g;
}
const lineMat = q => mat(q, `attribute vec3 a, b; attribute vec2 info, life; uniform vec2 res; uniform float dpr; uniform vec4 show; varying vec3 vP; varying vec4 vC;
  void main(){ vec3 A = turn(a, info.x), B = turn(b, info.x); int k = int(info.y + .5);
    vec4 ca = projectionMatrix * viewMatrix * vec4(A, 1.), cb = projectionMatrix * viewMatrix * vec4(B, 1.);
    float w = k == 0 ? 3.2 : k == 1 ? 2.6 : k == 2 ? 1.3 : k == 3 ? .9 : 2.6;
    vC = k == 0 ? vec4(1.,.48,.24,1.) : k == 1 ? vec4(1.) : k == 2 ? vec4(.53,.77,.82,.9) : k == 3 ? vec4(.05,.12,.15,.42) : vec4(.84,.13,.17,1.);
    bool off = time > life.x || time < life.y || (k < 3 && show[k] < .5);
    vec2 d = (cb.xy / cb.w - ca.xy / ca.w) * res; d = length(d) < 1e-4 ? vec2(1., 0.) : normalize(d);
    vec4 c = position.x < .5 ? ca : cb; vP = position.x < .5 ? A : B;
    c.xy += (vec2(-d.y, d.x) * position.y + d * (position.x * 2. - 1.) * .5) * w * dpr / res * c.w;
    gl_Position = off ? vec4(2.,2.,2.,1.) : c; }`,
  `varying vec3 vP; varying vec4 vC; void main(){ ${FAR} gl_FragColor = vC; }`);
add(lineGeo(polys.map(p => ({ pts: [...p.ring, p.ring[0]], plate: p.plate, type: 3, life: [p.begin, p.end] }))), lineMat(qNow), 2);
const bounds = add(new THREE.BufferGeometry(), lineMat(qRel), 3);
const teeth = add(new THREE.BufferGeometry(), mat(qRel, `attribute float plate; uniform vec4 show; varying vec3 vP; void main(){ vP = turn(position, plate); gl_Position = show.y < .5 ? vec4(2.,2.,2.,1.) : projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  `varying vec3 vP; void main(){ ${FAR} gl_FragColor = vec4(1.); }`), 4);
const trail = add(new THREE.BufferGeometry(), lineMat(qNow), 5); trail.visible = false;

function teethGeo(lines) { // triangles point towards the overriding plate
  const pos = [], plate = [], gap = 2.1 * RAD, half = .5 * RAD, tall = .95 * RAD;
  for (const l of lines) {
    if (l.type !== 1 || !l.pol) continue;
    let run = gap / 2;
    for (let i = 0; i + 1 < l.pts.length; i++) {
      const a = l.pts[i], b = l.pts[i + 1], len = Math.acos(Math.min(1, dot(a, b)));
      while (run < len) {
        const p = unit(mix(a, b, run / len)), d = unit(mix(a, b, 1).map((k, j) => b[j] - a[j])), side = cross(p, d);
        for (const [u, v] of [[-half, 0], [half, 0], [0, tall * l.pol]]) { pos.push(...unit(p.map((k, j) => k + d[j] * u + side[j] * v))); plate.push(l.plate); }
        run += gap;
      }
      run -= len;
    }
  }
  const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'plate', plate, 1); return g;
}
const cache = []; let snap = -1;

/* ---------- time ---------- */
let time = 0, dir = 0, dirty = true, fly = null, dragging = false, place = null, lastEv = null, seen = '';
const period = t => PERIODS.findLast(p => t <= p[1]) || PERIODS[0];
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const inkOn = h => (lum(h) + .05) / .058 > 1.05 / (lum(h) + .05) ? '#10181c' : '#ffffff';

function setTime(t, fromScrub) {
  time = Math.max(M.min, Math.min(M.max, t)); dirty = true; U.time.value = time;
  U.rl.value.set(Math.max(0, Math.min(RMAX, time)) / 5, heights && $('lRelief').checked ? Math.max(0, Math.min(1, (RMAX + 10 - time) / 10)) : 0);
  const s = Math.round(time / M.step), tk = s * M.step;
  for (let p = 0; p < NP; p++) {
    const q = plateQ(p, time), r = mul(q, inv(plateQ(p, tk))); // boundaries ride their plate between samples
    qNow.image.data.set([q[1], q[2], q[3], q[0]], p * 4); qRel.image.data.set([r[1], r[2], r[3], r[0]], p * 4);
  }
  qNow.needsUpdate = qRel.needsUpdate = true;
  bounds.visible = teeth.visible = time >= 0; // nobody publishes where future boundaries will run
  if (s !== snap && s >= 0) { snap = s; const c = cache[s] ??= [lineGeo(snapLines[s]), teethGeo(snapLines[s])]; [bounds.geometry, teeth.geometry] = c; }
  const shown = Math.round(time);
  $('ageN').textContent = shown === 0 ? 'Now' : Math.abs(shown); $('ageU').textContent = shown === 0 ? 'the present day' : shown < 0 ? 'million years from now' : 'million years ago';
  if (!fromScrub) $('scrub').value = -time;
  $('scrub').setAttribute('aria-valuetext', Math.abs(shown) + (shown < 0 ? ' million years from now' : ' million years ago'));
  const p = period(time);
  if (p[0] !== seen) {
    seen = p[0]; $('period').textContent = p[0]; $('life').textContent = p[3];
    document.documentElement.style.setProperty('--period', p[2]); document.documentElement.style.setProperty('--on', inkOn(p[2]));
  }
  showEvent(EVENTS.reduce((b, e) => Math.abs(e.t - time) < Math.abs(b.t - time) ? e : b)); showPlace(); showGap();
}
function showEvent(e) {
  $('evOlder').disabled = time >= EVENTS.at(-1).t; $('evNewer').disabled = time <= EVENTS[0].t;
  if (e === lastEv) return; lastEv = e;
  $('evTitle').textContent = !e.t ? e.title : e.t < 0 ? `${e.title}, ${-e.t} million years from now` : `${e.title}, ${e.t} million years ago`; $('evText').textContent = e.text;
  [...$('marks').children].forEach((b, i) => b.classList.toggle('on', EVENTS[i] === e));
}
function play(d) {
  dir = d; if (d > 0 && time >= M.max) setTime(M.min); if (d < 0 && time <= M.min) setTime(M.max);
  for (const [id, k, name] of [['back', 1, 'Back in time'], ['fwd', -1, 'Forward']]) { // dir +1 = growing age
    const on = dir === k; $(id).setAttribute('aria-pressed', on);
    [...$(id).childNodes].find(n => n.nodeType === 3).textContent = on ? 'Pause' : name;
    $(id).querySelector('path').setAttribute('d', on ? 'M4 3h4v14H4zM12 3h4v14h-4z' : k > 0 ? 'M15 3v14L4 10z' : 'M5 3v14l11-7z');
  }
}
let lastDir = 1;
const toggle = d => { if (dir === d) { lastDir = d; play(0); } else play(d); };
let glide = null;
function goTo(e) { const a = anchors.get(e); travel(e.t, a ? rot(plateQ(a.plate, e.t), a.v) : null); }
function travel(t, to) { // move through time rather than cutting to it
  play(0);
  if (calm) { setTime(t); if (to) aim(to); return; }
  glide = { from: time, to: t, k: 0, len: 900 + Math.min(1600, Math.abs(t - time) * 5) }; if (to) fly = { to, k: 0 };
}

/* ---------- places ---------- */
const inside = (p, v) => {
  if (dot(v, p.c) < p.minDot) return false;
  const u = p.flat(v); let r = false;
  for (let i = 0, j = p.uv.length - 1; i < p.uv.length; j = i++) { const a = p.uv[i], b = p.uv[j]; if ((a.y > u.y) !== (b.y > u.y) && u.x < (b.x - a.x) * (u.y - a.y) / (b.y - a.y) + a.x) r = !r; }
  return r;
};
const alive = (p, t) => t <= p.begin && t >= p.end;
function landAt(v, t) { // v is a position at time t
  for (let i = polys.length - 1; i >= 0; i--) { const p = polys[i]; if (!alive(p, t)) continue; const h = rot(inv(plateQ(p.plate, t)), v); if (inside(p, h)) return { poly: p, v: h }; }
  return null;
}
function anchor(lo, la) { // present-day place → the piece of land it belongs to (nearest if just offshore)
  const v = vec(lo, la), hit = landAt(v, 0); let p = hit?.poly;
  if (!p) { let m = -2; for (const q of polys) if (alive(q, 0)) for (const w of q.ring) { const d = dot(w, v); if (d > m) { m = d; p = q; } } }
  return { v, plate: p.plate, poly: p };
}
const anchors = new Map([...EVENTS.map(e => [e, anchor(...e.look)]), ...NAMES.map(n => [n, anchor(...n.at)]), ...SUPER.map(s => [s, anchor(...s[3])])]);
const CX = 300 / (M.max - M.min);
const latOf = v => Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD;
function follow(a, label) {
  place = a && { ...a, label }; $('track').hidden = !a; trail.visible = !!a; dirty = true;
  if (!a) { $('place').value = ''; return; }
  const old = Math.min(M.max, a.poly.begin), pts = []; for (let t = M.min; t <= old; t += 5) pts.push(rot(plateQ(a.plate, t), a.v));
  trail.geometry.dispose(); trail.geometry = lineGeo([{ pts, plate: NP, type: 4 }]);
  $('where').textContent = label;
  const X = t => (M.max - t) * CX, Y = la => 48 - la * .42;
  $('chart').innerHTML = `<g stroke="currentColor" stroke-opacity=".45">${[60, 0, -60].map(l => `<path d="M0 ${Y(l)}H300" ${l ? 'stroke-dasharray="2 4"' : ''}/>`).join('')}</g><polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((v, i) => X(M.min + i * 5) + ',' + Y(latOf(v)).toFixed(1)).join(' ')}"/><line id="cur" y1="4" y2="92" stroke="currentColor" stroke-width="1.5"/><circle id="dot" r="5" fill="#d5202a" stroke="#fff" stroke-width="2"/><text x="2" y="${Y(60) - 4}">60° N</text><text x="2" y="${Y(0) - 4}">Equator</text><text x="2" y="${Y(-60) - 4}">60° S</text>`;
  showPlace();
}
const ground = e => e === null ? '' : e < -1000 ? ' The maps place it in deep water.' : e < 0 ? ' The maps place it under a shallow sea.' : e > 1500 ? ` The maps place it in mountains, roughly ${(Math.round(e / 500) * 500).toLocaleString('en-GB')} metres up.` : ' The maps place it on dry land.';
function showPlace() {
  if (!place) return;
  const v = rot(plateQ(place.plate, time), place.v), la = latOf(v), young = time > place.poly.begin;
  const a = Math.max(M.min, time < 0 ? Math.min(-5, time - 2.5) : time - 2.5 < 0 ? 0 : time - 2.5), b = Math.min(M.max, a + 5), d = Math.acos(Math.min(1, dot(rot(plateQ(place.plate, a), place.v), rot(plateQ(place.plate, b), place.v))));
  const zone = Math.abs(la) < 23.4 ? 'in the tropics' : Math.abs(la) > 66.6 ? 'in the polar zone' : 'in the mid-latitudes';
  $('stats').textContent = young ? `This land formed about ${Math.round(place.poly.begin)} million years ago, so it is not on the map yet.` : `${Math.round(Math.abs(la))}° ${la < 0 ? 'south' : 'north'}, ${zone}. ${time < 0 ? 'Forecast to move' : 'Moving'} about ${(d * 6371e5 / ((b - a) * 1e6)).toFixed(1)} cm a year.${ground(time < 2.5 ? null : heightAt(place.v, time))}`;
  const x = (M.max - time) * CX; $('cur').setAttribute('x1', x); $('cur').setAttribute('x2', x); $('dot').setAttribute('cx', x); $('dot').setAttribute('cy', 48 - la * .42); $('dot').style.display = young ? 'none' : '';
}

/* ---------- fossils ---------- */
let fossil = null;
const siteAt = (s, t) => rot(plateQ(s.a.plate, t), s.a.v);
function showFossil(f) {
  if (fossil) for (const s of fossil.pins) { s.dot.remove(); s.el.remove(); }
  fossil = f ? { ...f, pins: f.sites.map(([n, lo, la]) => ({ n, a: anchor(lo, la), dot: mk('', 'dot'), el: mk(n, 'site') })) } : null;
  $('found').hidden = !f; $('fossil').value = f ? f.id : ''; dirty = true; if (!f) return;
  $('foText').textContent = `${f.n} was ${f.what}. ${f.text}`; showGap();
}
function showGap() {
  if (!fossil) return;
  const [a, b] = fossil.pins, km = Math.round(Math.acos(Math.max(-1, Math.min(1, dot(siteAt(a, time), siteAt(b, time))))) * 63.71) * 100, n = Math.round(time);
  $('foGap').textContent = `The finds in ${a.n} and ${b.n} are ${km.toLocaleString('en-GB')} km apart ${n === 0 ? 'today' : n < 0 ? 'in this forecast' : 'at this date'}.`;
  $('foGo').textContent = Math.abs(time - fossil.t) < 1 ? 'Spread them to today' : `Go to ${fossil.t} million years ago`;
}
function visitFossil(t) { const m = fossil.pins.reduce((s, p) => { const v = siteAt(p, t); return [s[0] + v[0], s[1] + v[1], s[2] + v[2]]; }, [0, 0, 0]); $('lock').checked = false; if (innerWidth <= 1000) $('when').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); travel(t, unit(m)); }

/* ---------- labels ---------- */
const mk = (text, cls) => { const s = document.createElement('span'); s.textContent = text; if (cls) s.className = cls; $('labels').append(s); return s; };
const tags = NAMES.map(n => ({ n, el: mk(n.n), w: 0 })), sup = mk('', 'super'), pin = mk('', 'pin');
sup.style.fontSize = '24px';
function put(el, v, on, centre, taken) {
  const w = toWorld(v), face = w.dot(cam.position) - 1; w.project(cam);
  const W = stage.clientWidth, H = stage.clientHeight, x = (w.x + 1) / 2 * W, y = (1 - w.y) / 2 * H, hw = el.offsetWidth / 2, hh = el.offsetHeight / 2;
  let ok = on && face > .25;
  if (ok && taken) { const mx = centre ? x : x + hw; ok = !taken.some(r => Math.abs(r[0] - mx) < r[2] + hw + 4 && Math.abs(r[1] - y) < r[3] + hh + 2); if (ok) taken.push([mx, y, hw, hh]); }
  el.style.visibility = ok ? 'visible' : 'hidden'; el.style.transform = `translate(${x - (centre ? hw : 0)}px,${y - hh}px)`;
}
const onScreen = v => { const w = toWorld(v).project(cam); return [(w.x + 1) / 2 * stage.clientWidth, (1 - w.y) / 2 * stage.clientHeight]; };
function labels() {
  const on = $('lNames').checked, taken = [];
  if (place) { if (pin.textContent !== place.label) pin.textContent = place.label; const v = rot(plateQ(place.plate, time), place.v); put(pin, v, time <= place.poly.begin, false, taken); } else pin.style.visibility = 'hidden';
  if (fossil) for (const p of fossil.pins) { const v = siteAt(p, time), here = time <= p.a.poly.begin; put(p.dot, v, here, true); p.at = p.dot.style.visibility === 'visible' ? onScreen(v) : null; }
  if (fossil) for (const p of fossil.pins) { // name to the right of its dot, or to the left when that is taken
    const hw = p.el.offsetWidth / 2, hh = p.el.offsetHeight / 2, free = x => !taken.some(r => Math.abs(r[0] - x) < r[2] + hw + 2 && Math.abs(r[1] - p.at[1]) < r[3] + hh + 1) && !fossil.pins.some(o => o !== p && o.at && Math.abs(o.at[0] - x) < hw + 7 && Math.abs(o.at[1] - p.at[1]) < hh + 7);
    const x = p.at && [p.at[0] + hw, p.at[0] - hw].find(free); p.el.style.visibility = x ? 'visible' : 'hidden'; if (!x) continue;
    p.el.classList.toggle('left', x < p.at[0]); p.el.style.transform = `translate(${x - hw}px,${p.at[1] - hh}px)`; taken.push([x, p.at[1], hw, hh]);
  }
  if (fossil) for (const p of fossil.pins) if (p.at) taken.push([p.at[0], p.at[1], 8, 8]); // continent names keep clear of the dots
  const s = SUPER.find(k => time >= k[0] && time <= k[1]);
  if (s) { if (sup.textContent !== s[2]) sup.textContent = s[2]; const a = anchors.get(s); put(sup, rot(plateQ(a.plate, time), a.v), on, true, taken); } else sup.style.visibility = 'hidden';
  for (const { n, el } of tags) {
    const text = n.old && time > n.was ? n.old : n.n, a = anchors.get(n); if (el.textContent !== text) el.textContent = text;
    put(el, rot(plateQ(a.plate, time), a.v), on && time <= a.poly.begin, true, taken);
  }
}

/* ---------- camera and frame loop ---------- */
function aim(v) { const d = cam.position.length(), la = Math.max(-75, Math.min(75, latOf(v))), k = Math.hypot(v[0], v[1]) || 1, c = Math.cos(la * RAD); cam.position.copy(toWorld([v[0] / k * c, v[1] / k * c, Math.sin(la * RAD)])).multiplyScalar(d); cam.lookAt(0, 0, 0); dirty = true; }
let homeDist = 0;
function size() {
  const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h;
  const dist = 1.04 / Math.sin(Math.atan(Math.tan(15 * RAD) * Math.min(1, w / h)));
  cam.position.setLength(homeDist ? cam.position.length() * dist / homeDist : dist); homeDist = dist; orbit.maxDistance = dist * 1.6;
  cam.updateProjectionMatrix(); U.res.value.set(w * dpr, h * dpr); U.dpr.value = dpr; dirty = true;
}
let prev = 0;
const ease = k => k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, now - prev); prev = now;
  if (glide) { glide.k = Math.min(1, glide.k + dt / glide.len); setTime(glide.from + (glide.to - glide.from) * ease(glide.k)); if (glide.k === 1) glide = null; }
  else if (dir) {
    let t = time + dir * dt / 1000 * $('speed').value;
    if (t >= M.max || t <= M.min) { const end = t <= M.min ? M.min : M.max; setTime(end); play($('bounce').checked ? -dir : 0); } else setTime(t);
  }
  if (place && $('lock').checked && !dragging && time <= place.poly.begin) { const v = rot(plateQ(place.plate, time), place.v), c = unit(toGeo(cam.position)); if (dot(c, v) < .99995) aim(unit(mix(c, v, calm ? 1 : .08))); }
  else if (fly) { fly.k = Math.min(1, fly.k + dt / 1400); aim(unit(mix(unit(toGeo(cam.position)), fly.to, .02 + ease(fly.k) * .15))); if (fly.k === 1) fly = null; }
  orbit.update();
  if (dirty) { dirty = false; cam.updateMatrixWorld(); renderer.render(scene, cam); labels(); }
}
orbit.addEventListener('change', () => dirty = true);
orbit.addEventListener('start', () => { dragging = true; fly = null; }); orbit.addEventListener('end', () => dragging = false);

/* ---------- controls ---------- */
const PC = 100 / (M.max - M.min), LEFT = t => (M.max - t) * PC; $('scrub').min = -M.max; $('scrub').max = -M.min;
$('strip').innerHTML = PERIODS.map((p, i) => { const w = (p[1] - (PERIODS[i + 1]?.[1] ?? M.min)) * PC; return `<div style="width:${w}%;background:${p[2]};color:${inkOn(p[2])}" title="${p[0]}">${p[0]}</div>`; }).join('');
const fit = () => { for (const d of $('strip').children) { d.style.fontSize = ''; d.textContent = d.title; if (d.scrollWidth > d.clientWidth) { d.textContent = d.title.slice(0, 1); if (d.scrollWidth > d.clientWidth) d.textContent = ''; } } };
$('axis').innerHTML = [1000, 800, 600, 400, 200, 0, M.min].map(t => `<span style="left:${LEFT(t)}%">${t > 0 ? t + (t === 1000 ? ' million years ago' : '') : t ? '+' + -t : 'Now'}</span>`).join('');
$('marks').innerHTML = EVENTS.map((e, i) => `<button type="button" data-i="${i}" style="left:${LEFT(e.t)}%" title="${e.title}, ${e.t < 0 ? 'in ' + -e.t : e.t || 'today'}" aria-label="Go to ${e.title}"></button>`).join('');
$('marks').onclick = e => { const b = e.target.closest('button'); if (b) goTo(EVENTS[b.dataset.i]); };
$('place').insertAdjacentHTML('beforeend', PLACES.map((p, i) => `<option value="${i}">${p[0]}</option>`).join(''));
$('place').onchange = e => { const p = PLACES[e.target.value]; if (!p) return follow(null); const a = anchor(p[1], p[2]); follow(a, p[0]); if (time <= a.poly.begin) { const to = rot(plateQ(a.plate, time), a.v); calm ? aim(to) : fly = { to, k: 0 }; } };
$('clear').onclick = () => follow(null);
$('fossil').insertAdjacentHTML('beforeend', FOSSILS.map(f => `<option value="${f.id}">${f.n}, ${f.what}</option>`).join(''));
$('fossil').onchange = e => { const f = FOSSILS.find(f => f.id === e.target.value); showFossil(f); if (f) visitFossil(f.t); };
$('foGo').onclick = () => visitFossil(Math.abs(time - fossil.t) < 1 ? 0 : fossil.t); $('foClear').onclick = () => showFossil(null);
$('back').onclick = () => { glide = null; toggle(1); }; $('fwd').onclick = () => { glide = null; toggle(-1); };
$('scrub').oninput = e => { glide = null; play(0); setTime(-e.target.value, true); };
const older = () => { const e = EVENTS.find(e => e.t > time + .5); if (e) goTo(e); }, newer = () => { const e = EVENTS.findLast(e => e.t < time - .5); if (e) goTo(e); };
$('evOlder').onclick = older; $('evNewer').onclick = newer;
const flag = (id, f) => { $(id).onchange = e => { f(e.target.checked ? 1 : 0); dirty = true; }; };
flag('lRidge', v => U.show.value.x = v); flag('lSub', v => U.show.value.y = v); flag('lTrans', v => U.show.value.z = v); flag('lColour', v => U.byCont.value = v); flag('lNames', () => {}); flag('lRelief', () => setTime(time, true));
$('lock').onchange = () => { fly = null; };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('select, summary, a') || (e.key === ' ' && e.target.matches('button, input[type=checkbox]'))) return;
  if (e.target.id === 'scrub' && e.key.startsWith('Arrow')) return;
  const k = { ' ': () => { glide = null; dir ? toggle(dir) : play(lastDir); }, ArrowLeft: () => { glide = null; play(0); setTime(time + 5); }, ArrowRight: () => { glide = null; play(0); setTime(time - 5); }, ',': older, '.': newer }[e.key];
  if (k) { e.preventDefault(); k(); }
});

/* ---------- links that reopen this view: #t=time&v=lon,lat,zoom&p=lon,lat of the followed place&k=kept in view&f=fossil&off=hidden layers ---------- */
const LAYERS = ['lRelief', 'lRidge', 'lSub', 'lTrans', 'lNames', 'lColour'];
const lonOf = v => Math.atan2(v[1], v[0]) / RAD, landName = p => p.name ? `${p.name.replace(/\bWAC\b/, 'West African Craton')} (${CONT[p.cont]})` : CONT[p.cont];
function viewLink() {
  const c = unit(toGeo(cam.position)), off = LAYERS.filter(l => !$(l).checked), q = ['t=' + +time.toFixed(1), `v=${lonOf(c).toFixed(1)},${latOf(c).toFixed(1)},${(cam.position.length() / homeDist).toFixed(2)}`];
  if (place) q.push(`p=${lonOf(place.v).toFixed(2)},${latOf(place.v).toFixed(2)}`); if (place && $('lock').checked) q.push('k=1');
  if (fossil) q.push('f=' + fossil.id); if (off.length) q.push('off=' + off.map(l => l.slice(1).toLowerCase()).join(','));
  return (location.origin + location.pathname === SITE ? location.origin + location.pathname : SITE) + '#' + q.join('&');
}
function openLink() { // anything malformed is ignored
  const q = new Map(location.hash.slice(1).split('&').map(s => s.split('=')));
  const nums = (k, n) => { const a = (q.get(k) ?? '').split(','); const v = a.map(Number); return a.length === n && a.every(s => s.trim()) && v.every(Number.isFinite) ? v : null; };
  const t = nums('t', 1); if (!t) return false;
  glide = fly = null; play(0); $('lock').checked = false; setTime(t[0]);
  const off = (q.get('off') ?? '').split(','); for (const l of LAYERS) { const on = !off.includes(l.slice(1).toLowerCase()); if ($(l).checked !== on && !$(l).disabled) { $(l).checked = on; $(l).onchange({ target: $(l) }); } }
  const p = nums('p', 2), v = nums('v', 3); follow(null);
  if (p) {
    const i = PLACES.findIndex(k => Math.abs(k[1] - p[0]) < .02 && Math.abs(k[2] - p[1]) < .02), w = vec(...p), poly = i < 0 && polys.findLast(k => alive(k, time) && inside(k, w));
    if (i >= 0) { follow(anchor(PLACES[i][1], PLACES[i][2]), PLACES[i][0]); $('place').value = i; } else { const a = poly ? { v: w, plate: poly.plate, poly } : anchor(...p); follow(a, landName(a.poly)); }
    $('lock').checked = q.get('k') === '1';
  }
  showFossil(FOSSILS.find(f => f.id === q.get('f')));
  if (v) { cam.position.setLength(Math.max(orbit.minDistance, Math.min(orbit.maxDistance, homeDist * v[2]))); aim(vec(v[0], v[1])); }
  return true;
}
addEventListener('hashchange', openLink);
$('share').onclick = async () => {
  const link = viewLink(), say = $('share').firstElementChild; let ok = true; play(0); $('shareBox').hidden = true;
  try { await navigator.clipboard.writeText(link); } catch { const b = $('shareBox'); b.hidden = false; b.value = link; b.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } if (ok) b.hidden = true; }
  say.textContent = ok ? 'Link copied' : 'Copy the link below'; setTimeout(() => { say.textContent = 'Copy link to this view'; }, 2500);
};
let down = null;
canvas.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
canvas.addEventListener('click', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); cam.updateMatrixWorld();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
  const hit = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3()); if (!hit) return;
  const l = landAt(toGeo(hit), time); if (!l) return;
  $('place').value = ''; follow({ v: l.v, plate: l.poly.plate, poly: l.poly }, landName(l.poly));
});
const ro = new ResizeObserver(() => { size(); fit(); }); ro.observe(stage);

cam.position.copy(toWorld(vec(-15, 18))).setLength(4); size(); fit(); setTime(0);
globalThis.plates = { renderer, scene, cam, setTime, goTo, EVENTS, polys, get time() { return time; }, get dir() { return dir; }, landAt, vec, aim, follow, anchor, heightAt, viewLink };
loadRelief().catch(err => { console.error(err); $('lRelief').checked = false; $('lRelief').disabled = true; });
if (!openLink() && !calm) play(1);
requestAnimationFrame(frame);
}
