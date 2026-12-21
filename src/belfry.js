// Belfry: a slender charcoal broadcasting tower. Fluted core, four engaged
// corner piers (free above the second setback) carrying open lanterns and spires, great traceried lancets,
// and a stained-glass jewel lantern under a winged needle.
// Local metres, centre x=z=0, y absolute up, +z faces the camera.
//
// r4-swing (2026-12-16): the first crown stage (y 120-130) is now an open bell chamber with stepped
// Deco heads, and the hour bell hangs in it from a timber frame; the four corner lanterns each hang a
// quarter bell over a lower votive. The bells themselves, and the vanes on the needle and the corner
// spires, are drawn and swung by src/swing.js from these positions (local metres; voice = clock note).
import {GILT} from './gold.js' // the one city gold
const CORNER = [[1, 1, 0, .8], [-1, 1, 1, .74], [-1, -1, 2, .7], [1, -1, 3, .64]] // sx, sz, voice, R
export const BELFRY_BELLS = [
  ...CORNER.map(([sx, sz, voice, R]) => ({voice, at: [sx * 21.5, 134.3, sz * 17.5], axis: [0, 0, 1], R, A: .5, stock: 1.05, n: 14})),
  {voice: 4, at: [0, 127.8, 0], axis: [0, 0, 1], R: 2.55, A: .55, P: 1.65, D: 3, stock: 3.5, n: 24},
]
export const BELFRY_VANES = [[0, 185, 0, 2.6], ...CORNER.map(([sx, sz]) => [sx * 21.5, 153, sz * 17.5, 1.4])]
export function belfry({box, quad, glow}) {
  const C = {
    stone: 0x161521, body: 0x1b1a27, coal: 0x0c0b12, slate: 0x262739, edge: 0x38405a,
    tracery: 0x141219, gilt: GILT, copper: 0xb0683c, bronze: 0x5e4130,
    champ: 0xfde3ae, amber: 0xfdad4e, honey: 0xfd9638, ruby: 0xfd3236, garnet: 0xfd5a3c,
    ember: 0xfdb45c, headRoom: 0xe8c48c,
  }
  let seed = 0x5e7b1a
  const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const ROOMS = [0xe3b06e, 0xdca664, 0xeac391, 0xc89458, 0x6a5240]
  const roomTint = () => { const r = rnd(); return ROOMS[r < .3 ? 0 : r < .55 ? 1 : r < .72 ? 2 : r < .9 ? 3 : 4] }

  // ---- guarded primitives ----
  const B = (x0, x1, y0, y1, z0, z1, c) => {
    const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0)
    if (w < .02 || h < .02 || d < .02) return
    box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w, h, d, c)
  }
  const tri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    return .5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
  }
  const Q = (a, b, c, d, col, win = false) => {
    if (tri(a, b, c) < 1e-4 || tri(a, c, d) < 1e-4) return
    quad(a, b, c, d, col, win)
  }
  const G = glow

  // Face frame: u runs along the face, w outward from the face plane at distance h.
  const NRM = [[0, 1], [1, 0], [0, -1], [-1, 0]]
  const frame = (k, h, cx = 0, cz = 0) => {
    const [nx, nz] = NRM[k], tx = nz, tz = -nx
    const P = (u, y, w = 0) => [cx + nx * (h + w) + tx * u, y, cz + nz * (h + w) + tz * u]
    return {
      P,
      box: (u0, u1, y0, y1, w0, w1, c) => { const a = P(u0, 0, w0), b = P(u1, 0, w1); B(a[0], b[0], y0, y1, a[2], b[2], c) },
      quad: (u0, u1, y0, y1, w, c, win = false) => Q(P(u0, y0, w), P(u1, y0, w), P(u1, y1, w), P(u0, y1, w), c, win),
      poly: (p, c, win = false) => Q(P(...p[0]), P(...p[1]), P(...p[2]), P(...p[3]), c, win),
    }
  }
  // The studios stand on a stack of working floors below the promenade.
  // Keep its window pattern independent of the glass in the tower above.
  B(-26,26,-350,-44,-22,22,C.coal)
  for (const y of [-44,-52,-104,-163,-222,-281]){
    B(-27,27,y-2,y,-23,23,C.slate)
    B(-27.25,27.25,y-.48,y,-23.25,23.25,y===-44?C.gilt:C.bronze)
  }
  for(let k=0;k<4;k++){
    const F=frame(k,k%2?26:22), bays=k%2?7:9
    for(let j=0;j<bays;j++){
      const u=(j-(bays-1)*.5)*5.5
      F.box(u-2.6,u-1.7,-326,-44,0,.87,C.body)
      for(let i=0;i<45;i++){
        const y=-61-i*5.9
        if((i*47+j*31+17*k)%37<6)
          F.quad(u-.93,u+1.61,y,y+3,.14,ROOMS[(i+j+k)%5],true)
      }
    }
  }
  // Four-sided taper between two axis-aligned rectangles.
  const RING = [[-1, 1], [1, 1], [1, -1], [-1, -1]]
  const pyr = (cx, cz, hx0, hz0, y0, hx1, hz1, y1, c) => {
    const p = (s, hx, hz, y) => [cx + s[0] * hx, y, cz + s[1] * hz]
    for (let i = 0; i < 4; i++) {
      const a = RING[i], b = RING[(i + 1) % 4]
      Q(p(a, hx0, hz0, y0), p(b, hx0, hz0, y0), p(b, hx1, hz1, y1), p(a, hx1, hz1, y1), c)
    }
  }
  // Sloped bar of rectangular section between two points.
  const strut = (p0, p1, wd, th, c) => {
    const dx = p1[0] - p0[0], dz = p1[2] - p0[2], L = Math.hypot(dx, dz)
    const nx = -dz / L * wd / 2, nz = dx / L * wd / 2, t = th / 2
    const v = (p, s, u) => [p[0] + nx * s, p[1] + t * u, p[2] + nz * s]
    Q(v(p0, -1, 1), v(p1, -1, 1), v(p1, 1, 1), v(p0, 1, 1), c)
    Q(v(p0, -1, -1), v(p1, -1, -1), v(p1, 1, -1), v(p0, 1, -1), c)
    Q(v(p0, -1, -1), v(p1, -1, -1), v(p1, -1, 1), v(p0, -1, 1), c)
    Q(v(p0, 1, -1), v(p1, 1, -1), v(p1, 1, 1), v(p0, 1, 1), c)
  }
  // Pointed arch sides, springing to apex, with outward normals [u,y,nu,ny].
  const arc = (uc, a, r, ys, m) => {
    const cA = Math.acos(Math.max(-1, Math.min(1, (a - r) / r))), L = [], R = []
    for (let i = 0; i <= m; i++) {
      const f = Math.PI + (cA - Math.PI) * i / m, cs = Math.cos(f), sn = Math.sin(f)
      L.push([uc - a + r + r * cs, ys + r * sn, cs, sn])
      R.push([uc + a - r - r * cs, ys + r * sn, -cs, sn])
    }
    return [L, R]
  }
  const strip = (F, pts, t, w, c) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1]
      F.poly([[p[0], p[1], w], [q[0], q[1], w], [q[0] + q[2] * t, q[1] + q[3] * t, w], [p[0] + p[2] * t, p[1] + p[3] * t, w]], c)
    }
  }

  // ---- traceried lancet ----
  function lancet(F, uc, wd, y0, ys, o) {
    const a = wd / 2, r = o.k * wd, n = o.lights, lw = wd / n, gw = .05
    const hy = u => { const s = Math.min(a, Math.abs(u - uc)); return ys + Math.sqrt(Math.max(0, r * r - (s + r - a) ** 2)) }
    const apex = hy(uc), yb = ys - Math.min(1.4, (ys - y0) * .25)
    const rows = Math.max(1, Math.round((yb - y0) / o.rowH)), rh = (yb - y0) / rows
    for (let j = 0; j < n; j++) {
      const ua = uc - a + j * lw
      for (let i = 0; i < rows; i++) { const [c, win] = o.pane(i, j, rows); F.quad(ua, ua + lw, y0 + i * rh, y0 + (i + 1) * rh, gw, c, win) }
      for (let s = 0; s < 2; s++) {
        const u0 = ua + s * lw / 2, u1 = u0 + lw / 2, [c, win] = o.head(j, s)
        F.poly([[u0, yb, gw], [u1, yb, gw], [u1, hy(u1), gw], [u0, hy(u0), gw]], c, win)
      }
    }
    for (let j = 1; j < n; j++) { const u = uc - a + j * lw; F.box(u - o.mw / 2, u + o.mw / 2, y0, yb, 0, o.md, o.trac) }
    for (let i = 1; i < rows; i++) { const y = y0 + i * rh; F.box(uc - a, uc + a, y - .13, y + .13, 0, o.md * .8, o.trac) }
    F.box(uc - a, uc + a, yb - .16, yb + .16, 0, o.md, o.spring || o.trac)
    F.box(uc - a - o.jw, uc - a, y0 - .5, ys, 0, o.jd, o.rib)
    F.box(uc + a, uc + a + o.jw, y0 - .5, ys, 0, o.jd, o.rib)
    F.box(uc - a - o.jw - .15, uc + a + o.jw + .15, y0 - .75, y0, 0, o.jd + .15, C.slate)
    const [L, R] = arc(uc, a, r, ys, o.seg || 5)
    strip(F, L, o.jw, o.jd, o.rib); strip(F, R, o.jw, o.jd, o.rib)
    let sub = yb
    if (n > 1) {
      for (let j = 0; j < n; j++) {
        const [l, rr] = arc(uc - a + (j + .5) * lw, lw / 2, lw * .9, yb, 3)
        strip(F, l, .2, .14, o.trac); strip(F, rr, .2, .14, o.trac)
      }
      sub = yb + lw * Math.sqrt(.81 - .16)
    }
    if (o.loz) {
      const yc = (sub + apex) / 2, hh = (apex - sub) * .3
      o.loz.forEach((c, i) => {
        const f = 1 - i * .5, h2 = hh * f, w2 = Math.min(lw * .42, hh * .7) * f, w = .09 + i * .03
        F.poly([[uc, yc - h2, w], [uc + w2, yc, w], [uc, yc + h2, w], [uc - w2, yc, w]], c)
      })
    }
    F.box(uc - .2, uc + .2, apex - .2, apex + .9, 0, o.jd, o.rib)
    if (o.apexTo) F.box(uc - .08, uc + .08, apex + .9, o.apexTo, 0, .28, o.rib)
    return apex
  }
  const great = {
    lights: 3, rowH: 4.3, mw: .28, md: .36, k: 1.4, jw: .28, jd: .45, seg: 6,
    rib: C.gilt, trac: C.tracery, spring: C.copper,
    pane: () => [roomTint(), true], head: () => [C.headRoom, true], loz: [C.amber], apexTo: 117.5,
  }
  const slit = {
    lights: 1, rowH: 4.2, mw: .2, md: .25, k: 1.3, jw: .2, jd: .3, seg: 3,
    rib: C.copper, trac: C.tracery, pane: () => [roomTint(), true], head: () => [C.headRoom, true],
  }
  // Sparse lit openings in the lower shaft, aligned with the lights above.
  function lowerWindows(F, uc, wd, lights, yTop) {
    const lw = wd / lights, ww = Math.min(1.5, lw * .62)
    for (let j = 0; j < lights; j++) {
      const u = uc - wd / 2 + (j + .5) * lw
      for (let y = -10; y + 3 <= yTop - 6; y += 6.5) if (rnd() < .4) {
        F.quad(u - ww / 2, u + ww / 2, y, y + 3, .05, roomTint(), true)
        F.box(u - ww / 2 - .15, u + ww / 2 + .15, y - .35, y, 0, .3, C.slate)
      }
      if (j > 0) { const m = uc - wd / 2 + j * lw; F.box(m - .07, m + .07, 38, yTop - .75, 0, .2, C.bronze) }
    }
  }
  // Fluted pilaster with a pointed cap above the parapet.
  function pilaster(F, uc, wd, nf, capTop, gild) {
    F.box(uc - wd / 2, uc + wd / 2, -44, 120, 0, .9, C.body)
    for (let f = 0; f < nf; f++) { const fu = uc - wd / 2 + (f + .5) * wd / nf; F.box(fu - .17, fu + .17, -44, 119.4, .9, 1.22, C.slate) }
    if (gild) F.box(uc - .07, uc + .07, 52, 119.4, 1.22, 1.34, C.gilt)
    const a = F.P(uc - wd / 2, 0, 0), b = F.P(uc + wd / 2, 0, 1.22)
    const cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2
    pyr(cx, cz, Math.abs(a[0] - b[0]) / 2, Math.abs(a[2] - b[2]) / 2, 120, .1, .1, capTop, C.body)
    B(cx - .1, cx + .1, capTop - .3, capTop + (gild ? 1.6 : .5), cz - .1, cz + .1, gild ? C.gilt : C.copper)
  }

  // ================= CORE SHAFT =================
  const HX = 14, HZ = 11
  B(-HX, HX, -44, 117.2, -HZ, HZ, C.stone)
  B(-HX - .3, HX + .3, 117.2, 120, -HZ - .3, HZ + .3, C.body)
  for (let k = 0; k < 4; k++) {
    const fr = k % 2 === 0, hw = fr ? HX : HZ, h = fr ? HZ : HX, F = frame(k, h)
    for (const s of [-1, 1]) {
      pilaster(F, s * (hw - 1.25), 2.5, 3, 125.5, true)
      pilaster(F, s * (fr ? 4.3 : 3.7), fr ? 1.6 : 1.4, 2, 123.2, false)
    }
    F.box(-hw + 2.5, hw - 2.5, 51.7, 52.2, 0, .5, C.slate)
    F.box(-hw - .3, hw + .3, 117.6, 117.85, .3, .42, C.gilt)
    if (fr) {
      lancet(F, 0, 6, 56, 104, great); lowerWindows(F, 0, 6, 3, 56)
      for (const s of [-1, 1]) {
        lancet(F, s * 7.5, 4.2, 62, 100, {...great, lights: 2, rowH: 3.8, rib: C.copper}); lowerWindows(F, s * 7.5, 4.2, 2, 62)
      }
    } else {
      lancet(F, 0, 4.6, 58, 102, {...great, lights: 2}); lowerWindows(F, 0, 4.6, 2, 58)
      for (const s of [-1, 1]) {
        lancet(F, s * 6.3, 2.2, 66, 98, {...great, lights: 1, rowH: 3.6, rib: C.copper, loz: null}); lowerWindows(F, s * 6.3, 2.2, 1, 66)
      }
    }
    // floodlit wash on the upper corner pilasters
    for (const s of [-1, 1]) F.quad(s * (hw - 2.5), s * hw, 104, 119.3, .92, C.body, -.35)
    const gp = F.P(0, fr ? 107 : 104, 1.6); G(gp[0], gp[1], gp[2], fr ? 8 : 6, 0xfdc98a, .4)
  }

  // ================= CORNER BUTTRESSES =================
  const PX = 21.5, PZ = 17.5
  const STAGES = [[3, -44, 72], [2.6, 72, 102], [2.1, 102, 126]]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * PX, cz = sz * PZ
    const outK = [sx > 0 ? 1 : 3, sz > 0 ? 0 : 2], inK = [sx > 0 ? 3 : 1, sz > 0 ? 2 : 0]
    STAGES.forEach(([h, y0, y1], si) => {
      B(cx - h, cx + h, y0, y1, cz - h, cz + h, C.stone)
      B(cx - h - .3, cx + h + .3, y1 - .55, y1, cz - h - .3, cz + h + .3, C.slate)
      for (const k of outK) {
        const F = frame(k, h, cx, cz)
        for (const f of si === 0 ? [-.55, 0, .55] : [-.6, .6]) F.box(f * h - .17, f * h + .17, y0, y1 - .55, 0, .32, C.body)
        if (si === 1) lancet(F, 0, 1.2, 78, 95, slit)
        if (si === 2) { F.quad(-h, h, 102.6, 125.4, .02, C.slate, -.4); lancet(F, 0, 1.1, 106, 119, slit) }
      }
      for (const k of inK) frame(k, h, cx, cz).box(-.08, .08, Math.max(y0, 38), y1 - .55, 0, .15, C.bronze)
      const gx = cx + sx * h, gz = cz + sz * h
      B(gx - .13, gx + .13, Math.max(y0, 40), y1 - .55, gz - .13, gz + .13, C.gilt)
    })
    // open lantern: four posts round a votive flame
    for (const [px, pz] of RING) {
      B(cx + px * 1.3, cx + px * 2.1, 126, 134.6, cz + pz * 1.3, cz + pz * 2.1, C.body)
      if (px === sx && pz === sz) B(cx + px * 2.1 - .13, cx + px * 2.1 + .13, 126, 134.6, cz + pz * 2.1 - .13, cz + pz * 2.1 + .13, C.gilt)
    }
    // r4-swing: the votive burns lower now; a quarter bell hangs above it from two iron hangers
    B(cx - .35, cx + .35, 127.3, 130.9, cz - .35, cz + .35, C.ember)
    for (const e of [-1.08, 1.08]) B(cx - .06, cx + .06, 134.15, 134.6, cz + e - .06, cz + e + .06, C.coal)
    B(cx - 2.4, cx + 2.4, 134.6, 135.4, cz - 2.4, cz + 2.4, C.slate)
    G(cx, 129.6, cz, 5, C.ember, .65)
    G(cx, 133.4, cz, 2.2, C.honey, .3)
    // spire with flared edge fins
    pyr(cx, cz, 2.25, 2.25, 135.4, .2, .2, 151.6, C.body)
    B(cx - .13, cx + .13, 151.3, 153, cz - .13, cz + .13, C.gilt)
    for (const [ex, ez] of RING) {
      const d = [ex * .7071, 0, ez * .7071], E0 = [cx + ex * 2.25, 135.4, cz + ez * 2.25]
      const E1 = [cx + ex * (2.25 - 2.05 * .88), 135.4 + 16.2 * .88, cz + ez * (2.25 - 2.05 * .88)]
      const off = (p, s) => [p[0] + d[0] * s, p[1], p[2] + d[2] * s]
      Q(E0, off(E0, 1.2), off(E1, .12), E1, ex === sx && ez === sz ? C.gilt : C.copper)
    }
    // Web between core and pier (Edges, 2026-12-15). The slot used to be crossed by five loose tie
    // slabs, which read from below as boxes hanging beside the shaft. It is now closed by a stepped
    // web up to the second setback, so each pier is engaged and the tower stands as one mass with
    // stepped corners. The old tie levels survive as belt courses; stair slits light the web.
    // Above y 102 the pier stands free again, tied once to the parapet on corbels.
    for (const [h, y0, y1, e] of [[3, -44, 72, 1.3], [2.6, 72, 102, .6]]) {
      const ex = PX - h + e, ez = PZ - h + e
      B(sx * (HX - 1), sx * ex, y0, y1, sz * (HZ - 1), sz * ez, C.stone)
      B(sx * (HX - 1), sx * (ex + .25), y1 - .55, y1, sz * (HZ - 1), sz * (ez + .25), C.slate)
      for (const y of y0 < 72 ? [38, 54] : [76, 98]) {
        B(sx * (HX - 1), sx * (ex + .2), y, y + .6, sz * (HZ - 1), sz * (ez + .2), C.slate)
        B(sx * (HX - 1), sx * (ex + .26), y + .6, y + .72, sz * (HZ - 1), sz * (ez + .26), C.bronze)
      }
      // one narrow stair light on each outward face of the web, a few storeys lit
      const wx = sx * (HX + 2.3), wz = sz * (HZ + 1.9), fx = sx * (ex + .06), fz = sz * (ez + .06)
      for (let y = Math.max(y0 + 8, -30); y + 4 < y1 - 2; y += 13) {
        if (rnd() < .5) { Q([wx - .4, y, fz], [wx + .4, y, fz], [wx + .4, y + 3.4, fz], [wx - .4, y + 3.4, fz], roomTint(), true); B(wx - .6, wx + .6, y - .3, y, fz - sz * .1, fz + sz * .25, C.slate) }
        if (rnd() < .5) { Q([fx, y, wz - .4], [fx, y, wz + .4], [fx, y + 3.4, wz + .4], [fx, y + 3.4, wz - .4], roomTint(), true); B(fx - sx * .1, fx + sx * .25, y - .3, y, wz - .6, wz + .6, C.slate) }
      }
    }
    B(sx * (HX - 1), sx * (PX - .9), 114, 115.1, sz * (HZ - 1), sz * (PZ - .9), C.slate)
    for (const j of [1, 2]) {
      B(sx * (HX - 1), sx * (HX + 3.2 - j * 1.3), 114 - j * .9, 115 - j * .9, sz * (HZ - 1), sz * (HZ + 2.6 - j * 1.1), C.body)
      B(sx * (PX - 2.1 - 2.6 + j * 1.1), sx * (PX - .9), 114 - j * .9, 115 - j * .9, sz * (PZ - 2.1 - 2.2 + j * .9), sz * (PZ - .9), C.body)
    }
    // flying strut to the crown
    const p0 = [sx * (PX - 2.1), 122.6, sz * (PZ - 2.1)], p1 = [sx * 10.6, 128.6, sz * 8.6]
    strut(p0, p1, .9, 1, C.body)
    strut([p0[0], 123.17, p0[2]], [p1[0], 129.17, p1[2]], .22, .14, C.gilt)
  }

  // ================= CROWN =================
  // S1: the bell chamber (r4-swing). Corner piers, mullions and stepped Deco heads round open bays;
  // the hour bell swings east-west on a timber frame inside, lit by a low lamp, against the far sky.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B(sx * 7.6, sx * 11, 120, 129.5, sz * 5.6, sz * 9, C.stone)
    B(sx * 10.88, sx * 11.02, 120, 129.5, sz * 8.88, sz * 9.02, C.gilt)
  }
  B(-11.4, 11.4, 129.5, 130.2, -9.4, 9.4, C.slate)
  const bays = (k, us) => {
    const F = frame(k, k % 2 ? 11 : 9)
    for (const [u0, u1] of us) {
      F.box(u0, u1, 120, 120.95, -1, 0, C.body)                       // sill
      F.box(u0, u1, 120.95, 121.08, -1.05, .05, C.gilt)
      F.box(u0, u1, 128.95, 129.5, -1, 0, C.body)                     // lintel
      F.box(u0 + .9, u1 - .9, 128.82, 128.95, -1.02, .02, C.gilt)
      for (const s of [-1, 1]) {                                     // two corbelled steps each side
        const e = s < 0 ? u0 : u1
        F.box(Math.min(e, e - s * .45), Math.max(e, e - s * .45), 127.5, 128.95, -1, 0, C.body)
        F.box(Math.min(e - s * .45, e - s * .9), Math.max(e - s * .45, e - s * .9), 128.25, 128.95, -1, 0, C.body)
      }
    }
    // mullions between the bays
    for (let i = 1; i < us.length; i++) {
      const a = us[i - 1][1], b = us[i][0]
      F.box(a, b, 120, 128.95, -1, 0, C.stone); F.box((a + b) / 2 - .07, (a + b) / 2 + .07, 121.1, 128.8, 0, .08, C.gilt)
    }
  }
  for (const k of [0, 2]) bays(k, [[-7.6, -3.1], [-2.1, 2.1], [3.1, 7.6]])
  for (const k of [1, 3]) bays(k, [[-5.6, -3.3], [-2.7, 2.7], [3.3, 5.6]])
  // the corner piers' inner faces carry the lamp's wash
  function F0quad(sx, sz) {
    Q([sx * 7.58, 120.3, sz * 5.6], [sx * 7.58, 120.3, sz * 9], [sx * 7.58, 128.9, sz * 9], [sx * 7.58, 128.9, sz * 5.6], 0xdc9a5c, -.7)
    Q([sx * 7.6, 120.3, sz * 5.58], [sx * 11, 120.3, sz * 5.58], [sx * 11, 128.9, sz * 5.58], [sx * 7.6, 128.9, sz * 5.58], 0xdc9a5c, -.7)
  }
  // the bell frame: a gallows each side of the bell (two posts, a head beam, knee braces) carrying the
  // headstock bearings, open in the middle so the swing reads from the bays on either long face
  for (const z of [-3.5, 3.5]) {
    for (const s of [-1, 1]) {
      B(s * 2.85 - .2, s * 2.85 + .2, 120.35, 127.25, z - .2, z + .2, C.tracery)
      strut([s * 2.75, 125.7, z], [s * 1.55, 126.95, z], .3, .32, C.tracery)
    }
    B(-3.2, 3.2, 126.95, 127.25, z - .22, z + .22, C.tracery)
    B(-.5, .5, 127.25, 127.5, z - .3, z + .3, C.bronze)
    B(-3.1, 3.1, 120, 120.35, z - .32, z + .32, C.tracery)
  }
  // lamplight pooled in the four inner corners, so from any side the bell hangs against a glow
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) G(sx * 6.2, 123.8, sz * 4.4, 4.6, 0xffb262, .32)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) F0quad(sx, sz)
  G(0, 121.4, 4.5, 3.2, 0xffc47e, .4)
  B(-.25, .25, 120, 121, 4.3, 4.8, C.ember)                           // the ringers' lamp on the floor
  // S2 plinth of the jewel
  B(-8, 8, 130.2, 136, -8, 8, C.body)
  B(-8.25, 8.25, 135.6, 136, -8.25, 8.25, C.gilt)
  for (let k = 0; k < 4; k++) {
    const F = frame(k, 8)
    F.quad(-8, 8, 130.4, 135.5, .03, C.body, -.35)
    for (const u of [-5.4, -2.7, 0, 2.7, 5.4]) F.box(u - .1, u + .1, 130.2, 135.6, 0, .25, u === 0 ? C.gilt : C.copper)
  }
  // Jewel lantern: four stained-glass lancets, champagne / amber / ruby
  B(-5, 5, 136, 157, -5, 5, C.coal)
  const jewel = {
    lights: 3, rowH: 1.85, mw: .22, md: .3, k: 1.1, jw: .3, jd: .4, seg: 6,
    rib: C.gilt, trac: 0x1a161e, spring: C.gilt, loz: [C.ruby, C.champ],
    pane: (i, j, rows) => j === 1
      ? [i === 2 ? C.ruby : i === rows - 1 ? C.amber : C.champ, false]
      : [i === rows - 1 ? C.garnet : i % 2 ? C.honey : C.amber, false],
    head: j => [j === 1 ? C.amber : C.honey, false],
  }
  for (let k = 0; k < 4; k++) {
    const F = frame(k, 5)
    lancet(F, 0, 7.6, 137.4, 148.6, jewel)
    const p = F.P(0, 146, 1.2); G(p[0], p[1], p[2], 11, C.amber, .75)
  }
  for (const [px, pz] of RING) {
    B(px * 5 - .18, px * 5 + .18, 136, 157, pz * 5 - .18, pz * 5 + .18, C.gilt)
    // detached colonnettes framing the jewel
    const cx = px * 7, cz = pz * 7
    B(cx - .7, cx + .7, 136, 160, cz - .7, cz + .7, C.body)
    B(cx + px * .7 - .12, cx + px * .7 + .12, 136, 160, cz + pz * .7 - .12, cz + pz * .7 + .12, C.gilt)
    for (const y of [141.5, 151.5]) B(px * 4.6, px * 6.5, y, y + .45, pz * 4.6, pz * 6.5, C.gilt)
    pyr(cx, cz, .75, .75, 160, .1, .1, 165.6, C.body)
    B(cx - .08, cx + .08, 165.4, 167.2, cz - .08, cz + .08, C.gilt)
  }
  G(0, 147, 0, 30, C.champ, 1)
  // stepped cap
  B(-6.3, 6.3, 157, 157.35, -6.3, 6.3, C.gilt)
  B(-6, 6, 157.35, 158.9, -6, 6, C.slate)
  B(-4.6, 4.6, 158.9, 160.6, -4.6, 4.6, C.body)
  B(-4.75, 4.75, 160.6, 160.85, -4.75, 4.75, C.gilt)
  B(-3.3, 3.3, 160.85, 163.4, -3.3, 3.3, C.slate)
  // Needle: concave octagonal taper, alternating faces read as fluting.
  const SEC = [[163.4, 2.7], [167, 2.15], [171, 1.55], [175.5, .95], [180, .45], [183.6, .16]]
  const RV = 1 / Math.cos(Math.PI / 8)
  const V = (s, m) => { const [y, r] = SEC[s], t = Math.PI / 8 + m * Math.PI / 4; return [Math.cos(t) * r * RV, y, Math.sin(t) * r * RV] }
  for (let s = 0; s < SEC.length - 1; s++) for (let m = 0; m < 8; m++) Q(V(s, m), V(s, m + 1), V(s + 1, m + 1), V(s + 1, m), m % 2 ? C.slate : C.body)
  for (const [dx, dz] of NRM) {
    const A0 = [dx * 2.3, 163.4, dz * 2.3], A1 = [dx * .57, 178, dz * .57]
    Q(A0, [A0[0] + dx * 1.7, A0[1], A0[2] + dz * 1.7], [A1[0] + dx * .1, A1[1], A1[2] + dz * .1], A1, C.gilt)
  }
  B(-2.28, 2.28, 166.85, 167.2, -2.28, 2.28, C.gilt)
  B(-1.66, 1.66, 170.85, 171.15, -1.66, 1.66, C.copper)
  B(-1.2, 1.2, 179.2, 179.35, -.06, .06, C.gilt)
  B(-.06, .06, 179.2, 179.35, -1.2, 1.2, C.gilt)
  B(-.17, .17, 183.3, 185, -.17, .17, C.gilt)
  G(0, 185, 0, 3, C.ruby, 1)
}
