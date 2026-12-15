// landmark.js — "The Jazz Cathedral": an original 1930s nocturnal Art Deco hotel-tower.
// Plain ES module, no imports. Deterministic. Local metres, Y up, front = +Z.
// Painted-light convention: +Z faces carry the warm near-black stone, +X faces are
// over-painted blue slate, left arrises catch a thin copper glance, gilding is champagne.

import {sentinels} from './sentinels.js'

export function landmark({ box, quad, glow }) {
  sentinels({box, quad, glow})
  /* ───────────── colour helpers ───────────── */
  const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const mul = (c, k) =>
    (cl(((c >> 16) & 255) * k) << 16) | (cl(((c >> 8) & 255) * k) << 8) | cl((c & 255) * k);
  const mix = (a, b, t) =>
    (cl(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t) << 16) |
    (cl(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t) << 8) |
    cl((a & 255) + ((b & 255) - (a & 255)) * t);
  const ramp = (s) => (y) => {
    if (y <= s[0][0]) return s[0][1];
    for (let i = 1; i < s.length; i++)
      if (y <= s[i][0]) return mix(s[i - 1][1], s[i][1], (y - s[i - 1][0]) / (s[i][0] - s[i - 1][0]));
    return s[s.length - 1][1];
  };
  const div65 = (c) => mul(c, 1 / 0.65); // pre-compensate the shader's +X darkening

  const frontC = ramp([[-370, 0x1e2636], [-210, 0x171a26], [-70, 0x14111a], [30, 0x17110f], [80, 0x20161a]]);
  const sideC = ramp([[-370, 0x18212f], [-210, 0x111a2a], [-70, 0x0c121e], [40, 0x0d131f], [90, 0x12151f]]);
  const gilt = ramp([[-370, 0x3d3426], [-100, 0x6a5634], [36, 0xa88a52], [80, 0xe2c383], [137, 0xf5dea6]]);
  const copper = ramp([[-370, 0x2a1c16], [-100, 0x4a2a1c], [36, 0x7a4426], [90, 0xa86034]]);

  const hash = (a, b) => {
    let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };

  /* ───────────── primitive helpers ───────────── */
  // rectangle on a front plane (o='z': a→x, plane z=F) or a side plane (o='x': a→z, plane x=F)
  const rect = (o, a, b, y0, y1, F, c, glass=false) =>
    o === 'z'
      ? quad([a, y0, F], [b, y0, F], [b, y1, F], [a, y1, F], c, glass)
      : quad([F, y0, a], [F, y0, b], [F, y1, b], [F, y1, a], c, glass);

  // mass: box with painted front colour + slate over-paint on its +X face
  const mbox = (x, y, z, w, h, d, cf, cs) => {
    box(x, y, z, w, h, d, cf);
    const X = x + w / 2 + 0.15;
    quad([X, y - h / 2, z - d / 2], [X, y - h / 2, z + d / 2], [X, y + h / 2, z + d / 2], [X, y + h / 2, z - d / 2], cs);
  };

  // flat disc sector in a plane (triangle-fan, two tris per quad)
  const semi = (o, u, v, F, r, a0, a1, col, n = 6) => {
    const P = (t) => {
      const uu = u + r * Math.cos(t), vv = v + r * Math.sin(t);
      return o === 'z' ? [uu, vv, F] : [F, vv, uu];
    };
    const c = o === 'z' ? [u, v, F] : [F, v, u];
    for (let i = 0; i < n; i += 2) {
      const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n,
        t2 = a0 + ((a1 - a0) * Math.min(i + 2, n)) / n;
      quad(c, P(t0), P(t1), P(t2), col);
    }
  };

  // scallop-shell sunburst: fluted gold rays on dark bronze, lobed rim, rising-sun hub
  const fan = (o, cy, F, R, n, k) => {
    const P = (r, t, off) =>
      o === 'z' ? [r * Math.cos(t), cy + r * Math.sin(t), F + off] : [F + off, cy + r * Math.sin(t), r * Math.cos(t)];
    const d = Math.PI / n, rr = [0.2, 0.42, 0.64, 0.84, 1];
    const A = [0xffe2a0, 0xffc866, 0xf0a23c, 0xc9772a], B = [0xffd484, 0xf4b04a, 0xd98a30, 0xa85e22];
    const rl = R * Math.sin(d / 2) * 0.92;
    for (let i = 0; i < n; i++) {
      const t0 = i * d, t1 = t0 + d, tm = t0 + d / 2;
      quad(P(0, 0, 0), P(R, t0, 0), P(R, tm, 0), P(R, t1, 0), 0x1c0f0a);
      const ta = t0 + 0.15 * d, tb = t1 - 0.15 * d, pal = i % 2 ? B : A;
      for (let s = 0; s < 4; s++)
        quad(P(R * rr[s], ta, 0.2), P(R * rr[s + 1], ta, 0.2), P(R * rr[s + 1], tb, 0.2), P(R * rr[s], tb, 0.2), mul(pal[s], k));
      // champagne rim line
      quad(P(R - 0.32, t0, 0.4), P(R, t0, 0.4), P(R, t1, 0.4), P(R - 0.32, t1, 0.4), mul(0xf3dca6, k));
      // golden scallop lobe with dark heart
      const u = R * Math.cos(tm), v = cy + R * Math.sin(tm);
      semi(o, u, v, F + 0.2, rl, tm - Math.PI / 2, tm + Math.PI / 2, mul(0xedc983, k), 6);
      semi(o, u, v, F + 0.4, rl * 0.48, tm - Math.PI / 2, tm + Math.PI / 2, 0x2a160c, 4);
    }
    semi(o, 0, cy, F + 0.2, R * 0.13, 0, Math.PI, mul(0xfff0c0, k), 10);
    const m = 12;
    for (let i = 0; i < m; i++) {
      const t0 = (Math.PI * i) / m, t1 = (Math.PI * (i + 1)) / m, r0 = R * 0.2, r1 = R * 0.2 + 0.34;
      quad(P(r0, t0, 0.4), P(r1, t0, 0.4), P(r1, t1, 0.4), P(r0, t1, 0.4), mul(0xf3dca6, k));
    }
  };

  /* ───────────── fenestration ───────────── */
  const FH = 4; // storey height, floors keyed from y = -372
  const LIT = [0x9a5c22, 0xdb9138, 0xffc86a];

  function windowCol(o, a, b, y0, y1, F, op) {
    const side = o === 'x', ym = (y0 + y1) / 2;
    const base = side ? sideC(ym) : frontC(ym);
    const key = Math.round((a + b) * 5) + Math.round(F * 13) + (side ? 7919 : 0);
    if (op.lancet) {
      rect(o, a, b, y0, y1, F + 0.15, mul(base, 0.42));
      const l0 = y0 + 1.5, l1 = y1 - 1.2, cs = [0xffcf7a, 0xf5ad48, 0xd4832c, 0x9a5418];
      for (let s = 0; s < 4; s++)
        rect(o, a + 0.18, b - 0.18, l0 + ((l1 - l0) * s) / 4, l0 + ((l1 - l0) * (s + 1)) / 4, F + 0.3, mul(cs[s], side ? 0.7 : 1));
      for (let t = 1; t < 4; t++) {
        const ty = l0 + ((l1 - l0) * t) / 4;
        rect(o, a, b, ty - 0.12, ty + 0.12, F + 0.45, mul(base, 0.6));
      }
      return;
    }
    if (y1 <= -212 || op.groove) {
      rect(o, a, b, y0, y1, F + 0.15, mul(base, op.groove ? 0.42 : 0.64));
      return;
    }
    rect(o, a, b, y0, y1, F + 0.15, mul(base, 0.42));
    const stack = hash(key, 4242) < 0.05; // a dim stair-shaft now and then
    const spC = mul(base, 0.82);
    for (let j = Math.floor((y0 + 372) / FH); ; j++) {
      const yb = -372 + j * FH;
      if (yb >= y1 - 0.01) break;
      const s0 = Math.max(yb, y0), s1 = Math.min(yb + 1.4, y1);
      if (s1 > s0) rect(o, a, b, s0, s1, F + 0.3, spC);
      const w0 = yb + 1.55;
      let w1 = yb + FH - 0.12;
      if (w0 < y0 || w1 > y1) continue;
      const act = hash(j * 31 + (side ? 5 : 0), Math.round(F) + 77) < 0.13; // a wakeful floor
      let p = (act ? 0.3 : 0.03) + (ym > 36 ? 0.04 : 0);
      if (op.sparse) p *= 0.5;
      let col = 0;
      if (stack) { if (hash(key + 1, j) < 0.8) col = 0x6e4420; }
      else if (hash(key, j) < p) {
        const v = hash(key + 3, j + 11);
        col = v < 0.5 ? LIT[0] : v < 0.85 ? LIT[1] : LIT[2];
        if (hash(key + 9, j) < 0.3) w1 = w0 + 1.2; // half-drawn blind
      }
      if (!col) continue;
      const hz = Math.max(0.55, Math.min(1, 0.55 + ((yb + 260) / 160) * 0.45));
      rect(o, a + 0.14, b - 0.14, w0, w1, F + 0.3, mul(col, hz * (side ? 0.7 : 1)), true);
    }
  }

  // rhythmic bay: groups of slender windows between major piers, minor mullions inside groups
  function facade(o, a0, a1, y0, y1, F, groups, op = {}) {
    const W = op.w || 1.6, M = op.m || 0.8, P = op.P || 2.4, E = op.e || 1.2;
    const el = [['e', E]];
    groups.forEach((g, gi) => {
      if (gi) el.push(['P', P]);
      for (let i = 0; i < g; i++) { if (i) el.push(['m', M]); el.push(['w', W]); }
    });
    el.push(['e', E]);
    const tot = el.reduce((s, e) => s + e[1], 0), k = (a1 - a0) / tot;
    const ym = (y0 + y1) / 2, h = y1 - y0, side = o === 'x';
    const fc = mul(side ? sideC(ym) : frontC(ym), 0.95 + 0.1 * hash(Math.round(a0 * 3 + F * 7), Math.round(y0)));
    let a = a0;
    for (const [t, w0] of el) {
      const w = w0 * k, c = a + w / 2;
      if (t === 'w') windowCol(o, a, a + w, y0, y1, F, op);
      else {
        const pr = t === 'P' ? 1.5 : t === 'e' ? 0.9 : 0.6;
        const pc = mul(fc, t === 'P' ? 1.5 : t === 'e' ? 1.35 : 1.2);
        if (side) box(F, ym, c, pr * 2, h, w, div65(pc));
        else {
          box(c, ym, F, w, h, pr * 2, pc);
          if (t === 'P') rect('z', a + 0.06, a + 0.44, y0, y1, F + 1.65, mul(copper(ym), 0.8));
        }
      }
      a += w;
    }
  }

  // corner pylon face: one slit window flanked by paired flutes
  function cornerFace(o, a0, a1, y0, y1, F, op = {}) {
    const c = (a0 + a1) / 2, wd = a1 - a0, ym = (y0 + y1) / 2, h = y1 - y0, side = o === 'x';
    const fc = side ? sideC(ym) : frontC(ym);
    windowCol(o, c - 0.75, c + 0.75, y0, y1, F, { sparse: true, groove: op.groove });
    for (const f of [-0.34, -0.2, 0.2, 0.34]) {
      const p = c + f * wd;
      if (side) box(F, ym, p, 1.0, h, 0.8, div65(mul(fc, 1.4)));
      else box(p, ym, F, 0.8, h, 1.0, mul(fc, 1.55));
    }
  }

  /* ───────────── the stepped shaft ───────────── */
  const PC = 1.8; // corner pylon projection
  const TIERS = [
    { cuts: [-370, -340, -308, -276, -244, -212, -180, -152, -128], hw: 66, F: 50, c: 10, bw: 17, pb: 4, sb: 14, ps: 3,
      fg: [2, 3, 2, 3, 2], bg: [1, 2, 3, 2, 1], sg: [2, 1, 2, 1, 2], sbg: [1, 2, 2, 2, 1], rise: 6, br: 5 },
    { cuts: [-128, -100], hw: 58, F: 45, c: 9, bw: 16, pb: 4, sb: 13, ps: 3,
      fg: [2, 3, 1, 3, 2], bg: [1, 2, 3, 2, 1], sg: [2, 3, 2], sbg: [2, 3, 2], rise: 7, br: 5 },
    { cuts: [-100, -72], hw: 50, F: 40, c: 8, bw: 15, pb: 4, sb: 12, ps: 3,
      fg: [2, 1, 2, 1, 2], bg: [1, 2, 2, 2, 1], sg: [1, 3, 1], sbg: [2, 3, 2], rise: 9, br: 6 },
    { cuts: [-72, -44, -16, 12, 36], hw: 44, F: 35, c: 8, bw: 14, pb: 4, sb: 10, ps: 3,
      fg: [2, 3, 2], bg: [1, 3, 1], bop: { P: 4, e: 2.5 }, sg: [1, 2, 1], sbg: [1, 3, 1], rise: 12, br: 8, emblem: true },
    { cuts: [36, 52], hw: 37, F: 30, c: 6, bw: 12, pb: 3, sb: 9, ps: 3,
      fg: [1, 3, 1], bg: [1, 3, 1], bop: { P: 3.5, e: 2 }, sg: [2, 2], sbg: [1, 3, 1], rise: 8, br: 0 },
    { cuts: [52, 68], hw: 30, F: 25, c: 5, bw: 10, pb: 2.5, sb: 8, ps: 2,
      fg: [2, 2], bg: [3], bop: { w: 3, e: 3.5, m: 1.2, lancet: true }, sg: [2, 1], sbg: [1, 2, 1], rise: 7, br: 0 },
  ];

  function tier(T) {
    const { cuts, hw, F, c, bw, pb, sb, ps, fg, bg, sg, sbg, bop = {}, rise, br } = T;
    const cw = c + PC, cx = hw + (PC - c) / 2, cz = F + (PC - c) / 2;
    const bz = F + pb / 2 - 2, bd = pb + 4;
    const fgR = [...fg].reverse(), sgR = [...sg].reverse();

    for (let i = 0; i < cuts.length - 1; i++) {
      const s0 = cuts[i], s1 = cuts[i + 1], ym = (s0 + s1) / 2, h = s1 - s0;
      const cf = frontC(ym), cs = sideC(ym);
      mbox(0, ym, 0, 2 * hw, h, 2 * F, cf, cs);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) mbox(sx * cx, ym, sz * cz, cw, h, cw, mul(cf, 1.1), cs);
      cornerFace('z', hw - c, hw + PC, s0, s1, F + PC);
      cornerFace('z', -hw - PC, -hw + c, s0, s1, F + PC);
      cornerFace('x', F - c, F + PC, s0, s1, hw + PC + 0.15);
      cornerFace('x', -F - PC, -F + c, s0, s1, hw + PC + 0.15);
      // front fields + central bay
      facade('z', bw, hw - c, s0, s1, F, fg);
      facade('z', -(hw - c), -bw, s0, s1, F, fgR);
      mbox(0, ym, bz, 2 * bw, h, bd, mul(cf, 1.08), cs);
      facade('z', -bw + 0.2, bw - 0.2, s0, s1, F + pb, bg, bop);
      // slate side fields + side bay
      facade('x', sb, F - c, s0, s1, hw + 0.15, sg);
      facade('x', -(F - c), -sb, s0, s1, hw + 0.15, sgR);
      mbox(hw + ps / 2 - 2, ym, 0, ps + 4, h, 2 * sb, cf, cs);
      facade('x', -sb + 0.2, sb - 0.2, s0, s1, hw + ps + 0.15, sbg);
      // copper glancing arrises
      const cu = copper(ym);
      rect('z', -hw - PC + 0.12, -hw - PC + 0.52, s0, s1, F + PC + 0.2, cu);
      rect('z', hw - c + 0.12, hw - c + 0.52, s0, s1, F + PC + 0.2, cu);
      rect('z', -bw + 0.3, -bw + 0.7, s0, s1, F + pb + 1.05, cu);
    }

    // ── shoulders: copings, risen pylons, stepped bay head ──
    const y1 = cuts[cuts.length - 1], g = gilt(y1), cu1 = copper(y1);
    const fw = hw - c - bw, sw = F - c - sb;
    for (const s of [-1, 1]) {
      box(s * (bw + fw / 2), y1 + 0.3, F, fw, 0.6, 4.2, g);
      box(hw, y1 + 0.3, s * (sb + sw / 2), 4.2, 0.6, sw, g);
    }
    box(0, y1 + 0.3, F + pb, 2 * bw + 0.5, 0.6, 4.2, g);
    box(hw + ps, y1 + 0.3, 0, 4.2, 0.6, 2 * sb + 0.5, g);

    const yr = y1 + rise, cfr = mul(frontC(y1 + rise / 2), 1.12), csr = sideC(y1 + rise / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * cx, pz = sz * cz;
      box(px, y1 + 0.3, pz, cw + 1.4, 0.6, cw + 1.4, cu1);
      mbox(px, y1 + rise / 2, pz, cw, rise, cw, cfr, csr);
      box(px, yr + 0.25, pz, cw + 0.5, 0.5, cw + 0.5, g);
      mbox(px, yr + 2, pz, cw - 3, 3, cw - 3, cfr, csr);
      box(px, yr + 3.7, pz, cw - 2.6, 0.4, cw - 2.6, g);
      const fwd = Math.max(1.2, cw - 6.4);
      mbox(px, yr + 5.15, pz, fwd, 2.5, fwd, cfr, csr);
    }
    cornerFace('z', hw - c, hw + PC, y1 + 0.6, yr, F + PC, { groove: true });
    cornerFace('z', -hw - PC, -hw + c, y1 + 0.6, yr, F + PC, { groove: true });
    cornerFace('x', F - c, F + PC, y1 + 0.6, yr, hw + PC + 0.15, { groove: true });
    cornerFace('x', -F - PC, -F + c, y1 + 0.6, yr, hw + PC + 0.15, { groove: true });
    rect('z', -hw - PC + 0.12, -hw - PC + 0.52, y1 + 0.6, yr, F + PC + 0.2, cu1);
    rect('z', hw - c + 0.12, hw - c + 0.52, y1 + 0.6, yr, F + PC + 0.2, cu1);

    if (br > 0) {
      const yb = y1 + br;
      mbox(0, y1 + br / 2, bz, 2 * bw, br, bd, cfr, csr);
      box(0, yb + 0.25, bz, 2 * bw + 0.5, 0.5, bd + 0.5, g);
      mbox(0, yb + 2, bz, 2 * bw - 6, 3, bd - 1.5, cfr, csr);
      box(0, yb + 3.7, bz, 2 * bw - 5.5, 0.4, bd - 1, g);
      mbox(0, yb + 5.15, bz, 2 * bw - 13, 2.5, bd - 3, cfr, csr);
      box(0, yb + 6.6, bz, 2 * bw - 12.5, 0.4, bd - 2.5, g);
      rect('z', -bw + 0.12, -bw + 0.52, y1 + 0.6, yb, F + pb + 0.2, cu1);
      if (T.emblem) fan('z', y1 + 1.2, F + pb + 0.2, 5.6, 9, 0.42); // gilded relief echoing the crown
    }
  }
  TIERS.forEach(tier);

  /* ───────────── crown podium (y 68–80) ───────────── */
  const cf6 = frontC(74), cs6 = sideC(74), G = gilt(84), G2 = gilt(120);
  mbox(0, 74, 0, 46, 12, 40, cf6, cs6);
  // jewel band beneath the shell
  for (let i = -5; i <= 5; i++) rect('z', i * 3 - 0.4, i * 3 + 0.4, 68.9, 69.9, 20.3, i % 2 ? 0xb9742a : 0xe39a3e);
  for (let i = -4; i <= 4; i++) rect('x', i * 3 - 0.4, i * 3 + 0.4, 68.9, 69.9, 23.45, i % 2 ? 0x7d4f1e : 0x9c6a2a);
  box(0, 70.8, 20, 35, 0.5, 1.4, G);
  box(23, 70.8, 0, 1.4, 0.5, 29, G);
  // the great scallop sunbursts
  fan('z', 71.5, 20.6, 15, 13, 1);
  fan('x', 71.5, 23.5, 13, 11, 0.68);

  // four finialled pylons guarding the shell
  const SL = [0xffd88a, 0xf0a646, 0xb86a24];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * 21, pz = sz * 18, pf = mul(cf6, 1.2);
    mbox(px, 79, pz, 6, 22, 6, pf, cs6);
    box(px, 90.25, pz, 6.6, 0.5, 6.6, G);
    mbox(px, 92, pz, 4, 3, 4, pf, cs6);
    box(px, 93.7, pz, 4.5, 0.4, 4.5, G);
    mbox(px, 95.15, pz, 2, 2.5, 2, pf, cs6);
    box(px, 98.3, pz, 0.45, 3.8, 0.45, G2);
    if (sz > 0) {
      for (const f of [-1.7, 1.7]) box(px + f, 79, 21, 0.8, 22, 0.8, mul(cf6, 1.7));
      for (let s = 0; s < 3; s++) rect('z', px - 0.4, px + 0.4, 71.5 + s * 5.5, 77 + s * 5.5, 21.3, SL[s]);
      rect('z', px - 2.88, px - 2.5, 68, 90, 21.2, copper(85));
    }
    if (sx > 0) {
      for (const f of [-1.7, 1.7]) box(24.15, 79, pz + f, 0.8, 22, 0.8, div65(mul(cs6, 1.45)));
      for (let s = 0; s < 3; s++) rect('x', pz - 0.4, pz + 0.4, 71.5 + s * 5.5, 77 + s * 5.5, 24.45, mul(SL[s], 0.66));
    }
  }

  /* ───────────── frozen-fountain crown: rings of gilded organ-pipes ───────────── */
  const S = 3.2, TOP = [0, 113, 106, 100, 94.5, 90];
  const SLOT = [0xffdd90, 0xf6b450, 0xc87a2a];
  const slot = (o, c, lo, hi, F, k) => {
    for (let s = 0; s < 3; s++)
      rect(o, c - 0.45, c + 0.45, lo + ((hi - lo) * s) / 3, lo + ((hi - lo) * (s + 1)) / 3, F, mul(SLOT[s], k));
  };
  for (let k = 5; k >= 1; k--) {
    const s = k * S, top = TOP[k], low = k < 5 ? TOP[k + 1] - 2.5 : 79.5;
    box(0, (79.5 + top - 0.8) / 2, 0, 2 * s - 1, top - 0.8 - 79.5, 2 * s - 1, mul(0x3b170d, 1 + 0.1 * (5 - k)));
    for (let i = -k; i <= k; i++) {
      const a = i * S, t = top + 1.5 * (1 - Math.abs(i) / k), lo = low + (k === 5 ? 1.2 : 2.2), hi = t - 0.7;
      const kk = i % 2 ? 0.86 : 1;
      // front rank (includes both corners)
      box(a, (low + t) / 2, s, 2.2, t - low, 2.2, 0x241913);
      slot('z', a, lo, hi, s + 1.25, kk);
      semi('z', a, t, s + 1.25, 1.1, 0, Math.PI, mul(0xe8c47e, kk), 6);
      rect('z', a - 1.06, a - 0.8, low, t, s + 1.25, 0x8a4e2a);
      // slate-side rank
      if (i < k) box(s, (low + t) / 2, a, 2.2, t - low, 2.2, div65(0x161c2a));
      slot('x', a, lo, hi, s + 1.25, kk * 0.66);
      semi('x', a, t, s + 1.25, 1.1, 0, Math.PI, mul(0xe8c47e, kk * 0.68), 6);
    }
  }

  /* ───────────── spire, needle, beacon ───────────── */
  const SP = [[112.6, 119, 4.4], [119, 124.5, 2.6], [124.5, 129.5, 1.5], [129.5, 133.5, 0.8], [133.5, 137, 0.3]];
  SP.forEach(([a, b, w], i) => {
    const col = i === 4 ? 0xd9c08a : i === 3 ? 0x8a7448 : 0x2a1c14;
    box(0, (a + b) / 2, 0, w, b - a, w, col);
    if (i < 3) {
      box(0, b + 0.2, 0, w + 0.7, 0.4, w + 0.7, G2);
      rect('z', -w * 0.18, w * 0.18, a + 0.8, b - 0.3, w / 2 + 0.15, i ? 0xf2b850 : 0xffd98a);
      rect('x', -w * 0.18, w * 0.18, a + 0.8, b - 0.3, w / 2 + 0.15, i ? 0xa87a34 : 0xb8924e);
    }
  });
  // gilded star-fins at the spire's root
  box(0, 114.9, 0, 7.6, 2.6, 0.4, 0xcfae6a);
  box(0, 114.9, 0, 0.4, 2.6, 7.6, 0xcfae6a);
  box(0, 117.1, 0, 5.8, 1.4, 0.36, 0xdcbd7c);
  box(0, 117.1, 0, 0.36, 1.4, 5.8, 0xdcbd7c);

  box(0, 137.2, 0, 0.7, 0.7, 0.7, 0xff2a1a);
  glow(0, 137.2, 0, 3.2, 0xff3a22, 0.95);
  glow(0, 137.2, 0, 11, 0xff2a18, 0.3);
  glow(0, 76, 21.5, 20, 0xffa544, 0.28);
  glow(0, 97, 12, 34, 0xff9a3c, 0.14);
  glow(24.5, 76, 0, 14, 0xff8c34, 0.12);
}
