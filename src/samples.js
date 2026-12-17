// The exported function runs in a dedicated worker or, when workers are blocked,
// on the main thread. Keep it self-contained so the single-file launcher works offline.
export function synthesize(sr, rail) {
  const rnd = Math.random;
  const ctx = {
    createBuffer(numberOfChannels, length, sampleRate) {
      const channels = Array.from({length: numberOfChannels}, () => new Float32Array(length));
      return {sampleRate, channels, length, numberOfChannels, getChannelData: i => channels[i]};
    }
  };
  const pole = (fc) => 1 - Math.exp((-2 * Math.PI * fc) / sr);

  // ---------------------------------------------------------------- buffers
  function monoBuffer(seconds, fill) {
    const len = Math.floor(seconds * sr);
    const buf = ctx.createBuffer(1, len, sr);
    fill(buf.getChannelData(0), len);
    return buf;
  }

  // Write a seamless loop into `out` from a generator that yields len + xf samples.
  // Equal-power crossfade (round 3): head and tail are uncorrelated noise, so a linear
  // fade dipped 3 dB at every loop point; the square-root pair holds the level flat.
  function loopFill(out, gen) {
    const len = out.length;
    const xf = Math.min(4096, len >> 2);
    const raw = new Float32Array(len + xf);
    gen(raw, len + xf);
    for (let i = 0; i < len; i++) out[i] = raw[i];
    for (let i = 0; i < xf; i++) {
      const w = i / xf;
      out[i] = raw[i] * Math.sqrt(w) + raw[len + i] * Math.sqrt(1 - w);
    }
  }

  function genRain(raw, n) {
    const aLo = pole(650), aHi = pole(5200), aBody = pole(260);
    let lo = 0, hi = 0, body = 0;
    const pDrop = 85 / sr;
    for (let i = 0; i < n; i++) {
      let x = (rnd() * 2 - 1) * 0.22;
      if (rnd() < pDrop) x += (rnd() * 2 - 1) * Math.min(3.5, 5 * rnd() * rnd()); // the loudest few drops were single-sample ticks near full scale
      lo += aLo * (x - lo);
      hi += aHi * (x - lo - hi);
      body += aBody * (x - body);
      raw[i] = hi * 0.9 + body * 0.25;
    }
  }

  function genWind(raw, n) {
    let b = 0;
    for (let i = 0; i < n; i++) {
      b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02;
      raw[i] = b * 3.5;
    }
  }

  const rainBuf = ctx.createBuffer(2, Math.floor(7.3 * sr), sr);
  loopFill(rainBuf.getChannelData(0), genRain);
  loopFill(rainBuf.getChannelData(1), genRain);

  const windBuf = ctx.createBuffer(1, Math.floor(11.1 * sr), sr);
  loopFill(windBuf.getChannelData(0), genWind);

  // Old record surface: hiss, sparse pops, and one tick per revolution (33 1/3 rpm).
  const crackleBuf = monoBuffer(5.4, (d, n) => {
    const a = pole(6000);
    const pPop = 5 / sr;
    const rev = Math.floor(1.8 * sr), tickAt = Math.floor(0.43 * sr);
    let p = 0, y = 0;
    for (let i = 0; i < n; i++) {
      if (rnd() < pPop) p += (rnd() < 0.5 ? -1 : 1) * Math.pow(rnd(), 3) * 0.3;
      if (i % rev === tickAt) p += 0.07;
      const x = (rnd() * 2 - 1) * 0.0022 + p;
      p *= 0.72;
      y += a * (x - y);
      d[i] = y;
    }
  });

  // Felt hammer / finger thump.
  const thumpBuf = monoBuffer(0.09, (d, n) => {
    const a = pole(700);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      y += a * ((rnd() * 2 - 1) - y);
      d[i] = y * Math.exp(-t * 70) * (1 - Math.exp(-t * 900)) * 2.5;
    }
  });

  // Brush tap on the snare head.
  const tapBuf = monoBuffer(0.14, (d, n) => {
    const a = pole(1500);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const x = rnd() * 2 - 1;
      y += a * (x - y);
      d[i] = (x - y) * Math.exp(-t * 42) * (1 - Math.exp(-t * 600));
    }
  });

  const brushBuf = monoBuffer(2.3, (d, n) => {
    for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
  });

  // Room impulse: small dark club, damping increases along the tail.
  const irLen = Math.floor(2.7 * sr);
  const irBuf = ctx.createBuffer(2, irLen, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = irBuf.getChannelData(ch);
    const pre = Math.floor(0.018 * sr);
    let y = 0;
    for (let i = pre; i < irLen; i++) {
      const t = (i - pre) / sr;
      const a = pole(8000 * Math.exp(-t * 1.3) + 800);
      y += a * ((rnd() * 2 - 1) * Math.exp(-t * 2.4) - y);
      d[i] = y;
    }
  }

  // ============================================================ the district
  // The city around the record. Every layer ends on `master`, so it shares the
  // Music/Mute fade and the suspend on pause / hidden tab. Beds are band-limited,
  // rendered at a lower rate (less memory, faster start) from a fixed seed, so the
  // district sounds the same on every visit.
  const LR = 22050, TAU = 2 * Math.PI;
  let seed = 0x2a6f1d93;
  const srnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sn = () => srnd() * 2 - 1;
  const lp1 = (fc) => 1 - Math.exp((-TAU * fc) / LR);

  function normalize(buf, peak) {
    let m = 1e-9;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      let dc = 0; // remove any standing offset first (round 3)
      for (let i = 0; i < d.length; i++) dc += d[i];
      dc /= d.length;
      for (let i = 0; i < d.length; i++) d[i] -= dc;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; }
    }
    const k = peak / m;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] *= k;
    }
    return buf;
  }
  function stereoBed(seconds, gen) {
    const b = ctx.createBuffer(2, Math.floor(seconds * LR), LR);
    loopFill(b.getChannelData(0), gen);
    loopFill(b.getChannelData(1), gen);
    return b;
  }

  // Concrete canyon: slow-blooming diffuse tail plus slapbacks off facing towers.
  const cityIR = ctx.createBuffer(2, Math.floor(3.4 * sr), sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = cityIR.getChannelData(ch), n = d.length;
    const pre = Math.floor((0.03 + ch * 0.007) * sr);
    let y = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr;
      const a = pole(5200 * Math.exp(-t * 1.6) + 350);
      y += a * (sn() * Math.exp(-t * 1.75) * (1 - Math.exp(-t * 14)) - y);
      d[i] = y;
    }
    [0.061, 0.097, 0.154, 0.212, 0.297, 0.41].forEach((tt, k) => {
      if ((k + ch) % 2) return;
      const at = Math.floor((tt + ch * 0.004) * sr), g = 1.4 * Math.exp(-tt * 2.2);
      const ap = pole(2200 - k * 250), m = Math.floor(0.012 * sr);
      let z = 0;
      for (let j = 0; j < m && at + j < n; j++) {
        z += ap * (sn() * Math.exp(-j / (0.003 * sr)) - z);
        d[at + j] += z * g;
      }
    });
  }

  // Night train: eight 24 m cars on 24 m rails, so every joint speaks in the same
  // "da-dum . da-dum" beneath the whole train. One loop = eight cars at 32 m/s.
  const CAR = 24, CARS = 8, TRAIN_V = rail.speed;
  const trainBuf = stereoBed((CARS * CAR) / TRAIN_V, (raw, m) => {
    const a1 = lp1(105), a2 = lp1(380), a3 = lp1(950);
    let lo = 0, m1 = 0, m2 = 0;
    for (let i = 0; i < m; i++) {
      const x = sn();
      lo += a1 * (x - lo); m1 += a2 * (x - m1); m2 += a3 * (x - m2);
      raw[i] = lo * 2.4 + (m2 - m1) * 0.3;
    }
  });
  {
    const axles = [0, 2.6, 6.4, 9.0]; // rear bogie of the car ahead, front bogie of the next
    const n = trainBuf.length, len = Math.floor(0.16 * LR), plan = [];
    for (let c = 0; c < CARS; c++) {
      for (let k = 0; k < 4; k++) {
        plan.push([(c * CAR + axles[k] + sn() * 0.12) / TRAIN_V,
          (k % 2 ? 0.72 : 1) * (0.75 + srnd() * 0.3), 82 + srnd() * 22]);
      }
    }
    for (let ch = 0; ch < 2; ch++) {
      const d = trainBuf.getChannelData(ch), ak = lp1(1250 + ch * 160);
      for (const [time, amp, f] of plan) {
        const at = Math.round((time + ch * 0.0004) * LR);
        let y = 0;
        for (let j = 0; j < len; j++) {
          const t = j / LR;
          y += ak * (sn() - y);
          const v = Math.sin(TAU * f * t) * Math.exp(-t * 30) * 0.9 // felted wheel thud
            + y * Math.exp(-t * 105) * 2.2                         // dull knock
            + Math.sin(TAU * f * 6.3 * t) * Math.exp(-t * 48) * 0.05; // a breath of rail ring
          d[(at + j) % n] += v * amp * (1 - Math.exp(-t * 2500));
        }
      }
    }
    normalize(trainBuf, 0.9);
  }

  // Steam: airy exhaust breathing four times per 6 m driver revolution (24 revs per loop).
  const STEAM_S = 4.5, steamLen = Math.floor(STEAM_S * LR), REVS = 24;
  const steamBuf = normalize(stereoBed(STEAM_S, (raw, m) => {
    const aH = lp1(5200), aL = lp1(1100), aB = lp1(380), ph0 = srnd() * TAU;
    let h = 0, l = 0, b = 0;
    for (let i = 0; i < m; i++) {
      const x = sn();
      h += aH * (x - h); l += aL * (x - l); b += aB * (x - b);
      const q4 = (((i * REVS) / steamLen) % 1) * 4, k = q4 | 0, q = q4 - k;
      const beat = (1 - Math.exp(-q * 40)) * Math.exp(-q * 4.5) * (k === 0 ? 1 : k === 2 ? 0.8 : 0.62);
      const swell = 0.8 + 0.2 * Math.sin((TAU * i) / steamLen + ph0);
      raw[i] = ((h - l) * (0.45 + 0.7 * beat) + (l - b) * 0.25 * beat) * swell;
    }
  }), 0.8);

  // Night market: formant voices under canvas, softened to murmur, a few cups and bowls.
  const marketBuf = normalize(stereoBed(9.7, (raw, m) => {
    for (let v = 0; v < 4; v++) {
      const base = 100 + srnd() * 140, gain = 0.6 + srnd() * 0.5;
      let ph = 0, f0 = base, f1 = 500, f2 = 1500, t1 = 500, t2 = 1500, g1 = 0.1, g2 = 0.4;
      let l1 = 0, b1 = 0, l2 = 0, b2 = 0, env = 0, envT = 0, syl = 0, sylLen = 1, aim = base;
      let talk = srnd() < 0.6, phrase = Math.floor((0.3 + srnd() * 2.5) * LR);
      for (let i = 0; i < m; i++) {
        if (--phrase <= 0) {
          talk = !talk;
          phrase = Math.floor((talk ? 1.2 + srnd() * 3 : 0.4 + srnd() * 2.4) * LR);
        }
        if (--syl <= 0) {
          sylLen = syl = Math.floor((0.12 + srnd() * 0.17) * LR);
          t1 = 300 + srnd() * 550; t2 = 900 + srnd() * 1300;
          envT = talk ? 0.35 + srnd() * 0.65 : 0;
          aim = base * (talk ? 0.9 + srnd() * 0.25 : 0.85);
        }
        if ((i & 31) === 0) {
          f1 += 0.09 * (t1 - f1); f2 += 0.09 * (t2 - f2);
          g1 = 2 * Math.sin((Math.PI * f1) / LR); g2 = 2 * Math.sin((Math.PI * f2) / LR);
        }
        const sp = syl / sylLen;
        env += 0.003 * (envT * 4 * sp * (1 - sp) - env);
        f0 += 0.0004 * (aim - f0);
        ph += f0 / LR; if (ph >= 1) ph -= 1;
        const u = ph < 0.4 ? ph / 0.4 : 0;
        const src = 4 * u * (1 - u) - 0.267 + sn() * 0.12;
        l1 += g1 * b1; const h1 = src - l1 - 0.25 * b1; b1 += g1 * h1;
        l2 += g2 * b2; const h2 = src - l2 - 0.3 * b2; b2 += g2 * h2;
        raw[i] += (b1 + b2 * 0.55) * env * gain;
      }
    }
    const a = lp1(1700);
    let y1 = 0, y2 = 0, e = 0;
    for (let i = 0; i < m; i++) { y1 += a * (raw[i] - y1); y2 += a * (y1 - y2); raw[i] = y2; e += y2 * y2; }
    const rms = Math.sqrt(e / m), cl = Math.floor((m / LR) * 0.7), cLen = Math.floor(0.25 * LR);
    for (let k = 0; k < cl; k++) {
      const at = Math.floor(srnd() * (m - cLen)), fr = 1900 + srnd() * 1500, amp = rms * (0.5 + srnd() * 0.8);
      for (let j = 0; j < cLen; j++) {
        const t = j / LR;
        raw[at + j] += amp * (Math.sin(TAU * fr * t) + 0.45 * Math.sin(TAU * fr * 2.71 * t))
          * Math.exp(-t * 38) * (1 - Math.exp(-t * 3000));
      }
    }
  }), 0.8);

  // The chasm: rain on a whole city far below, and the low breath of the void.
  const chasmBuf = normalize(stereoBed(12.7, (raw, m) => {
    const a1 = lp1(70), a2 = lp1(240), a3 = lp1(1100);
    let lo = 0, m1 = 0, m2 = 0;
    for (let i = 0; i < m; i++) {
      const x = sn();
      lo += a1 * (x - lo); m1 += a2 * (x - m1); m2 += a3 * (x - m2);
      raw[i] = lo * 3 + (m2 - m1) * 0.45;
    }
  }), 0.8);

  // Air across the ears while gliding (pink, decorrelated per ear).
  const airBuf = normalize(stereoBed(9.3, (raw, m) => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < m; i++) {
      const w = sn();
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
  }), 0.8);


  // ------------------------------------------- the Wick's places (2026-12-15)
  // Small, low-rate loops; together they add about 0.6 s of audio-rate work in the
  // worker and nothing on the main thread beyond the buffer copy.

  // Wick Yard: water finding its way down 650 m of city. Sparse drops with the
  // little upward chirp of a drop into a shallow puddle, a faint trickle beneath.
  const dripBuf = normalize(stereoBed(6.3, (raw, m) => {
    const aT = lp1(900), aT2 = lp1(2600);
    let t1 = 0, t2 = 0;
    for (let i = 0; i < m; i++) { const x = sn(); t1 += aT * (x - t1); t2 += aT2 * (x - t2); raw[i] = (t2 - t1) * 0.05; }
    const drops = Math.floor((m / LR) * 2.2), len = Math.floor(0.09 * LR);
    for (let k = 0; k < drops; k++) {
      const at = Math.floor(srnd() * (m - len)), f0 = 700 + srnd() * 900, amp = 0.15 + srnd() * srnd() * 0.85;
      let ph = 0;
      for (let j = 0; j < len; j++) {
        const t = j / LR, f = f0 * (1 + 0.9 * (1 - Math.exp(-t * 70)));
        ph += f / LR;
        raw[at + j] += amp * Math.sin(TAU * ph) * Math.exp(-t * 55) * (1 - Math.exp(-t * 4000));
      }
    }
  }), 0.8);

  // Lamplighters' Bridge: planks and rope easing under the wind. Each creak is a
  // stick-slip pulse train whose rate glides, rung through two woody resonances.
  const creakBuf = normalize(monoAt(8.3, (d, m) => {
    const x = new Float32Array(m);
    for (const [s, dur, fa, fb] of [[0.6, 0.9, 55, 120], [3.9, 0.6, 90, 70], [6.1, 1.2, 48, 96]]) {
      const at = Math.floor(s * LR), n = Math.floor(dur * LR);
      let ph = 0;
      for (let j = 0; j < n; j++) {
        const q = j / n, f = fa + (fb - fa) * q + 9 * Math.sin(q * 17);
        ph += f / LR;
        if (ph >= 1) { ph -= 1; x[at + j] += Math.sin(Math.PI * q) * (0.6 + 0.4 * srnd()); }
      }
    }
    for (const [fc, q, g] of [[520, 9, 1], [1250, 12, 0.6], [2300, 14, 0.25]]) {
      const w = (TAU * fc) / LR, r = Math.exp(-w / (2 * q)), c1 = 2 * r * Math.cos(w), c2 = -r * r;
      let y1 = 0, y2 = 0;
      for (let i = 0; i < m; i++) { const y = x[i] + c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[i] += y * g; }
    }
  }), 0.8);

  // Tallow Roof: the stove. A low soft roar with wood pops and the odd sputter.
  const fireBuf = normalize(stereoBed(5.9, (raw, m) => {
    const aR = lp1(240), aR2 = lp1(60);
    let r1 = 0, r2 = 0;
    for (let i = 0; i < m; i++) { const x = sn(); r1 += aR * (x - r1); r2 += aR2 * (r1 - r2); raw[i] = (r1 - r2) * 1.6; }
    const pops = Math.floor((m / LR) * 7), len = Math.floor(0.03 * LR);
    for (let k = 0; k < pops; k++) {
      const at = Math.floor(srnd() * (m - len * 3)), amp = 0.2 + srnd() * srnd() * 1.6, fc = 1400 + srnd() * 2600;
      const burst = srnd() < 0.2 ? 3 : 1, a = lp1(fc);
      for (let b = 0; b < burst; b++) {
        let y = 0, z = 0;
        const off = at + b * Math.floor((0.006 + srnd() * 0.02) * LR);
        for (let j = 0; j < len; j++) { const t = j / LR; y += a * (sn() - y); z = y - z * 0.2; raw[off + j] += z * amp * Math.exp(-t * 260); }
      }
    }
  }), 0.8);

  // Loggia of Hours: the brass clock's escapement, tick and tock a tone apart.
  const tickBuf = normalize(monoAt(2, (d, m) => {
    for (const [s, f1, f2, amp] of [[0, 3100, 4300, 1], [0.018, 2500, 3900, 0.35], [1, 2650, 3700, 0.9], [1.018, 2200, 3300, 0.3]]) {
      const at = Math.floor(s * LR), n = Math.floor(0.05 * LR);
      for (let j = 0; j < n; j++) {
        const t = j / LR, e = Math.exp(-t * 140);
        d[at + j] += amp * e * (Math.sin(TAU * f1 * t) + 0.6 * Math.sin(TAU * f2 * t) + sn() * 0.5 * Math.exp(-t * 900));
      }
    }
  }), 0.8);
  function monoAt(seconds, fill) {
    const b = ctx.createBuffer(1, Math.floor(seconds * LR), LR);
    fill(b.getChannelData(0), b.length);
    return b;
  }

  // ------------------------------------------- the Undercity (r6-under, 2026-12-17)
  // Rendered last, so the seeded beds above come out exactly as before.

  // Crucible Works smithy: two smiths at two anvils, never in step. A heat is a run of
  // blows (dull, the hammer sinking into hot iron) each followed by a light bounce off the
  // anvil face (bright, ringing), then a pause while the iron goes back in the fire.
  // The anvil's partials are inharmonic (a free steel block), and each smith's anvil differs.
  const forgeBuf = normalize(monoAt(13.1, (d, m) => {
    const anvils = [[1180, 2930, 4410, 6120], [1410, 3220, 5060, 6890]];
    const strike = (at, amp, bright, anvil) => {
      const n = Math.floor((bright ? 1.1 : 0.35) * LR);
      const a = anvils[anvil], dec = bright ? [7, 11, 16, 24] : [38, 55, 70, 90], gain = bright ? [1, 0.6, 0.35, 0.18] : [0.5, 0.18, 0.08, 0.03];
      const det = 1 + (srnd() - 0.5) * 0.006;
      // each partial is a decaying phasor (re, im) turned by a fixed complex step: no sin/exp per sample
      const re = [0, 0, 0, 0, 0], im = [...gain, bright ? 0 : 0.9], cr = [], ci = [];
      for (let p = 0; p < 5; p++) {
        const f = p < 4 ? a[p] * det : 95, k = Math.exp(-(p < 4 ? dec[p] : 30) / LR), w = TAU * f / LR;
        cr.push(k * Math.cos(w)); ci.push(k * Math.sin(w));
      }
      const knock = bright ? 0.25 : 1.1, kd = Math.exp(-900 / LR);
      let kn = knock;
      for (let j = 0; j < n; j++) {
        let s = sn() * kn; kn *= kd; // the blow itself: a short knock of noise (and, below, the thud of the block on its stump)
        for (let p = 0; p < 5; p++) { const r = re[p] * cr[p] - im[p] * ci[p]; im[p] = re[p] * ci[p] + im[p] * cr[p]; re[p] = r; s += r; }
        d[(at + j) % m] += amp * s;
      }
    };
    for (const [anvil, start, level, pace] of [[0, 0.2, 1, 0.62], [1, 1.9, 0.55, 0.5]]) {
      let t = start;
      while (t < 13.1 - 0.3) {
        const blows = 4 + Math.floor(srnd() * 6);
        for (let b = 0; b < blows && t < 13.1 - 0.3; b++) {
          const at = Math.floor(t * LR), amp = level * (0.7 + 0.3 * srnd());
          strike(at, amp, false, anvil);
          if (srnd() < 0.85) strike(at + Math.floor((0.11 + srnd() * 0.05) * LR), amp * 0.45, true, anvil);
          if (srnd() < 0.25) strike(at + Math.floor((0.24 + srnd() * 0.05) * LR), amp * 0.25, true, anvil); // a second, lighter tap
          t += pace * (0.85 + 0.35 * srnd());
        }
        t += 1.1 + srnd() * 2.2; // back into the fire
      }
    }
  }), 0.8);

  // The works at large, heard from the yard: the low roar of the furnace blast, a slow
  // steam engine (a thump and an exhaust chuff each stroke), a belt's thin whine wavering
  // with the load, and now and then a far clank.
  const millBuf = normalize(stereoBed(11.7, (raw, m) => {
    const aR = lp1(55), aR2 = lp1(180), aB = lp1(900);
    let r1 = 0, r2 = 0, b1 = 0;
    const stroke = 11.7 / 14, fw = 7160 / 11.7; // whole strokes and whole whine cycles per loop, so the seam is clean
    for (let i = 0; i < m; i++) {
      const t = i / LR, x = sn();
      r1 += aR * (x - r1); r2 += aR2 * (x - r2);
      let s = r1 * 5 + (r2 - r1) * 0.5;
      const q = (t % stroke) / stroke;
      s += 0.55 * Math.sin(TAU * 48 * q * stroke) * Math.exp(-q * 14);   // thump
      b1 += aB * (x - b1);
      s += 0.7 * (x - b1) * Math.exp(-((q - 0.42) ** 2) / 0.004);        // exhaust chuff
      s += 0.035 * Math.sin(TAU * (fw * t - 9 * 5.85 / TAU * Math.cos(TAU * t / 5.85))); // belt whine
      raw[i] = s;
    }
    const clanks = Math.floor((m / LR) * 0.35), len = Math.floor(0.6 * LR);
    for (let k = 0; k < clanks; k++) {
      const at = Math.floor(srnd() * (m - len)), f = 300 + srnd() * 500, amp = 0.15 + srnd() * 0.25;
      for (let j = 0; j < len; j++) { const t = j / LR; raw[at + j] += amp * (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.37 * t)) * Math.exp(-t * 9) * (1 - Math.exp(-t * 2000)); }
    }
  }), 0.8);

  const sounds = {rainBuf, windBuf, crackleBuf, thumpBuf, tapBuf, brushBuf, irBuf, cityIR, trainBuf, steamBuf, marketBuf, chasmBuf, airBuf,
    dripBuf, creakBuf, fireBuf, tickBuf, forgeBuf, millBuf};
  return Object.fromEntries(Object.entries(sounds).map(([name, {sampleRate,channels}]) =>
    [name, {sampleRate, channels}]));
}

function renderInBackground(sampleRate, rail) {
  const source = `const render = (${synthesize.toString()});
    onmessage = ({data}) => {
      const result = render(data.sampleRate, data.rail);
      const transfer = Object.values(result).flatMap(b => b.channels.map(ch => ch.buffer));
      postMessage(result, transfer);
    };`;
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
    let worker, timeout;
    function release() {
      clearTimeout(timeout);
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
    try {
      worker = new Worker(url);
      timeout = setTimeout(() => { release(); reject(new Error('Sample generation timed out')); }, 15000);
      worker.onmessage = e => { release(); resolve(e.data); };
      worker.onerror = e => { e.preventDefault(); release(); reject(new Error(e.message)); };
      worker.postMessage({sampleRate, rail});
    } catch (err) { release(); reject(err); }
  });
}

export async function prepareSamples(context, rail) {
  let sounds;
  try {
    sounds = await renderInBackground(context.sampleRate, rail);
  } catch (error) {
    console.warn('Using local audio fallback', error);
    sounds = synthesize(context.sampleRate, rail);
  }
  for (const [name, {channels, sampleRate}] of Object.entries(sounds)) {
    const buffer = context.createBuffer(channels.length, channels[0].length, sampleRate);
    channels.forEach((data, i) => buffer.copyToChannel(data, i));
    sounds[name] = buffer;
  }
  return sounds;
}
