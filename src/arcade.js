// arcade.js — "The Double Street & the Sink"
// A working-class hillside quarter slung around the tower at (-48,-208):
//   · the Double Street  — two stacked market streets (y -118 over y -126) on a pier-borne shelf
//   · the Great Arch     — both streets carried west to the anchor at (-135,-220)
//   · the Sink           — a terraced lower town of wet lanes stepping down to y -191
//   · the Fluted Lift, the Stair Wall and the Stair House tie every level together.
// Zone x -158..-17, z -260..-165, y -329..-70. Units are metres.
import {strung} from './lanterns.js'   // EDGES 2026-12-15: lantern strings
const INK = 0x0a1022, NIGHT = 0x111a33, SLATE = 0x1b2644, STONE = 0x27324f, PALE = 0x3a4666;
const AMBER = 0xffb04a, HONEY = 0xe58a2b, EMBER = 0x6b3f17, CREAM = 0xf3dca6;
const VERM = 0xd23a24, TEAL = 0x2c6b66, BRASS = 0x94763a, BRASSD = 0x5a4a2a, SKIN = 0xc9a27a;
const WALLS = [0x121a33, 0x18223f, 0x1d2847, 0x211c38, 0x152a3d];
const ROOFS = [0x3a1d1a, 0x1c3a3c, 0x2a2440, 0x4a2a18];
const LIT = [AMBER, AMBER, HONEY, CREAM, 0x7fb0b8];
const CLOTH = [VERM, CREAM, TEAL, HONEY, 0x34507a];
const LINEN = [0xb9b3a0, 0x8f9bb5, 0x9c3b2c, 0xcdb98a, 0x4f6f8c];
const COATS = [NIGHT, SLATE, 0x5a2219, 0x3b2f4a, 0x2a3d3c];

const UP = -1;                 // stone uplight flag
const U = -118, L = -126;      // upper and lower street levels
const BASE = -329;             // foundations reach below the old quarter
const TOWER = { x: -48, z: -208, half: 20.5 };   // south face, including vertical ribs
const MAX_GLOWS = 106;

const dim = (c, k) => {
  const f = s => Math.min(255, (c >> s & 255) * k) | 0;
  return f(16) << 16 | f(8) << 8 | f(0);
};

// life: where the market's people stand, refilled on every build and read by src/life.js.
export const arcadeFolk = [];

export function arcade({ box, quad, glow }) {
  arcadeFolk.length = 0;
  // ───────────────────────── deterministic chance ─────────────────────────
  let seed = 0x5eed1e;
  const rnd = () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const R = (a, b) => a + (b - a) * rnd();
  const pick = a => a[rnd() * a.length | 0];
  const chance = p => rnd() < p;

  // ───────────────────────── primitives ─────────────────────────
  /** Box by extents — easier to reason about joins than centres. */
  const E = (x0, x1, y0, y1, z0, z1, c, f) =>
    box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), c, f);

  let glows = 0;
  const halo = (x, y, z, s, c = AMBER) => { if (glows++ < MAX_GLOWS) glow(x, y, z, s, c, .30); };

  /** Frustum roof / shade: base half-extents rx,rz at y, tapering by t at y+h (h may be negative). */
  const hip = (x, y, z, rx, rz, h, t, c) => {
    const a = rx * t, b = rz * t, Y = y + h, s = dim(c, .65);
    quad([x - rx, y, z + rz], [x + rx, y, z + rz], [x + a, Y, z + b], [x - a, Y, z + b], c);
    quad([x + rx, y, z - rz], [x - rx, y, z - rz], [x - a, Y, z - b], [x + a, Y, z - b], s);
    quad([x + rx, y, z + rz], [x + rx, y, z - rz], [x + a, Y, z - b], [x + a, Y, z + b], s);
    quad([x - rx, y, z - rz], [x - rx, y, z + rz], [x - a, Y, z + b], [x - a, Y, z - b], c);
    if (t > .05) quad([x - a, Y, z + b], [x + a, Y, z + b], [x + a, Y, z - b], [x - a, Y, z - b], c);
  };

  /** Pleated striped awning hinged at (x,y,z). ax 0: runs along x, throws along z. ax 1: the reverse. */
  const awning = (x, y, z, w, out, ax, c, drop = .8) => {
    const n = Math.max(2, Math.round(w / .85)), s = w / n, c2 = dim(c, .5);
    const p = (u, v, h) => ax ? [x + v, y + h, z + u] : [x + u, y + h, z + v];
    for (let i = 0; i < n; i++) {
      const u = -w / 2 + i * s, a = i % 2 ? .2 : 0, b = .2 - a;
      quad(p(u, 0, a), p(u + s, 0, b), p(u + s, out, b - drop), p(u, out, a - drop), i % 2 ? c : c2);
    }
    quad(p(-w / 2, out, .1 - drop), p(w / 2, out, .1 - drop), p(w / 2, out, -.3 - drop), p(-w / 2, out, -.3 - drop), c2);
  };

  /** Stair flight climbing `rise` over signed `run` from its foot at (x,y,z). ax 0 runs along x, 1 along z. */
  const flight = (x, y, z, run, rise, wd, ax, c = STONE, solid = false) => {
    const n = Math.round(rise / .5), dr = run / n, dy = rise / n, h = wd / 2;
    for (let i = 0; i < n; i++) {
      const top = y + (i + 1) * dy, bot = solid ? y - .2 : top - .9;
      if (ax) E(x - h, x + h, bot, top, z + i * dr, z + (i + 1) * dr, c);
      else E(x + i * dr, x + (i + 1) * dr, bot, top, z - h, z + h, c);
    }
    const p = (u, v, s) => ax ? [x + s, v, z + u] : [x + u, v, z + s];
    for (const s of [-h, h])
      quad(p(0, y + .95, s), p(run, y + rise + .95, s), p(run, y + rise + 1.1, s), p(0, y + 1.1, s), BRASSD);
  };

  /** Slim baluster rail along an axis-aligned edge. */
  const rail = (x0, z0, x1, z1, y, c = BRASSD) => {
    const n = Math.max(1, Math.round((Math.abs(x1 - x0) + Math.abs(z1 - z0)) / 2.4));
    E(x0 - .05, x1 + .05, y + .95, y + 1.04, z0 - .05, z1 + .05, c);
    for (let i = 0; i <= n; i++) box(x0 + (x1 - x0) * i / n, y + .48, z0 + (z1 - z0) * i / n, .07, .96, .07, c);
  };

  /** Pendant lamp: shade at y, cord rising `drop`. */
  const lamp = (x, y, z, drop = 1, s = 0) => {
    box(x, y + drop / 2, z, .05, drop, .05, INK);
    box(x, y, z, .56, .12, .56, BRASS);
    box(x, y - .2, z, .3, .28, .3, CREAM, true);
    if (s) halo(x, y - .3, z, s);
  };

  /** Street lamp standard. */
  const post = (x, y, z, h = 3.2, s = 0) => {
    box(x, y + h / 2, z, .12, h, .12, INK);
    box(x, y + .18, z, .4, .36, .4, SLATE);
    box(x, y + h + .18, z, .4, .36, .4, CREAM, true);
    box(x, y + h + .42, z, .62, .1, .62, BRASS);
    if (s) halo(x, y + h + .1, z, s);
  };

  /** Great Deco lantern on a chain — the warm pools you fly beneath. */
  const lantern = (x, y, z, drop, s) => {
    const b = y - drop;
    box(x, y - drop / 2, z, .14, drop, .14, INK);
    box(x, b - .15, z, 2, .3, 2, BRASS);
    box(x, b - 1.6, z, 1.4, 2.6, 1.4, AMBER, true);
    for (const o of [-.72, .72]) { box(x + o, b - 1.6, z, .1, 2.7, 1.56, BRASSD); box(x, b - 1.6, z + o, 1.56, 2.7, .1, BRASSD); }
    box(x, b - 1.6, z, 1.62, .14, 1.62, BRASS);
    hip(x, b - 2.9, z, .8, .8, -1.1, .12, BRASS);
    halo(x, b - 1.8, z, s);
  };

  const puddle = (x, y, z, rx, rz) =>
    quad([x - rx, y + .04, z + rz], [x + rx, y + .04, z + rz], [x + rx, y + .04, z - rz], [x - rx, y + .04, z - rz], EMBER, true);

  /** Tiny figure, sometimes under an umbrella. */
  // life: folk are no longer drawn here as boxes. Each is recorded (same random draws as before,
  // so nothing else in the quarter moves) and src/life.js draws them as proper silhouettes.
  const folk = (x, y, z, brolly) => {
    arcadeFolk.push([x, y, z, pick(COATS), brolly ? pick(CLOTH) : null]);
  };
  const crowd = (x0, x1, z0, z1, y, n, p = .3) => { for (let i = 0; i < n; i++) folk(R(x0, x1), y, R(z0, z1), chance(p)); };

  /** Washing line along x. */
  const laundry = (x0, x1, y, z) => {
    E(x0, x1, y, y + .04, z - .02, z + .02, INK);
    for (let x = x0 + .3; x < x1 - 1;) {
      const w = R(.5, 1), h = R(.6, 1.2);
      if (chance(.75)) quad([x, y, z], [x + w, y, z], [x + w, y - h, z], [x, y - h, z], pick(LINEN));
      x += w + R(.15, .5);
    }
  };

  /** Sagging string of bulbs between two points. */
  // EDGES 2026-12-15 (critic #8): bulbs were loose cubes. Now paper lanterns on a drawn cord, built in src/lanterns.js.
  let strings = 0;
  const festoon = (x0, y0, z0, x1, y1, z1, n, sag, s = 0) => {
    strung({ box, quad }, [x0, y0, z0], [x1, y1, z1], n, sag, strings++);
    if (s) halo((x0 + x1) / 2, (y0 + y1) / 2 - sag, (z0 + z1) / 2, s);
  };

  /** Market stall fronting ±z (dir), with wares, lit back shelf and pleated awning. */
  const stall = (x, y, z, w, dir, c) => {
    const bz = z - dir * 1.2;
    box(x, y + .5, z, w, 1, 1.1, BRASSD);
    box(x, y + 1.04, z, w + .2, .08, 1.3, 0x3a2c22);
    box(x - w * .2, y + 1.25, z, w * .35, .34, .6, pick(CLOTH));
    box(x + w * .25, y + 1.2, z + dir * .1, w * .25, .24, .5, pick(LIT));
    box(x, y + 1.6, bz, w, 3.2, .2, NIGHT);
    box(x, y + 2.2, bz + dir * .13, w * .7, .9, .06, pick(LIT), true);
    for (const s of [-1, 1]) box(x + s * w / 2, y + 1.4, z + dir * 1.25, .08, 2.8, .08, INK);
    awning(x, y + 3.25, bz, w + .5, dir * 2.7, 0, c, .6);
    lamp(x + R(-.6, .6), y + 2.5, z + dir * .7, .4, chance(.45) ? 3.5 : 0);
  };

  /** Monumental pier with stepped capital, plinth and raised ribs. */
  const pier = (x, z, top, w = 5) => {
    const h = w / 2;
    E(x - h, x + h, BASE, top - 4, z - h, z + h, STONE, UP);
    E(x - h - .6, x + h + .6, top - 4, top - 2, z - h - .6, z + h + .6, dim(STONE, 1.12));
    E(x - h - 1.2, x + h + 1.2, top - 2, top, z - h - 1.2, z + h + 1.2, PALE);
    E(x - h - 1, x + h + 1, BASE, BASE + 8, z - h - 1, z + h + 1, dim(STONE, .8));
    E(x - h - .15, x + h + .15, top - 9, top - 8.4, z - h - .15, z + h + .15, BRASSD);
    for (const s of [-1, 1]) {
      E(x - .7, x + .7, BASE + 8, top - 9, z + s * h, z + s * (h + .4), PALE, UP);
      E(x + s * h, x + s * (h + .4), BASE + 8, top - 9, z - .7, z + .7, PALE, UP);
    }
  };

  /** Inverted ziggurat corbel springing from a pier face along x. */
  const corbel = (x, dir, z, top) => {
    for (let s = 0; s < 3; s++) E(x, x + dir * (3 - s) * 1.5, top - (s + 1) * 1.5, top - s * 1.5, z - 1.6, z + 1.6, SLATE);
  };

  /** Tenement: body, cornice, door, lit windows, and sometimes a set-back storey with its own landing. */
  const house = (x0, x1, y, z0, z1, h, side = 0, tier = 0) => {
    const c = pick(WALLS), w = x1 - x0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, top = y + h;
    E(x0, x1, y, top, z0, z1, c);
    E(x0 - .2, x1 + .2, top, top + .3, z0 - .2, z1 + .2, dim(c, 1.4));
    const cols = Math.max(1, (w - .6) / 1.7 | 0), floors = Math.max(1, (h - .4) / 2.9 | 0), door = rnd() * cols | 0;
    for (let f = 0; f < floors; f++) {
      const wy = y + f * 2.9;
      for (let i = 0; i < cols; i++) {
        const wx = x0 + (i + .5) * w / cols;
        if (!f && i === door) {
          const lit = chance(.55);
          E(wx - .5, wx + .5, y, y + 2.1, z1, z1 + .08, lit ? HONEY : dim(c, .55), lit);
          E(wx - .8, wx + .8, y, y + .18, z1, z1 + .6, STONE);
          if (chance(.4)) awning(wx, y + 2.9, z1, 2.4, 1.5, 0, pick(CLOTH), .55);
          else if (chance(.4)) {
            box(wx + .85, y + 2.5, z1 + .25, .22, .3, .22, CREAM, true);
            if (chance(.4)) halo(wx + .85, y + 2.4, z1 + .4, 3.5);
          }
        } else if (chance(.4)) {
          E(wx - .4, wx + .4, wy + 1, wy + 2.25, z1, z1 + .07, pick(LIT), true);
          if (chance(.3)) E(wx + .42, wx + .64, wy + 1, wy + 2.25, z1, z1 + .11, dim(pick([VERM, TEAL]), .75));
        } else if (chance(.5)) E(wx - .4, wx + .4, wy + 1, wy + 2.25, z1, z1 + .05, dim(c, .5));
      }
      if (side && chance(.45)) {
        const xs = side > 0 ? x1 : x0 - .07, wz = R(z0 + 1, z1 - 1);
        E(xs, xs + .07, wy + 1, wy + 2.25, wz - .4, wz + .4, pick(LIT), true);
      }
    }
    if (tier < 2 && w > 4.6 && h < 8.5 && chance(.38)) {          // roof landing + set-back storey
      E(x0, x1, top + .3, top + 1.1, z1 - .1, z1, BRASSD);
      if (chance(.6)) {
        for (const px of [x0 + .3, x1 - .3]) box(px, top + 1.3, z1 - .7, .06, 2, .06, INK);
        laundry(x0 + .3, x1 - .3, top + 2.3, z1 - .7);
      }
      house(x0 + R(.2, 1), x1 - R(.2, 1), top + .3, z0, z1 - R(1.6, 2.4), R(3, 4.6), side, tier + 1);
    } else if (chance(.5)) {
      hip(cx, top + .3, cz, w / 2 + .3, (z1 - z0) / 2 + .3, R(1.2, 2.2), .2, pick(ROOFS));
    } else {
      E(x0 + .5, x0 + 1.3, top + .3, top + R(1.4, 2.6), z0 + .6, z0 + 1.4, dim(c, .8));
      if (chance(.5)) {                                           // rooftop water tank
        const tx = x1 - 1.4;
        box(tx, top + .55, cz, 1.1, .5, 1.1, INK);
        box(tx, top + 1.5, cz, 1.5, 1.4, 1.5, BRASSD);
        hip(tx, top + 2.2, cz, .85, .85, .6, .1, dim(VERM, .45));
      }
    }
  };

  // ───────────────────────── the Sink: terraced lower town ─────────────────────────
  const rowY = k => -170 - 7 * k, rowZ = k => -206 + 10 * k;

  const lowerTown = () => {
    for (const [x0, x1] of [[-124, -102], [-98, -82]]) for (let k = 0; k < 4; k++) {
      const y = rowY(k), z = rowZ(k);
      E(x0, x1, BASE, y, z, z + 10, k % 2 ? STONE : dim(STONE, .86), UP);      // terrace massif
      E(x0, x1, y, y + .9, z + 9.7, z + 10, SLATE);                           // lane parapet

      let x = x0 + (k < 2 && x0 < -110 ? 6.5 : R(.3, 1.2)), first = true;      // keep the Stair Wall flights clear
      while (x < x1 - 4) {
        if (!first && chance(.16)) {                                           // drying yard
          for (const px of [x + .2, x + 2.4]) box(px, y + 1.6, z + 3, .07, 3.2, .07, INK);
          laundry(x + .2, x + 2.4, y + 3.1, z + 3);
          x += 2.6; continue;
        }
        const w = Math.min(R(3.8, 7), x1 - .3 - x), d = R(5, 6.4), h = R(5, 10.5), cx = x + w / 2;
        house(x, x + w, y, z + .4, z + .4 + d, h, x + w > x1 - 1 ? 1 : first ? -1 : 0);
        if (k && h > 9.4) {                                                    // back door onto the lane above
          E(cx - .8, cx + .8, y + 6.8, y + 7, z - .3, z + .4, STONE);
          E(cx - .5, cx + .5, y + 7, y + 9.1, z + .32, z + .4, HONEY, true);
        }
        x += w + (chance(.3) ? R(.8, 1.6) : 0); first = false;
      }

      const lx = R(x0 + 2.5, x1 - 2.5);                                         // the wet lane
      post(lx, y, z + 9.2, 3.2, k % 2 ? 0 : 4.5);
      puddle(lx - .5, y, z + 8.2, 1.5, .6);
      if (chance(.6)) puddle(R(x0 + 2, x1 - 2), y, z + 8, .9, .45);
      crowd(x0 + 1, x1 - 1, z + 7.4, z + 9.2, y, 2 + (rnd() * 3 | 0), .4);
    }
    E(-124, -102, BASE, rowY(0), -209, -206, STONE, UP);                        // pad at the Stair Wall foot

    // the stair alley between the two blocks
    for (let k = 0; k < 4; k++) {
      const y = rowY(k), z = rowZ(k);
      E(-102, -98, BASE, y, z, z + 10, dim(STONE, .72));
      if (k) flight(-100, y, z + 7, -7, 7, 4, 1, dim(STONE, 1.1), true);
      E(-102, -98, y + 5, y + 5.05, z + 8.4, z + 8.46, INK);                    // lamp wire wall to wall
      lamp(-100, y + 4.4, z + 8.43, .6, 4.5);
      puddle(-100.2, y, z + 8.5, 1.2, .8);
      folk(-100.6, y, z + 8.2, true); folk(-99.3, y, z + 9, false);
      laundry(-102, -98, y + R(6.2, 8.5), z + R(1.5, 5.5));
    }
    {                                                                           // lit gate-room over the alley
      const y = rowY(1), z = rowZ(1);
      for (const x of [-102, -98.5]) E(x, x + .5, y, y + 3.2, z + 7.2, z + 9.8, SLATE);
      E(-102.4, -97.6, y + 3.2, y + 6.2, z + 7.1, z + 9.9, 0x1d2847);
      E(-102.6, -97.4, y + 6.2, y + 6.5, z + 6.9, z + 10.1, PALE);
      for (const x of [-101.2, -100, -98.8]) E(x - .35, x + .35, y + 4, y + 5.3, z + 9.9, z + 9.97, AMBER, true);
      hip(-100, y + 6.5, z + 8.5, 2.6, 1.6, 1.3, .3, ROOFS[0]);
    }

    // the cliff under the lowest lane: buttress fins and cellar grates
    const zc = rowZ(3) + 10;
    for (let x = -122; x < -83; x += R(4.5, 6.5)) {
      const t = -197 - R(0, 7);
      E(x - .7, x + .7, BASE, t, zc, zc + .8, dim(STONE, 1.15), UP);
      E(x - 1.1, x + 1.1, BASE, t - 22, zc, zc + .5, STONE);
      if (chance(.4)) E(x + 1.6, x + 2.6, -203, -201.6, zc, zc + .06, EMBER, true);
    }
  };

  // ───────────────────────── the Stair Wall: switchbacks from the lower street to the Sink ─────────────────────────
  const stairWall = () => {
    E(-128, -122, BASE, L, -209, -185, STONE, UP);
    E(-128.4, -121.6, L, L + .5, -209.4, -184.6, PALE);
    rail(-122, -205, -122, -190, L + .5);
    E(-127.5, -122.5, L, L + 14, -190, -185, SLATE, UP);                         // beacon pylon
    E(-126.6, -123.4, L + 14, L + 19, -189.1, -185.9, STONE);
    E(-126, -124, L + 19, L + 21.2, -188.5, -186.5, CREAM, true);
    hip(-125, L + 21.2, -187.5, 1.3, 1.3, 1.6, .1, dim(VERM, .7));
    halo(-125, L + 20, -187.5, 9);

    const x = -120.35;
    E(-122, -118.7, L - .5, L, -209, -205, STONE);                               // head landing off the lower street
    for (let i = 0; i < 4; i++) {
      const yb = L - 11 * (i + 1), foot = i % 2 ? -205 : -189, z0 = i % 2 ? -208 : -189;
      flight(x, yb, foot, i % 2 ? 16 : -16, 11, 3.3, 1);
      E(-122, -118.7, yb - .5, yb, z0, z0 + 3, STONE);                           // turn landing
      E(-122, -120.4, yb - 1.7, yb - .5, z0 + .4, z0 + 2.6, SLATE);
      E(-122, -121.93, yb, yb + 2.2, z0 + 1, z0 + 2, HONEY, true);               // door in the wall
      E(-122, -119.6, yb + 3.4, yb + 3.5, z0 + 1.45, z0 + 1.55, INK);
      lamp(-119.7, yb + 3, z0 + 1.5, .45, i % 2 ? 0 : 4.5);
      if (i < 3) folk(-120.2, yb, z0 + 1.4, i === 1);
    }
  };

  // ───────────────────────── the Great Arch: both streets carried west ─────────────────────────
  const bridge = () => {
    const zb = -219, zf = -209, xa = -120, mid = -92;
    for (const y of [L, U]) E(-135, TOWER.x, y - 1, y, zb, zf, SLATE);            // decks bite into both towers
    E(-126, -58, U - .75, U - .55, zf, zf + .06, BRASS);
    E(-126, -58, L - .75, L - .55, zf, zf + .06, dim(VERM, .8));

    for (const x0 of [-126, -64]) {                                              // abutments
      const cx = x0 + 3;
      E(x0, x0 + 6, BASE, L - 1, zb - .5, zf + .5, STONE, UP);
      E(cx - 1.2, cx + 1.2, BASE, -150, zf + .5, zf + 1.6, dim(STONE, 1.15), UP);
      E(cx - .7, cx + .7, -150, -139, zf + .5, zf + 1.1, PALE);
      E(cx - .5, cx + .5, -136.5, -133.5, zf + .5, zf + .58, AMBER, true);
      halo(cx, -135, zf + 1, 6);
    }

    const yi = x => -133 - 29 * ((x - mid) / 28) ** 2;                            // intrados
    const ye = x => yi(x) + 3 + 2.5 * ((x - mid) / 28) ** 2;                      // extrados, heavier at the springing
    for (let i = 0; i < 16; i++) {
      const a = xa + i * 3.5, b = a + 3.5;
      quad([a, yi(a), zf], [b, yi(b), zf], [b, ye(b), zf], [a, ye(a), zf], STONE);
      quad([b, yi(b), zb], [a, yi(a), zb], [a, ye(a), zb], [b, ye(b), zb], STONE);
      quad([a, yi(a), zb], [b, yi(b), zb], [b, yi(b), zf], [a, yi(a), zf], PALE, UP);
      quad([a, ye(a), zf], [b, ye(b), zf], [b, ye(b), zb], [a, ye(a), zb], dim(STONE, .8));
      if (i && L - 1 - ye(a) > 1.2)                                               // open spandrel colonnade
        for (const z of [zf - 1, zb]) E(a - .45, a + .45, ye(a) - .3, L - 1, z, z + 1, SLATE);
    }
    E(mid - 1, mid + 1, -133.6, -129.6, zf, zf + .4, PALE);                       // keystone
    E(mid - .45, mid + .45, -132.2, -131, zf + .4, zf + .5, VERM, true);
    lantern(mid, -133, -214, 7, 14);

    for (let x = -124; x <= -60; x += 4) for (const z of [zf - .8, zb + .1]) {    // lower gallery colonnade
      E(x - .35, x + .35, L, U - 1.6, z, z + .7, PALE);
      E(x - .6, x + .6, U - 1.6, U - 1, z - .2, z + .9, SLATE);
    }
    for (const [a, b] of [[-117, -111], [-105, -101.5], [-84, -78], [-73, -68.5]]) { // gallery kiosks
      E(a, b, L, U - 1, zb + .2, zb + 3.6, NIGHT);
      E(a + .4, b - .4, L + .9, L + 2.6, zb + 3.6, zb + 3.68, pick(LIT), true);
      E(a + .6, b - .6, L + 3.6, L + 4.3, zb + 3.6, zb + 3.7, dim(VERM, .8));
      awning((a + b) / 2, L + 3.4, zb + 3.6, b - a, 1.8, 0, pick(CLOTH), .5);
      crowd(a, b, zb + 5, zf - 1.2, L, 2, .2);
    }
    for (let x = -120, i = 0; x <= -64; x += 8, i++) lamp(x, U - 2, -212, .9, i % 3 ? 0 : 4);

    for (const z of [zf - .4, zb]) for (const [a, b] of [[-126, -95], [-89, -58]]) E(a, b, U, U + 1, z, z + .4, SLATE);
    for (const cz of [zf - .6, zb + .6]) {                                        // twin crown pylons
      E(mid - 1.6, mid + 1.6, -130, U + 9, cz - 1.6, cz + 1.6, STONE, UP);
      E(mid - 1.1, mid + 1.1, U + 9, U + 14, cz - 1.1, cz + 1.1, PALE);
      E(mid - .7, mid + .7, U + 14, U + 17, cz - .7, cz + .7, SLATE);
      E(mid - .5, mid + .5, U + 17, U + 18.6, cz - .5, cz + .5, CREAM, true);
      hip(mid, U + 18.6, cz, .75, .75, 1.4, .08, BRASS);
      E(mid - .12, mid + .12, U + 4, U + 16, cz - 2, cz + 2, VERM);
      halo(mid, U + 17.8, cz, 9);
    }
    for (const [x, s] of [[-118, 4], [-106, 0], [-80, 0], [-66, 4]]) post(x, U, zf - .9, 4.2, s);
    for (const [x, w] of [[-83, 3.4], [-78.6, 3], [-73, 3.8], [-112, 3]]) stall(x, U, zb + 2, w, 1, pick(CLOTH));
    crowd(-86, -68, zb + 4, zf - 1.5, U, 7, .45);
    crowd(-122, -98, zb + 1.5, zf - 1.5, U, 4, .5);
  };

  // ───────────────────────── the Double Street: pier-borne market shelf round the tower ─────────────────────────
  const WELL = { x0: -64, x1: -44, z0: -185, z1: -178 };                          // fly-through light well

  const shelf = () => {
    const tN = TOWER.z + TOWER.half;
    for (const [y, zf] of [[U, -173], [L, -169]]) {
      E(-80, WELL.x0, y - 1, y, -200, zf, SLATE);
      E(WELL.x1, -19, y - 1, y, -200, zf, SLATE);
      E(WELL.x0, WELL.x1, y - 1, y, -200, WELL.z0, SLATE);
      E(WELL.x0, WELL.x1, y - 1, y, WELL.z1, zf, SLATE);
      E(-56, -36, y - 1, y, -209, -200, SLATE);                                   // tie under the tower
      E(-37, -19, y - 1, y, -236, -200, SLATE);                                   // east strip
      E(-66, -56, y - 1, y, -209, -200, SLATE);                                   // corner link to the Great Arch
      E(-80, -19, y - .75, y - .55, zf, zf + .06, y === U ? BRASS : dim(VERM, .8));
      rail(-80, zf - .2, -19, zf - .2, y);
      rail(-79.8, -200, -79.8, zf, y);
      rail(-19.2, -236, -19.2, zf, y);
      rail(-66, -209, -66, -200, y);
      rail(WELL.x0, WELL.z1, WELL.x1, WELL.z1, y);
      rail(WELL.x0, WELL.z0, WELL.x0, WELL.z1, y);
      rail(WELL.x1, WELL.z0, WELL.x1, WELL.z1, y);
    }
    rail(WELL.x0, WELL.z0, WELL.x1, WELL.z0, U);
    flight(-44.5, L, -191, -17, 8, 2, 0);                                         // street-to-street stair in the well
    E(-64, -61.5, U - .5, U, -192, -190, SLATE);

    for (const x of [-62, -42, -22]) for (const z of [-171.5, -197]) {            // the great piers
      pier(x, z, L - 1);
      corbel(x - 2.5, -1, z, L - 1);
      if (x < -30) corbel(x + 2.5, 1, z, L - 1);
    }
    for (const z of [-218, -232]) pier(-27, z, L - 1, 4);
    lantern(-52, L - 1, -171.5, 13, 14);
    lantern(-32, L - 1, -171.5, 17, 14);

    for (let x = -79; x < -20; x += 6.5) {                                        // lower street: outer colonnade
      E(x - .4, x + .4, L, U - 1.6, -174, -173.2, PALE);
      E(x - .65, x + .65, U - 1.6, U - 1, -174.2, -173, SLATE);
    }
    for (const x of [WELL.x0, WELL.x1]) for (const z of [WELL.z0, WELL.z1]) E(x - .4, x + .4, L, U - 1, z - .4, z + .4, PALE);

    for (let x = -79.6; x < -24;) {                                               // lower street: shop row
      const w = Math.min(R(4, 7.5), -19.4 - x), c = pick(WALLS);
      E(x, x + w - .3, L, U - 1, -200, -186.5, c);
      if (chance(.65)) E(x + .5, x + w - 2, L + .8, L + 2.7, -186.5, -186.43, pick(LIT), true);
      E(x + w - 1.7, x + w - .8, L, L + 2.2, -186.5, -186.42, chance(.4) ? HONEY : dim(c, .5), true);
      if (chance(.5)) awning(x + w / 2 - .2, L + 3.3, -186.5, w - .8, 1.8, 0, pick(CLOTH), .5);
      if (chance(.3)) E(x + .2, x + .45, L + 3.6, L + 6, -186.5, -185.7, VERM, true);
      x += w;
    }
    for (let x = -76, i = 0; x < -20; x += 7, i++) lamp(x, U - 2, -184.5, .9, i % 3 === 1 ? 4 : 0);
    crowd(-78, -21, -185.9, -183.1, L, 12, .15);
    crowd(-78, -21, -172.6, -169.8, L, 9, .5);                                    // open promenade in the rain
    for (const x of [-70, -50, -30]) puddle(x + R(-3, 3), L, -171, 1.6, .7);

    house(-80, -74.2, U, -200, -194.5, R(6, 9), -1);                              // upper street doors, west end
    house(-73.8, -67, U, -200, -194.5, R(7, 10), 1);

    // tower marquee: stepped canopy, doors and a vermilion blade — the market's lodestar
    E(-57, -39, U + 7, U + 7.6, tN - 1, tN + 5, BRASSD);
    E(-56, -40, U + 6.86, U + 7, tN, tN + 4.6, CREAM, true);
    E(-55, -41, U + 7.6, U + 8.4, tN - 1, tN + 3.5, dim(VERM, .85));
    E(-52, -44, U + 8.4, U + 9.6, tN - 1, tN + 2, BRASS);
    for (const x of [-53, -48, -43]) E(x - 1.1, x + 1.1, U, U + 4.4, tN, tN + .08, HONEY, true);
    E(-48.5, -47.5, U + 9.6, U + 36, tN - 4, tN + 1.6, VERM);
    for (let y = U + 11; y < U + 35; y += 2.4) E(-48.3, -47.7, y, y + .6, tN + 1.6, tN + 1.68, CREAM, true);
    hip(-48, U + 36, tN - 1.2, .9, 2.8, 2.2, .15, BRASS);
    halo(-48, U + 6, tN + 3, 12); halo(-48, U + 22, tN + 2, 7, VERM); halo(-48, U + 34, tN + 2, 5, VERM);
  };

  const market = () => {
    const tN = TOWER.z + TOWER.half;
    for (const [x, z, w, d] of [
      [-40.5, -176.5, 3.4, -1], [-35.8, -176.5, 3, -1], [-29, -176.5, 4, -1], [-23.5, -176.5, 3, -1],
      [-39, -186, 3.6, 1], [-33.5, -186, 3, 1], [-27, -186, 4, 1], [-22.5, -186, 3, 1],
      [-77, -176.5, 3.2, -1], [-23, -234, 4, 1],
    ]) stall(x, U, z, w, d, pick(CLOTH));

    for (const [x, s] of [[-62, 0], [-54, 5], [-42, 0], [-34, 5], [-27, 0], [-20.5, 5]]) {  // festoons fanning from the marquee
      box(x, U + 2.5, -173.6, .1, 5, .1, INK);
      festoon(-48 + (x + 48) * .15, U + 9.5, tN + 2.06, x, U + 5, -173.6, 12, 1.6, s);   // EDGES: tied to the marquee's brass head, not the air in front of it
    }
    festoon(-20, U + 5, -202, -20, U + 5, -234, 14, 1.2, 5);
    for (const z of [-202, -234]) box(-20, U + 2.5, z, .1, 5, .1, INK);

    crowd(-43, -20, -184, -179, U, 9, .4);
    crowd(-43, -20, -183.5, -181.5, U, 6, .4);
    crowd(-56, -40, -177.5, -174, U, 6, .3);
    crowd(-63, -45, -177.4, -174, U, 5, .5);
    crowd(-78, -66, -194, -179, U, 4, .4);
    crowd(-25.5, -20, -232, -203, U, 6, .45);
    for (const [x, z] of [[-31, -181.5], [-37, -183], [-50, -175.5], [-23, -215]]) puddle(x, U, z, 1.5, .8);
  };

  // ───────────────────────── the Fluted Lift ─────────────────────────
  const liftShaft = (x, z) => {
    const y1 = -94, r = 3.2;
    E(x - r, x + r, BASE, y1, z - r, z + r, SLATE);
    for (const o of [-2.25, -.75, .75, 2.25]) {                                   // flutes; the +z face keeps a car slot
      E(x + o - .4, x + o + .4, BASE, y1, z - r - .5, z - r, STONE, UP);
      E(x - r - .5, x - r, BASE, y1, z + o - .4, z + o + .4, STONE, UP);
      E(x + r, x + r + .5, BASE, y1, z + o - .4, z + o + .4, STONE, UP);
      if (Math.abs(o) > 1) E(x + o - .4, x + o + .4, BASE, y1, z + r, z + r + .5, STONE, UP);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      E(x + sx * r - .6, x + sx * r + .6, BASE, y1 + 3, z + sz * r - .6, z + sz * r + .6, PALE, UP);
    for (const y of [-228, -204, -178.2, -152]) E(x - r - .8, x + r + .8, y, y + .7, z - r - .8, z + r + .8, BRASSD);

    E(x - 1.3, x + 1.3, BASE, y1, z + r, z + r + .06, INK);                       // slot, guides, cables and the lit car
    for (const o of [-1.4, 1.4]) E(x + o - .06, x + o + .06, BASE, y1, z + r + .06, z + r + .2, BRASS);
    E(x - 1.2, x + 1.2, -165, -162.2, z + r, z + r + .9, AMBER, true);
    E(x - 1.3, x + 1.3, -162.2, -161.9, z + r, z + r + 1, BRASS);
    for (const o of [-.4, .4]) E(x + o - .03, x + o + .03, -161.9, y1, z + r + .4, z + r + .46, INK);
    halo(x, -163.6, z + r + 1, 6);
    for (const y of [U, L]) {                                                     // street doors
      E(x - 1.5, x + 1.5, y, y + 3.2, z + r, z + r + .62, BRASSD);
      E(x - 1, x + 1, y, y + 2.6, z + r + .62, z + r + .7, CREAM, true);
    }
    halo(x, U + 1.6, z + r + 1.2, 5);

    const g = rowY(1);                                                            // gangway to the Sink
    E(-82, x - r, g - .5, g, z - 3.4, z - .6, SLATE);
    rail(-82, z - 3.4, x - r - .5, z - 3.4, g); rail(-82, z - .6, x - r - .5, z - .6, g);
    E(x - r - .58, x - r - .5, g, g + 2.4, z - 2.8, z - 1.2, HONEY, true);
    for (let s = 0; s < 3; s++) E(x - r - .5 - (3 - s) * 1.2, x - r - .5, g - .5 - (s + 1), g - .5 - s, z - 3, z - 1, STONE);
    lamp(-78.5, g + 3, z - 2, .5, 4);
    E(-78.53, -78.47, g + 3.5, g + 3.56, z - 3.4, z - .6, INK);
    for (const zz of [z - 3.4, z - .6]) box(-78.5, g + 1.78, zz, .07, 3.56, .07, INK);

    E(x - r - .9, x + r + .9, y1, y1 + 1.6, z - r - .9, z + r + .9, PALE);        // stepped crown and lantern
    E(x - r - .1, x + r + .1, y1 + 1.6, y1 + 4.5, z - r - .1, z + r + .1, SLATE);
    for (const o of [-1.6, 0, 1.6]) {
      E(x + o - .3, x + o + .3, y1 + 2.2, y1 + 3.9, z + r + .1, z + r + .17, AMBER, true);
      E(x + r + .1, x + r + .17, y1 + 2.2, y1 + 3.9, z + o - .3, z + o + .3, AMBER, true);
      E(x - r - .17, x - r - .1, y1 + 2.2, y1 + 3.9, z + o - .3, z + o + .3, AMBER, true);
    }
    E(x - r + .9, x + r - .9, y1 + 4.5, y1 + 6.5, z - r + .9, z + r - .9, PALE);
    E(x - 1.3, x + 1.3, y1 + 6.5, y1 + 9, z - 1.3, z + 1.3, CREAM, true);
    hip(x, y1 + 9, z, 1.7, 1.7, 1.6, .1, BRASS);
    E(x - .12, x + .12, y1 + 10.6, y1 + 15, z - .12, z + .12, BRASS);
    E(x - .1, x + .1, y1 + 1.6, y1 + 8, z - r - 1.3, z + r + 1.3, VERM);
    E(x - r - 1.3, x + r + 1.3, y1 + 1.6, y1 + 8, z - .1, z + .1, VERM);
    halo(x, y1 + 7.8, z, 13);
  };

  // ───────────────────────── the Stair House: switchbacks up the tower's east flank ─────────────────────────
  const stairHouse = () => {
    const top = -90, xw = -29, sx = -27.4;
    E(-37, xw, L, U - 1, -232, -202, NIGHT);                                      // lower street shops beneath
    for (let z = -230; z < -206; z += 6.5) {
      E(xw, xw + .07, L + .8, L + 2.7, z, z + 4.4, pick(LIT), true);
      if (chance(.7)) awning(xw, L + 3.3, z + 2.2, 4.8, 1.8, 1, pick(CLOTH), .5);
    }
    crowd(-27, -20.5, -232, -203, L, 7, .2);

    E(-37, xw, U, top, -232, -202, 0x18223f);                                     // the tenement slab
    E(-37.3, xw + .3, top - .7, top, -232.3, -201.7, PALE);
    for (let y = U + 1.2; y < top - 3; y += 3.3) {
      for (let z = -230.5; z < -204; z += 2.7) if (chance(.3)) E(xw, xw + .07, y, y + 1.3, z, z + .8, pick(LIT), true);
      for (let x = -36; x < -30; x += 2.2) if (chance(.4)) E(x, x + .8, y, y + 1.3, -202, -201.93, pick(LIT), true);
    }
    for (let i = 0; i < 4; i++) {
      const yb = U + 7 * i, foot = i % 2 ? -225 : -209, z0 = i % 2 ? -225 : -212;  // landing at the head of each flight
      flight(sx, yb, foot, i % 2 ? 16 : -16, 7, 3, 1);
      const lz = i % 2 ? -209 : -228, ly = yb + 7;
      E(xw, sx + 1.5, ly - .45, ly, lz, lz + 3, STONE);
      E(xw, xw + 1.4, ly - 1.5, ly - .45, lz + .4, lz + 2.6, SLATE);
      E(xw, xw + .07, ly, ly + 2.2, lz + 1, lz + 2, HONEY, true);
      if (i < 3) { box(sx + 1.2, ly + 1.6, lz + 1.5, .07, 3.2, .07, INK); lamp(sx + .9, ly + 3, lz + 1.5, .3, i === 1 ? 4.5 : 0); folk(sx, ly, lz + 1.4, i === 0); }
      void z0;
    }

    // the High Landing: a rooftop tea-kiosk with a gangway into the tower
    rail(xw, -232, xw, -212, top); rail(-37, -202, xw, -202, top); rail(-37, -232, xw, -232, top);
    E(TOWER.x, -37, top - .6, top, -215, -212, SLATE);
    E(-36.4, -30.4, top, top + 3.4, -231, -224.5, 0x211c38);
    E(-35.6, -31.2, top + .9, top + 2.5, -224.5, -224.43, AMBER, true);
    hip(-33.4, top + 3.4, -227.75, 3.4, 3.6, 1.8, .25, ROOFS[1]);
    awning(-33.4, top + 3.2, -224.5, 5.4, 2.2, 0, VERM, .6);
    halo(-33.4, top + 1.8, -223.5, 7);
    post(-30, top, -204, 3.4, 4.5);
    festoon(-30, top + 3.5, -204, -31, top + 3.3, -224.5, 10, .9);
    crowd(-36, -30.5, -222, -205, top, 5, .5);
  };

  // ───────────────────────── footbridge toward the hotel plinth (-85,-280) ─────────────────────────
  const hotelLink = () => {
    const y = L - .6;
    E(-88, -85, y, L, -260, -219, SLATE);
    rail(-88, -256.5, -88, -219, L); rail(-85, -256.5, -85, -219, L);
    E(-89.5, -83.5, BASE, y, -260, -256.5, STONE, UP);                            // portal pier
    for (const x of [-89.5, -84.5]) E(x, x + 1, y, L + 5, -260, -256.5, STONE);
    E(-89.5, -83.5, L + 5, L + 6.2, -260, -256.5, PALE);
    E(-88.5, -84.5, L + 6.2, L + 7, -259.6, -256.9, dim(VERM, .85));
    for (let s = 0; s < 4; s++) {                                                 // stepped haunches from both ends
      const reach = (4 - s) * 2.4;
      E(-87.6, -85.4, y - (s + 1) * 1.3, y - s * 1.3, -219, -219 - reach, SLATE);
      E(-87.6, -85.4, y - (s + 1) * 1.3, y - s * 1.3, -256.5, -256.5 + reach, SLATE);
    }
    lamp(-86.5, L + 4.5, -258.2, .5, 5);
    post(-85.3, L, -238, 3, 4);
    folk(-86.6, L, -244, true); folk(-86.2, L, -229, false);
  };

  lowerTown();
  stairWall();
  bridge();
  shelf();
  market();
  // A second row of vendors under the street above, lit by the skylight.
  for (const [x,w] of [[-76,3.6],[-69,4.2],[-59,4.1],[-52,3.6],[-42,3.7],[-32,3],[-24,4.2]]) {
    stall(x,L,-177.8,w,1,pick(CLOTH))
    halo(x,L+2,-176,5,HONEY)
  }
  for (let x=-76;x<-20;x+=6.5) {
    lamp(x,L+5.7,-173.6,.65,3.5)
    E(x-.9,x+.9,L+6.35,L+6.53,-175.4,-173.5,AMBER,true)
  }
  for (const x of [-78,-49]) box(x,U+2.5,-173.5,.1,5,.1,INK)   // EDGES: poles for the two string ends that had none
  festoon(-78,U+4.5,-173.5,-49,U+4.8,-173.5,20,1.8,2)
  festoon(-49,U+4.8,-173.5,-20,U+4.5,-173.5,20,1.8,1)
  liftShaft(-72, -186);
  stairHouse();
  hotelLink();
}
