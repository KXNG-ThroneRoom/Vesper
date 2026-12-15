import {rail} from './district.js'
// score.js — "2 A.M., Rain on the Balcony"
// Original late-night jazz ballad in C minor for felt piano, upright bass and brushes.
// Fully synthesized with the Web Audio API. No assets, no libraries.

export function createScore() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'playback' });
  const sr = ctx.sampleRate;
  const rnd = Math.random;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const pole = (fc) => 1 - Math.exp((-2 * Math.PI * fc) / sr);

  // ---------------------------------------------------------------- buffers
  function monoBuffer(seconds, fill) {
    const len = Math.floor(seconds * sr);
    const buf = ctx.createBuffer(1, len, sr);
    fill(buf.getChannelData(0), len);
    return buf;
  }

  // Write a seamless loop into `out` from a generator that yields len + xf samples.
  function loopFill(out, gen) {
    const len = out.length;
    const xf = Math.min(4096, len >> 2);
    const raw = new Float32Array(len + xf);
    gen(raw, len + xf);
    for (let i = 0; i < len; i++) out[i] = raw[i];
    for (let i = 0; i < xf; i++) {
      const w = i / xf;
      out[i] = raw[i] * w + raw[len + i] * (1 - w);
    }
  }

  function genRain(raw, n) {
    const aLo = pole(650), aHi = pole(5200), aBody = pole(260);
    let lo = 0, hi = 0, body = 0;
    const pDrop = 85 / sr;
    for (let i = 0; i < n; i++) {
      let x = (rnd() * 2 - 1) * 0.22;
      if (rnd() < pDrop) x += (rnd() * 2 - 1) * 5 * rnd() * rnd();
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

  // ------------------------------------------------------------- wavetables
  function mkWave(n, ampFn) {
    const re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (let k = 1; k <= n; k++) {
      const a = ampFn(k), ph = k * k * 0.61;
      re[k] = a * Math.cos(ph);
      im[k] = a * Math.sin(ph);
    }
    return ctx.createPeriodicWave(re, im);
  }
  const strike = (k) => 0.35 + 0.65 * Math.abs(Math.sin((k * Math.PI) / 7.6));
  const wLow = mkWave(30, (k) => Math.pow(k, -1.25) * Math.exp(-k * 0.07) * strike(k));
  const wMid = mkWave(16, (k) => Math.pow(k, -1.35) * Math.exp(-k * 0.16) * strike(k));
  const wHigh = mkWave(8, (k) => Math.pow(k, -1.5) * Math.exp(-k * 0.3) * strike(k));
  const bassH = [1, 0.6, 0.33, 0.2, 0.12, 0.07, 0.05, 0.03];
  const wBass = mkWave(8, (k) => bassH[k - 1]);

  // ------------------------------------------------------------------ graph
  const master = ctx.createGain();
  master.gain.value = 0;
  // Transparent safety stage: exact unity below -2.5 dBFS, a soft shoulder above, never past full scale.
  const guardIn = ctx.createGain(); guardIn.gain.value = 0.5;
  const guard = ctx.createWaveShaper();
  {
    const n = 4097, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = ((i / (n - 1)) * 2 - 1) * 2, a = Math.abs(x);
      c[i] = Math.sign(x) * (a <= 0.75 ? a : 0.75 + 0.249 * Math.tanh((a - 0.75) / 0.249));
    }
    guard.curve = c;
  }
  master.connect(guardIn); guardIn.connect(guard); guard.connect(ctx.destination);

  // Music passes through a worn-record chain: wow/flutter, soft saturation, band-limit.
  const musicBus = ctx.createGain();
  const wow = ctx.createDelay(0.05);
  wow.delayTime.value = 0.012;
  const wowLfo = ctx.createOscillator(), wowAmt = ctx.createGain();
  wowLfo.frequency.value = 0.55; wowAmt.gain.value = 0.00055;
  wowLfo.connect(wowAmt); wowAmt.connect(wow.delayTime); wowLfo.start();
  const flLfo = ctx.createOscillator(), flAmt = ctx.createGain();
  flLfo.frequency.value = 6.3; flAmt.gain.value = 0.00004;
  flLfo.connect(flAmt); flAmt.connect(wow.delayTime); flLfo.start();

  const shaper = ctx.createWaveShaper();
  {
    const n = 1024, c = new Float32Array(n), k = 1.5, norm = Math.tanh(k);
    for (let i = 0; i < n; i++) c[i] = Math.tanh(k * ((i / (n - 1)) * 2 - 1)) / norm;
    shaper.curve = c;
  }
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass'; tone.frequency.value = 6000; tone.Q.value = 0.5;
  const rumble = ctx.createBiquadFilter();
  rumble.type = 'highpass'; rumble.frequency.value = 36; rumble.Q.value = 0.5;
  musicBus.connect(wow); wow.connect(shaper); shaper.connect(tone);
  const recGain = ctx.createGain(); // the record's presence; yields a little to the live room near the club
  tone.connect(rumble); rumble.connect(recGain); recGain.connect(master);

  const reverb = ctx.createConvolver();
  reverb.buffer = irBuf;
  const revSend = ctx.createGain();
  const revRet = ctx.createGain();
  revRet.gain.value = 0.85;
  revSend.connect(reverb); reverb.connect(revRet); revRet.connect(musicBus);

  // Piano bus with a little wooden body.
  const pianoBus = ctx.createGain();
  const body = ctx.createBiquadFilter();
  body.type = 'peaking'; body.frequency.value = 240; body.Q.value = 0.8; body.gain.value = 3;
  const felt = ctx.createBiquadFilter();
  felt.type = 'highshelf'; felt.frequency.value = 3400; felt.gain.value = -5;
  const pianoSend = ctx.createGain(); pianoSend.gain.value = 0.38;
  pianoBus.connect(body); body.connect(felt); felt.connect(musicBus);
  felt.connect(pianoSend); pianoSend.connect(revSend);

  const bassBus = ctx.createGain();
  const bassSend = ctx.createGain(); bassSend.gain.value = 0.07;
  bassBus.connect(musicBus); bassBus.connect(bassSend); bassSend.connect(revSend);

  const brushBus = ctx.createGain();
  const brushSend = ctx.createGain(); brushSend.gain.value = 0.3;
  brushBus.connect(musicBus); brushBus.connect(brushSend); brushSend.connect(revSend);

  // Continuous brush stir.
  const brushPan = ctx.createStereoPanner(); brushPan.pan.value = 0.22;
  brushPan.connect(brushBus);
  const stirSrc = ctx.createBufferSource();
  stirSrc.buffer = brushBuf; stirSrc.loop = true;
  const stirBp = ctx.createBiquadFilter();
  stirBp.type = 'bandpass'; stirBp.frequency.value = 3000; stirBp.Q.value = 0.7;
  const stirGain = ctx.createGain(); stirGain.gain.value = 0;
  stirSrc.connect(stirBp); stirBp.connect(stirGain); stirGain.connect(brushPan);
  stirSrc.start();

  function loopSrc(buf) {
    const s = ctx.createBufferSource();
    s.buffer = buf; s.loop = true;
    return s;
  }
  function lfo(freq, depth, param) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = depth;
    o.connect(g); g.connect(param); o.start();
  }

  // Rain, outside the record.
  const rain = loopSrc(rainBuf);
  const rainGain = ctx.createGain(); rainGain.gain.value = 0.33;
  lfo(0.037, 0.09, rainGain.gain);
  const rainLp = ctx.createBiquadFilter();
  rainLp.type = 'lowpass'; rainLp.frequency.value = 11800; rainLp.Q.value = 0.4;
  rain.connect(rainLp); rainLp.connect(rainGain); rainGain.connect(master); rain.start();

  // Wind in the high streets.
  const wind = loopSrc(windBuf);
  const windBp = ctx.createBiquadFilter();
  windBp.type = 'bandpass'; windBp.frequency.value = 290; windBp.Q.value = 0.7;
  const windGain = ctx.createGain(); windGain.gain.value = 0.11;
  lfo(0.053, 120, windBp.frequency);
  lfo(0.091, 0.07, windGain.gain);
  wind.connect(windBp); windBp.connect(windGain); windGain.connect(master); wind.start();

  const crackle = loopSrc(crackleBuf);
  const crackleGain = ctx.createGain(); crackleGain.gain.value = 0.5;
  crackle.connect(crackleGain); crackleGain.connect(master); crackle.start();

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
  const CAR = 24, CARS = 8, TRAIN_V = rail.speed, TAIL = 216, SOUND = 343;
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

  // ---------------------------------------------------------- district graph
  // Built once. listen() only moves parameters; it never creates nodes.
  const envBus = ctx.createGain(); envBus.connect(master);
  const cityIn = ctx.createGain();
  const cityVerb = ctx.createConvolver(); cityVerb.buffer = cityIR;
  const cityOut = ctx.createGain(); cityOut.gain.value = 0.8;
  cityIn.connect(cityVerb); cityVerb.connect(cityOut); cityOut.connect(envBus);

  let tNow = 0;
  const knob = (param, eps) => ({ p: param, v: param.value, eps });
  function steer(k, v, tau) {
    if (!(Math.abs(v - k.v) >= k.eps)) return; // also rejects NaN
    k.v = v; k.p.setTargetAtTime(v, tNow, tau);
  }
  function breathe(src, rate, depth) {
    const g = ctx.createGain(); src.connect(g); lfo(rate, depth, g.gain); return g;
  }
  function biquad(type, f, q) {
    const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b;
  }
  // Point/area source: air absorption -> distance gain -> bearing; a pre-pan send feeds the canyon.
  function spatial(input, ref, roll, hiCut) {
    const lp = biquad('lowpass', hiCut, 0.5);
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner();
    const wet = ctx.createGain(); wet.gain.value = 0;
    input.connect(lp); lp.connect(g); g.connect(pan); pan.connect(envBus);
    g.connect(wet); wet.connect(cityIn);
    return { lp: knob(lp.frequency, 6), g: knob(g.gain, 0.0006), pan: knob(pan.pan, 0.008),
      wet: knob(wet.gain, 0.0006), ref, roll, hiCut, r: 1e4 };
  }

  const trainSrc = loopSrc(trainBuf);
  const D_TRAIN = trainBuf.duration, P_CAR = D_TRAIN / CARS;
  const NOM = (D_TRAIN * TRAIN_V) / (CARS * CAR);
  trainSrc.playbackRate.value = NOM;
  const trainS = spatial(trainSrc, 18, 1, 2600);

  const steamSrc = loopSrc(steamBuf);
  const steamRate = knob(steamSrc.playbackRate, 0.002);
  const steamS = spatial(steamSrc, 14, 1.1, 9000);

  const marketSrc = loopSrc(marketBuf);
  const marketS = spatial(breathe(marketSrc, 0.043, 0.18), 20, 1, 2600);

  // The band behind the glass: the live room leaking from the club's bearing.
  const glassDelay = ctx.createDelay(0.1); glassDelay.delayTime.value = 0.035;
  const glassBoom = biquad('peaking', 170, 1); glassBoom.gain.value = 4;
  musicBus.connect(glassDelay); glassDelay.connect(glassBoom);
  const glassS = spatial(glassBoom, 25, 1, 1200);

  const chasmSrc = loopSrc(chasmBuf);
  const chasmLp = biquad('lowpass', 450, 0.5);
  const chasmGain = ctx.createGain(); chasmGain.gain.value = 0.05;
  const chasmWet = ctx.createGain(); chasmWet.gain.value = 0.35;
  breathe(chasmSrc, 0.029, 0.28).connect(chasmLp);
  chasmLp.connect(chasmGain); chasmGain.connect(envBus); chasmGain.connect(chasmWet); chasmWet.connect(cityIn);

  const rainVerb = ctx.createGain(); rainVerb.gain.value = 0.03;
  rainLp.connect(rainVerb); rainVerb.connect(cityIn);

  const airSrc = loopSrc(airBuf);
  const airGust = breathe(airSrc, 0.071, 0.22);
  lfo(0.023, 0.12, airGust.gain);
  const airBp = biquad('bandpass', 380, 0.55);
  const airGain = ctx.createGain(); airGain.gain.value = 0;
  airGust.connect(airBp); airBp.connect(airGain); airGain.connect(envBus);

  const trainStart = ctx.currentTime;
  for (const s of [trainSrc, steamSrc, marketSrc, chasmSrc, airSrc]) s.start(trainStart);

  const K = {
    rec: knob(recGain.gain, 0.003), crackle: knob(crackleGain.gain, 0.003), rev: knob(revRet.gain, 0.003),
    rain: knob(rainGain.gain, .003), rainLp: knob(rainLp.frequency, 20), rainVerb: knob(rainVerb.gain, 0.002),
    wind: knob(windGain.gain, 0.002), windF: knob(windBp.frequency, 4),
    chasm: knob(chasmGain.gain, 0.002), chasmLp: knob(chasmLp.frequency, 8),
    air: knob(airGain.gain, 0.0008), airF: knob(airBp.frequency, 10),
  };

  // ------------------------------------------------------------------ listen
  const L = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const smooth = (e0, e1, x) => { const q = clamp((x - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q); };
  const TDx = Math.cos(rail.turn), TDz = -Math.sin(rail.turn);

  function place(S, sx, sy, sz, level, spread) {
    const dx = sx - L.x, dy = sy - L.y, dz = sz - L.z;
    const r = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
    S.r = r;
    const att = S.ref / (S.ref + S.roll * (Math.max(S.ref, r - spread) - S.ref));
    const side = (dx * L.rx + dz * L.rz) / r, front = (dx * L.rz - dz * L.rx) / r;
    const wrap = clamp((r - spread * 0.6) / (2 * S.ref + spread * 0.6), 0, 1); // close = enveloping
    steer(S.pan, clamp(side * (0.3 + 0.6 * wrap), -0.9, 0.9), 0.12);
    steer(S.lp, S.hiCut * (0.9 + 0.1 * front) * Math.exp(-r / 420) + 180, 0.15);
    steer(S.g, level * att, 0.18);
    steer(S.wet, level * 0.32 * Math.sqrt(att), 0.3);
  }

  // Wheel rhythm is phase-locked to the real train: the looping clack bed is steered
  // (playbackRate) so its joint phase matches the locomotive's track position, retarded
  // by sound travel time. The feed-forward term is first-order Doppler.
  const tr = { est: 0, rate: NOM, lastT: trainStart, along: NaN, rB: 0, rL: 0, vB: 0, vL: 0, live: false };

  function listen(o) {
    if (!o || ctx.state !== 'running') { tr.live = false; return; }
    tNow = ctx.currentTime;
    const fresh = !tr.live; tr.live = true;
    const dt = Math.max(0, tNow - tr.lastT); tr.lastT = tNow;
    tr.est = (tr.est + tr.rate * dt) % D_TRAIN;

    L.x = num(o.x, 0); L.y = num(o.y, 0); L.z = num(o.z, 0);
    const rx = num(o.rightX, 1), rz = num(o.rightZ, 0), rl = Math.hypot(rx, rz) || 1;
    L.rx = rx / rl; L.rz = rz / rl;
    const s = clamp(num(o.speed, 0), 0, 55) / 55;

    // The roof intercepts the bright wash of rain first. Let the street
    // sound swell back in slowly as the glider emerges into open air.
    const cover = clamp(num(o.cover, 0), 0, 1);
    const tau = cover > .2 ? .16 : .74;
    steer(K.rain, .33 - .21 * cover, tau);

    // Train
    const tx = num(o.trainX, NaN), ty = num(o.trainY, NaN), tz = num(o.trainZ, NaN);
    if (tx === tx && ty === ty && tz === tz) {
      const along = tx * TDx + tz * TDz;
      const jump = fresh || !(Math.abs(along - tr.along - TRAIN_V * dt) < 40); // wrap / resume
      tr.along = along;
      const k = clamp((L.x - tx) * TDx + (L.z - tz) * TDz, -TAIL, 0); // nearest point on the body
      place(trainS, tx + TDx * k, ty, tz + TDz * k, 0.34, 0);
      place(steamS, tx, ty + 4, tz, 0.15, 0);
      if (jump || dt <= 0) { tr.vB = 0; tr.vL = 0; }
      else {
        const a = Math.min(1, dt / 0.3);
        tr.vB += a * (clamp((trainS.r - tr.rB) / dt, -120, 120) - tr.vB);
        tr.vL += a * (clamp((steamS.r - tr.rL) / dt, -120, 120) - tr.vL);
      }
      tr.rB = trainS.r; tr.rL = steamS.r;

      const lat = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
      const ret = along + TRAIN_V * (lat - trainS.r / SOUND);
      let err = (((ret / CAR) % 1) + 1) % 1 * P_CAR - (tr.est % P_CAR);
      err -= P_CAR * Math.round(err / P_CAR);
      const lim = trainS.g.v > 0.05 ? 0.035 : 0.15; // slew gently when audible
      const rate = clamp(NOM * (1 - tr.vB / SOUND) + clamp(err / 1.2, -lim, lim), 0.8, 1.25);
      if (Math.abs(rate - tr.rate) > 0.0004) { tr.rate = rate; trainSrc.playbackRate.setValueAtTime(rate, tNow); }
      steer(steamRate, clamp(1 - tr.vL / SOUND, 0.82, 1.2), 0.08);
    } else {
      steer(trainS.g, 0, 0.5); steer(trainS.wet, 0, 0.5);
      steer(steamS.g, 0, 0.5); steer(steamS.wet, 0, 0.5);
    }

    // Club: the record gives way to a live room; the band leaks from its windows.
    const cx = num(o.clubX, 117), cy = num(o.clubY, 77), cz = num(o.clubZ, -270);
    const dC = Math.hypot(cx - L.x, cy - L.y, cz - L.z);
    const p = smooth(260, 25, dC);
    glassS.hiCut = 700 + 1900 * p;
    place(glassS, cx, cy, cz, 0.5 * smooth(420, 120, dC), 12);
    steer(K.rec, 1 - 0.22 * p, 0.5);
    steer(K.crackle, 0.5 * (1 - 0.75 * p), 0.7);
    steer(K.rev, 0.85 + 0.3 * p - .38 * cover, tau);

    // Market
    place(marketS, num(o.marketX, -48), num(o.marketY, -118), num(o.marketZ, -181), 0.24, 35);

    // Height: the chasm opens below, wind and exposed rain above, air with speed.
    const depth = smooth(-30, -280, L.y), alt = smooth(-60, 190, L.y);
    steer(K.chasm, 0.05 + 0.13 * depth, 0.8);
    steer(K.chasmLp, 450 + 1100 * depth, 0.8);
    steer(K.rainLp, (3800 + 8000 * (1 - depth)) * (1 - .82 * cover), tau);
    steer(K.rainVerb, 0.03 + 0.12 * depth, 0.8);
    steer(K.wind, (0.075 + 0.11 * alt + 0.04 * s) * (1 - .48 * cover), tau);
    steer(K.windF, 230 + 160 * alt, 0.8);
    steer(K.air, 0.16 * Math.pow(s, 1.6) * (0.75 + 0.25 * alt), 0.25);
    steer(K.airF, 380 + 2400 * Math.pow(s, 1.3), 0.3);
  }

  // ------------------------------------------------------------ instruments
  function hit(buf, t, rate, gain, dest) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g); g.connect(dest);
    s.onended = () => g.disconnect();
    s.start(t);
  }

  function piano(t, midi, vel, dur) {
    const f = mtof(midi);
    const wave = midi < 54 ? wLow : midi < 73 ? wMid : wHigh;
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp((midi - 62) / 50, -0.3, 0.3);
    pan.connect(pianoBus);

    const amp = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.2;
    const bright = Math.min(6500, f * (2.2 + vel * 6) + 200);
    const dark = Math.min(bright, f * 1.4 + 180);
    lp.frequency.setValueAtTime(bright, t);
    lp.frequency.setTargetAtTime(dark, t + 0.01, 0.35);

    const tau = clamp(3.4 * Math.pow(2, -(midi - 36) / 26), 0.5, 3.6);
    const peak = vel * 0.3 * (1 - (midi - 60) * 0.004);
    const off = t + dur, end = off + 1.1;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.008 + (1 - vel) * 0.008);
    amp.gain.setTargetAtTime(peak * 0.5, t + 0.02, 0.1);
    amp.gain.setTargetAtTime(0, t + 0.3, tau);
    amp.gain.setTargetAtTime(0, off, 0.16);
    lp.connect(amp); amp.connect(pan);

    // Two strings, very slightly apart.
    const det = 1.2 + rnd() * 1.5;
    const mix = ctx.createGain(); mix.gain.value = 0.5; mix.connect(lp);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.setPeriodicWave(wave); o2.setPeriodicWave(wave);
    o1.frequency.value = f; o2.frequency.value = f;
    o1.detune.value = -det; o2.detune.value = det * 0.8;
    o1.connect(mix); o2.connect(mix);

    // Stretched octave partial that fades quickly: stiffness of real strings.
    const o3 = ctx.createOscillator(), g3 = ctx.createGain();
    o3.frequency.value = f * 2;
    o3.detune.value = 2 + clamp((midi - 40) / 12, 0, 4);
    g3.gain.setValueAtTime(0.13, t);
    g3.gain.setTargetAtTime(0, t + 0.02, 0.6);
    o3.connect(g3); g3.connect(lp);

    o1.start(t); o2.start(t); o3.start(t);
    o1.stop(end); o2.stop(end); o3.stop(end);
    o1.onended = () => pan.disconnect();

    hit(thumpBuf, t - 0.004 < 0 ? t : t - 0.004, 0.6 + (midi - 36) / 60, vel * 0.13, pan);
  }

  function bass(t, midi, vel, dur) {
    const f = mtof(midi);
    const amp = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(Math.min(1400, f * 9), t);
    lp.frequency.setTargetAtTime(f * 2.6 + 60, t + 0.01, 0.18);
    const peak = vel * 0.42;
    const off = t + dur, end = off + 0.7;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.014);
    amp.gain.setTargetAtTime(peak * 0.55, t + 0.02, 0.22);
    amp.gain.setTargetAtTime(0, t + 0.5, 1.1);
    amp.gain.setTargetAtTime(0, off, 0.09);
    lp.connect(amp); amp.connect(bassBus);

    const o = ctx.createOscillator();
    o.setPeriodicWave(wBass);
    o.frequency.setValueAtTime(f * 0.975, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.frequency.setValueAtTime(f * 0.975, t);
    sub.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    sg.gain.value = 0.45;
    o.connect(lp); sub.connect(sg); sg.connect(lp);
    o.start(t); sub.start(t); o.stop(end); sub.stop(end);
    o.onended = () => amp.disconnect();

    hit(thumpBuf, t, 0.5, vel * 0.22, bassBus);
  }

  // A distant brass reply. The first statement waits for the second A.
  const brass = ctx.createPeriodicWave(new Float32Array(10),
    Float32Array.from([0,1,.62,.5,.33,.18,.13,.08,.045,.02]));
  function horn(t, midi, length, level) {
    const osc=ctx.createOscillator(), amp=ctx.createGain(), air=ctx.createBiquadFilter();
    osc.setPeriodicWave(brass);
    osc.frequency.value=mtof(midi);
    osc.detune.setValueAtTime(-28,t);
    osc.detune.setTargetAtTime(1,t,.056);
    osc.detune.setTargetAtTime(-19,t+length*.92,.11);
    const vibrato=ctx.createOscillator(), depth=ctx.createGain();
    vibrato.frequency.value=4.85;
    depth.gain.setValueAtTime(0,t);
    depth.gain.linearRampToValueAtTime(12,t+length*.8);
    vibrato.connect(depth).connect(osc.detune);
    air.frequency.setValueAtTime(610,t);
    air.frequency.linearRampToValueAtTime(1700,t+length*.44);
    air.frequency.linearRampToValueAtTime(750,t+length);
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(level*.63,t+.10);
    amp.gain.linearRampToValueAtTime(level,t+length*.56);
    amp.gain.linearRampToValueAtTime(level*.56,t+length*.9);
    amp.gain.setTargetAtTime(0,t+length,.084);
    osc.connect(air).connect(amp);
    amp.connect(musicBus);amp.connect(revSend);
    for(const source of [osc,vibrato]){source.start(t);source.stop(t+length+.6)}
    osc.onended=()=>amp.disconnect();
  }

  // ------------------------------------------------------------------ score
  // r: bass root, v: rootless left-hand voicing, f: fifth interval (6 for half-diminished)
  const CH = {
    Cm9:   { r: 36, v: [51, 55, 58, 62] },
    Fm9:   { r: 41, v: [51, 55, 56, 60] },
    Bb13:  { r: 34, v: [56, 60, 62, 67] },
    Bb7b9: { r: 34, v: [56, 59, 62, 67] },
    Eb:    { r: 39, v: [55, 58, 62, 65] },
    Ab11:  { r: 32, v: [55, 60, 62, 63] },
    Dh:    { r: 38, v: [53, 56, 60, 67], f: 6 },
    G7b:   { r: 31, v: [53, 56, 59, 63] },
    Cm69:  { r: 36, v: [51, 57, 62, 67] },
    G7alt: { r: 31, v: [53, 59, 63, 68] },
    Gh:    { r: 43, v: [53, 58, 61, 65], f: 6 },
    C7b9:  { r: 36, v: [52, 58, 61, 67] },
    Fm9b:  { r: 29, v: [56, 60, 63, 67] },
    AbM:   { r: 32, v: [55, 58, 60, 63] },
    G7s9:  { r: 31, v: [53, 59, 63, 70] },
    Gsus:  { r: 31, v: [53, 57, 60, 64] },
    G7b9:  { r: 31, v: [53, 56, 59, 62] },
    CmM7:  { r: 36, v: [51, 55, 59, 62] },
  };

  // Melody: [beat, midi, beats, velocity]
  const a1 = { c: [[0, 'Cm9']], m: [[1.5, 67, 0.5, 0.5], [2, 70, 0.5, 0.55], [2.5, 74, 2.2, 0.62]] };
  const a2 = { c: [[0, 'Fm9']], m: [[1, 72, 1.5, 0.55], [2.5, 68, 0.5, 0.45], [3, 67, 2, 0.5]] };
  const a3 = { c: [[0, 'Bb13'], [2, 'Bb7b9']], m: [[1.5, 65, 0.5, 0.45], [2, 67, 0.5, 0.5], [2.5, 70, 1, 0.55], [3.5, 71, 0.6, 0.5]] };
  const a4 = { c: [[0, 'Eb']], m: [[0, 70, 2.6, 0.58], [3, 74, 1.2, 0.42]] };
  const a5 = { c: [[0, 'Ab11']], m: [[0.5, 75, 1, 0.6], [1.5, 74, 1.8, 0.55], [3.5, 72, 0.6, 0.45]] };
  const a6 = { c: [[0, 'Dh'], [2, 'G7b']], m: [[0.5, 68, 1.6, 0.5], [2.5, 71, 0.5, 0.5], [3, 75, 1.2, 0.58]] };

  const BARS = [
    // A
    a1, a2, a3, a4, a5, a6,
    { c: [[0, 'Cm69']], m: [[0, 74, 3, 0.55]] },
    { c: [[0, 'Dh'], [2, 'G7alt']], m: [[2.5, 68, 0.5, 0.38], [3, 67, 1.4, 0.42]], rit: 0.06 },
    // A'
    a1,
    { c: [[0, 'Fm9']], m: [[1, 72, 1, 0.55], [2, 75, 0.5, 0.58], [2.5, 79, 2.2, 0.66]] },
    { c: [[0, 'Bb13'], [2, 'Bb7b9']], m: [[1, 77, 1, 0.58], [2, 74, 0.5, 0.52], [2.5, 70, 1, 0.5], [3.5, 71, 0.6, 0.48]] },
    { c: [[0, 'Eb']], m: [[0, 70, 2.4, 0.55], [3, 67, 1.2, 0.4]] },
    a5,
    { c: [[0, 'Dh'], [2, 'G7b']], m: [[0.5, 68, 1, 0.5], [1.5, 65, 0.9, 0.44], [2.5, 71, 0.5, 0.5], [3, 75, 1.2, 0.56]] },
    { c: [[0, 'Cm69']], m: [[0, 72, 3, 0.55]] },
    { c: [[0, 'Gh'], [2, 'C7b9']], m: [[1.5, 70, 1, 0.45], [2.5, 73, 1, 0.52], [3.5, 72, 0.6, 0.45]], rit: 0.05 },
    // B
    { c: [[0, 'Fm9b']], m: [[0, 80, 2, 0.7], [2, 79, 1, 0.58], [3, 75, 1.2, 0.52]], lift: 1 },
    { c: [[0, 'Bb13']], m: [[0, 74, 1.6, 0.58], [2, 72, 1, 0.5], [3, 67, 1.4, 0.46]], lift: 1 },
    { c: [[0, 'Eb']], m: [[1, 70, 0.5, 0.48], [1.5, 74, 0.5, 0.54], [2, 77, 2.2, 0.62]], lift: 1 },
    { c: [[0, 'AbM']], m: [[0.5, 75, 1, 0.55], [1.5, 72, 2.4, 0.52]], lift: 1 },
    { c: [[0, 'Dh']], m: [[1, 74, 0.5, 0.5], [1.5, 77, 0.5, 0.56], [2, 80, 2.2, 0.68]], lift: 1 },
    { c: [[0, 'G7s9']], m: [[0.5, 79, 1, 0.6], [1.5, 75, 1, 0.54], [2.5, 71, 1, 0.5], [3.5, 70, 0.7, 0.44]], lift: 1 },
    { c: [[0, 'Ab11']], m: [[0.5, 67, 1.8, 0.48], [2.5, 72, 0.5, 0.46], [3, 74, 1.5, 0.52]] },
    { c: [[0, 'Gsus'], [2, 'G7b9']], m: [[0.5, 76, 1.4, 0.55], [2, 74, 1, 0.48], [3, 71, 1.3, 0.42]], rit: 0.09 },
    // A''
    a1, a2, a3, a4, a5, a6,
    { c: [[0, 'Cm69']], m: [[0, 72, 3.5, 0.5]] },
    { c: [[0, 'CmM7'], [2.5, 'G7alt']], m: [[1, 71, 2.5, 0.4]], rit: 0.1, hush: 1 },
  ];

  // -------------------------------------------------------------- scheduler
  let bar = 0, pass = 0, total = 0, nextT = 0;

  function scheduleBar() {
    const B = BARS[bar];
    const next = BARS[(bar + 1) % BARS.length];
    const bd = 1.13 * (1 + 0.035 * Math.sin(total * 0.9) + (rnd() - 0.5) * 0.03);
    const r = B.rit || 0;
    const t0 = nextT;
    const T = (b) => t0 + bd * (b + (r * b * b) / 4);
    if (pass % 2 && [8,16,24].includes(bar)) {
      // On the return, answer the piano with a spare, descending phrase.
      const tones = bar === 16 ? [63, 60, 56] : [67, 62, 60];
      horn(T(.75), tones[0], bd*.95, .075);
      horn(T(1.8), tones[1], bd*.45, .067);
      horn(T(2.4), tones[2], bd*1.42, .08);
    } else if ([8,12,16,20,24].includes(bar)) {
      const root = {8:55,12:51,16:56,20:53,24:55}[bar];
      const intensity = B.lift ? .115 : .082;
      horn(T(.12),root,bd*.46,intensity*.68);
      horn(T(.58),root+(bar===12||bar===16?4:3),bd*.42,intensity*.8);
      horn(T(1),root+(bar===20?6:7),bd*2.45,intensity);
      if (B.lift) horn(T(1.06),root,bd*2.22,.049);
    }
    const lift = B.lift ? 1.12 : 1;
    const last = bar >= 24;

    // Left hand
    for (let i = 0; i < B.c.length; i++) {
      const beat = B.c[i][0], ch = CH[B.c[i][1]];
      const endBeat = i + 1 < B.c.length ? B.c[i + 1][0] : 4;
      const tc = T(beat) + (rnd() - 0.4) * 0.05;
      const dur = T(endBeat + 0.25) - T(beat);
      const roll = 0.016 + rnd() * 0.024;
      const base = (0.26 + rnd() * 0.08) * lift;
      ch.v.forEach((n, k) => {
        piano(tc + k * roll, n, base + (k === ch.v.length - 1 ? 0.05 : 0) + (rnd() - 0.5) * 0.04, dur);
      });
      if (B.c.length === 1 && !B.hush && rnd() < 0.55) {
        const rb = rnd() < 0.5 ? 2.5 : 3;
        const tr = T(rb) + (rnd() - 0.5) * 0.04;
        ch.v.slice(1).forEach((n, k) => piano(tr + k * 0.02, n, 0.18 + rnd() * 0.05, T(4.2) - T(rb)));
      }
    }

    // Right hand
    const up = pass % 2 === 1 && bar < 8 ? 12 : 0;
    const mScale = (up ? 0.8 : last ? 0.9 : 1) * lift;
    for (const [beat, midi, beats, vel] of B.m) {
      const tm = T(beat) + 0.025 + rnd() * 0.045 + (beats < 1 ? (rnd() - 0.5) * 0.04 : 0);
      const v = clamp(vel * mScale + (rnd() - 0.5) * 0.08, 0.2, 0.8);
      const dur = T(beat + beats) - T(beat) + 0.3;
      if (beats >= 1.5 && rnd() < 0.16) piano(tm - 0.075, midi + up - (rnd() < 0.5 ? 1 : 2), v * 0.55, 0.12);
      piano(tm, midi + up, v, dur);
    }

    // Upright bass
    const nr = CH[next.c[0][1]].r;
    if (B.c.length === 1) {
      const ch = CH[B.c[0][1]];
      let fifth = ch.r + (ch.f || 7);
      if (fifth > 43) fifth -= 12;
      const approach = !B.hush && rnd() < 0.45;
      const hold = B.hush || rnd() < 0.2;
      const tb = T(0) + (rnd() - 0.5) * 0.02;
      if (hold) {
        bass(tb, ch.r, 0.75, T(3.4) - T(0));
      } else {
        bass(tb, ch.r, 0.75, T(1.85) - T(0));
        bass(T(2) + (rnd() - 0.5) * 0.03, fifth, 0.6, T(approach ? 3.4 : 3.8) - T(2));
      }
      if (approach) {
        const an = Math.max(28, nr + (rnd() < 0.5 ? 1 : -1));
        bass(T(3.5) + rnd() * 0.03, an, 0.5, T(3.95) - T(3.5));
      }
    } else {
      for (let i = 0; i < B.c.length; i++) {
        const beat = B.c[i][0], ch = CH[B.c[i][1]];
        const endBeat = i + 1 < B.c.length ? B.c[i + 1][0] : 4;
        bass(T(beat) + (rnd() - 0.5) * 0.02, ch.r, i ? 0.65 : 0.75, T(endBeat - 0.12) - T(beat));
      }
    }

    // Brushes (they slip in after the first phrase)
    if (total >= 4) {
      const lvl = (B.hush ? 0.02 : 0.04) * lift;
      for (let b = 0; b < 4; b++) {
        const tb = T(b);
        const back = b % 2 === 1;
        stirGain.gain.setTargetAtTime(lvl * (back ? 1.25 : 0.8), tb, 0.1);
        stirGain.gain.setTargetAtTime(lvl * 0.25, tb + bd * 0.42, 0.22);
        stirBp.frequency.setTargetAtTime(back ? 3800 : 2800, tb, 0.15);
        if (back && !B.hush) {
          hit(tapBuf, tb + rnd() * 0.012, 0.9 + rnd() * 0.15, 0.05 + rnd() * 0.02, brushPan);
          if (rnd() < 0.22) hit(tapBuf, T(b - 1 / 3), 1.05, 0.022, brushPan);
        }
      }
    }

    nextT = T(4) + r * 2; // a small breath after each ritardando
    total++;
    if (++bar >= BARS.length) { bar = 0; pass++; }
  }

  let timer = null, suspendTimer = null, playing = false, begun = false;

  function tick() {
    const now = ctx.currentTime;
    if (!begun) { begun = true; nextT = now + 1.6; }
    if (nextT < now + 0.05) nextT = now + 0.15;
    while (nextT < now + 1.2) scheduleBar();
  }

  function fade(to, secs) {
    const g = master.gain, now = ctx.currentTime;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else { const v = g.value; g.cancelScheduledValues(now); g.setValueAtTime(v, now); }
    g.linearRampToValueAtTime(to, now + secs);
  }

  function play() {
    playing = true;
    clearTimeout(suspendTimer);
    const go = () => {
      if (!playing) return;
      fade(0.68, 2.5);
      if (!timer) { tick(); timer = setInterval(tick, 200); }
    };
    if (ctx.state === 'running') { go(); return Promise.resolve(); }
    return ctx.resume().then(go);
  }

  function pause() {
    playing = false;
    fade(0, 0.9);
    clearInterval(timer); timer = null;
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => { if (!playing) ctx.suspend(); }, 1000);
  }

  return { play, pause, listen };
}
