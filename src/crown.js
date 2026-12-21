// Vesper — the Crown: a private supper club and covered skywalk moored high
// between the jewel tower (117,-323) and the east support tower (222,-311).
// A streamline liner in the sky: stepped hull, two-storey curved glass,
// tiered terraces, a sunburst crest, and one long arch flung east.
// life: guests of the high rooms, refilled on every build and read by src/life.js.
import {GILT} from './gold.js' // the one city gold
export const crownFolk = [];

export function crown({ box, quad, glow }) {
  crownFolk.length = 0;
  const INK = 0x0a1024, NAVY = 0x141d3a, SLATE = 0x232b4a, STONE = 0x343a55,
    CREAM = 0xcdbf9c, GOLD = GILT, BRASS = 0x7d5f28, GLOSS = 0xb9822c,
    AMBER = 0xffb24d, HONEY = 0xffd58a, EMBER = 0xd9772a, COVE = 0xa85a22,
    SPILL = 0x6a3a1a, GARNET = 0x5a0f1c, VELVET = 0x8a1626, WINE = 0x9a1a2b,
    VERM = 0xff4326, AQUA = 0x35c4cc, FOAM = 0xa8f2ea, SHADE = 0x04060d,
    BARK = 0x2a1c12, LEAF = 0x14382a, FROND = 0x1f5038, UP = -1;
  const WARM = [0xe59c50, 0xb2612a, 0xffb758, 0xbd5026];

  const halo = (x, y, z, s, c) => glow(x, y, z, s, c, s > 8 ? .13 : .32);
  const rnd = (i) => { const s = Math.sin(i * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };

  // ── curve kit ────────────────────────────────────────────────────────────
  // Plan outline: straight flanks running north (to wrap a tower), then a
  // streamlined half super-ellipse bowing south. East → south → west.
  const arc = (cx, cz, rx, rz, n = 48, back = 16, k = 4) => {
    const o = [];
    for (let j = 0; j < k; j++) o.push([cx + rx, cz - back * (k - j) / k]);
    for (let i = 0; i <= n; i++) {
      const t = Math.PI * i / n, c = Math.cos(t), s = Math.abs(Math.sin(t));
      o.push([cx + rx * Math.sign(c) * Math.abs(c) ** 0.9, cz + rz * s ** 0.9]);
    }
    for (let j = 1; j <= k; j++) o.push([cx - rx, cz - back * j / k]);
    return o;
  };
  const P = (o, i, y) => [o[i][0], y, o[i][1]];
  // ribbon from outline o at y0 up to outline q at y1 — faces outward/away
  const strip = (o, y0, q, y1, c, e, a = 0, b = o.length - 1) => {
    for (let i = a; i < b; i++) quad(P(o, i + 1, y0), P(o, i, y0), P(q, i, y1), P(q, i + 1, y1), c, e);
  };
  const wall = (o, y0, y1, c, e, a, b) => strip(o, y0, o, y1, c, e, a, b);
  const wallIn = (o, y0, y1, c, e) => {
    for (let i = 0; i < o.length - 1; i++) quad(P(o, i, y0), P(o, i + 1, y0), P(o, i + 1, y1), P(o, i, y1), c, e);
  };
  const cap = (o, y, c, e, down) => {
    const n = o.length - 1;
    for (let i = 0; i < n / 2; i++) {
      if (down) quad(P(o, i, y), P(o, i + 1, y), P(o, n - i - 1, y), P(o, n - i, y), c, e);
      else quad(P(o, n - i, y), P(o, n - i - 1, y), P(o, i + 1, y), P(o, i, y), c, e);
    }
  };
  const posts = (o, y, h, step, c = BRASS) => {
    for (let i = 0; i < o.length; i += step) box(o[i][0], y + h / 2, o[i][1], 0.08, h, 0.08, c);
  };
  // local frame of one bay: midpoint, tangent, outward normal
  const frame = (o, i) => {
    const [x0, z0] = o[i], [x1, z1] = o[i + 1], l = Math.hypot(x1 - x0, z1 - z0);
    const tx = (x1 - x0) / l, tz = (z1 - z0) / l;
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, tx, tz, nx: tz, nz: -tx, l };
  };
  // trapezoid laid on a bay, floated `off` metres proud of it
  const pane = (f, u0, u1, y0, y1, c, e, v0 = u0, v1 = u1, off = 0.16) => {
    const p = (u, y) => [f.x + f.tx * u + f.nx * off, y, f.z + f.tz * u + f.nz * off];
    quad(p(u1, y0), p(u0, y0), p(v0, y1), p(v1, y1), c, e);
  };
  // life: the flat cards that stood here are recorded and drawn by src/life.js as silhouettes.
  const figure = (f, u, y, s = 1, off = 0.16) => {
    crownFolk.push([f.x + f.tx * u + f.nx * off, y, f.z + f.tz * u + f.nz * off, f.nx, f.nz, s]);
  };

  // ── furniture ────────────────────────────────────────────────────────────
  const table = (x, y, z, alongZ) => {
    box(x, y + 0.36, z, 0.12, 0.72, 0.12, BRASS);
    box(x, y + 0.75, z, 0.95, 0.06, 0.95, CREAM);
    box(x, y + 0.9, z, 0.14, 0.24, 0.14, HONEY, true);
    for (const s of [-1, 1]) {
      const dx = alongZ ? 0 : s, dz = alongZ ? s : 0;
      box(x + dx * 0.9, y + 0.24, z + dz * 0.9, 0.46, 0.48, 0.46, VELVET);
      box(x + dx * 1.1, y + 0.62, z + dz * 1.1, alongZ ? 0.46 : 0.07, 0.5, alongZ ? 0.07 : 0.46, GARNET);
    }
  };
  const palm = (x, y, z, h = 3) => {
    box(x, y + 0.35, z, 1, 0.7, 1, BRASS);
    box(x, y + 0.73, z, 1.12, 0.06, 1.12, GOLD);
    box(x, y + 0.76 + h / 2, z, 0.16, h, 0.16, BARK);
    const ty = y + 0.76 + h;
    for (let j = 0; j < 6; j++) {
      const a = j * 1.047 + x, dx = Math.cos(a), dz = Math.sin(a), c = j % 2 ? LEAF : FROND;
      const A = [x, ty, z], C = [x + dx * 2.1, ty - 0.45, z + dz * 2.1];
      const L = [x + dx - dz * 0.3, ty + 0.45, z + dz + dx * 0.3];
      const R = [x + dx + dz * 0.3, ty + 0.45, z + dz - dx * 0.3];
      quad(A, L, C, R, c); quad(R, C, L, A, c);
    }
  };

  // ═════════════════════════════════════════════════════════════════════════
  // THE CLUB — moored to the jewel tower, bow thrust south
  // ═════════════════════════════════════════════════════════════════════════
  const CX = 117, CZ = -318, TZ = -323;
  const O = (rx, rz) => arc(CX, CZ, rx, rz);
  const n = 56, BOW = 28;

  // ── hull: three stepped soffits with glowing coves, down to a keel plate ─
  const D0 = O(34, 66), H1 = O(31, 61), H2 = O(26, 52.5), H3 = O(20, 42);
  cap(D0, 72, SLATE);
  wall(D0, 70.6, 72.75, NAVY);                       // fascia + bulwark in one sweep
  const Dt = O(34.07, 66.07);
  wall(Dt, 71.76, 71.9, GOLD); wall(Dt, 70.68, 70.8, GOLD);
  strip(H1, 69.5, D0, 70.6, INK); wall(H1, 69.1, 69.5, COVE, true);
  strip(H2, 67.7, H1, 69.1, INK); wall(H2, 67.42, 67.58, VERM, true);
  wall(H2, 67.3, 67.42, INK); wall(H2, 67.58, 67.7, INK);
  strip(H3, 65.9, H2, 67.3, INK); wall(H3, 65.4, 65.9, GOLD);
  cap(H3, 65.4, NAVY, undefined, true);
  box(CX, 66.35, -334.15, 40, 1.9, 0.3, INK); box(CX, 68.2, -334.15, 52, 1.8, 0.3, INK);
  box(CX, 69.85, -334.15, 62, 1.5, 0.3, INK);
  box(CX, 65.3, -298, 0.4, 0.2, 40, GOLD);           // keel spine

  // gilt cantilever fins fanning out beneath the hull
  for (let i = 6; i <= 50; i += 4) {
    const a = P(H3, i, 64.2), b = P(D0, i, 69.9), c = P(D0, i, 70.6), d = P(H3, i, 65.9);
    quad(a, b, c, d, BRASS, UP); quad(d, c, b, a, BRASS, UP);
  }

  // deep stone corbels: stepped brackets driven into the tower core
  for (let j = 0; j < 5; j++) {
    const y = 65.05 - j * 0.7, L = 45 - j * 7.5, w = 3.4 - j * 0.35;
    for (const s of [-1, 1]) {
      box(CX + s * 7.5, y, TZ + L / 2, w, 0.7, L, STONE, UP);
      box(CX + s * 7.5, y - 0.28, TZ + L, w + 0.12, 0.14, 0.14, GOLD);
    }
  }
  // keel lantern, hung between the corbel tips
  box(CX, 65.2, -281, 2.4, 0.3, 2.4, GOLD); box(CX, 64.8, -281, 1.6, 0.5, 1.6, AMBER, true);
  box(CX, 64.38, -281, 1, 0.34, 1, GOLD); box(CX, 63.95, -281, 0.4, 0.52, 0.4, HONEY, true);
  halo(CX, 64.5, -281, 7, AMBER);

  // bow keystone
  box(CX, 71.75, -251.85, 3.2, 0.5, 0.3, GOLD); box(CX, 71.25, -251.85, 2, 0.5, 0.3, GOLD);
  box(CX, 70.75, -251.85, 0.9, 0.5, 0.3, GOLD);

  // ── promenade deck (y 72) ────────────────────────────────────────────────
  const Di = O(33.7, 65.7), Dr = O(33.85, 65.85);
  wallIn(Di, 72, 72.75, SLATE);
  strip(D0, 72.75, Di, 72.75, GOLD);
  posts(Dr, 72.75, 0.38, 2);
  wall(Dr, 73.08, 73.16, GOLD); wallIn(Dr, 73.08, 73.16, GOLD);
  for (let i = 4; i <= 52; i += 8) {
    box(Dr[i][0], 73.33, Dr[i][1], 0.24, 0.32, 0.24, HONEY, true);
    if (i !== BOW) halo(Dr[i][0], 73.4, Dr[i][1], 5, AMBER);
  }

  // ── the lounge: a great curved bank of two-storey glass ──────────────────
  const G = O(26, 50), Gt = O(26.08, 50.08), Gu = O(26.16, 50.16);
  strip(O(28.6, 53.6), 72.04, G, 72.04, SPILL, true);   // light spilling onto the deck
  wall(G, 72, 72.6, INK);
  wall(G, 76.8, 77.5, BRASS); wall(Gt, 76.8, 76.9, GOLD); wall(Gt, 77.38, 77.5, GOLD);
  wall(G, 80.7, 82, GARNET); wall(Gt, 80.7, 80.84, GOLD);   // velvet pelmet
  box(CX, 77.3, -333.9, 52, 10.6, 0.3, NAVY);
  for (let i = 0; i <= n; i++) {
    const big = i % 4 === 0;
    box(G[i][0], 77.3, G[i][1], big ? 0.5 : 0.26, 9.4, big ? 0.5 : 0.26, big ? BRASS : INK, big ? UP : undefined);
  }
  for (let i = 0; i < n; i++) {
    const f = frame(G, i), r = rnd(i), drape = i % 7 === 3;
    wall(G, 72.6, 74, drape ? GARNET : 0xc2601f, true, i, i + 1);
    wall(G, 74, 76.8, drape ? WINE : WARM[(r * 4) | 0], true, i, i + 1);
    wall(G, 77.5, 79.2, drape ? WINE : WARM[(rnd(i + 50) * 4) | 0], true, i, i + 1);
    wall(G, 79.2, 80.7, r < 0.28 ? GARNET : EMBER, true, i, i + 1);
    if (i > 13 && i < 42) pane(f, -f.l / 2, f.l / 2, 78.5, 78.6, SHADE);   // mezzanine rail
    if (i % 6 === 1) pane(f, -0.12, 0.12, 79.5, 80.7, 0xfff2cf, true, -0.75, 0.75);   // chandelier
    if (drape || (i > 25 && i < 30)) continue;
    const q = rnd(i + 100), u = (q - 0.5) * f.l * 0.5;
    if (q < 0.5) figure(f, u, 72.6);
    if (q < 0.18) figure(f, u + 0.55, 72.6, 0.92);
    if (rnd(i + 200) < 0.3) figure(f, -u, 77.5, 0.95);
  }
  { // the band, silhouetted in the bow window
    const a = frame(G, 27), b = frame(G, 28), s = undefined, o = 0.2;
    pane(a, -1.2, 0.9, 73.25, 73.7, SHADE, s, -1.2, 0.9, o);                 // piano
    pane(a, -1.1, -1, 72.6, 73.25, SHADE, s, -1.1, -1, o);
    pane(a, 0.75, 0.85, 72.6, 73.25, SHADE, s, 0.75, 0.85, o);
    pane(a, -1.1, 0.85, 73.7, 74.75, SHADE, s, 0.55, 0.85, o);               // raised lid
    figure(a, 1.35, 72.6, 0.8, o);
    pane(b, 0.5, 1.1, 72.6, 73.75, SHADE, s, 0.62, 0.98, o);                 // double bass
    pane(b, 0.76, 0.84, 73.75, 74.7, SHADE, s, 0.76, 0.84, o);
    figure(b, 1.45, 72.6, 1, o);
    figure(frame(G, 29), 0.5, 72.6, 1, o); figure(frame(G, 26), -0.3, 72.6, 0.96, o);
  }
  halo(CX, 77, -267, 22, EMBER);

  // tables along the flanks, pool at the bow
  const Tm = O(30, 58);
  for (const i of [7, 10, 13, 16, 19, 37, 40, 43, 46, 49]) table(Tm[i][0], 72, Tm[i][1], true);
  const Pm = O(31.4, 61);
  for (const i of [5, 22, 34, 51]) palm(Pm[i][0], 72, Pm[i][1], 2.8);

  const PZ = -266.2, Pl = arc(CX, PZ, 7.5, 9.4, 16, 0, 0), Pc = arc(CX, PZ, 8.2, 10.1, 16, 0, 0);
  cap(Pl, 72.06, AQUA, true);
  cap(arc(CX, PZ + 1, 3.4, 4.6, 16, 0, 0), 72.16, FOAM, true);
  strip(Pc, 72.22, Pl, 72.22, CREAM); wall(Pc, 72, 72.22, CREAM);
  box(CX, 72.11, PZ - 0.35, 16.4, 0.22, 0.7, CREAM);
  box(CX, 72.75, -262.2, 0.1, 1.2, 0.1, FOAM, true);
  halo(CX, 72.7, -262.2, 11, AQUA); halo(CX, 73.3, -262.2, 3, FOAM);
  for (const s of [-1, 1]) for (const d of [9.9, 11.3]) {
    box(CX + s * d, 72.2, -263, 0.75, 0.22, 1.9, CREAM);
    box(CX + s * d, 72.42, -263.75, 0.75, 0.3, 0.4, VELVET);
  }
  box(CX, 74.95, -252.95, 0.12, 4.4, 0.12, BRASS);       // bow staff + lantern
  box(CX, 77.3, -252.95, 0.32, 0.4, 0.32, HONEY, true);
  halo(CX, 77.3, -252.95, 6, AMBER);

  // ── eave and sun deck (y 83.2) ───────────────────────────────────────────
  const E = O(29, 54.5), Et = O(29.07, 54.57), Er = O(28.8, 54.3);
  cap(E, 83.2, SLATE); wall(E, 82, 83.2, NAVY);
  strip(G, 82, E, 82, COVE, true);                       // warm soffit over the promenade
  wall(Et, 83.05, 83.2, GOLD); wall(Et, 82.3, 82.46, VERM, true);
  posts(Er, 83.2, 1.1, 1);
  wall(Er, 83.63, 83.68, BRASS); wall(Er, 83.98, 84.03, BRASS);
  wall(Er, 84.27, 84.35, GOLD); wallIn(Er, 84.27, 84.35, GOLD);
  for (const i of [12, 20, 36, 44]) {
    box(Er[i][0], 84.52, Er[i][1], 0.22, 0.3, 0.22, HONEY, true);
    halo(Er[i][0], 84.55, Er[i][1], 4, AMBER);
  }

  // upper pavilion — the liner's bridge
  const V = O(20, 31), Vt = O(20.08, 31.08);
  wall(V, 83.2, 83.8, INK);
  wall(V, 87.8, 88.6, BRASS); wall(Vt, 87.8, 87.92, GOLD);
  box(CX, 86, -333.9, 40, 5.6, 0.3, NAVY);
  for (let i = 0; i <= n; i++) box(V[i][0], 85.9, V[i][1], 0.24, 5.4, 0.24, i % 4 ? INK : BRASS);
  for (let i = 0; i < n; i++) {
    const f = frame(V, i), drape = i % 5 === 2;
    wall(V, 83.8, 85, drape ? GARNET : 0xc2601f, true, i, i + 1);
    wall(V, 85, 87.8, drape ? WINE : WARM[(rnd(i + 300) * 4) | 0], true, i, i + 1);
    if (!drape && rnd(i + 400) < 0.3) figure(f, (rnd(i + 500) - 0.5) * f.l * 0.4, 84.25);
  }
  const R = O(22.5, 34.5), Rt = O(22.57, 34.57), Rr = O(22.3, 34.3);
  cap(R, 89.5, SLATE); wall(R, 88.6, 89.5, NAVY);
  strip(V, 88.6, R, 88.6, COVE, true);
  wall(Rt, 89.36, 89.5, GOLD); wall(Rt, 88.82, 88.96, VERM, true);
  posts(Rr, 89.5, 0.9, 4);
  wall(Rr, 90.36, 90.43, GOLD); wallIn(Rr, 90.36, 90.43, GOLD);

  // garnet banquette curled round the pavilion bow
  const Q0 = O(20.9, 32.2), Q1 = O(21.7, 33.2);
  wall(Q0, 83.2, 84.25, GARNET, undefined, 20, 36);
  strip(Q1, 83.68, Q0, 83.68, VELVET, undefined, 20, 36);
  wall(Q1, 83.2, 83.68, GARNET, undefined, 20, 36);

  // fountain, tables, palms
  box(CX, 83.4, -276, 3.2, 0.4, 3.2, STONE, UP); box(CX, 83.62, -276, 3.36, 0.06, 3.36, GOLD);
  box(CX, 83.67, -276, 2.8, 0.05, 2.8, AQUA, true);
  box(CX, 84.2, -276, 0.5, 1.1, 0.5, GOLD); box(CX, 84.8, -276, 1.4, 0.14, 1.4, GOLD);
  box(CX, 85.4, -276, 0.1, 1.1, 0.1, FOAM, true);
  halo(CX, 84.6, -276, 7, AQUA);
  const Tu = O(25, 44);
  for (const i of [10, 14, 18, 22, 34, 38, 42, 46]) table(Tu[i][0], 83.2, Tu[i][1], i < 20 || i > 36);
  const Pu = O(27.2, 51.3);
  for (const i of [8, 16, 24, 32, 40, 48]) palm(Pu[i][0], 83.2, Pu[i][1], 3.2);

  // ── crest: stepped pylon and gilded sunburst ─────────────────────────────
  {
    const z = -292; let y = 89.5;
    [[10, 1.1, 5], [7, 1.3, 3.8], [4.4, 1.4, 2.6], [2.4, 1.4, 1.6], [1, 1.3, 0.8]].forEach(([w, h, d], j) => {
      box(CX, y + h / 2, z, w, h, d, STONE, UP);
      box(CX, y + h + 0.05, z, w + 0.2, 0.1, d + 0.2, GOLD);
      if (j > 1) box(CX, y + h / 2, z + d / 2 + 0.04, 0.16, h - 0.2, 0.06, VERM, true);
      y += h + 0.0;
    });
    const zr = -289.3, cy = 90.6;
    for (let j = 0; j < 9; j++) {
      const a = (20 + j * 17.5) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const len = Math.min(8.6, 5.2 / s) * (j % 2 ? 0.7 : 1), w = 0.3;
      const A = [CX - s * w, cy + c * w, zr], B = [CX + s * w, cy - c * w, zr];
      const C = [CX + c * len + s * 0.04, cy + s * len - c * 0.04, zr], D = [CX + c * len - s * 0.04, cy + s * len + c * 0.04, zr];
      quad(B, C, D, A, GLOSS, true); quad(A, D, C, B, GLOSS, true);
    }
    halo(CX, 91.4, zr + 0.4, 8, AMBER);
  }

  // ═════════════════════════════════════════════════════════════════════════
  // THE SKYWALK — one glazed gallery on a single arch, open sky above and below
  // ═════════════════════════════════════════════════════════════════════════
  const SZ = -309, X0 = 143.5, X1 = 212, SL = X1 - X0, SM = (X0 + X1) / 2, AM = 176;

  // springers: stepped corbels reaching from each tower core to catch the arch
  for (let j = 0; j < 6; j++) {
    const y = 69.5 - j * 1.1, d = 6 - j * 0.4, hw = 36 - j * 2.6, le = 23 - j * 2.6;
    box(CX, y, SZ, hw * 2, 1.1, d, STONE, UP);
    box(222 - le / 2, y, SZ, le, 1.1, d, STONE, UP);
    for (const x of [CX - hw, CX + hw, 222 - le]) box(x, y - 0.48, SZ, 0.14, 0.14, d + 0.1, GOLD);
  }

  // the arch
  {
    const zs = SZ + 2.7, zn = SZ - 2.7, seg = 24, half = 36;
    const yb = (x) => 70.6 - 6.4 * ((x - AM) / half) ** 2;
    const th = (x) => 1 + 0.8 * ((x - AM) / half) ** 2;
    for (let k = 0; k < seg; k++) {
      const xl = AM - half + (2 * half * k) / seg, xr = xl + (2 * half) / seg;
      const yl = yb(xl), yr = yb(xr), tl = yl + th(xl), tr = yr + th(xr);
      quad([xl, yl, zn], [xr, yr, zn], [xr, yr, zs], [xl, yl, zs], NAVY);
      quad([xl, tl, zs], [xr, tr, zs], [xr, tr, zn], [xl, tl, zn], NAVY);
      quad([xl, yl, zs], [xr, yr, zs], [xr, tr, zs], [xl, tl, zs], STONE, UP);
      quad([xr, yr, zn], [xl, yl, zn], [xl, tl, zn], [xr, tr, zn], STONE, UP);
      quad([xl, yl, zs + 0.12], [xr, yr, zs + 0.12], [xr, yr + 0.16, zs + 0.12], [xl, yl + 0.16, zs + 0.12], GOLD);
      quad([xr, yr, zn - 0.12], [xl, yl, zn - 0.12], [xl, yl + 0.16, zn - 0.12], [xr, yr + 0.16, zn - 0.12], GOLD);
      const gap = 71.2 - tl;
      if (k && gap > 0.4 && xl > X0 + 1) for (const z of [zs - 0.3, zn + 0.3]) box(xl, tl + gap / 2, z, 0.2, gap, 0.2, BRASS);
    }
    for (const [dx, s] of [[0, 0.5], [-15, 0.36], [15, 0.36]]) {
      const x = AM + dx;
      box(x, yb(x) - 0.35, SZ, 0.08, 0.7, 0.08, BRASS);
      box(x, yb(x) - 0.7 - s / 2, SZ, s, s, s, HONEY, true);
      halo(x, yb(x) - 0.9, SZ, dx ? 4 : 6, AMBER);
    }
  }

  // the gallery
  box(SM, 71.6, SZ, SL, 0.8, 6.6, NAVY); box(SM, 71.95, SZ, SL, 0.1, 6.72, GOLD);
  box(SM, 72.2, SZ, SL, 0.4, 6.3, INK); box(SM, 75.95, SZ, SL, 0.3, 6.3, BRASS);
  box(SM, 76.05, SZ, SL, 0.1, 7.46, VERM, true);
  box(SM, 76.3, SZ, SL, 0.4, 7.4, NAVY); box(SM, 76.65, SZ, SL, 0.3, 5.4, SLATE);
  box(SM, 76.9, SZ, SL, 0.2, 2.6, BRASS);
  {
    const nb = 18, bw = SL / nb;
    for (const s of [-1, 1]) {
      const z = SZ + s * 3.1;
      box(SM, 72.75, z + s * 0.06, SL, 0.7, 0.06, 0xc2601f, true);
      for (let b = 0; b <= nb; b++) {
        box(X0 + b * bw, 74.1, z, 0.3, 3.4, 0.2, INK);
        if (b < nb) box(X0 + (b + 0.5) * bw, 74.1, z, bw - 0.3, 3.4, 0.08, b % 5 === 2 ? WINE : WARM[(rnd(b + 600 + s) * 4) | 0], true);
      }
    }
    for (const x of [152.2, 160.6, 161.3, 190.4, 198.1, 203.9]) {
      box(x, 73.15, SZ + 3.22, 0.46, 1.5, 0.05, SHADE); box(x, 74.07, SZ + 3.22, 0.24, 0.28, 0.05, SHADE);
    }
  }

  // midspan belvedere: a small bay swelling south over the crown of the arch
  {
    const bz = SZ + 3.1, Bv = arc(AM, bz, 5.6, 3.2, 12, 0, 0), Br = arc(AM, bz, 6.1, 3.7, 12, 0, 0);
    cap(Bv, 71.2, NAVY, undefined, true); wall(Bv, 71.2, 72.4, NAVY);
    wall(arc(AM, bz, 5.67, 3.27, 12, 0, 0), 71.9, 72.02, GOLD);
    for (let i = 0; i < 12; i++) {
      wall(Bv, 72.4, 73.3, 0xc2601f, true, i, i + 1);
      wall(Bv, 73.3, 75.8, i % 4 === 1 ? WINE : HONEY, true, i, i + 1);
    }
    for (let i = 0; i <= 12; i++) box(Bv[i][0], 74.1, Bv[i][1], 0.2, 3.4, 0.2, INK);
    figure(frame(Bv, 5), 0.2, 72.4); figure(frame(Bv, 7), -0.1, 72.4, 0.94);
    wall(Bv, 75.8, 76.1, BRASS);
    cap(Br, 76.1, COVE, true, true); wall(Br, 76.1, 76.6, NAVY); cap(Br, 76.6, SLATE);
    box(AM, 70.8, SZ + 3.8, 5, 0.8, 1.4, STONE, UP); box(AM, 70.15, SZ + 3.6, 3, 0.5, 0.9, STONE, UP);
    box(AM, 77.2, SZ, 6, 0.4, 3, NAVY); box(AM, 77.65, SZ, 3.4, 0.5, 2, STONE, UP);
    box(AM, 78.25, SZ, 1.2, 0.7, 1, GOLD); box(AM, 79.7, SZ, 0.1, 2.2, 0.1, BRASS);
    box(AM, 80.9, SZ, 0.26, 0.3, 0.26, VERM, true);
    halo(AM, 80.9, SZ, 4, VERM); halo(AM, 74.3, bz + 3.4, 9, AMBER);
  }

  // ═════════════════════════════════════════════════════════════════════════
  // THE LOOKOUT — landing on the east support tower
  // ═════════════════════════════════════════════════════════════════════════
  {
    const LX = 222, LZ = -311, LO = (rx, rz) => arc(LX, LZ, rx, rz, 24, 10, 2), m = 28;
    // The eastern roof is lower than the walkway. A private lift connects the two.
    box(LX,50,LZ,13,39,13,NAVY)
    for(const side of [-1,1]){
      for(const k of [-5,0,5]){
        box(LX+k,51,LZ+side*6.68,1,36,.83,STONE)
        box(LX+side*6.68,51,LZ+k,.83,36,1,STONE)
        box(LX+k,57,LZ+side*7.14,.12,19,.12,BRASS)
        box(LX+side*7.14,57,LZ+k,.12,19,.12,BRASS)
      }
      for(const k of [-2.5,2.5])for(const y of [51,56,61,66]){
        box(LX+k,y,LZ+side*6.52,1.48,2.52,.21,k<0?EMBER:COVE)
        box(LX+side*6.52,y,LZ+k,.21,2.52,1.48,k<0?EMBER:COVE)
      }
    }
    for(let j=0;j<5;j++){
      box(LX,64+j,LZ,14+j*1.9,1.02,14+j*1.9,j===3?BRASS:SLATE)
    }
    const L0 = LO(15, 22), L1 = LO(11.5, 16.5), Lg = LO(9.5, 13.5), Lr = LO(11.5, 16), La = LO(14.8, 21.8);
    cap(L0, 72, SLATE); wall(L0, 70.9, 72, NAVY); wall(LO(15.07, 22.07), 71.8, 71.92, GOLD);
    strip(L1, 69.6, L0, 70.9, INK); wall(L1, 69.2, 69.6, COVE, true);
    cap(L1, 69.2, NAVY, undefined, true);
    for (let j = 0; j < 4; j++) {
      const y = 68.85 - j * 0.7, L = 19 - j * 4, w = 2.6 - j * 0.3;
      for (const s of [-1, 1]) {
        box(LX + s * 4.5, y, LZ + L / 2, w, 0.7, L, STONE, UP);
        box(LX + s * 4.5, y - 0.28, LZ + L, w + 0.12, 0.14, 0.14, GOLD);
      }
    }
    box(LX, 68.85, -293.5, 1.2, 0.5, 1.2, GOLD); box(LX, 68.4, -293.5, 0.6, 0.5, 0.6, HONEY, true);
    halo(LX, 68.4, -293.5, 5, AMBER);

    posts(La, 72, 1.1, 2);
    wall(La, 72.5, 72.55, BRASS); wall(La, 73.06, 73.14, GOLD); wallIn(La, 73.06, 73.14, GOLD);

    wall(Lg, 72, 72.5, INK);
    for (let i = 0; i < m; i++) {
      const f = frame(Lg, i), drape = i % 6 === 4;
      wall(Lg, 72.5, 73.5, drape ? GARNET : 0xc2601f, true, i, i + 1);
      wall(Lg, 73.5, 75.9, drape ? WINE : WARM[(rnd(i + 700) * 4) | 0], true, i, i + 1);
      if (!drape && rnd(i + 800) < 0.28) figure(f, 0, 72.5, 0.96);
    }
    for (let i = 0; i <= m; i++) box(Lg[i][0], 74.2, Lg[i][1], 0.24, 3.4, 0.24, i % 4 ? INK : BRASS);
    wall(Lg, 75.9, 76.4, BRASS);
    strip(Lg, 76.4, Lr, 76.4, COVE, true);
    wall(Lr, 76.4, 77, NAVY); cap(Lr, 77, SLATE);
    wall(LO(11.57, 16.07), 76.56, 76.7, VERM, true); wall(LO(11.57, 16.07), 76.88, 77, GOLD);
    box(LX, 77.25, -301, 3, 0.5, 3, STONE, UP); box(LX, 77.8, -301, 1.6, 0.6, 1.6, GOLD);
    box(LX, 79.6, -301, 0.12, 3, 0.12, BRASS); box(LX, 81.2, -301, 0.28, 0.32, 0.28, HONEY, true);
    halo(LX, 81.2, -301, 5, AMBER); halo(LX, 74.4, -296, 12, EMBER);

    const Lt = LO(12.4, 18.6);
    table(Lt[9][0], 72, Lt[9][1], true); table(Lt[19][0], 72, Lt[19][1], true);
    palm(Lt[12][0], 72, Lt[12][1], 2.6); palm(Lt[16][0], 72, Lt[16][1], 2.6);
  }
}
