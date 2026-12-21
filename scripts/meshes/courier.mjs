// Builds the courier's skinned mesh from the fields in courier-sdf.mjs and writes it, compressed,
// into src/courier-mesh.js (so the single-file Vesper.html carries it; no fetch, works on file://).
//
//   node scripts/meshes/courier.mjs [--meshopt <dir with node_modules/meshoptimizer>] [--quick]
//
// Per part: sample the field on a grid, mesh it with surface nets, pull the vertices onto the
// surface, simplify (meshoptimizer, keeping material borders), take normals from the field's
// gradient (so folds and seams shade even where the mesh is coarse), bake ambient occlusion from
// all the parts together, drop triangles buried inside other layers, and weight the vertices to
// the skeleton (segment rules, then smoothed over the mesh). Output streams, meshopt-encoded:
//   position  uint16 x4 (xyz quantised to the bounds, w = material id)
//   normal    int8 x4   (xyz, w = occlusion 0..127)
//   joints    uint8 x4, weights uint8 x4
// meshoptimizer (MIT, Arseny Kapoulkine) is a build-time tool only; the game decodes with the
// MeshoptDecoder three.js already ships.
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PARTS, BONES, BP, MAT, M, sm, clamp, jacketZ, BAG } from './courier-sdf.mjs'

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const quick = process.argv.includes('--quick')
const mdir = arg('--meshopt') || process.env.MESHOPT_DIR
const mo = mdir ? pathToFileURL(mdir.replace(/\/?$/, '/') + 'node_modules/meshoptimizer/index.module.js').href : 'meshoptimizer'
const { MeshoptSimplifier, MeshoptEncoder } = await import(mo)
await MeshoptSimplifier.ready; await MeshoptEncoder.ready
MeshoptSimplifier.useExperimentalFeatures = true

const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]))
const { sqrt, abs, min, max, exp, hypot } = Math

/* ---------------------------------------------------------- surface nets */
function mesh(part) {
  const h = quick ? part.h * 1.8 : part.h
  const [lo, hi] = part.box
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1
  const F = new Float32Array(nx * ny * nz)
  const f = part.f
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let v = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
    if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) v = max(v, 1e-4) // closed at the box
    F[i + nx * (j + ny * k)] = v
  }
  const at = (i, j, k) => F[i + nx * (j + ny * k)]
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k)
  const pos = []
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const v8 = new Float64Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0
    for (let c = 0; c < 8; c++) { v8[c] = at(i + C[c][0], j + C[c][1], k + C[c][2]); if (v8[c] < 0) neg++ }
    if (neg === 0 || neg === 8) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of E) {
      if ((v8[a] < 0) === (v8[b] < 0)) continue
      const t = v8[a] / (v8[a] - v8[b])
      sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++
    }
    cell[cid(i, j, k)] = pos.length / 3
    pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h)
  }
  const idx = []
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j, k) < 0, b = at(i + 1, j, k) < 0
    if (a !== b) quad(cell[cid(i, j - 1, k - 1)], cell[cid(i, j, k - 1)], cell[cid(i, j, k)], cell[cid(i, j - 1, k)], b)
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = at(i, j, k) < 0, b = at(i, j + 1, k) < 0
    if (a !== b) quad(cell[cid(i - 1, j, k - 1)], cell[cid(i - 1, j, k)], cell[cid(i, j, k)], cell[cid(i, j, k - 1)], b)
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = at(i, j, k) < 0, b = at(i, j, k + 1) < 0
    if (a !== b) quad(cell[cid(i - 1, j - 1, k)], cell[cid(i, j - 1, k)], cell[cid(i, j, k)], cell[cid(i - 1, j, k)], b)
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), h }
}

const grad = (f, x, y, z, e) => {
  const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]
  const l = hypot(...g) || 1
  return [g[0] / l, g[1] / l, g[2] / l]
}

/* ---------------------------------------------------------- per part */
const all = []
let t0 = Date.now()
for (const part of PARTS) {
  const t = Date.now()
  let { pos, idx, h } = mesh(part)
  const f = part.f
  // pull vertices onto the surface
  for (let v = 0; v < pos.length / 3; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]
    for (let it = 0; it < 3; it++) {
      const d = f(x, y, z), g = grad(f, x, y, z, h * 0.25), s = clamp(d, -h * 0.6, h * 0.6)
      x -= g[0] * s; y -= g[1] * s; z -= g[2] * s
    }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z
  }
  // materials and gradient normals at the dense vertices
  const nv = pos.length / 3, mat = new Uint8Array(nv), nor = new Float32Array(nv * 3)
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]
    const g = grad(f, x, y, z, h * 0.35)
    nor.set(g, v * 3)
    f(x, y, z); mat[v] = M.m
  }
  // fix winding against the field's gradient (whole mesh: the surface-nets orientation is consistent)
  let s = 0
  for (let t3 = 0; t3 < idx.length; t3 += 3) {
    const a = idx[t3] * 3, b = idx[t3 + 1] * 3, c = idx[t3 + 2] * 3
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2]
    const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2]
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx
    s += cx * (nor[a] + nor[b] + nor[c]) + cy * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + cz * (nor[a + 2] + nor[b + 2] + nor[c + 2])
  }
  if (s < 0) for (let t3 = 0; t3 < idx.length; t3 += 3) { const q = idx[t3 + 1]; idx[t3 + 1] = idx[t3 + 2]; idx[t3 + 2] = q }
  const dense = idx.length / 3
  // simplify: lock material borders, keep normals
  const lock = new Uint8Array(nv)
  for (let t3 = 0; t3 < idx.length; t3 += 3) {
    const a = idx[t3], b = idx[t3 + 1], c = idx[t3 + 2]
    if (part.lock !== false && (mat[a] !== mat[b] || mat[b] !== mat[c] || mat[a] !== mat[c])) { lock[a] = lock[b] = lock[c] = 1 }
  }
  const target = part.tris ? part.tris * 3 : Math.floor(idx.length * 0.1 / 3) * 3
  const [sidx, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [0.35, 0.35, 0.35], lock, target, part.err ?? 0.004, ['ErrorAbsolute'])
  // compact
  const remap = new Int32Array(nv).fill(-1), P = [], Mt = [], I = []
  for (const v of sidx) {
    if (remap[v] < 0) { remap[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); Mt.push(mat[v]) }
    I.push(remap[v])
  }
  const N = []
  for (let v = 0; v < P.length / 3; v++) N.push(...grad(f, P[v * 3], P[v * 3 + 1], P[v * 3 + 2], h * 0.3))
  all.push({ part, pos: P, nor: N, mat: Mt, idx: I })
  console.log(part.name.padEnd(9), 'dense', String(dense).padStart(7), '→', String(I.length / 3).padStart(6), 'tris  err', err.toExponential(1), ((Date.now() - t) / 1000).toFixed(1) + 's')
}

/* ---------------------------------------------------------- occlusion, culling */
const fields = all.map((a) => a.part.f)
const others = (k, x, y, z) => { let d = 1; for (let i = 0; i < fields.length; i++) if (i !== k) d = min(d, fields[i](x, y, z)); return d }
const sceneD = (x, y, z) => { let d = 1; for (const f of fields) d = min(d, f(x, y, z)); return d }
for (let k = 0; k < all.length; k++) {
  const A = all[k], nv = A.pos.length / 3
  A.ao = new Float32Array(nv)
  const buried = new Uint8Array(nv)
  const margin = /sleeve|glove|boot/.test(A.part.name) ? 0.03 : A.part.name === 'trousers' ? 0.012 : 0.009
  for (let v = 0; v < nv; v++) {
    const x = A.pos[v * 3], y = A.pos[v * 3 + 1], z = A.pos[v * 3 + 2], n = A.nor.slice(v * 3, v * 3 + 3)
    // occlusion: how much closer other surfaces are than open space along the normal (IQ)
    let occ = 0, w = 1
    for (const s of [0.006, 0.016, 0.032, 0.06, 0.1]) {
      occ += w * max(0, s - sceneD(x + n[0] * s, y + n[1] * s, z + n[2] * s)); w *= 0.62
    }
    A.ao[v] = clamp(1 - occ * 9, 0, 1)
    buried[v] = others(k, x, y, z) < -margin ? 1 : 0
  }
  const I = []
  for (let t = 0; t < A.idx.length; t += 3) {
    const a = A.idx[t], b = A.idx[t + 1], c = A.idx[t + 2]
    if (!(buried[a] && buried[b] && buried[c])) I.push(a, b, c)
  }
  A.idx = I
}

/* ---------------------------------------------------------- skin weights */
function segW(rules, x, y, z) {
  const w = []
  for (const [bone, a, b, sg, rho, g] of rules) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L2 = bx * bx + by * by + bz * bz
    const t = ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / L2, L = sqrt(L2)
    const o = t < 0 ? -t * L : t > 1 ? (t - 1) * L : 0, tc = clamp(t, 0, 1)
    const d = hypot(x - a[0] - bx * tc, y - a[1] - by * tc, z - a[2] - bz * tc)
    w.push([bone, g * exp(-((o / sg) ** 2)) * exp(-((d / rho) ** 2)) + 1e-9])
  }
  return w
}
const TORSO = [
  ['hips', [0, 0.85, 0.01], [0, 1.06, 0.01], 0.06, 0.3, 1],
  ['spine', [0, 1.1, 0.01], [0, 1.26, 0.01], 0.06, 0.3, 1],
  ['chest', [0, 1.31, 0.01], [0, 1.6, 0.01], 0.055, 0.3, 1],
]
const sumW = (w) => w.reduce((s, e) => s + e[1], 0)
const normW = (w) => { const s = sumW(w); for (const e of w) e[1] /= s; return w }
const mixTo = (w, bone, k) => { normW(w); for (const e of w) e[1] *= 1 - k; w.push([bone, k]); return w }
function weights(part, x, y, z) {
  const r = part.w, ax = abs(x), sd = x > 0 ? 'R' : 'L'
  if (Array.isArray(r)) return normW(segW(r, x, y, z))
  if (r === 'jacket' || r === 'strap') {
    const w = normW(segW(TORSO, x, y, z))
    mixTo(w, 'arm' + sd, 0.6 * sm(0.115, 0.2, ax) * sm(1.3, 1.43, y))
    if (r === 'jacket') mixTo(w, 'thigh' + sd, 0.34 * sm(0.98, 0.76, y) * sm(0.0, 0.1, ax)) // the skirt follows the thigh, gently (no tearing in a run)
    if (r === 'strap') mixTo(w, 'bag', sm(0.12, 0.04, hypot(x - BAG.c[0], y - BAG.c[1] - 0.09, z - BAG.c[2])))
    return w
  }
  if (r === 'legs') {
    const rules = [['hips', [0, 0.88, 0.01], [0, 1.1, 0.01], 0.05, 0.11, 1]]
    for (const k of ['R', 'L']) rules.push(['thigh' + k, BP['thigh' + k], BP['shin' + k], 0.045, 0.11, 1], ['shin' + k, BP['shin' + k], BP['foot' + k], 0.045, 0.1, 1])
    return normW(segW(rules, x, y, z))
  }
  if (r === 'scarf') {
    const tail = y < 1.45 && z < -0.08 && x > 0.05 ? sm(1.45, 1.43, y) : 0
    const w = [['neck', sm(1.47, 1.52, y) * 0.6 + 1e-6], ['chest', 1 - sm(1.47, 1.52, y) * 0.6]]
    normW(w)
    if (tail > 0) { const b = sm(1.43, 1.395, y); mixTo(w, 'scarfA', tail * (1 - b)); mixTo(w, 'scarfB', tail * b) }
    return w
  }
  if (r === 'cape') {
    // the roll rides on the chest through capeA; the loose corner swings on capeB
    const flap = sm(-0.11, -0.13, x) * sm(1.3, 1.27, y)
    return normW([['capeA', 1 - flap + 1e-6], ['capeB', flap]])
  }
  throw new Error('rule ' + r)
}

const out = { pos: [], nor: [], mat: [], ao: [], j: [], w: [], idx: [] }
const partRanges = []
for (const A of all) {
  const nv = A.pos.length / 3, base = out.pos.length / 3
  // weights, then smoothed over the mesh's neighbours (3 passes)
  let W = []
  for (let v = 0; v < nv; v++) {
    const m = new Map()
    for (const [b, x] of weights(A.part, A.pos[v * 3], A.pos[v * 3 + 1], A.pos[v * 3 + 2])) m.set(b, (m.get(b) || 0) + x)
    W.push(m)
  }
  const nb = Array.from({ length: nv }, () => new Set())
  for (let t = 0; t < A.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = A.idx[t + e], b = A.idx[t + (e + 1) % 3]; nb[a].add(b); nb[b].add(a) }
  for (let pass = 0; pass < (A.part.smooth ?? 3); pass++) {
    W = W.map((m, v) => {
      const r = new Map(m); for (const [b, x] of r) r.set(b, x * 0.5)
      const k = 0.5 / max(1, nb[v].size)
      for (const u of nb[v]) for (const [b, x] of W[u]) r.set(b, (r.get(b) || 0) + x * k)
      return r
    })
  }
  for (let v = 0; v < nv; v++) {
    const top = [...W[v].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const s = top.reduce((q, e) => q + e[1], 0)
    let q = top.map((e) => Math.round((e[1] / s) * 255)), d = 255 - q.reduce((a, b) => a + b, 0)
    q[0] += d
    while (top.length < 4) { top.push([top[0][0], 0]); q.push(0) }
    out.j.push(...top.map((e) => BI[e[0]])); out.w.push(...q)
    out.pos.push(A.pos[v * 3], A.pos[v * 3 + 1], A.pos[v * 3 + 2])
    out.nor.push(A.nor[v * 3], A.nor[v * 3 + 1], A.nor[v * 3 + 2])
    out.mat.push(A.mat[v]); out.ao.push(A.ao[v])
  }
  partRanges.push([A.part.name, out.idx.length / 3, A.idx.length / 3])
  for (const i of A.idx) out.idx.push(base + i)
}

/* ---------------------------------------------------------- vertex order */
// meshopt's cache and fetch order: smaller after encoding, faster to draw
{
  const idx32 = new Uint32Array(out.idx)
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx32, true, false)
  const n = out.pos.length / 3, perm = (arr, k) => {
    const r = new Array(unique * k)
    for (let v = 0; v < n; v++) if (remap[v] !== 0xffffffff) for (let c = 0; c < k; c++) r[remap[v] * k + c] = arr[v * k + c]
    return r
  }
  out.pos = perm(out.pos, 3); out.nor = perm(out.nor, 3); out.mat = perm(out.mat, 1); out.ao = perm(out.ao, 1); out.j = perm(out.j, 4); out.w = perm(out.w, 4)
  out.idx = Array.from(idx32)
}
/* ---------------------------------------------------------- encode */
const nv = out.pos.length / 3, ni = out.idx.length
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
for (let v = 0; v < nv; v++) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], out.pos[v * 3 + c]); hi[c] = max(hi[c], out.pos[v * 3 + c]) }
const P16 = new Uint16Array(nv * 4), N8 = new Int8Array(nv * 4), J8 = new Uint8Array(nv * 4), W8 = new Uint8Array(nv * 4)
for (let v = 0; v < nv; v++) {
  for (let c = 0; c < 3; c++) P16[v * 4 + c] = Math.round(((out.pos[v * 3 + c] - lo[c]) / (hi[c] - lo[c])) * 65535)
  P16[v * 4 + 3] = out.mat[v]
  for (let c = 0; c < 3; c++) N8[v * 4 + c] = Math.round(out.nor[v * 3 + c] * 127)
  N8[v * 4 + 3] = Math.round(out.ao[v] * 127)
  for (let c = 0; c < 4; c++) { J8[v * 4 + c] = out.j[v * 4 + c]; W8[v * 4 + c] = out.w[v * 4 + c] }
}
if (nv > 65535) throw new Error('too many vertices for uint16 indices: ' + nv)
const enc = (a, size) => Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(a.buffer), nv, size)).toString('base64')
const body = {
  count: nv, icount: ni, lo, hi,
  bones: BONES,
  mats: MAT,
  parts: partRanges,
  pos: enc(P16, 8), nor: enc(N8, 4), joints: enc(J8, 4), weights: enc(W8, 4),
  index: Buffer.from(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint16Array(out.idx).buffer), ni, 2)).toString('base64'),
}
const js = `// GENERATED by scripts/meshes/courier.mjs — do not edit. The courier's skinned mesh (${nv} vertices,
// ${ni / 3} triangles), meshopt-encoded. Decoded by src/courier-body.js.
export const COURIER_MESH = ${JSON.stringify(body)}
`
const dst = fileURLToPath(new URL('../../src/courier-mesh.js', import.meta.url))
writeFileSync(dst, js)
console.log('vertices', nv, 'triangles', ni / 3, 'bytes', js.length, 'total', ((Date.now() - t0) / 1000).toFixed(1) + 's')
