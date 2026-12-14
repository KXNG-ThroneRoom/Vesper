// viaduct.js — 1930s Art Deco elevated railway + streamline moderne express.
// Standalone module, no imports. API: box(x,y,z,w,h,d,color), quad(a,b,c,d,color), glow(x,y,z,r,color,opacity)

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function mix(c1, c2, t) {
  t = clamp(t, 0, 1);
  const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t));
  const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t));
  const b = Math.round(lerp(c1 & 255, c2 & 255, t));
  return (r << 16) | (g << 8) | b;
}
const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function kit(box, quad) {
  // box by extents
  const B = (x0, x1, y0, y1, z0, z1, c) =>
    box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), c);
  // flat rectangle in XY plane
  const rect = (x0, x1, y0, y1, z, c) => quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c);
  // disc / ring in XY plane
  const disc = (x, y, z, r, c, n = 12) => {
    const p = (k) => {
      const a = (2 * Math.PI * k) / n;
      return [x + r * Math.cos(a), y + r * Math.sin(a), z];
    };
    for (let i = 0; i < n; i += 2) quad([x, y, z], p(i), p(i + 1), p(i + 2), c);
  };
  const ring = (x, y, z, r0, r1, c, n = 12) => {
    for (let i = 0; i < n; i++) {
      const a0 = (2 * Math.PI * i) / n, a1 = (2 * Math.PI * (i + 1)) / n;
      quad(
        [x + r0 * Math.cos(a0), y + r0 * Math.sin(a0), z],
        [x + r1 * Math.cos(a0), y + r1 * Math.sin(a0), z],
        [x + r1 * Math.cos(a1), y + r1 * Math.sin(a1), z],
        [x + r0 * Math.cos(a1), y + r0 * Math.sin(a1), z], c);
    }
  };
  return { B, rect, disc, ring };
}

// ─────────────────────────────────────────────────────────────────────────────
// VIADUCT
// ─────────────────────────────────────────────────────────────────────────────
export function viaduct({ box, quad, glow }) {
  const { B, rect, disc, ring } = kit(box, quad);
  const STONE = 0x0d0f15, STONE2 = 0x141720, COOL = 0x4f6a96, WARM = 0x9a6428;
  const GOLD = 0xb88c3c, GOLDB = 0xe2b65a, GOLDD = 0x6b5224, BRONZE = 0x2c231a;
  const ZF = 10;
  // [x, halfWidth, major]
  const PIERS = [[-231, 9, 0], [-144, 8, 0], [-58, 8, 1], [58, 8, 1], [144, 8, 0], [231, 9, 0]];
  // [centre x, radius]
  const SPANS = [[-187, 35], [-101, 35], [0, 50], [101, 35], [187, 35]];
  const bwOf = (p) => (p[2] ? 5 : 4.2);
  const inPylon = (x) => PIERS.some((p) => Math.abs(x - p[0]) < bwOf(p) + 0.9);

  // ── arches ────────────────────────────────────────────────────────────────
  function arch(cx, r, yC, yTop, zf, rich) {
    const yS = yC - r, N = r > 40 ? 28 : 22;
    const pt = (R, a, z) => [cx - R * Math.cos(a), yS + R * Math.sin(a), z];
    const wOf = (a) => 1 - Math.sin(a);
    const strip = (r0, r1, z, colFn) => {
      for (let i = 0; i < N; i++) {
        const a0 = (Math.PI * i) / N, a1 = (Math.PI * (i + 1)) / N;
        quad(pt(r0, a0, z), pt(r0, a1, z), pt(r1, a1, z), pt(r1, a0, z), colFn(i, wOf((a0 + a1) / 2)));
      }
    };
    const zs = zf + (rich ? 1 : 0.5);
    for (let i = 0; i < N; i++) {
      const a0 = (Math.PI * i) / N, a1 = (Math.PI * (i + 1)) / N, w = wOf((a0 + a1) / 2);
      const p0 = pt(r, a0, zf), p1 = pt(r, a1, zf);
      // spandrel faces
      quad(p0, p1, [p1[0], yTop, zf], [p0[0], yTop, zf], mix(STONE, STONE2, 0.25 + 0.5 * rnd(i * 3.1 + cx)));
      quad([p0[0], p0[1], -zf], [p1[0], p1[1], -zf], [p1[0], yTop, -zf], [p0[0], yTop, -zf], 0x08090d);
      // soffit, underlit warm at the springings
      quad(pt(r, a0, -zs), pt(r, a1, -zs), pt(r, a1, zs), pt(r, a0, zs),
        mix(0x050608, rich ? 0x4d2e12 : 0x2a1a0c, w * w));
    }
    if (!rich) {
      strip(r, r + 3, zf + 0.2, (i) => (i % 2 ? 0x10121a : 0x13151e));
      strip(r, r + 0.35, zf + 0.4, (i, w) => mix(0x2f4060, 0x8a5c2a, w * w));
      return;
    }
    // stepped archivolt
    strip(r, r + 6, zf + 0.3, (i, w) => mix(i % 2 ? 0x141722 : 0x181b27, 0x3a2a1c, w * w * 0.6));
    strip(r + 6, r + 6.5, zf + 0.5, (i, w) => mix(GOLDD, GOLD, w));
    strip(r, r + 1.4, zf + 0.6, (i, w) => mix(0x1f2330, 0x4a3420, w * w));
    strip(r, r + 0.4, zf + 0.9, (i, w) => mix(COOL, 0xe0a24e, w * w));
    // gilded soffit ribs
    const R = r - 0.9;
    for (const zr of [-6.5, 0, 6.5]) {
      for (let i = 0; i < N; i++) {
        const a0 = (Math.PI * i) / N, a1 = (Math.PI * (i + 1)) / N, w = wOf((a0 + a1) / 2), ww = w * w;
        quad(pt(R, a0, zr - 0.7), pt(R, a1, zr - 0.7), pt(R, a1, zr + 0.7), pt(R, a0, zr + 0.7), mix(0x14110d, 0xa87632, ww));
        quad(pt(r, a0, zr + 0.7), pt(r, a1, zr + 0.7), pt(R, a1, zr + 0.7), pt(R, a0, zr + 0.7), mix(0x0c0b0a, 0x6b4a22, ww));
        quad(pt(r, a0, zr - 0.7), pt(r, a1, zr - 0.7), pt(R, a1, zr - 0.7), pt(R, a0, zr - 0.7), mix(0x08080a, 0x3a2812, ww));
      }
    }
    // transverse coffer bands
    for (let i = 1; i < N; i += 2) {
      const a = (Math.PI * i) / N, da = 0.6 / r;
      quad(pt(r - 0.3, a - da, -zf), pt(r - 0.3, a + da, -zf), pt(r - 0.3, a + da, zf), pt(r - 0.3, a - da, zf),
        mix(0x0b0c10, 0x7a5426, wOf(a)));
    }
    // keystone
    B(cx - 2.6, cx + 2.6, yC - 0.8, yC + 6, zf, zf + 1.3, 0x1c1f2a);
    B(cx - 1.6, cx + 1.6, yC - 1.2, yC + 6.4, zf, zf + 1.7, 0x252936);
    B(cx - 0.5, cx + 0.5, yC - 0.2, yC + 5.6, zf + 1.6, zf + 1.85, GOLD);
    B(cx - 1.1, cx + 1.1, yC + 5.6, yC + 6.0, zf + 1.6, zf + 1.85, GOLDD);
    // masonry course lines
    for (let Y = yTop - 8; Y > yS + 2; Y -= 8) {
      const dy = Y - yS, Ro = r + 6.5;
      if (dy >= Ro) rect(cx - r, cx + r, Y, Y + 0.2, zf + 0.15, 0x1a1d28);
      else {
        const h = Math.sqrt(Ro * Ro - dy * dy);
        if (h < r - 0.5) {
          rect(cx - r, cx - h, Y, Y + 0.2, zf + 0.15, 0x1a1d28);
          rect(cx + h, cx + r, Y, Y + 0.2, zf + 0.15, 0x1a1d28);
        }
      }
    }
    // spandrel sunburst medallions
    for (const sx of [-1, 1]) {
      const mx = cx + sx * r * 0.86, rm = r * 0.12, my = yTop - 3.5 - rm;
      disc(mx, my, zf + 0.3, rm, 0x16130f, 12);
      ring(mx, my, zf + 0.45, rm * 0.82, rm, 0x9a7632, 12);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4, rr = rm * (k % 2 ? 0.55 : 0.74), z = zf + 0.55;
        quad([mx, my, z], [mx + rr * Math.cos(a - 0.14), my + rr * Math.sin(a - 0.14), z],
          [mx + rr * Math.cos(a + 0.14), my + rr * Math.sin(a + 0.14), z],
          [mx + rr * Math.cos(a + 0.14), my + rr * Math.sin(a + 0.14), z], k % 2 ? GOLDD : 0x8c6a2c);
      }
      disc(mx, my, zf + 0.7, rm * 0.2, GOLDB, 8);
    }
  }
  SPANS.forEach(([cx, r]) => arch(cx, r, -10, -6, ZF, true));
  SPANS.forEach(([cx, r]) => arch(cx, r, -166, -158, 8, false));
  // lower tier strut walk
  B(-240, 240, -158, -155, -9, 9, 0x10121a);
  B(-240, 240, -155.7, -155.3, -9.15, 9.15, GOLDD);
  for (const s of [1, -1]) {
    B(-240, 240, -155, -153.6, s * 8.2, s * 9, 0x151821);
    B(-240, 240, -153.6, -153.45, s * 8.85, s * 9.05, 0x34466a);
  }

  // ── piers, buttresses, pylons ─────────────────────────────────────────────
  PIERS.forEach((P) => {
    const [px, hw, major] = P;
    const yS = major ? -60 : -45, bw = bwOf(P), K = major ? 1.35 : 1;
    const T = [[-6, -150, 0, 11, 0x0e1016], [-150, -250, 2, 12.5, 0x0b0d12], [-250, -330, 4, 14, 0x090a0f], [-330, -360, 7, 16.5, 0x07080c]];
    T.forEach(([yt, yb, d, hd, c], ti) => {
      const a = hw + d;
      B(px - a, px + a, yb, yt, -hd, hd, c);
      if (ti > 0) {
        B(px - a - 0.7, px + a + 0.7, yt, yt + 3, -hd - 0.7, hd + 0.7, mix(c, 0x2a2e3a, 0.5));
        B(px - a - 0.9, px + a + 0.9, yt + 3, yt + 3.4, -hd - 0.9, hd + 0.9, ti === 1 ? GOLDD : 0x3d3018);
      }
      // cool / warm rim edges
      B(px - a, px - a + 0.35, yb, yt, hd, hd + 0.12, mix(COOL, c, ti * 0.3));
      B(px + a - 0.35, px + a, yb, yt, hd, hd + 0.12, mix(WARM, c, ti * 0.3));
    });
    // impost
    B(px - hw - 0.8, px + hw + 0.8, yS - 3, yS, -11.8, 11.8, 0x1b1e29);
    B(px - hw - 1, px + hw + 1, yS, yS + 0.5, -12, 12, GOLD);
    B(px - hw - 0.4, px + hw + 0.4, yS - 5, yS - 3, -11.4, 11.4, 0x151821);
    // tier-2 face
    B(px - 4, px - 2.8, -246, -160, 12.5, 12.8, 0x12141c);
    B(px + 2.8, px + 4, -246, -160, 12.5, 12.8, 0x12141c);
    B(px - 0.25, px + 0.25, -246, -160, 12.5, 12.75, 0x4a3a1c);
    // buttresses
    B(px - bw, px + bw, -150, -1.2, 10.5, 14, 0x10121a);
    B(px - bw, px + bw, -150, -1.2, -14, -10.5, 0x0a0b10);
    const ySc = yS - 14;
    for (const fx of [-0.56, 0, 0.56]) {
      for (let j = 0; j < 10; j++) {
        const y0 = -146 + j * 11.6, y1 = y0 + 11.2, lit = Math.exp(-Math.abs((y0 + y1) / 2 - ySc) / 20);
        B(px + fx * bw - 0.55, px + fx * bw + 0.55, y0, y1, 14, 14.35, mix(0x191c27, 0x94602a, lit * 0.85));
      }
    }
    // gilded "frozen fountain" under the cornice
    [[-0.72, 10, GOLDD], [-0.36, 15, 0x9a7632], [0, 20, GOLD], [0.36, 15, 0x9a7632], [0.72, 10, GOLDD]].forEach(([f, h, c]) =>
      B(px + f * bw - 0.35, px + f * bw + 0.35, -29, -29 + h, 14, 14.3, c));
    B(px - bw + 0.3, px + bw - 0.3, -30, -29, 14, 14.4, GOLDD);
    // front sconce
    B(px - 1.5, px + 1.5, ySc - 3.4, ySc + 3.6, 14.3, 14.7, 0x2a2016);
    B(px - 0.6, px + 0.6, ySc - 2.6, ySc - 2, 14.7, 15.3, GOLDD);
    B(px - 1, px + 1, ySc - 2, ySc - 1.4, 14.7, 15.6, GOLD);
    B(px - 1.4, px + 1.4, ySc - 1.4, ySc - 0.8, 14.7, 15.9, GOLDB);
    B(px - 1.1, px + 1.1, ySc - 0.8, ySc + 2, 14.7, 15.6, 0xffcf7a);
    for (const f of [-0.75, 0, 0.75]) B(px + f - 0.08, px + f + 0.08, ySc - 0.8, ySc + 2.6, 15.6, 15.75, GOLD);
    B(px - 1.3, px + 1.3, ySc + 2, ySc + 2.3, 14.7, 15.8, GOLD);
    B(px - 0.8, px + 0.8, ySc + 2.3, ySc + 2.9, 14.7, 15.3, GOLDD);
    glow(px, ySc + 0.8, 16.4, 11, 0xffa446, 0.5);
    // inner faces: flutes + sconce underlighting the arch
    for (const sx of [-1, 1]) {
      if (Math.abs(px) > 200 && sx * px > 0) continue;
      const x0 = px + sx * hw, ySi = yS - 12, yA = -148, yB = yS - 5;
      for (const zr of [-6, 0, 6]) {
        for (let j = 0; j < 4; j++) {
          const y0 = lerp(yA, yB, j / 4), y1 = lerp(yA, yB, (j + 1) / 4) - 0.3;
          const lit = Math.exp(-Math.abs((y0 + y1) / 2 - ySi) / 26);
          B(x0, x0 + sx * 0.35, y0, y1, zr - 0.9, zr + 0.9, mix(0x1c202c, 0xb07a34, lit * 0.8));
        }
      }
      B(x0, x0 + sx * 0.5, ySi - 2.5, ySi + 2.5, -1.3, 1.3, 0x3a2c1a);
      B(x0, x0 + sx * 1.6, ySi - 1.5, ySi - 0.8, -1.1, 1.1, GOLDB);
      B(x0 + sx * 0.5, x0 + sx * 1.3, ySi - 0.8, ySi + 1.6, -0.8, 0.8, 0xffd58a);
      B(x0, x0 + sx * 1.5, ySi + 1.6, ySi + 1.9, -1, 1, GOLD);
      glow(px + sx * (hw + 2), ySi + 1, 0, 15, 0xffa040, 0.38);
    }
    // pylons above the deck
    for (const s of [1, -1]) {
      const zc = s * 11.6;
      const tiers = [[-1.2, 9 * K, bw, 2.6, 0x12141c], [9 * K, 15 * K, bw - 1.2, 2.0, 0x151822], [15 * K, 19.5 * K, bw - 2.3, 1.4, 0x191c27]];
      tiers.forEach(([y0, y1, a, h, c], ti) => {
        B(px - a, px + a, y0, y1, zc - h, zc + h, c);
        B(px - a - 0.2, px + a + 0.2, y1 - 0.35, y1, zc - h - 0.2, zc + h + 0.2, ti ? GOLD : 0x9a7632);
        B(px - a, px - a + 0.3, y0, y1 - 0.35, zc + h, zc + h + 0.1, COOL);
        B(px + a - 0.3, px + a, y0, y1 - 0.35, zc + h, zc + h + 0.1, WARM);
      });
      B(px - bw - 0.15, px + bw + 0.15, -1.2, 0.3, zc - 2.75, zc + 2.75, 0x1c1f2a);
      B(px - bw - 0.2, px + bw + 0.2, 0.3, 0.5, zc - 2.8, zc + 2.8, GOLDD);
      const zf1 = zc + 2.6;
      // gold inlays + sunburst plaque on the camera-facing face
      for (const f of [-0.55, 0, 0.55]) B(px + f * bw - 0.15, px + f * bw + 0.15, 6.2, 9 * K - 1, zf1, zf1 + 0.12, f ? 0x9a7632 : GOLD);
      const Rr = bw * 0.8, zq = zf1 + 0.14, by = 1.4;
      for (let k = 0; k < 7; k++) {
        const a = (Math.PI * (k + 0.5)) / 7, rr = Rr * (k % 2 ? 0.78 : 1);
        const p1 = [px + rr * Math.cos(a - 0.1), by + rr * Math.sin(a - 0.1), zq];
        const p2 = [px + rr * Math.cos(a + 0.1), by + rr * Math.sin(a + 0.1), zq];
        quad([px, by, zq], p1, p2, p2, k % 2 ? GOLD : GOLDB);
      }
      disc(px, by, zq + 0.05, bw * 0.22, GOLDB, 8);
      B(px - bw + 0.5, px + bw - 0.5, 0.75, 1.05, zf1, zf1 + 0.16, GOLD);
      // chevron on tier 2
      {
        const a2 = (bw - 1.2) * 0.62, zt = zc + 2.0 + 0.12, yT = 15 * K - 1.6, yBm = 9 * K + 0.9;
        for (const d of [-1, 1])
          quad([px + d * a2, yT, zt], [px, yBm, zt], [px, yBm + 1.1, zt], [px + d * a2, yT + 1.1, zt], GOLD);
      }
      for (const f of [-0.8, 0, 0.8]) {
        const a3 = (bw - 2.3) * f;
        B(px + a3 - 0.12, px + a3 + 0.12, 15 * K + 0.3, 19.5 * K - 0.5, zc + 1.4, zc + 1.55, GOLD);
      }
      for (const sx of [-1, 1]) B(px + sx * bw, px + sx * (bw + 0.1), 1, 9 * K - 1, zc - 0.2, zc + 0.2, 0xd8aa50);
      // lantern
      const y0 = 19.5 * K, gw = bw - 3.2, gh = 3 * K;
      B(px - gw, px + gw, y0, y0 + gh, zc - 0.9, zc + 0.9, 0xffc060);
      for (const a of [-1, 1]) for (const b of [-1, 1])
        B(px + a * gw - 0.12, px + a * gw + 0.12, y0, y0 + gh + 0.1, zc + b * 0.9 - 0.12, zc + b * 0.9 + 0.12, BRONZE);
      B(px - gw - 0.08, px + gw + 0.08, y0 + gh * 0.5 - 0.08, y0 + gh * 0.5 + 0.08, zc - 0.98, zc + 0.98, GOLD);
      B(px - gw - 0.4, px + gw + 0.4, y0 + gh, y0 + gh + 0.4, zc - 1.3, zc + 1.3, 0x1c1f2a);
      B(px - gw * 0.6, px + gw * 0.6, y0 + gh + 0.4, y0 + gh + 0.9, zc - 0.8, zc + 0.8, 0x232733);
      B(px - 0.15, px + 0.15, y0 + gh + 0.9, y0 + gh + 0.9 + 2.6 * K, zc - 0.15, zc + 0.15, GOLD);
      B(px - 0.3, px + 0.3, y0 + gh + 0.9 + 2.6 * K, y0 + gh + 1.4 + 2.6 * K, zc - 0.3, zc + 0.3, GOLDB);
      glow(px, y0 + gh * 0.5, zc + 1.6, 5.5 * K, 0xffae4c, 0.5);
    }
  });

  // ── deck structure ────────────────────────────────────────────────────────
  B(-240, 240, -6, -1.2, -10.8, 10.8, 0x12141b);
  B(-240, 240, -2.6, -1.3, -11.4, 11.4, 0x1b1e29);
  B(-240, 240, -3.0, -2.7, -11.1, 11.1, GOLDD);
  B(-240, 240, -6, -5.4, -10.95, 10.95, 0x1a1d27);
  B(-240, 240, -1.55, -1.35, 11.4, 11.47, 0x5a78a8);
  for (let x = -238.8; x < 240; x += 2.4) {
    if (inPylon(x)) continue;
    B(x - 0.6, x + 0.6, -4.15, -3.05, 10.8, 11.35, 0x171a23);
  }
  // track bed
  B(-240, 240, -1.2, -0.72, -3.4, 3.4, 0x1a191b);
  for (let i = 0; i < 200; i++) {
    const x = -238.8 + i * 2.4;
    B(x - 0.4, x + 0.4, -0.72, -0.5, -2.5, 2.5, i % 7 === 3 ? 0x33261d : 0x2b2019);
  }
  const lampD = (x) => {
    const m = (((x + 216) % 48) + 48) % 48;
    return Math.min(m, 48 - m);
  };
  for (const s of [1, -1]) {
    B(-240, 240, -0.5, -0.06, s * 1.6, s * 1.9, 0x23262e);
    for (let i = 0; i < 60; i++) {
      const xc = -236 + i * 8, d = lampD(xc), t = Math.exp((-d * d) / 90);
      B(xc - 4, xc + 4, -0.06, 0, s * 1.65, s * 1.85, mix(0x8698b4, 0xf0c078, t));
    }
    B(-240, 240, -0.5, -0.16, s * 1.11, s * 1.29, 0x33261f); // check rail
    B(-240, 240, -1.2, -0.4, s * 3.4, s * 3.9, 0x2b2d36); // curb
    B(-240, 240, -1.2, -0.6, s * 3.9, s * 9, 0x1f2128); // walkway
    B(-240, 240, -0.65, -0.55, s * 4.41, s * 4.59, 0x7a5c28); // brass strip
    B(-240, 240, -1.2, 0.6, s * 9, s * 10.6, 0x191c25); // parapet plinth
    B(-240, 240, 0.6, 0.72, s * 8.9, s * 10.7, 0x2a2e3a);
    B(-240, 240, 0.9, 1.1, s * 9.65, s * 9.95, BRONZE);
    B(-240, 240, 3.15, 3.45, s * 9.55, s * 10.05, 0x4a3a22);
    B(-240, 240, 3.45, 3.5, s * 9.7, s * 9.9, 0x9a7a3a);
  }
  // lamp standards
  const lamp = (x, s) => {
    const z = s * 9.8;
    B(x - 0.45, x + 0.45, 3.9, 4.7, z - 0.45, z + 0.45, 0x33281b);
    B(x - 0.56, x + 0.56, 4.7, 4.84, z - 0.56, z + 0.56, GOLD);
    B(x - 0.17, x + 0.17, 4.84, 10.2, z - 0.17, z + 0.17, 0x2a2119);
    B(x - 0.25, x + 0.25, 7.4, 7.55, z - 0.25, z + 0.25, GOLDD);
    B(x - 0.36, x + 0.36, 10.2, 10.45, z - 0.36, z + 0.36, 0x33281b);
    B(x - 0.5, x + 0.5, 10.45, 10.57, z - 0.5, z + 0.5, GOLD);
    B(x - 0.4, x + 0.4, 10.57, 12.1, z - 0.4, z + 0.4, 0xffd58a);
    for (const a of [-1, 1]) for (const b of [-1, 1])
      B(x + a * 0.42 - 0.07, x + a * 0.42 + 0.07, 10.57, 12.2, z + b * 0.42 - 0.07, z + b * 0.42 + 0.07, 0x2a2119);
    B(x - 0.47, x + 0.47, 11.28, 11.38, z - 0.47, z + 0.47, GOLD);
    B(x - 0.62, x + 0.62, 12.1, 12.3, z - 0.62, z + 0.62, 0x33281b);
    B(x - 0.42, x + 0.42, 12.3, 12.5, z - 0.42, z + 0.42, 0x3d3122);
    B(x - 0.22, x + 0.22, 12.5, 12.7, z - 0.22, z + 0.22, GOLDD);
    B(x - 0.06, x + 0.06, 12.7, 13.5, z - 0.06, z + 0.06, GOLD);
    glow(x, 11.3, z, 4.5, 0xffb65c, 0.55);
    // painted light pools on the walkway
    quad([x - 7, -0.52, s * 8.9], [x + 7, -0.52, s * 8.9], [x + 3.5, -0.52, s * 4.1], [x - 3.5, -0.52, s * 4.1], 0x33261a);
    quad([x - 4, -0.48, s * 8.9], [x + 4, -0.48, s * 8.9], [x + 1.8, -0.48, s * 5.6], [x - 1.8, -0.48, s * 5.6], 0x4f3a1e);
    quad([x - 1.8, -0.44, s * 8.9], [x + 1.8, -0.44, s * 8.9], [x + 0.8, -0.44, s * 7.2], [x - 0.8, -0.44, s * 7.2], 0x6e5226);
  };
  // semaphore signals (back parapet)
  const semaphore = (x) => {
    const z = -9.8, zq = z + 0.3, c = 0x24272f;
    B(x - 0.45, x + 0.45, 3.9, 4.5, z - 0.45, z + 0.45, BRONZE);
    B(x - 0.16, x + 0.16, 4.5, 15.5, z - 0.16, z + 0.16, c);
    B(x - 0.3, x + 0.3, 15.5, 15.7, z - 0.3, z + 0.3, 0x33281b);
    B(x - 0.08, x + 0.08, 15.7, 16.9, z - 0.08, z + 0.08, GOLD);
    // home arm, raised 45° (clear)
    const py = 14.2, n = 0.25;
    quad([x - n, py - n, zq], [x + n, py + n, zq], [x - 3 + n, py + 3 + n, zq], [x - 3 - n, py + 3 - n, zq], 0xa82a22);
    quad([x - 2.1 - n, py + 2.1 - n, zq + 0.04], [x - 2.1 + n, py + 2.1 + n, zq + 0.04],
      [x - 2.5 + n, py + 2.5 + n, zq + 0.04], [x - 2.5 - n, py + 2.5 - n, zq + 0.04], 0xe6dcc6);
    B(x + 0.1, x + 1.0, py - 0.4, py + 0.35, z + 0.16, z + 0.36, 0x15161b);
    B(x + 0.4, x + 0.75, py - 0.2, py + 0.15, z + 0.36, z + 0.42, 0x5affc0);
    glow(x + 0.58, py - 0.02, z + 0.6, 1.6, 0x54ffb0, 0.6);
    // distant arm, horizontal
    rect(x - 3.2, x, 11.25, 11.85, zq, 0xb8922e);
    rect(x - 2.7, x - 2.3, 11.25, 11.85, zq + 0.04, 0x15120e);
    B(x + 0.1, x + 0.9, 11.2, 11.9, z + 0.16, z + 0.36, 0x15161b);
    B(x + 0.35, x + 0.68, 11.38, 11.7, z + 0.36, z + 0.42, 0xffb04a);
    // ladder
    rect(x + 0.45, x + 0.52, 4.5, 13.5, z + 0.25, c);
    rect(x + 0.98, x + 1.05, 4.5, 13.5, z + 0.25, c);
    for (let y = 5; y < 13.5; y += 1) rect(x + 0.45, x + 1.05, y, y + 0.07, z + 0.25, c);
    B(x - 0.2, x + 1.3, 13.5, 13.6, z - 0.5, z + 0.5, 0x1a1c22);
  };
  // parapet posts, railing bays, walkway inlays
  for (let k = 0; k <= 60; k++) {
    const x = -240 + 8 * k;
    for (const s of [1, -1]) {
      const z = s * 9.8;
      B(x - 0.07, x + 0.07, -0.65, -0.55, s * 4.3, s * 8.9, 0x121318);
      if (!inPylon(x)) {
        B(x - 0.7, x + 0.7, 0.6, 3.6, z - 0.7, z + 0.7, 0x1d202a);
        B(x - 0.9, x + 0.9, 3.6, 3.9, z - 0.9, z + 0.9, 0x2a2e3a);
        B(x - 0.08, x + 0.08, 1.0, 3.2, z + 0.7, z + 0.76, 0x8c6a2c);
        const isLamp = lampD(x) < 0.01 && Math.abs(x) < 230;
        if (isLamp) lamp(x, s);
        else if (s < 0 && (x === -104 || x === 96)) semaphore(x);
        else B(x - 0.35, x + 0.35, 3.9, 4.3, z - 0.35, z + 0.35, GOLD);
      }
      if (k === 60) continue;
      for (const o of [1.5, 2.3, 3.1, 4.9, 5.7, 6.5]) {
        const bx = x + o;
        if (inPylon(bx)) continue;
        rect(bx - 0.07, bx + 0.07, 1.1, 3.15, z, 0x2e2619);
      }
      const cm = x + 4;
      if (!inPylon(cm)) {
        quad([cm - 0.75, 2.12, z], [cm, 3.1, z], [cm + 0.75, 2.12, z], [cm, 1.14, z], 0x7a5c28);
        quad([cm - 0.4, 2.12, z + 0.05], [cm, 2.66, z + 0.05], [cm + 0.4, 2.12, z + 0.05], [cm, 1.58, z + 0.05], 0xc79a45);
      }
      quad([cm - 1.2, -0.56, s * 6.6], [cm, -0.56, s * 8.1], [cm + 1.2, -0.56, s * 6.6], [cm, -0.56, s * 5.1], 0x2f2c29);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TRAIN — aged steam streamliner. nose at x=0, tail ≈ -216, travelling +X.
// Stovepipe mouth at (-8, 11.4, 0) — steam.js emits from there.
// ─────────────────────────────────────────────────────────────────────────────
export function train({ box: box0, quad: quad0, glow }) {
  // ageing pass: any leftover cool silver/chrome literal becomes blackened iron or tarnished/polished brass
  const age = (c) => {
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, l = (r + g + b) / 765;
    if (!(b >= g && g >= r && r >= 0x38 && b - r <= 0x22)) return c;
    if (l > 0.78) return 0xc9a04e;
    if (l > 0.62) return 0x7d6230;
    const v = Math.round(14 + 44 * l);
    return ((v + 3) << 16) | ((v + 1) << 8) | v;
  };
  const box = (x, y, z, w, h, d, c) => box0(x, y, z, w, h, d, age(c));
  const quad = (a, b, c, d, col) => quad0(a, b, c, d, age(col));
  const { B, rect, disc, ring } = kit(box, quad);
  const SIL = 0x27272b, SILH = 0x54431f, BUR = 0x4c1011, BURD = 0x2b090b, GOLD = 0xc79a45, GOLDD = 0x8c6a2c;
  const AMB = 0xffc56b, CHR = 0xc9a04e, DARK = 0x0c0d11, RIV = 0x9a7a3a, IRON = 0x121215;

  // lofted streamlined shell. station = [x, halfWidth, yBottom, yTop, chamfer]
  const prof = ([, hw, yb, yt, c]) => [[hw, yb], [hw, yt - c], [hw - 0.35 * c, yt - 0.35 * c], [hw - c, yt]];
  const loft = (S) => {
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1], pa = prof(a), pb = prof(b);
      for (const s of [1, -1]) {
        const cols = s > 0 ? [SIL, 0x2d2d32, 0x35353b] : [0x0e0e11, 0x121216, 0x17171b];
        for (let k = 0; k < 3; k++) {
          if (k === 0 && a[2] >= a[3] - a[4] - 1e-6 && b[2] >= b[3] - b[4] - 1e-6) continue;
          quad([a[0], pa[k][1], s * pa[k][0]], [b[0], pb[k][1], s * pb[k][0]],
            [b[0], pb[k + 1][1], s * pb[k + 1][0]], [a[0], pa[k + 1][1], s * pa[k + 1][0]], cols[k]);
        }
      }
      quad([a[0], a[3], pa[3][0]], [b[0], b[3], pb[3][0]], [b[0], b[3], -pb[3][0]], [a[0], a[3], -pa[3][0]], 0x1c1c20);
    }
  };
  const cap = (st, col) => {
    const [x, hw, yb, yt, c] = st, m = hw - 0.35 * c, ym = yt - 0.35 * c, t = hw - c;
    if (yb < yt - c - 1e-6) quad([x, yb, -hw], [x, yb, hw], [x, yt - c, hw], [x, yt - c, -hw], col);
    quad([x, yt - c, hw], [x, ym, m], [x, ym, -m], [x, yt - c, -hw], col);
    quad([x, ym, m], [x, yt, t], [x, yt, -t], [x, ym, -m], col);
  };
  const stripe = (S, lo, hi, col, e) => {
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1];
      const la = Math.max(lo(a[0]), a[2]), lb = Math.max(lo(b[0]), b[2]);
      const ha = Math.max(la, Math.min(hi(a[0]), a[3] - a[4])), hb = Math.max(lb, Math.min(hi(b[0]), b[3] - b[4]));
      if (ha - la < 1e-3 && hb - lb < 1e-3) continue;
      for (const s of [1, -1])
        quad([a[0], la, s * (a[1] + e)], [b[0], lb, s * (b[1] + e)], [b[0], hb, s * (b[1] + e)], [a[0], ha, s * (a[1] + e)], col);
    }
  };
  const sr = (x0, x1, y0, y1, za, col) => { for (const s of [1, -1]) rect(x0, x1, y0, y1, s * za, col); };
  // octagonal turret on the centreline (stack, domes)
  const oct = (x, r, y0, y1, c) => { B(x - r, x + r, y0, y1, -0.7 * r, 0.7 * r, c); B(x - 0.7 * r, x + 0.7 * r, y0, y1, -r, r, c); };
  // near-side brass rivet courses + restrained soot runs under the cantrail and road grime along the sill
  const weather = (x0, x1, seed) => {
    for (let x = x0 + 0.3; x < x1 - 0.1; x += 0.62) {
      B(x - 0.05, x + 0.05, 6.7, 6.8, 3.1, 3.17, RIV);
      B(x - 0.05, x + 0.05, 1.17, 1.27, 3.1, 3.17, RIV);
    }
    for (let i = 0; i < 7; i++) {
      const x = lerp(x0 + 0.3, x1 - 2, rnd(seed + i * 1.7)), w = 0.06 + 0.16 * rnd(seed - i);
      rect(x, x + w, 6.93 - 0.6 * rnd(seed + i * 3.1), 7.18, 3.175, 0x1d0608);
      rect(x + 1.1, x + 1.1 + w * 1.6, 1.1, 1.3 + 1.3 * rnd(seed + i * 5.3), 3.165, 0x2d2924);
    }
  };
  // livery: oxblood band sweeping to a point at the nose, gilt pinlines, worn-gilt speed flutes
  const sw = (x) => Math.pow(clamp(-x / 7.2, 0, 1), 0.75);
  const bandLo = (x) => lerp(3.3, 4.15, sw(x)), bandHi = (x) => lerp(4.0, 7.3, sw(x));
  const FL = [0.1, 0.32, 0.54, 0.76, 0.98];
  const livery = (S) => {
    stripe(S, bandLo, bandHi, BUR, 0.04);
    stripe(S, (x) => bandLo(x) - 0.16, bandLo, GOLD, 0.07);
    stripe(S, (x) => bandHi(x) - 0.1, bandHi, GOLD, 0.07);
    for (const f of FL) {
      const lo = (x) => lerp(1.2, bandLo(x) - 0.35, f);
      stripe(S, lo, (x) => lo(x) + 0.1, SILH, 0.05);
    }
    stripe(S, () => 0, () => 1.0, 0x3a4150, 0.05);
  };
  const wheel = (x, y, s, z, r, body) => {
    disc(x, y, s * z, r, body, 12);
    ring(x, y, s * (z + 0.02), r * 0.82, r, 0xaab4c2, 12);
    disc(x, y, s * (z + 0.04), r * 0.25, CHR, 8);
  };
  const person = (x, z, ys, coat, hat, skin = 0xb98558) => {
    B(x - 0.32, x + 0.32, ys, ys + 0.95, z - 0.25, z + 0.25, coat);
    B(x - 0.19, x + 0.19, ys + 0.95, ys + 1.38, z - 0.18, z + 0.18, skin);
    if (hat != null) {
      B(x - 0.27, x + 0.27, ys + 1.36, ys + 1.43, z - 0.27, z + 0.27, hat);
      B(x - 0.18, x + 0.18, ys + 1.43, ys + 1.62, z - 0.18, z + 0.18, hat);
    } else B(x - 0.2, x + 0.2, ys + 1.36, ys + 1.46, z - 0.19, z + 0.19, 0x1c1410);
  };

  // ── locomotive ────────────────────────────────────────────────────────────
  const LS = [
    [0, 0.22, 1.5, 4.5, 0.25], [-0.45, 0.95, 1.0, 5.4, 0.6], [-1.2, 1.7, 0.75, 6.3, 0.9], [-2.3, 2.35, 0.6, 7.1, 1.1],
    [-3.7, 2.8, 0.5, 7.8, 1.25], [-5.4, 3.02, 0.5, 8.3, 1.3], [-7.2, 3.1, 0.5, 8.6, 1.3], [-19.6, 3.1, 0.5, 8.6, 1.3],
  ];
  loft(LS);
  cap(LS[7], BURD);
  livery(LS);
  quad([0, 1.5, -0.22], [0, 1.5, 0.22], [0, 4.5, 0.22], [0, 4.5, -0.22], CHR);
  B(-0.35, 0.06, 1.3, 4.9, -0.07, 0.07, CHR); // prow blade
  for (let i = 0; i < 6; i++) {
    const a = LS[i], b = LS[i + 1];
    quad([a[0], a[3] + 0.04, -0.13], [b[0], b[3] + 0.04, -0.13], [b[0], b[3] + 0.04, 0.13], [a[0], a[3] + 0.04, 0.13], CHR);
  }
  B(-19.5, -5.4, 0.6, 7.2, -2.95, 2.95, DARK);
  B(-5.4, -2.3, 0.7, 6.0, -2.1, 2.1, DARK);
  // headlight pod
  B(-2.9, -1.3, 6.3, 7.5, -0.5, 0.5, 0xb9c3d0);
  B(-1.3, -1.18, 6.55, 7.3, -0.36, 0.36, 0xfff3cf);
  B(-2.9, -1.25, 7.5, 7.58, -0.56, 0.56, CHR);
  B(-4.2, -2.9, 7.0, 7.9, -0.35, 0.35, 0x9aa5b5);
  glow(-1.1, 6.9, 0, 1.8, 0xffffff, 1);
  glow(-1.0, 6.9, 0, 6, 0xfff0c8, 1);
  glow(7, 6, 0, 17, 0xffe2a8, 0.24);
  for (const s of [1, -1]) {
    B(-2.75, -2.4, 4.75, 5.1, s * 2.3, s * 2.62, CHR);
    B(-2.4, -2.3, 4.8, 5.05, s * 2.36, s * 2.56, 0xffc56b);
    glow(-2.1, 4.92, s * 2.5, 1.8, 0xffb24a, 0.8);
  }
  // crown: tall stovepipe with flared brass cap, casing, brass steam dome, sand dome, valves, whistle, cab hatch
  oct(-8, 0.98, 8.6, 8.88, IRON);
  oct(-8, 0.62, 8.88, 11.0, 0x0e0e10);
  oct(-8, 0.67, 9.45, 9.58, GOLDD);
  oct(-8, 0.8, 11.0, 11.22, CHR);
  oct(-8, 0.94, 11.22, 11.38, GOLDD);
  oct(-8, 0.6, 11.38, 11.4, 0x040404);
  glow(-8, 12.6, 0, 5.5, 0xff8a3c, 0.32);
  B(-18.5, -9, 8.6, 8.78, -0.6, 0.6, 0x6b7686);
  B(-18.4, -9.2, 8.78, 8.8, -0.95, 0.95, 0x070708); // soot fall behind the stack
  oct(-10.7, 0.82, 8.78, 9.35, CHR);
  oct(-10.7, 0.55, 9.35, 9.55, GOLD);
  oct(-15.6, 0.6, 8.78, 9.2, IRON);
  for (const x of [-8.9, -11.9, -14.9]) sr(x, x + 0.16, 2.9, 7.3, 3.165, GOLDD); // brass boiler bands
  weather(-19.4, -7.4, 3);
  glow(-17.6, 1.5, 3.3, 3.2, 0xff5a1c, 0.5); // firebox
  B(-13.1, -12.9, 8.78, 9.15, 0.12, 0.32, GOLD);
  B(-13.1, -12.9, 8.78, 9.15, -0.32, -0.12, GOLD);
  B(-14.4, -14.25, 8.78, 9.25, -0.08, 0.08, GOLD);
  B(-14.5, -14.15, 9.25, 9.33, -0.13, 0.13, 0xe2b65a);
  B(-19, -16.6, 8.6, 8.7, -1.3, 1.3, 0x4a5260);
  B(-18.3, -17.3, 8.7, 8.82, -0.5, 0.5, 0x6b7686);
  // running gear
  sr(-16.3, -8.1, 0.5, 2.75, 3.14, 0x0a0b0e);
  sr(-16.4, -8.0, 2.75, 2.87, 3.15, CHR);
  sr(-18.9, -17.1, 0.5, 1.5, 3.14, 0x0a0b0e);
  for (const s of [1, -1]) {
    for (const x of [-9.6, -12.2, -14.8]) wheel(x, 1.12, s, 3.18, 1.1, 0x551420);
    wheel(-18, 0.64, s, 3.18, 0.62, 0x551420);
    B(-15.0, -9.4, 0.72, 0.94, s * 3.24, s * 3.32, 0xc9d2de);
    quad([-9.6, 0.75, s * 3.36], [-9.6, 0.95, s * 3.36], [-6.4, 1.35, s * 3.36], [-6.4, 1.15, s * 3.36], 0xb4bfcd);
    B(-7.4, -5.6, 0.7, 1.9, s * 2.9, s * 3.24, 0x7d8899);
    B(-7.4, -5.6, 1.9, 2.0, s * 2.9, s * 3.28, CHR);
    // cab window, engineer, handrail
    rect(-18.9, -16.5, 5.0, 6.5, s * 3.16, AMB);
    rect(-19.0, -16.4, 6.5, 6.6, s * 3.19, CHR);
    rect(-19.0, -16.4, 4.9, 5.0, s * 3.19, CHR);
    rect(-17.8, -17.7, 5.0, 6.5, s * 3.19, 0x2a0810);
    rect(-17.55, -16.9, 5.0, 5.75, s * 3.2, 0x1c1410);
    rect(-17.42, -17.0, 5.75, 6.15, s * 3.2, 0x1c1410);
    rect(-17.1, -16.72, 6.02, 6.12, s * 3.2, 0x1c1410);
    rect(-19.3, -19.22, 1.5, 6.8, s * 3.17, GOLD);
    rect(-15.8, -7.6, 5.7, 5.78, s * 3.17, GOLDD);
  }
  glow(-17.7, 5.7, 3.5, 2.6, 0xff9a3c, 0.4);

  // ── tender ────────────────────────────────────────────────────────────────
  const TS = [[-20.4, 3.1, 0.5, 8.6, 1.3], [-30, 3.1, 0.5, 8.6, 1.3]];
  loft(TS); cap(TS[0], BURD); cap(TS[1], BURD); livery(TS); weather(-29.8, -20.6, 7);
  B(-29.9, -20.5, 0.6, 7.2, -2.95, 2.95, DARK);
  B(-20.4, -19.6, 0.9, 7.6, -2.5, 2.5, DARK);
  B(-31, -30, 0.9, 7.6, -2.5, 2.5, DARK);
  B(-24.8, -20.9, 8.6, 8.66, -1.5, 1.5, 0x070709);
  B(-24.9, -20.8, 8.6, 8.74, -1.64, -1.5, 0x9aa5b5);
  B(-24.9, -20.8, 8.6, 8.74, 1.5, 1.64, 0x9aa5b5);
  for (let i = 0; i < 8; i++) {
    const x = -24.4 + i * 0.45, zc = (rnd(i + 9) - 0.5) * 2;
    B(x - 0.3, x + 0.3, 8.66, 8.8 + 0.25 * rnd(i), zc - 0.4, zc + 0.4, i % 2 ? 0x14161c : 0x0c0d11);
  }
  for (const z of [-0.8, 0.8]) {
    B(-28.4, -27.4, 8.6, 8.72, z - 0.45, z + 0.45, 0x99a4b5);
    B(-28.1, -27.7, 8.72, 8.8, z - 0.15, z + 0.15, CHR);
  }
  B(-29.6, -25.4, 8.6, 8.7, -0.08, 0.08, CHR);
  for (const s of [1, -1]) {
    for (const x of [-22, -23.5, -27, -28.5]) {
      disc(x, 0.55, s * 3.17, 0.55, 0x1c1e24, 10);
      ring(x, 0.55, s * 3.19, 0.4, 0.55, 0x8a94a4, 10);
    }
    // winged gold emblem
    const ex = -25.2, ey = 5.7, z = s * 3.2;
    disc(ex, ey, z, 0.7, GOLD, 12);
    disc(ex, ey, s * 3.23, 0.45, BURD, 12);
    disc(ex, ey, s * 3.26, 0.16, 0xe2b65a, 8);
    for (const d of [-1, 1]) for (let j = 0; j < 3; j++) {
      const y = ey + 0.28 - j * 0.28, tip = [ex + d * (2.8 - j * 0.55), y + 0.14, z];
      quad([ex + d * 0.8, y - 0.08, z], [ex + d * 0.8, y + 0.08, z], tip, tip, GOLD);
    }
  }

  // ── cars ──────────────────────────────────────────────────────────────────
  const L = 17.6;
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const LAYOUT = [
    range(7, (i) => [1.75 + i * 2.03, 3.2 + i * 2.03]),
    range(5, (i) => [1.75 + i * 2.45, 3.75 + i * 2.45]).concat([[14.2, 14.9], [15.3, 16.0]]),
    range(6, (i) => [1.9 + i * 2.4, 3.4 + i * 2.4]),
    range(5, (i) => [0.5 + i * 2.5, 2.6 + i * 2.5]),
  ];
  const CARPET = [0x5a1820, 0x1f3a4a, 0x4a1626, 0x1c3350];
  const WAINS = [0x6e3a1c, 0x5a2a14, 0x5a2a14, 0x4a2412];
  const WALL = [0xe8b060, 0xf0bd6c, 0xdba552, 0xecb45e];
  const CURT = [0x9a6a34, 0xb23a40, 0x7a2030, 0x1f6a70];

  function car(xf, type) {
    const xr = xf - L, tail = type === 3 ? 3.2 : 0, x0 = xr + tail, Lb = L - tail;
    const X = (l) => x0 + l, wins = LAYOUT[type], mid = (x0 + xf) / 2;
    // frame, floor, bogies
    B(x0, xf, 0.95, 1.45, -2.9, 2.9, 0x101116);
    B(x0 + 0.3, xf - 0.3, 1.45, 1.52, -2.8, 2.8, CARPET[type]);
    const b0 = xr + (tail ? 4.4 : 3.2), b1 = xf - 3.2;
    for (const bx of [b0, b1]) {
      B(bx - 2.2, bx + 2.2, 0.3, 0.95, -2.45, 2.45, 0x17181d);
      for (const s of [1, -1]) {
        for (const ax of [-1.2, 1.2]) {
          B(bx + ax - 0.5, bx + ax + 0.5, 0, 1.0, s * 1.6, s * 1.9, 0x2a2d35);
          B(bx + ax - 0.18, bx + ax + 0.18, 0.42, 0.78, s * 2.45, s * 2.53, GOLDD);
        }
        B(bx - 0.7, bx + 0.7, 0.55, 0.8, s * 2.45, s * 2.5, 0x30343d);
      }
    }
    for (const [a, b] of [[x0, b0 - 2.5], [b0 + 2.5, b1 - 2.5], [b1 + 2.5, xf]]) {
      if (b - a < 0.05) continue;
      for (const s of [1, -1]) {
        B(a, b, 0.5, 1.1, s * 2.9, s * 3.1, 0x5f6979);
        B(a, b, 0.5, 0.58, s * 3.1, s * 3.13, 0x3a0c16);
      }
    }
    B(mid - 2.4, mid + 2.4, 0.35, 0.95, -2.6, 2.6, 0x15161b);
    B(mid - 2, mid - 0.4, 0.45, 0.85, 2.6, 2.66, 0x252832);
    B(mid + 0.3, mid + 1.9, 0.45, 0.85, 2.6, 2.66, 0x252832);
    // near wall
    B(x0, xf, 1.1, 4.15, 2.8, 3.1, SIL);
    for (const f of FL) { const y = lerp(1.2, 3.8, f); B(x0, xf, y, y + 0.1, 3.1, 3.14, SILH); }
    B(x0, xf, 3.99, 4.15, 3.1, 3.16, GOLD);
    B(x0, xf, 6.2, 7.3, 2.8, 3.1, BUR);
    B(x0, xf, 7.2, 7.3, 3.1, 3.15, GOLD);
    B(x0, xf, 6.2, 6.27, 3.1, 3.14, GOLDD);
    weather(x0, xf, xf);
    let c = 0;
    for (const [l0, l1] of wins) {
      if (l0 > c) B(X(c), X(l0), 4.15, 6.2, 2.8, 3.1, 0x43101b);
      c = l1;
      // glass glint, curtains / blinds
      quad([X(l0) + 0.08, 6.12, 2.96], [X(l0) + 0.5, 6.12, 2.96], [X(l0) + 0.08, 5.45, 2.96], [X(l0) + 0.08, 5.45, 2.96], 0xffe6ae);
      if (type === 0) rect(X(l0), X(l1), 5.95, 6.2, 2.74, CURT[0]);
      else {
        quad([X(l0), 6.2, 2.74], [X(l0) + 0.34, 6.2, 2.74], [X(l0) + 0.2, 5.0, 2.74], [X(l0), 4.5, 2.74], CURT[type]);
        quad([X(l1), 6.2, 2.74], [X(l1) - 0.34, 6.2, 2.74], [X(l1) - 0.2, 5.0, 2.74], [X(l1), 4.5, 2.74], CURT[type]);
      }
      // window light spilling onto the walkways
      for (const s of [1, -1])
        quad([X(l0) + 0.1, -0.37, s * 4.0], [X(l1) - 0.1, -0.37, s * 4.0], [X(l1) + 0.5, -0.37, s * 8.6], [X(l0) - 0.5, -0.37, s * 8.6], 0x553a18);
      // far wall: gilt pilaster + glowing sconce, night window, exterior lit window
      B(X(l0) - 0.36, X(l0) - 0.1, 4.2, 6.1, -2.8, -2.77, GOLDD);
      B(X(l0) - 0.3, X(l0) - 0.16, 5.3, 5.75, -2.77, -2.66, 0xffe9b8);
      B(X(l0), X(l1), 4.25, 6.1, -2.8, -2.76, 0x141c30);
      B(X(l0) - 0.06, X(l1) + 0.06, 6.1, 6.18, -2.8, -2.74, GOLDD);
      B(X(l0), X(l1), 4.25, 6.1, -3.14, -3.1, AMB);
    }
    if (c < Lb) B(X(c), xf, 4.15, 6.2, 2.8, 3.1, 0x43101b);
    // far wall
    B(x0, xf, 1.45, 4.1, -3.0, -2.8, WAINS[type]);
    B(x0, xf, 4.1, 7.3, -3.0, -2.8, WALL[type]);
    B(x0, xf, 1.1, 4.15, -3.1, -3.0, 0x141417);
    B(x0, xf, 4.15, 7.3, -3.1, -3.0, 0x2a0810);
    // ends, doors
    B(xf - 0.25, xf, 1.1, 7.3, -2.9, 2.9, BURD);
    if (!tail) B(x0, x0 + 0.25, 1.1, 7.3, -2.9, 2.9, BURD);
    else {
      B(x0, x0 + 0.2, 1.52, 7.3, -2.8, 2.8, 0x7a4420);
      B(x0 + 0.2, x0 + 0.24, 1.52, 6.2, -0.5, 0.5, 0x4a2412);
    }
    const doors = tail ? [[Lb - 1.35, Lb - 0.25]] : [[0.25, 1.35], [Lb - 1.35, Lb - 0.25]];
    for (const [a, b] of doors) {
      B(X(a), X(b), 1.35, 6.5, 3.1, 3.18, 0x3a0c16);
      B(X(a) + 0.25, X(b) - 0.25, 4.5, 6.0, 3.18, 3.21, 0xf0b25a);
      B(X(b) - 0.2, X(b) - 0.1, 3.4, 3.9, 3.18, 3.24, GOLD);
      B(X(a), X(b), 1.1, 1.35, 3.1, 3.45, 0x8a95a6); // step bolted under the door sill
    }
    // roof
    const RS = [[x0, 3.1, 7.3, 8.6, 1.3], [xf, 3.1, 7.3, 8.6, 1.3]];
    loft(RS); cap(RS[1], BURD); if (!tail) cap(RS[0], BURD);
    for (let i = 0; i < 5; i++) {
      const x = X((Lb * (i + 0.5)) / 5);
      B(x - 0.5, x + 0.5, 8.6, 8.74, -0.3, 0.3, 0x4a5260);
      B(x - 1.7, x + 1.3, 8.6, 8.62, -0.5 - rnd(x), 0.5 + rnd(x + 2), 0x09090b); // soot settled on the roof
    }
    B(x0 + 0.4, xf - 0.4, 8.6, 8.66, -0.07, 0.07, 0xb9c4d2);
    // gangway bellows + drawbar tying this car's frame to the next
    if (!tail) { B(xr - 1, xr, 1.2, 7.5, -2.3, 2.3, DARK); B(xr - 1.1, xr + 0.1, 0.85, 1.2, -0.3, 0.3, 0x2a2d35); }
    glow(mid, 5.2, 3.6, 8.5, 0xffa648, 0.26);

    // ── interiors ───────────────────────────────────────────────────────────
    if (type === 0) {
      // day coach: green plush, antimacassars, luggage, travellers
      const coats = [0x3a4a66, 0x6a2a2a, 0x4a4436, 0x2f3d33, 0x5a4a6a];
      for (let i = 0; i <= 7; i++) {
        const x = X(1.46 + 2.03 * i);
        for (const zs of [-1.75, 1.75]) B(x - 0.14, x + 0.14, 1.52, 4.3, zs - 0.85, zs + 0.85, 0x1d4a3c);
        B(x - 0.17, x + 0.17, 3.85, 4.32, -2.35, -1.15, 0xe6dcc0);
        if (i < 7) B(x + 0.14, x + 0.8, 2.1, 2.5, -2.6, -0.9, 0x245a48);
        if (i > 0) B(x - 0.8, x - 0.14, 2.1, 2.5, -2.6, -0.9, 0x245a48);
        B(x - 0.1, x + 0.1, 5.5, 5.9, -2.8, -2.7, 0xffe7ae);
        if ([0, 2, 3, 5, 6].includes(i)) person(x + 0.5, -1.75 + (i % 2 ? 0.3 : -0.3), 2.5, coats[i % 5], i % 3 ? 0x15120f : null);
      }
      B(X(5.9), X(5.95), 3.0, 3.55, -1.9, -1.3, 0xe8dfc8); // newspaper
      B(X(1.5), X(15.9), 6.3, 6.36, -2.8, -2.3, 0xb48a3c);
      B(X(3), X(3.9), 6.36, 6.8, -2.75, -2.35, 0x6b4423);
      B(X(8.2), X(8.8), 6.36, 6.9, -2.75, -2.35, 0x3d2a4a);
      B(X(12), X(13), 6.36, 6.7, -2.75, -2.35, 0x7a5a2c);
    } else if (type === 1) {
      // dining car: white cloths, shaded lamps, waiter, galley
      for (let i = 0; i < 5; i++) {
        const lc = 2.75 + i * 2.45, x = X(lc);
        for (const zs of [-1.9, 1.9]) {
          const zl = zs + Math.sign(zs) * 0.45;
          B(x - 0.55, x + 0.55, 2.85, 2.95, zs - 0.8, zs + 0.8, 0xf3e8cc);
          B(x - 0.04, x + 0.04, 2.95, 3.3, zl - 0.04, zl + 0.04, GOLD);
          B(x - 0.2, x + 0.2, 3.3, 3.6, zl - 0.2, zl + 0.2, 0xffd27a);
        }
        const zs = -1.9;
        B(x - 0.55, x + 0.55, 2.2, 2.85, zs + 0.74, zs + 0.8, 0xe2d6b8);
        B(x - 0.08, x + 0.08, 1.52, 2.85, zs - 0.08, zs + 0.08, 0x2a1a10);
        B(x - 0.42, x - 0.12, 2.95, 2.98, zs - 0.1, zs + 0.3, 0xf8f4ea);
        B(x + 0.12, x + 0.42, 2.95, 2.98, zs - 0.1, zs + 0.3, 0xf8f4ea);
        if (i % 2 === 0) B(x - 0.05, x + 0.05, 2.95, 3.4, zs + 0.45, zs + 0.55, 0x1f3d2a);
        for (const d of [-1, 1]) {
          const xb = X(lc + d * 1.15), xs = X(lc + d * 0.85);
          B(xb - 0.08, xb + 0.08, 1.52, 3.7, zs - 0.4, zs + 0.4, 0x6a1a22);
          B(xs - 0.3, xs + 0.3, 2.2, 2.35, zs - 0.4, zs + 0.4, 0x7a2028);
        }
        if (i === 0 || i === 1 || i === 4) person(X(lc - 0.85), zs, 2.35, i === 1 ? 0x8a1c2c : 0x2c3550, i === 1 ? 0x3a0c16 : null);
        if (i === 1 || i === 3 || i === 4) person(X(lc + 0.85), zs, 2.35, i === 3 ? 0x4a4436 : 0x1c1c22, null);
      }
      // waiter with tray
      const wx = X(7.9), wz = 0.2;
      B(wx - 0.2, wx + 0.2, 1.52, 3.0, wz - 0.15, wz + 0.15, 0x14141a);
      B(wx - 0.3, wx + 0.3, 3.0, 4.2, wz - 0.22, wz + 0.22, 0xe9e1d0);
      B(wx - 0.18, wx + 0.18, 4.22, 4.62, wz - 0.17, wz + 0.17, 0xb98558);
      B(wx - 0.19, wx + 0.19, 4.6, 4.7, wz - 0.18, wz + 0.18, 0x1c1410);
      B(wx + 0.3, wx + 0.9, 4.0, 4.05, wz - 0.3, wz + 0.3, 0xc9d2de);
      B(wx + 0.55, wx + 0.65, 4.05, 4.45, wz - 0.05, wz + 0.05, 0x1f3d2a);
      // galley
      B(X(13.85), X(14), 1.52, 7.3, -2.8, 2.8, 0x8a5a2c);
      B(X(14.2), X(16), 1.52, 3.1, -2.7, -1.6, 0x8f9aa8);
      B(X(14.5), X(14.9), 3.1, 3.45, -2.4, -2.0, 0xb5651d);
      B(X(15.3), X(15.6), 3.1, 3.6, -2.3, -2.0, 0xb5651d);
      const kx = X(15.1);
      B(kx - 0.3, kx + 0.3, 3.0, 4.2, -1.3, -0.85, 0xf0ebe0);
      B(kx - 0.18, kx + 0.18, 4.2, 4.6, -1.25, -0.9, 0xb98558);
      B(kx - 0.22, kx + 0.22, 4.6, 5.1, -1.3, -0.85, 0xf8f5ee);
      B(kx - 0.2, kx + 0.2, 1.52, 3.0, -1.25, -0.9, 0x1c1c22);
    } else if (type === 2) {
      // sleeper: compartments on the window side, corridor behind
      B(X(1.6), X(16), 1.52, 7.2, -1.3, -1.15, 0x9a5a28);
      for (let i = 0; i <= 6; i++) {
        const xp = X(1.45 + 2.4 * i);
        B(xp - 0.07, xp + 0.07, 1.52, 7.2, -1.15, 2.8, 0x8a4f24);
        if (i < 6) B(xp + 0.07, xp + 0.2, 5.2, 5.5, -0.6, -0.3, 0xffe2a0);
      }
      for (let i = 0; i < 6; i++) {
        const [l0, l1] = wins[i], x = X(2.65 + 2.4 * i);
        B(x - 0.4, x + 0.4, 1.52, 6.3, -1.15, -1.11, 0x6e3a1c);
        B(x + 0.25, x + 0.32, 3.6, 3.8, -1.11, -1.06, GOLD);
        B(x - 1.0, x + 1.0, 5.9, 6.2, -1.1, -0.3, 0x7a4420);
        if (i === 0 || i === 2 || i === 5) {
          const bl = i % 2 ? 0x7a2030 : 0x34506e;
          B(x - 1.0, x + 1.0, 2.2, 2.7, -1.1, 0.1, 0xeadfc8);
          B(x - 1.0, x + 0.3, 2.7, 2.8, -1.1, 0.1, bl);
          B(x + 0.5, x + 0.95, 2.7, 2.88, -1.0, -0.1, 0xfaf5ea);
          if (i === 2) {
            B(x - 0.8, x + 0.3, 2.8, 3.02, -0.9, -0.2, mix(bl, 0xffffff, 0.15));
            B(x + 0.5, x + 0.85, 2.88, 3.15, -0.75, -0.4, 0xb98558);
          }
        } else {
          B(x - 1.0, x + 1.0, 2.0, 2.5, -1.1, -0.1, 0x1e4d5a);
          B(x - 1.0, x + 1.0, 2.5, 4.2, -1.15, -0.85, 0x1a4350);
          if (i === 1) { person(x - 0.3, -0.55, 2.5, 0x4a4436, null); B(x - 0.55, x - 0.05, 3.0, 3.45, -0.2, -0.15, 0xe8dfc8); }
          if (i === 4) { person(x - 0.5, -0.55, 2.5, 0x2c3550, 0x15120f); person(x + 0.45, -0.55, 2.5, 0x7a5a2c, null); }
          if (i === 3) { B(x - 0.25, x + 0.25, 1.52, 3.2, 2.0, 2.4, 0x8a1c2c); person(x, 2.2, 3.2, 0x8a1c2c, 0x3a0c16); }
          if (i !== 3) {
            B(x - 0.3, x + 0.3, 3.3, 3.38, 2.1, 2.75, 0x5a2a14);
            B(x - 0.03, x + 0.03, 3.38, 3.6, 2.42, 2.48, GOLD);
            B(x - 0.15, x + 0.15, 3.6, 3.85, 2.3, 2.6, 0xffd27a);
          }
        }
        if (i === 5) rect(X(l0), X(l1), 4.9, 6.2, 2.78, 0xc48a44);
        if (i === 0) rect(X(l0), X(l1), 5.6, 6.2, 2.78, 0xc48a44);
      }
    } else {
      // observation lounge: bar, armchairs, piano, palm, boat tail
      B(X(9.2), X(12.8), 1.52, 3.3, -1.9, -1.3, 0x5a2a14);
      B(X(9.1), X(12.9), 3.3, 3.4, -2.0, -1.2, GOLD);
      for (const l of [9.8, 10.6, 11.4, 12.2]) B(X(l) - 0.05, X(l) + 0.05, 1.7, 3.2, -1.3, -1.26, 0x9a7632);
      B(X(9.6), X(12.4), 4.7, 6.4, -2.8, -2.77, 0xf0d9a0);
      B(X(9.4), X(12.6), 4.6, 4.68, -2.8, -2.45, GOLD);
      B(X(9.4), X(12.6), 5.5, 5.58, -2.8, -2.45, GOLD);
      const bc = [0x2f6b4a, 0xb5651d, 0x8a1c2c, 0xdcd3b0, 0x1f3d5a];
      for (let j = 0; j < 8; j++) {
        const x = X(9.7 + j * 0.37);
        B(x - 0.07, x + 0.07, 4.68, 5.02 + 0.2 * rnd(j + 3), -2.7, -2.55, bc[j % 5]);
        B(x - 0.07, x + 0.07, 5.58, 5.9 + 0.2 * rnd(j + 31), -2.7, -2.55, bc[(j + 2) % 5]);
      }
      const bx = X(11.3);
      B(bx - 0.3, bx + 0.3, 3.3, 4.4, -2.45, -2.05, 0xf0ebe0);
      B(bx - 0.18, bx + 0.18, 4.4, 4.82, -2.4, -2.1, 0xb98558);
      B(bx - 0.2, bx + 0.2, 4.8, 4.9, -2.42, -2.08, 0x1c1410);
      B(bx + 0.4, bx + 0.52, 3.4, 3.75, -1.7, -1.58, 0xc9d2de);
      for (const l of [9.9, 10.9, 11.9]) {
        B(X(l) - 0.07, X(l) + 0.07, 1.52, 2.6, -0.87, -0.73, GOLD);
        B(X(l) - 0.28, X(l) + 0.28, 2.6, 2.75, -1.08, -0.52, 0x8a1c2c);
      }
      person(X(10.9), -0.8, 2.75, 0x2c3550, 0x15120f);
      const chair = (l, z, dir) => {
        const x = X(l);
        B(x - 0.5, x + 0.5, 1.52, 2.3, z - 0.5, z + 0.5, 0x1d5560);
        B(x - dir * 0.5 - 0.15, x - dir * 0.5 + 0.15, 1.52, 3.3, z - 0.5, z + 0.5, 0x184852);
        B(x - 0.5, x + 0.5, 2.3, 2.7, z + 0.42, z + 0.58, 0x184852);
        B(x - 0.5, x + 0.5, 2.3, 2.7, z - 0.58, z - 0.42, 0x184852);
      };
      const table = (l, z) => {
        const x = X(l);
        B(x - 0.35, x + 0.35, 2.5, 2.58, z - 0.35, z + 0.35, GOLD);
        B(x - 0.05, x + 0.05, 1.52, 2.5, z - 0.05, z + 0.05, 0x2a1a10);
        B(x - 0.03, x + 0.03, 2.58, 2.9, z - 0.03, z + 0.03, GOLD);
        B(x - 0.17, x + 0.17, 2.9, 3.15, z - 0.17, z + 0.17, 0xffb47a);
      };
      chair(1.5, -1.8, 1); chair(3.1, -1.8, -1); table(2.3, -1.8);
      chair(4.6, -1.8, 1); chair(6.2, -1.8, -1); table(5.4, -1.8);
      chair(3.4, 1.9, 1); chair(6.8, 1.9, -1);
      person(X(1.5), -1.8, 2.3, 0x7a2a4a, 0x3a0c16);
      person(X(6.2), -1.8, 2.3, 0x3a3a44, null);
      // upright piano + pianist
      B(X(7.2), X(8.9), 1.52, 3.7, -2.8, -2.1, 0x100c0e);
      B(X(7.3), X(8.8), 2.75, 2.82, -2.1, -1.85, 0xf0e8d6);
      B(X(7.3), X(8.8), 2.82, 2.85, -2.1, -1.98, 0x15120f);
      B(X(8.55), X(8.65), 3.7, 4.05, -2.5, -2.4, GOLD);
      B(X(8.45), X(8.75), 4.05, 4.3, -2.6, -2.3, 0xffd27a);
      B(X(7.8), X(8.3), 1.52, 2.4, -1.7, -1.2, 0x3a0c16);
      person(X(8.05), -1.45, 2.4, 0x15151a, null);
      // potted palm
      const px = X(0.7), pz = -2.2;
      B(px - 0.3, px + 0.3, 1.52, 2.2, pz - 0.3, pz + 0.3, 0xb48a3c);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a) * 0.5;
        const tip = [px + dx * 1.3, 3.9 + 0.5 * rnd(k), pz + dz + 0.3];
        quad([px, 2.2, pz], [px + dx * 0.5 - 0.12, 4.2, pz + dz], tip, [px + dx * 0.5 + 0.12, 4.4, pz + dz], k % 2 ? 0x2f6b3c : 0x3f8a4c);
      }
      // rounded observation tail
      const OS = [
        [xr + 3.2, 3.1, 0.5, 8.6, 1.3], [xr + 2.2, 3.02, 0.55, 8.6, 1.3], [xr + 1.3, 2.7, 0.6, 8.5, 1.3],
        [xr + 0.6, 2.1, 0.7, 8.35, 1.25], [xr + 0.15, 1.3, 0.8, 8.1, 1.2], [xr - 0.1, 0.8, 0.9, 7.8, 1.1],
      ];
      loft(OS); livery(OS); cap(OS[5], BUR);
      B(xr + 0.7, xr + 3.2, 0.7, 7.2, -2.0, 2.0, DARK);
      for (let i = 0; i < 5; i++) {
        const a = OS[i], b = OS[i + 1];
        const xa = lerp(a[0], b[0], 0.1), wa = lerp(a[1], b[1], 0.1) + 0.09;
        const xb = lerp(a[0], b[0], 0.9), wb = lerp(a[1], b[1], 0.9) + 0.09;
        for (const s of [1, -1]) quad([xa, 4.4, s * wa], [xb, 4.4, s * wb], [xb, 6.05, s * wb], [xa, 6.05, s * wa], AMB);
      }
      const xe = xr - 0.1;
      quad([xe - 0.04, 4.4, -0.55], [xe - 0.04, 4.4, 0.55], [xe - 0.04, 6.05, 0.55], [xe - 0.04, 6.05, -0.55], AMB);
      B(xe - 0.14, xe - 0.02, 2.4, 3.6, -0.6, 0.6, GOLDD);
      B(xe - 0.2, xe - 0.14, 2.55, 3.45, -0.45, 0.45, 0xff6a3a);
      B(xe - 0.24, xe - 0.2, 2.95, 3.05, -0.45, 0.45, GOLD);
      B(xe - 0.24, xe - 0.2, 2.55, 3.45, -0.05, 0.05, GOLD);
      // tail markers ride with the observation car at the very end of the 10-car rake
      for (const s of [1, -1]) {
        B(xr - 0.05, xr + 0.3, 6.95, 7.25, s * 0.55, s * 0.85, 0xff3b2a);
        glow(xr - 0.2, 7.1, s * 0.7, 1.7, 0xff2a1a, 0.85);
      }
      B(xr - 0.1, xr + 0.7, 0.9, 1.15, -0.8, 0.8, 0x8a95a6); // buffer beam tucked into the boat tail
      glow(xe - 0.5, 3.0, 0, 3.2, 0xff4a2a, 0.75);
    }
  }
  [0, 0, 0, 1, 2, 2, 1, 2, 2, 3].forEach((t, k) => car(-31 - k * 18.6, t));
}
