// The courier, sculpted as signed distance fields (build time only; see courier.mjs).
// Every garment is its own field, so layers keep their thickness and can overlap: skin, cap,
// scarf, jacket, belt, sleeves, gloves, trousers, boots, satchel and strap, the folded cape.
// Units are metres. Frame: feet on y=0, facing -Z, +X is the courier's right.
// Each field returns a distance and writes the material id of the nearest piece into M.m.

/* ------------------------------------------------------------- materials */
export const MAT = {
  skin: 0, hair: 1, eye: 2, lip: 3, jacket: 4, lining: 5, horn: 6, scarf: 7, cap: 8, capBand: 9,
  brass: 10, glass: 11, glove: 12, trousers: 13, boot: 14, sole: 15, belt: 16, iron: 17, bag: 18,
  strap: 19, cape: 20, capeLining: 21, gold: 22, shirt: 23, beard: 24,
}

/* ------------------------------------------------------------- skeleton */
// [name, parent, x, y, z] bind positions (model space).
export const BONES = (() => {
  const L = [
    ['hips', null, 0, 0.97, 0.0],
    ['spine', 'hips', 0, 1.1, 0.0],
    ['chest', 'spine', 0, 1.3, 0.0],
    ['neck', 'chest', 0, 1.49, 0.012],
    ['head', 'neck', 0, 1.575, 0.008],
    ['capeA', 'chest', 0, 1.36, 0.16],
    ['capeB', 'capeA', -0.15, 1.28, 0.2],
    ['scarfA', 'chest', 0.065, 1.455, -0.095],
    ['scarfB', 'scarfA', 0.095, 1.415, -0.11],
    ['bag', 'hips', -0.19, 1.0, 0.07],
  ]
  for (const [s, k] of [[1, 'R'], [-1, 'L']]) L.push(
    ['arm' + k, 'chest', 0.178 * s, 1.43, 0.012],
    ['fore' + k, 'arm' + k, 0.205 * s, 1.145, 0.025],
    ['hand' + k, 'fore' + k, 0.216 * s, 0.885, 0.008],
    ['fing' + k, 'hand' + k, 0.22 * s, 0.792, 0.0],
    ['thigh' + k, 'hips', 0.092 * s, 0.935, 0.0],
    ['shin' + k, 'thigh' + k, 0.096 * s, 0.51, 0.008],
    ['foot' + k, 'shin' + k, 0.098 * s, 0.088, 0.03],
    ['toe' + k, 'foot' + k, 0.098 * s, 0.024, -0.112],
  )
  return L
})()
export const BP = Object.fromEntries(BONES.map((b) => [b[0], [b[2], b[3], b[4]]]))

/* ------------------------------------------------------------- helpers */
const { sqrt, abs, min, max, sin, cos, exp, floor, hypot } = Math
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
const smax = (a, b, k) => -smin(-a, -b, k)

// value noise, 0..1
function hash3(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16
  return (h >>> 0) / 4294967295
}
export function vnoise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z)
  let fx = x - i, fy = y - j, fz = z - k
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz)
  const l = (a, b, t) => a + (b - a) * t
  return l(
    l(l(hash3(i, j, k), hash3(i + 1, j, k), fx), l(hash3(i, j + 1, k), hash3(i + 1, j + 1, k), fx), fy),
    l(l(hash3(i, j, k + 1), hash3(i + 1, j, k + 1), fx), l(hash3(i, j + 1, k + 1), hash3(i + 1, j + 1, k + 1), fx), fy), fz)
}
export const fbm = (x, y, z) => 0.55 * vnoise(x, y, z) + 0.3 * vnoise(x * 2.13 + 5.2, y * 2.13 + 1.3, z * 2.13 + 7.7) + 0.15 * vnoise(x * 4.37 + 2.1, y * 4.37 + 9.4, z * 4.37 + 3.3)

const sphere = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r
function ellip(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz
  const k0 = sqrt(px * px + py * py + pz * pz), k1 = sqrt(px * px / (rx * rx) + py * py / (ry * ry) + pz * pz / (rz * rz))
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -min(rx, ry, rz)
}
// round cone a(r1) -> b(r2) (Inigo Quilez)
function cone(x, y, z, a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]
  const l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2
  const px = x - a[0], py = y - a[1], pz = z - a[2]
  const Y = px * bx + py * by + pz * bz, Z = Y - l2
  const qx = px * l2 - bx * Y, qy = py * l2 - by * Y, qz = pz * l2 - bz * Y
  const x2 = qx * qx + qy * qy + qz * qz, y2 = Y * Y * l2, z2 = Z * Z * l2
  const k = Math.sign(rr) * rr * rr * x2
  if (Math.sign(Z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2
  if (Math.sign(Y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1
  return (sqrt(x2 * a2 * il2) + Y * rr) * il2 - r1
}
// segment parameter and distance
function seg(x, y, z, a, b) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]
  const t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1)
  return [t, hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t)]
}
// box in a frame (o origin, u v w unit axes), half sizes, rounding
function obox(x, y, z, o, u, v, w, hx, hy, hz, r) {
  const px = x - o[0], py = y - o[1], pz = z - o[2]
  const a = abs(px * u[0] + py * u[1] + pz * u[2]) - hx + r
  const b = abs(px * v[0] + py * v[1] + pz * v[2]) - hy + r
  const c = abs(px * w[0] + py * w[1] + pz * w[2]) - hz + r
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r
}
const norm = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l) }
const crossv = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
// elliptic ring (around Y) of tube radius t at height yc
function ering(x, y, z, cx, cz, a, b, yc, t) {
  const e = (sqrt(((x - cx) / a) ** 2 + ((z - cz) / b) ** 2) - 1) * min(a, b)
  return hypot(e, y - yc) - t
}

/* ------------------------------------------------------------- body core */
// The torso under the jacket (no folds): used by the jacket, belt, strap and cape.
export function torsoCore(x, y, z) {
  let d = ellip(x, y, z, 0, 1.32, 0.004, 0.166, 0.168, 0.118)              // ribcage, chest (deep, wide)
  for (const s of [1, -1]) {
    d = smin(d, ellip(x, y, z, 0.07 * s, 1.355, -0.05, 0.075, 0.06, 0.06), 0.04)   // pectorals
    d = smin(d, ellip(x, y, z, 0.075 * s, 1.35, 0.06, 0.08, 0.1, 0.06), 0.05)      // shoulder blades, lats
  }
  d = smin(d, ellip(x, y, z, 0, 1.13, 0.014, 0.13, 0.15, 0.1), 0.07)        // abdomen, the waist narrower
  d = smin(d, ellip(x, y, z, 0, 0.955, 0.018, 0.155, 0.12, 0.108), 0.07)     // hips
  d = smin(d, ellip(x, y, z, 0, 0.93, 0.065, 0.13, 0.09, 0.07), 0.05)        // seat
  d = smin(d, cone(x, y, z, [-0.15, 1.415, 0.016], [0, 1.445, 0.016], 0.058, 0.06), 0.06) // shoulder line, sloping
  d = smin(d, cone(x, y, z, [0.15, 1.415, 0.016], [0, 1.445, 0.016], 0.058, 0.06), 0.06)
  d = smin(d, sphere(x, y, z, 0.175, 1.4, 0.014, 0.062), 0.04)              // deltoid caps under the coat
  d = smin(d, sphere(x, y, z, -0.175, 1.4, 0.014, 0.062), 0.04)
  d = smin(d, cone(x, y, z, [0, 1.42, 0.022], [0, 1.5, 0.014], 0.08, 0.058), 0.05) // trapezius, neck base
  return d
}
// The jacket's outer surface before folds and openings.
export function jacketBase(x, y, z) {
  let d = torsoCore(x, y, z) - 0.013
  // the skirt flares from the waist to the hem
  if (y < 1.08) {
    const t = clamp((1.06 - y) / 0.3, 0, 1)
    const rx = 0.162 + 0.026 * t, rz = 0.124 + 0.018 * t
    const sk = (sqrt((x / rx) ** 2 + ((z - 0.014) / rz) ** 2) - 1) * min(rx, rz)
    d = smin(d, max(sk, y - 1.08), 0.05)
  }
  return d
}

// front / back surface depth of the jacket at (x, y), by bisection
const surfCache = new Map()
export function jacketZ(x, y, side) {
  const key = `${x.toFixed(4)},${y.toFixed(4)},${side}`
  if (surfCache.has(key)) return surfCache.get(key)
  let a = side * 0.4, b = 0.0
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (jacketBase(x, y, m) > 0) a = m; else b = m }
  surfCache.set(key, b); return b
}

/* ------------------------------------------------------------- parts */
// Each part: { name, h (grid), box [min,max], f(x,y,z,M) -> distance }.
export const M = { m: 0 }
const pick = (d, m, dn, mn) => { if (dn < d) { M.m = mn; return dn } return d }

/* head, neck, hair */
// A lean, weathered face: real planes (brow, cheekbone, jaw), open eyes under heavy lids, a
// broken-ish nose, a tired mouth. Hair, brows and stubble are drawn by the shader from the bind
// position (smooth edges); here the hair is only a thin raised shell under the cap line.
export const EYE = { x: 0.0305, y: 1.6555, z: -0.0815, r: 0.0122 }
function head(x, y, z) {
  let m = MAT.skin
  let d = ellip(x, y, z, 0, 1.669, 0.01, 0.0765, 0.091, 0.099)                 // cranium
  d = smin(d, ellip(x, y, z, 0, 1.614, -0.031, 0.063, 0.069, 0.071), 0.03)       // face mass
  for (const s of [1, -1]) {
    // the jaw: from under the ear to the chin, a firm edge
    d = smin(d, cone(x, y, z, [0.057 * s, 1.613, 0.004], [0.025 * s, 1.553, -0.058], 0.0165, 0.0135), 0.02)
    d = smin(d, sphere(x, y, z, 0.049 * s, 1.6345, -0.064, 0.0185), 0.02)       // cheekbones
    d = smax(d, -sphere(x, y, z, 0.055 * s, 1.598, -0.083, 0.0135), 0.02)        // the hollow under them
    d = smax(d, -sphere(x, y, z, 0.031 * s, 1.6575, -0.1035, 0.0168), 0.012)     // eye sockets
    d = smax(d, -sphere(x, y, z, 0.083 * s, 1.674, -0.048, 0.012), 0.02)         // temples
    // brow ridge, heavier toward the middle
    d = smin(d, cone(x, y, z, [0.011 * s, 1.6755, -0.0915], [0.05 * s, 1.6775, -0.0775], 0.0112, 0.0085), 0.012)
  }
  d = smin(d, sphere(x, y, z, 0, 1.6715, -0.093, 0.0088), 0.01)                  // glabella
  d = smin(d, ellip(x, y, z, 0, 1.5515, -0.066, 0.0255, 0.019, 0.02), 0.018)     // chin
  d = smax(d, -ellip(x, y, z, 0, 1.556, -0.0885, 0.0035, 0.008, 0.005), 0.003)   // a faint cleft
  // nose: a straight bridge with a slight bump (broken once), a firm tip, wings and nostrils
  d = smin(d, cone(x, y, z, [0, 1.668, -0.0935], [0, 1.627, -0.111], 0.0062, 0.0082), 0.01)
  d = smin(d, sphere(x, y, z, 0, 1.6505, -0.1025, 0.0062), 0.006)                // the bump
  d = smin(d, sphere(x, y, z, 0, 1.621, -0.1075, 0.0092), 0.006)                 // tip
  for (const s of [1, -1]) {
    d = smin(d, sphere(x, y, z, 0.0118 * s, 1.6155, -0.0975, 0.0078), 0.006)     // wings
    d = smax(d, -ellip(x, y, z, 0.0072 * s, 1.6105, -0.1025, 0.0034, 0.0019, 0.0032), 0.0018) // nostrils
    // the line from the nose's wing past the mouth's corner
    const [, dn] = seg(x, y, z, [0.0185 * s, 1.613, -0.095], [0.0265 * s, 1.58, -0.079])
    d += 0.0011 * sm(0.004, 0, dn)
  }
  // mouth: a cupid's bow, a fuller lower lip, corners tucked in
  const bow = 0.0012 * Math.cos(x * 170) * sm(0.02, 0.0, abs(x))
  const lip = smin(ellip(x, y - bow, z, 0, 1.5925, -0.0875, 0.0205, 0.0052, 0.0075), ellip(x, y, z, 0, 1.5795, -0.0855, 0.0185, 0.0062, 0.0076), 0.004)
  if (lip < d + 0.0018) m = MAT.lip
  d = smin(d, lip, 0.007)
  d = smax(d, -ellip(x, y, z, 0, 1.5855, -0.095, 0.0195, 0.0012, 0.016), 0.0018)  // the line between
  for (const s of [1, -1]) d = smax(d, -sphere(x, y, z, 0.0215 * s, 1.5855, -0.085, 0.0022), 0.003) // corners
  d = smax(d, -ellip(x, y, z, 0, 1.6035, -0.0935, 0.0035, 0.007, 0.0025), 0.002)  // philtrum
  // ears: a rim (helix), a bowl, the lobe
  for (const s of [1, -1]) {
    let e = ellip(x, y, z, 0.0725 * s, 1.645, 0.013, 0.0095, 0.029, 0.018)
    e = smax(e, -ellip(x, y, z, 0.0805 * s, 1.647, 0.011, 0.0055, 0.019, 0.011), 0.003)
    e = smin(e, ellip(x, y, z, 0.075 * s, 1.618, 0.008, 0.006, 0.008, 0.008), 0.004)
    d = smin(d, e, 0.006)
  }
  // neck: the column, the muscles from behind the ears to the collarbones, the Adam's apple
  d = smin(d, cone(x, y, z, [0, 1.44, 0.018], [0, 1.6, 0.01], 0.055, 0.047), 0.03)
  for (const s of [1, -1]) d = smin(d, cone(x, y, z, [0.048 * s, 1.615, 0.012], [0.014 * s, 1.47, -0.038], 0.012, 0.011), 0.02)
  d = smin(d, sphere(x, y, z, 0, 1.533, -0.046, 0.0085), 0.012)
  // eyes: the eyeball, an upper lid that covers its top third (a tired, steady look), a thin
  // lower lid, a crease above
  for (const s of [1, -1]) {
    const c = [EYE.x * s, EYE.y, EYE.z]
    const eb = sphere(x, y, z, c[0], c[1], c[2], EYE.r)
    if (eb < d) { d = eb; m = MAT.eye }
    const lu = max(sphere(x, y, z, c[0], c[1] + 0.0004, c[2] - 0.0003, EYE.r + 0.0013), (EYE.y + 0.0035) - y + 0.12 * (z - c[2] + 0.012))
    const ll = max(sphere(x, y, z, c[0], c[1], c[2] - 0.0002, EYE.r + 0.0009), y - (EYE.y - 0.0062) - 0.1 * (z - c[2] + 0.012))
    const lid = min(lu, ll)
    if (lid < d + 0.0004) m = MAT.skin
    d = smin(d, lid, 0.0014)
    d += 0.0007 * sm(0.0018, 0, abs(y - (EYE.y + 0.0105 + 0.004 * (1 - ((x - c[0]) / 0.016) ** 2)))) * sm(0.017, 0.01, abs(x - c[0])) * (z < -0.07 ? 1 : 0)
  }
  // cropped hair: back and sides, under the cap line (a thin shell; the shader draws it)
  const cut = y - (1.648 + 0.042 * sm(0.02, -0.07, z) - 0.05 * sm(0.0, 0.06, z)) // higher at the temples, down to the nape
  const hairD = ellip(x, y, z, 0, 1.6705, 0.012, 0.0785, 0.0925, 0.1) + 0.0005 * (vnoise(x * 900, y * 300, z * 900) - 0.5)
  const hs = max(max(hairD, -cut), 0.028 - hypot(abs(x) - 0.075, y - 1.645, z - 0.012)) // round the ears
  if (hs < d + 0.0012) { m = m === MAT.eye ? m : MAT.hair; d = min(d, hs) }
  M.m = m
  return d
}
/* flat cap, band, goggles */
function cap(x, y, z) {
  let m = MAT.cap
  const ys = y + 0.17 * (z + 0.03)                                              // the crown tips forward over the peak
  let d = ellip(x, ys, z, 0, 1.748, -0.03, 0.1, 0.035, 0.124)
  d += 0.003 * Math.sin(Math.atan2(x, z + 0.03) * 4) * sm(1.735, 1.775, ys)       // panel seams
  d = smin(d, sphere(x, y, z, 0, 1.79, -0.012, 0.009), 0.006)                   // button
  // band around the head
  const band = max(ering(x, y, z, 0, 0.006, 0.084, 0.101, 1.712, 0.0) - 0.008, abs(y - 1.714) - 0.022)
  d = smin(d, band, 0.016)
  // peak: a stiff curved slab under the crown's front
  const pz = z + 0.095, py = y - (1.71 - 1.1 * pz * pz)
  const peak = max(max(abs(py) - 0.0038, (sqrt((x / 0.082) ** 2 + (min(pz, 0) / 0.078) ** 2) - 1) * 0.07), pz - 0.03)
  if (peak < d) m = MAT.capBand
  d = smin(d, peak, 0.008)
  d = max(d, 1.692 - y)                                                          // open underneath
  if (band < d + 0.0015 && y < 1.728 && z > -0.08) m = MAT.capBand
  // flying goggles pushed up on the crown: brass rims, dark glass, a strap round the crown
  for (const s of [1, -1]) {
    const c = [0.034 * s, 1.758, -0.121], n = norm([0.16 * s, 0.5, -0.85])
    const px = x - c[0], py2 = y - c[1], pz2 = z - c[2]
    const h = px * n[0] + py2 * n[1] + pz2 * n[2], r = sqrt(max(0, px * px + py2 * py2 + pz2 * pz2 - h * h))
    const rim = hypot(r - 0.0165, h - 0.003) - 0.0055
    const lens = max(r - 0.015, abs(h - 0.003) - 0.0022)
    if (rim < d) { d = smin(d, rim, 0.002); m = MAT.brass }
    if (lens < d) { d = lens; m = MAT.glass }
  }
  const bridge = cone(x, y, z, [-0.017, 1.763, -0.128], [0.017, 1.763, -0.128], 0.0038, 0.0038)
  if (bridge < d) { d = bridge; m = MAT.brass }
  const gs = max(ering(x, y + 0.17 * (z + 0.03), z, 0, -0.03, 0.1, 0.124, 1.746, 0.0) - 0.0032, abs(y + 0.17 * (z + 0.03) - 1.746) - 0.006)
  if (gs < d && z > -0.1) { d = smin(d, gs, 0.003); m = MAT.belt }
  M.m = m
  return d
}

/* scarf: two loose wraps, a knot at the front left, two short tails */
const tailPath = (s) => {
  // tail s=0 (longer, outer) and 1; points lie just in front of the jacket
  const pts = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, y = 1.455 - (s ? 0.05 : 0.07) * t, x = (s ? 0.06 : 0.07) + (s ? 0.035 : 0.055) * t
    pts.push([x, y, jacketZ(x, y, -1) - 0.012 - 0.004 * sin(t * 3)])
  }
  return pts
}
let TAILS = null
function scarf(x, y, z) {
  if (!TAILS) TAILS = [tailPath(0), tailPath(1)]
  const a = Math.atan2(x, -(z - 0.012))
  const lump = 0.004 * sin(a * 3 + 1) + 0.003 * sin(a * 7)
  let d = ering(x, y, z, 0, 0.014, 0.078, 0.083, 1.488 + 0.014 * (z - 0.014) / 0.08 + 0.004 * sin(a * 2), 0.023 + lump)
  d = smin(d, ering(x, y, z, 0, 0.016, 0.066, 0.07, 1.523 + 0.01 * (z - 0.016) / 0.07, 0.016 + 0.6 * lump), 0.012)
  d = smin(d, ellip(x, y, z, 0.056, 1.47, -0.084, 0.024, 0.022, 0.021), 0.012)      // knot, to one side
  d = smin(d, ellip(x, y, z, 0.07, 1.458, -0.09, 0.016, 0.015, 0.014), 0.008)       // its turned-over end
  d -= 0.003 * sin(Math.atan2(y - 1.47, x - 0.056) * 4) * sm(0.03, 0.0, hypot(x - 0.056, y - 1.47, z + 0.084)) // pulled folds
  for (let s = 0; s < 2; s++) {
    const P = TAILS[s], w = s ? 0.022 : 0.026
    for (let i = 0; i < P.length - 1; i++) {
      const a0 = P[i], b0 = P[i + 1], u = norm([b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]])
      const n = [0, 0, -1], v = norm(crossv(n, u)), nn = crossv(u, v)
      const tt = i / (P.length - 1), tw = w * (1.05 - 0.55 * tt * tt), th = 0.0075 // narrowing to a point
      const mid = [(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2, (a0[2] + b0[2]) / 2]
      let tail = obox(x, y, z, mid, u, v, nn, hypot(b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]) / 2 + 0.004, tw, th, 0.0045)
      const across = (x - mid[0]) * v[0] + (y - mid[1]) * v[1] + (z - mid[2]) * v[2]
      tail += 0.0025 * sm(0.006, 0, abs(across)) - 0.0015 * cos(across / tw * 6)   // a centre crease, soft flutes
      d = smin(d, tail, 0.006)
    }
  }
  // fringe at the tail ends
  d += 0.0015 * sin(x * 700) * sm(1.4, 1.375, y)
  M.m = MAT.scarf
  return d
}

let BUTTONS = null, BELTZ = null
/* jacket: belted work jacket, open skirt, collar, buttons, patch pockets, folds */
function jacket(x, y, z) {
  let m = MAT.jacket
  let d = jacketBase(x, y, z)
  // folds: bunching under and over the belt, drag from the armpits, wear
  const ax = abs(x)
  d -= 0.0032 * sin((y - 1.05) * 95 + 2 * vnoise(x * 18, 0, z * 18)) * exp(-(((y - 1.05) / 0.07) ** 2)) * (0.5 + 0.5 * sm(-0.05, 0.08, z))
  d -= 0.003 * sin((y - 1.4 * ax) * 60 + x * 10) * sm(0.06, 0.13, ax) * sm(1.22, 1.33, y) * sm(1.42, 1.36, y)
  d -= 0.005 * sin(x * 34 + 1.5 * vnoise(y * 10, 1, 0)) * sm(1.0, 0.8, y) * sm(0.0, 0.1, z)   // the skirt hangs in soft folds at the back
  d -= 0.004 * sin(x * 26 + 2 * vnoise(y * 8, 2, 0)) * sm(1.0, 0.82, y) * sm(0.02, -0.08, z)   // and in front, either side of the opening
  // the cloth pulls diagonally from under the arms toward the belt (a working coat, not a shell)
  d -= 0.0035 * sin((y + 0.55 * ax) * 70) * sm(0.05, 0.14, ax) * sm(1.08, 1.16, y) * sm(1.34, 1.26, y)
  if (z > 0.06) d = smax(d, 0.004 - abs(x) + 0.12 * (0.93 - y), 0.004) * 1  // the back vent opens below the seat
  d -= 0.0045 * (fbm(x * 14, y * 14, z * 14) - 0.5)
  // horizontal compression folds above the belt, front and back (the coat bunches as he moves)
  d -= 0.0032 * sin(y * 120 + 3 * vnoise(x * 16, y * 6, z * 16)) * sm(1.07, 1.1, y) * sm(1.24, 1.15, y)
  // side seams, shoulder seams: shallow grooves
  d += 0.0012 * exp(-((z - 0.012) ** 2) / 0.00006) * sm(0.1, 0.13, ax)
  // the front: a placket from collar to belt; open below the belt
  if (z < 0) {
    d -= 0.0022 * sm(0.022, 0.012, ax) * sm(1.03, 1.06, y)
    const open = (1.0 - y) / 0.27
    if (open > 0) d = smax(d, 0.003 + 0.05 * open * open - ax, 0.006)
    // patch pockets on the skirt, a breast pocket on the left
    const pk = (cx, cy, w, h) => sm(w, w - 0.006, abs(x - cx)) * sm(h, h - 0.006, abs(y - cy))
    const p1 = max(pk(0.1, 0.885, 0.052, 0.058), pk(-0.1, 0.885, 0.052, 0.058)), p2 = pk(-0.075, 1.3, 0.04, 0.05)
    d -= 0.0032 * max(p1, p2)
    // pocket flaps: a raised band across each pocket's top, its lower edge a crisp step
    const fl1 = (ax > 0.048 && ax < 0.152 ? 1 : 0) * sm(0.0, 0.003, y - 0.912) * sm(0.0, 0.003, 0.946 - y)
    const fl2 = (abs(x + 0.075) < 0.04 ? 1 : 0) * sm(0.0, 0.003, y - 1.322) * sm(0.0, 0.003, 1.352 - y)
    d -= 0.0022 * max(fl1, fl2)
    // seams: a fine groove round each pocket
    d += 0.0009 * (sm(0.0025, 0, abs(abs(abs(x) - 0.1) - 0.052)) * sm(0.943, 0.94, y) * sm(0.825, 0.83, y))
  }
  // hem with a little wave
  d = smax(d, 0.772 + 0.006 * sin(x * 22) - y, 0.004)
  // the skirt is a shell below the belt: open at the bottom, lined
  const inner = -(d + 0.012)
  const hollow = max(-inner, y - 1.0)
  if (-hollow > d) { d = -hollow; m = MAT.lining }
  // collar: a turned-down band round the neck, open at the throat
  let col = smax(cone(x, y, z, [0, 1.43, 0.022], [0, 1.528, 0.026], 0.1, 0.076), -cone(x, y, z, [0, 1.41, 0.022], [0, 1.56, 0.026], 0.084, 0.06), 0.006)
  col = smax(col, -z - 0.02 + 0.5 * (1.53 - y), 0.01)
  d = smin(d, col, 0.012)
  // buttons
  if (!BUTTONS) BUTTONS = [1.37, 1.26, 1.15].map((by) => [by, jacketZ(0, by, -1)])
  for (const [by, bz] of BUTTONS) {
    const b = ellip(x, y, z, 0, by, bz, 0.0085, 0.0085, 0.0035)
    if (b < d) { d = b; m = MAT.horn }
  }
  M.m = m
  return d
}

/* belt: the jacket's surface, thickened, round the waist; a dark iron buckle */
function belt(x, y, z) {
  let d = max(jacketBase(x, y, z) - 0.0065, abs(y - 1.052) - 0.021)
  d = max(d, -(jacketBase(x, y, z) + 0.01))
  let m = MAT.belt
  if (BELTZ === null) BELTZ = jacketZ(0, 1.052, -1) - 0.006
  const bz = BELTZ
  const fr = max(obox(x, y, z, [0, 1.052, bz], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.026, 0.027, 0.0035, 0.002),
    -obox(x, y, z, [0.004, 1.052, bz], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.017, 0.018, 0.01, 0.001))
  if (fr < d + 0.001) { m = MAT.iron; d = min(d, fr) }
  M.m = m
  return d
}

/* sleeves */
function sleeve(s) {
  const sh = [0.18 * s, 1.425, 0.014], el = [0.207 * s, 1.145, 0.026], wr = [0.217 * s, 0.9, 0.01]
  const fa = norm([wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]])
  return (x, y, z) => {
    let d = smin(cone(x, y, z, sh, el, 0.06, 0.05), cone(x, y, z, el, wr, 0.05, 0.043), 0.03)
    d = smin(d, sphere(x, y, z, sh[0] - 0.004 * s, sh[1] - 0.014, sh[2], 0.064), 0.035)
    d = smin(d, ellip(x, y, z, sh[0] + 0.006 * s, sh[1] - 0.11, sh[2] + 0.004, 0.05, 0.09, 0.05), 0.03) // biceps
    // elbow: folds gather in the crook; wrist: the sleeve bunches over the glove
    const [te, de] = seg(x, y, z, [el[0], el[1] + 0.09, el[2]], [el[0], el[1] - 0.09, el[2]])
    const crook = sm(0.0, -0.04, z - el[2])
    d -= 0.006 * sin(te * 26 + 3 * vnoise(x * 30, y * 30, z * 30)) * sin(te * Math.PI) * (0.4 + 0.6 * crook)
    // long twisting folds down the upper arm
    d -= 0.0035 * sin(Math.atan2(z - sh[2], (x - sh[0]) * s) * 3 + y * 14) * sm(1.38, 1.3, y) * sm(1.15, 1.22, y)
    const along = (x - wr[0]) * fa[0] + (y - wr[1]) * fa[1] + (z - wr[2]) * fa[2] // >0 past the wrist
    d -= 0.0035 * sin(along * 140 + x * 40) * sm(-0.12, -0.04, along) * sm(0.0, -0.02, along)
    d -= 0.0045 * (fbm(x * 16, y * 16, z * 16) - 0.5)
    // cuff: a turned-back band, open at the end
    d = smin(d, max(cone(x, y, z, add(wr, fa, -0.05), add(wr, fa, -0.002), 0.047, 0.048), 0), 0.006)
    d = smax(d, along + 0.0, 0.003)
    const hollow = max(d + 0.009, -along - 0.04)
    let m = MAT.jacket
    if (-hollow > d) { d = -hollow; m = MAT.lining }
    M.m = m
    return d
  }
}

/* gloves with fingers */
function glove(s) {
  const w = [0.216 * s, 0.885, 0.008]
  const dn = norm([0.02 * s, -1, -0.03]), inn = [-s, 0, 0], fw = norm(crossv(dn, [s, 0, 0])) // fw ~ forward (-Z)
  const P = (a, b, c) => [w[0] + dn[0] * a + inn[0] * b + fw[0] * c, w[1] + dn[1] * a + inn[1] * b + fw[1] * c, w[2] + dn[2] * a + inn[2] * b + fw[2] * c]
  // fingers: [offset across the palm (forward +), length, curl]
  const F = [[0.029, 0.074, 1], [0.009, 0.082, 1.05], [-0.011, 0.077, 1.1], [-0.029, 0.062, 1.2]]
  const chains = F.map(([c, L, k]) => {
    const pts = [P(0.088, 0.002, c)]
    let th = 0.22 * k, a = 0.088, b = 0.002
    for (const [f, ang] of [[0.46, 0.38 * k], [0.3, 0.5 * k], [0.24, 0.35 * k]]) {
      a += cos(th) * L * f; b += sin(th) * L * f; th += ang
      pts.push(P(a, b, c * (1 - 0.06 * f)))
    }
    return pts
  })
  const thumb = [P(0.025, 0.012, 0.03), P(0.058, 0.026, 0.046), P(0.088, 0.03, 0.045), P(0.113, 0.026, 0.036)]
  return (x, y, z) => {
    // palm: a tapered box
    let d = obox(x, y, z, P(0.052, 0.002, 0), dn, inn, fw, 0.044, 0.0135, 0.039, 0.0125)
    d = smin(d, ellip(x, y, z, ...P(0.07, 0.012, -0.024), 0.02, 0.02, 0.02), 0.02) // the pad under the little finger
    for (const ch of chains) for (let i = 0; i < ch.length - 1; i++)
      d = smin(d, cone(x, y, z, ch[i], ch[i + 1], 0.0102 - i * 0.0008, 0.0095 - i * 0.0008), i ? 0.004 : 0.012)
    for (let i = 0; i < thumb.length - 1; i++) d = smin(d, cone(x, y, z, thumb[i], thumb[i + 1], 0.0135 - i * 0.0015, 0.012 - i * 0.0015), 0.012)
    // the glove's cuff, tucked into the sleeve
    d = smin(d, cone(x, y, z, P(-0.05, 0, 0), P(0.02, 0.001, 0), 0.04, 0.034), 0.015)
    // knuckle ridge and a seam over the back of the hand
    d -= 0.0015 * sm(0.012, 0, abs((x - w[0]) * dn[0] + (y - w[1]) * dn[1] + (z - w[2]) * dn[2] - 0.088))
    M.m = MAT.glove
    return d
  }
}

/* trousers */
function trousers(x, y, z) {
  let d = ellip(x, y, z, 0, 0.94, 0.012, 0.16, 0.12, 0.103)
  for (const s of [1, -1]) {
    const h = [0.092 * s, 0.94, 0.004], k = [0.096 * s, 0.51, 0.006], a = [0.098 * s, 0.26, 0.026]
    let l = cone(x, y, z, h, k, 0.09, 0.066)
    l = smin(l, ellip(x, y, z, 0.1 * s, 0.75, -0.022, 0.068, 0.13, 0.064), 0.03)       // thigh muscle
    l = smin(l, ellip(x, y, z, 0.07 * s, 0.875, 0.06, 0.075, 0.085, 0.06), 0.04)       // seat
    l = smin(l, cone(x, y, z, k, a, 0.062, 0.05), 0.04)                                // the cloth falls from the knee
    l = smin(l, ellip(x, y, z, 0.098 * s, 0.315, 0.024, 0.06, 0.05, 0.06), 0.03)        // bloused over the boot tops
    l = smin(l, ellip(x, y, z, 0.098 * s, 0.37, 0.022, 0.054, 0.1, 0.055), 0.03)       // calf
    // knee: folds at the front, creases behind; stacked folds above the boot
    const kk = exp(-(((y - 0.51) / 0.06) ** 2))
    l -= 0.0035 * sin(y * 150 + x * 30 + 2 * vnoise(x * 20, y * 20, z * 20)) * kk
    l -= 0.006 * sin(y * 110 + s * 3 + 2.5 * vnoise(x * 25, y * 10, z * 25)) * sm(0.42, 0.33, y) // stacked folds over the boot
    l -= 0.004 * sin(x * 45 + z * 30) * sm(0.85, 0.6, y) * sm(0.3, 0.55, y) * 0.6     // long hanging folds
    d = smin(d, l, 0.03)
  }
  d -= 0.003 * (fbm(x * 15, y * 15, z * 15) - 0.5)
  // a crease down the front of each leg
  d -= 0.0015 * exp(-((abs(x) - 0.096) ** 2) / 0.00004) * sm(0.85, 0.75, y) * (z < 0 ? 1 : 0)
  d = smax(d, 0.262 - y, 0.004)             // tucked into the boot shaft
  const hollow = max(d + 0.006, y - 0.3)    // open at the hem
  d = max(d, -hollow)
  d = max(d, y - 1.07)
  M.m = MAT.trousers
  return d
}

/* boots */
function boot(s) {
  const X = 0.098 * s
  return (x, y, z) => {
    const px = x - X
    // the sole: an outline in plan, extruded
    const c1 = hypot(px, z - 0.072) - 0.041, c2 = hypot(px * 0.95, z + 0.095) - 0.05, c3 = hypot(px * 1.1, z + 0.168) - 0.036
    const plan = smin(smin(c1, c2, 0.08), c3, 0.06)
    let sole = max(plan, abs(y - 0.015) - 0.015)
    let d = ellip(x, y, z, X, 0.048, -0.138, 0.043, 0.034, 0.062)                    // toe box
    d = smin(d, ellip(x, y, z, X, 0.072, -0.04, 0.045, 0.058, 0.09), 0.03)           // instep
    d = smin(d, ellip(x, y, z, X, 0.075, 0.062, 0.042, 0.068, 0.046), 0.03)          // heel
    d = smin(d, cone(x, y, z, [X, 0.08, 0.035], [X, 0.3, 0.026], 0.05, 0.053), 0.04)  // shaft, to mid-calf
    d = smin(d, max(ering(x, y, z, X, 0.027, 0.054, 0.056, 0.302, 0.006), -1), 0.004)  // a stitched collar
    d = max(d, 0.024 - y)
    d = max(d, y - 0.31)
    d -= 0.0012 * sin(z * 260) * sm(0.012, 0, abs(px)) * sm(-0.03, -0.09, z) * sm(0.07, 0.1, y)  // laces over the instep
    // laces up the shaft front: crossed bars between two rows of eyelets
    const fz = z - 0.03 + sqrt(max(0, 0.0029 - px * px)) // ~ the shaft's front surface
    const onFront = sm(0.012, 0.0, abs(px)) * sm(0.11, 0.13, y) * sm(0.29, 0.27, y) * sm(0.0, -0.03, z - 0.03)
    d -= 0.0016 * onFront * (0.5 + 0.5 * sin(y * 330 + abs(px) * 260))
    d += 0.0006 * sm(0.003, 0, abs(abs(px) - 0.013)) * sm(0.11, 0.13, y) * sm(0.29, 0.27, y) * (z < 0.03 ? 1 : 0) // eyelet rows
    d -= 0.0012 * sm(0.006, 0, abs(y - 0.03))                                         // the welt above the sole
    d -= 0.002 * (fbm(x * 30, y * 30, z * 30) - 0.5)
    d += 0.0012 * sm(0.004, 0, abs(z + 0.095 - 0.03 * px)) * sm(0.04, 0.07, y)       // toe-cap seam
    let m = MAT.boot
    if (sole < d + 0.0005) m = MAT.sole
    d = smin(d, sole, 0.004)
    d = max(d, y - 0.312)
    M.m = m
    return d
  }
}

/* satchel and its strap */
const BAG = { c: [-0.212, 0.9, 0.08], n: norm([-0.84, 0, 0.54]) }
BAG.t = [BAG.n[2], 0, -BAG.n[0]]                 // across its face (+ toward the back)
function bag(x, y, z) {
  const { c, n, t } = BAG, up = [0, 1, 0]
  const lx = (x - c[0]) * t[0] + (z - c[2]) * t[2], ly = y - c[1], ln = (x - c[0]) * n[0] + (z - c[2]) * n[2]
  // a soft leather box, its front bellied
  let d = obox(x, y, z, c, t, up, n, 0.13, 0.1, 0.03 - 0.006 * (lx * lx / 0.017), 0.022)
  d -= 0.004 * (1 - (lx / 0.13) ** 2) * (1 - (ly / 0.1) ** 2) * sm(0, 0.02, ln)
  // the flap: over the top and two thirds of the face
  const fo = add(c, n, 0.003)
  let flap = obox(x, y, z, [fo[0], c[1] + 0.03, fo[2]], t, up, n, 0.133, 0.078, 0.036, 0.024)
  flap = max(flap, -(obox(x, y, z, [fo[0], c[1] + 0.03, fo[2]], t, up, n, 0.126, 0.074, 0.029, 0.02)))
  flap = max(flap, -ln - 0.01)
  let m = MAT.bag
  d = smin(d, flap, 0.003)
  // two straps and brass buckles on the flap
  for (const k of [-0.065, 0.065]) {
    const o = add(add(c, t, k), n, 0.039)
    const st = obox(x, y, z, [o[0], c[1] - 0.005, o[2]], t, up, n, 0.009, 0.075, 0.0025, 0.001)
    if (st < d) { d = smin(d, st, 0.001); m = MAT.strap }
    const bk = max(obox(x, y, z, [o[0] + n[0] * 0.002, c[1] - 0.05, o[2] + n[2] * 0.002], t, up, n, 0.013, 0.011, 0.0025, 0.0015),
      -obox(x, y, z, [o[0] + n[0] * 0.002, c[1] - 0.05, o[2] + n[2] * 0.002], t, up, n, 0.008, 0.006, 0.01, 0.001))
    if (bk < d) { d = bk; m = MAT.brass }
  }
  d -= 0.0018 * (fbm(x * 25, y * 25, z * 25) - 0.5)
  M.m = m
  return d
}
let STRAP = null
function strapPaths() {
  // from the bag's two top corners, over the chest and the back, to the right shoulder
  const P = []
  for (const side of [-1, 1]) {
    const pts = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14
      const x = 0.115 + (-0.17 - 0.115) * t, y = 1.475 + (1.0 - 1.475) * Math.pow(t, 0.95)
      const zz = jacketZ(x, y, side) + side * 0.0045
      pts.push([x, y, zz])
    }
    P.push(pts)
  }
  // over the shoulder: an arc joining the two at the top
  const arc = []
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI
    const zc = (P[0][0][2] + P[1][0][2]) / 2, rz = (P[1][0][2] - P[0][0][2]) / 2
    let lo = 1.4, hi = 1.65, xx = 0.115, zz = zc - rz * cos(a)
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (jacketBase(xx, m, zz) > 0) hi = m; else lo = m }
    arc.push([xx, hi + 0.004, zz])
  }
  return [P[0], P[1], arc]
}
function strap(x, y, z) {
  if (!STRAP) {
    STRAP = []
    for (const P of strapPaths()) for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1]
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
      const u = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
      // the strap lies flat on the coat: its normal is the coat's
      const e = 0.002, g = norm([jacketBase(mid[0] + e, mid[1], mid[2]) - jacketBase(mid[0] - e, mid[1], mid[2]),
        jacketBase(mid[0], mid[1] + e, mid[2]) - jacketBase(mid[0], mid[1] - e, mid[2]),
        jacketBase(mid[0], mid[1], mid[2] + e) - jacketBase(mid[0], mid[1], mid[2] - e)])
      const v = norm(crossv(g, u)), nn = crossv(u, v)
      STRAP.push([mid, u, v, nn, hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + 0.003])
    }
  }
  let d = 1
  for (const [mid, u, v, nn, h] of STRAP) {
    if (abs(x - mid[0]) > h + 0.05 || abs(y - mid[1]) > h + 0.05 || abs(z - mid[2]) > h + 0.05) continue
    d = min(d, obox(x, y, z, mid, u, v, nn, h, 0.021, 0.0028, 0.0015))
  }
  M.m = MAT.strap
  return d
}

/* the cape, rolled tight and strapped across the upper back */
export const ROLL = { y: 1.34, z: 0.178, r: 0.056, w: 0.175 }
function cape(x, y, z) {
  const { r, w } = ROLL
  const sag = 0.012 * (x / w) ** 2                      // it settles a little at the ends
  const py = y - ROLL.y - sag, pz = z - ROLL.z - 0.012 * (x / w) ** 2
  const rad = hypot(py, pz), ang = Math.atan2(pz, py)
  // the roll: a soft cylinder, flattened against the back, wound in turns
  let rr = r * (1 - 0.18 * Math.max(0, -pz / r)) + 0.0025 * sin(ang * 3 + x * 20) + 0.002 * (fbm(x * 20, y * 20, z * 20) - 0.5)
  let d = max(rad - rr, abs(x) - w - 0.006 * sin(ang * 2))
  d = smax(d, -max(rad - 0.012, abs(x) - w + 0.004), 0.004)  // the hollow core at the ends
  // wrinkles round the barrel, cinched under the two straps
  d -= 0.0028 * sin(x * 70 + 2 * vnoise(ang * 2, x * 8, 0)) * (1 - sm(w - 0.02, w, abs(x)))
  let m = MAT.cape
  // at the ends the turns show: midnight outer, wine lining, a thread of gold at the hem
  if (abs(x) > w - 0.003) {
    const turn = (rad / 0.0115 - ang / (2 * Math.PI)) % 1
    m = turn < 0.45 ? MAT.cape : turn < 0.85 ? MAT.capeLining : MAT.gold
  }
  // two leather straps round the roll, buckled at the front-bottom
  for (const sx of [-0.105, 0.105]) {
    const st = max(abs(rad - rr - 0.002) - 0.0028, abs(x - sx) - 0.013)
    if (st < d + 0.001) m = MAT.belt
    d = min(d, st)
  }
  // a short loose corner of the cape hanging from the roll's left end (it swings)
  const flap = obox(x, y, z, [-0.15, ROLL.y - 0.085, ROLL.z + 0.035], norm([0.25, -1, 0.15]), norm([1, 0.25, 0]), norm([0, -0.12, 1]), 0.06, 0.028, 0.0035, 0.003)
  if (flap < d) m = MAT.cape
  d = smin(d, flap + 0.0015 * sin(y * 120), 0.008)
  M.m = m
  return d
}

/* shirt: a dark collar under the scarf, so no skin shows between scarf and coat */
function shirt(x, y, z) {
  const d = max(cone(x, y, z, [0, 1.44, 0.016], [0, 1.53, 0.014], 0.07, 0.056), abs(y - 1.485) - 0.045)
  M.m = MAT.shirt
  return d
}

// weight rules: [bone, segment a, segment b, sigma (beyond the ends), rho (off the axis), gain]
const P = BP
const lim = (b, c, sg = 0.045, rho = 0.12, g = 1) => [b, P[b], P[c], sg, rho, g]
const TOP = (b) => [b, [P[b][0], P[b][1] + 0.08, P[b][2]], P[b], 0.03, 0.12, 1]
const torsoW = () => [
  ['hips', [0, 0.85, 0.01], [0, 1.06, 0.01], 0.06, 0.3, 1],
  ['spine', [0, 1.1, 0.01], [0, 1.26, 0.01], 0.06, 0.3, 1],
  ['chest', [0, 1.31, 0.01], [0, 1.6, 0.01], 0.055, 0.3, 1],
]
const side = (k, s) => ({
  sleeve: [lim('arm' + k, 'fore' + k, 0.04), lim('fore' + k, 'hand' + k, 0.04), ['chest', [0.11 * s, 1.43, 0.01], [0.15 * s, 1.43, 0.01], 0.03, 0.06, 0.6]],
  glove: [lim('hand' + k, 'fing' + k, 0.02, 0.1), ['fing' + k, P['fing' + k], [P['fing' + k][0], P['fing' + k][1] - 0.1, P['fing' + k][2]], 0.012, 0.1, 1], lim('fore' + k, 'hand' + k, 0.03)],
  boot: [lim('shin' + k, 'foot' + k, 0.03), lim('foot' + k, 'toe' + k, 0.025), ['toe' + k, P['toe' + k], [P['toe' + k][0], 0.02, -0.2], 0.02, 0.1, 1]],
})

export const PARTS = [
  { name: 'head', tris: 12000, h: 0.0018, box: [[-0.1, 1.42, -0.135], [0.1, 1.79, 0.125]], f: head, w: [lim('neck', 'head', 0.03), TOP('head'), ['head', P.head, [0, 1.8, 0], 0.03, 0.3, 1]], cullBy: true },
  { name: 'cap', tris: 4500, h: 0.002, box: [[-0.12, 1.68, -0.18], [0.12, 1.83, 0.13]], f: cap, w: [['head', P.head, [0, 1.8, 0], 0.5, 1, 1]] },
  { name: 'shirt', tris: 400, h: 0.004, box: [[-0.09, 1.42, -0.08], [0.09, 1.55, 0.1]], f: shirt, w: [lim('neck', 'head', 0.03), ['chest', [0, 1.3, 0], [0, 1.47, 0], 0.03, 0.3, 1]] },
  { name: 'scarf', tris: 3600, h: 0.0024, box: [[-0.11, 1.26, -0.165], [0.11, 1.56, 0.12]], f: scarf, w: 'scarf' },
  { name: 'jacket', tris: 17000, smooth: 5, h: 0.003, box: [[-0.26, 0.74, -0.18], [0.26, 1.58, 0.19]], f: jacket, w: 'jacket' },
  { name: 'belt', tris: 1300, h: 0.0028, box: [[-0.21, 1.02, -0.16], [0.21, 1.085, 0.17]], f: belt, w: torsoW() },
  { name: 'sleeveR', tris: 4000, h: 0.003, box: [[0.1, 0.86, -0.08], [0.3, 1.5, 0.1]], f: sleeve(1), w: side('R', 1).sleeve },
  { name: 'sleeveL', tris: 4000, h: 0.003, box: [[-0.3, 0.86, -0.08], [-0.1, 1.5, 0.1]], f: sleeve(-1), w: side('L', -1).sleeve },
  { name: 'gloveR', tris: 2300, h: 0.0019, box: [[0.15, 0.73, -0.075], [0.29, 0.94, 0.075]], f: glove(1), w: side('R', 1).glove },
  { name: 'gloveL', tris: 2300, h: 0.0019, box: [[-0.29, 0.73, -0.075], [-0.15, 0.94, 0.075]], f: glove(-1), w: side('L', -1).glove },
  { name: 'trousers', tris: 10000, h: 0.0034, box: [[-0.22, 0.24, -0.12], [0.22, 1.09, 0.15]], f: trousers, w: 'legs' },
  { name: 'bootR', tris: 3400, h: 0.0024, box: [[0.03, -0.01, -0.23], [0.17, 0.325, 0.13]], f: boot(1), w: side('R', 1).boot },
  { name: 'bootL', tris: 3400, h: 0.0024, box: [[-0.17, -0.01, -0.23], [-0.03, 0.325, 0.13]], f: boot(-1), w: side('L', -1).boot },
  { name: 'bag', tris: 3600, h: 0.0026, box: [[-0.35, 0.76, -0.07], [-0.08, 1.03, 0.22]], f: bag, w: [['bag', P.bag, [-0.21, 0.8, 0.08], 0.5, 1, 1]] },
  { name: 'strap', tris: 1400, h: 0.0026, box: [[-0.2, 0.96, -0.17], [0.16, 1.52, 0.19]], f: strap, w: 'strap' },
  { name: 'cape', tris: 3200, lock: false, h: 0.0028, box: [[-0.22, 1.18, 0.09], [0.22, 1.42, 0.26]], f: cape, w: 'cape' },
]
export { BAG }
