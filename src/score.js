import {rail} from './district.js'
import {prepareSamples} from './samples.js'
import {WICK, MARKET_PATH} from './spine.js'
import {tunnelAt, carsAt} from './roads-net.js' // r7-roads: road tunnels and traffic
import {skyNear} from './monorail.js' // r7-sky
// score.js — "2 A.M., Rain on the Balcony"
// Original late-night jazz ballad in C minor for felt piano, upright bass and brushes.
// Fully synthesized with the Web Audio API. No assets, no libraries.

export function createScore() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'playback' });

  // While the user is on the terrace, keep the silent device asleep.
  if (ctx.state === 'running') ctx.suspend().catch(() => {});
  // Resume inside the click for Safari. Build the graph only once and honour a
  // mute, a second click or a tab switch while the worker is still rendering.
  let graph, pending, requested = false, blimp = null;
  return {
    async play() {
      requested = true;
      const unlocked = ctx.resume();
      pending ??= prepareSamples(ctx, rail).then(samples => {
        graph = connectScore(ctx, samples);
        if (blimp) graph.setBlimp(blimp);
        if (!requested) graph.pause();
      });
      await Promise.all([unlocked, pending]);
      if (requested) return graph.play();
    },
    pause() { requested = false; graph?.pause(); },
    listen(position) { graph?.listen(position); },
    // Optional: a getter returning the blimp's world position ([x,y,z] or {x,y,z}).
    setBlimp(fn) { blimp = typeof fn === 'function' ? fn : null; graph?.setBlimp(blimp); },
    // Musical beat as heard (4 per bar, rubato and ritardando included); null when the music is off.
    beat() { return requested && graph ? graph.beat() : null; }
  };
}

function connectScore(ctx, samples) {
  const {rainBuf, windBuf, crackleBuf, thumpBuf, tapBuf, brushBuf, irBuf, cityIR, trainBuf, steamBuf, marketBuf, chasmBuf, airBuf,
    dripBuf, creakBuf, fireBuf, tickBuf, forgeBuf, millBuf} = samples;
  const rnd = Math.random;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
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
  // Altitude make-up (round 3): the floor and the sky stay thin in arrangement but not in level.
  const trim = ctx.createGain();
  master.connect(trim); trim.connect(guardIn); guardIn.connect(guard); guard.connect(ctx.destination);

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
  // The band's sections, so altitude can thin the arrangement down to the tune alone.
  const compBus = ctx.createGain(), melBus = ctx.createGain(), hornBus = ctx.createGain();
  compBus.connect(pianoBus); melBus.connect(pianoBus);
  hornBus.connect(musicBus); hornBus.connect(revSend);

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

  const CAR = 24, CARS = 8, TRAIN_V = rail.speed, TAIL = 216, SOUND = 343;
  // ---------------------------------------------------------- district graph
  // Built once. listen() only moves parameters; it never creates nodes.
  const envBus = ctx.createGain(); // -> envWarm -> envTone -> master (below)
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

  // ================================================ r7-roads: tunnels and traffic (2026-12-17)
  // In a bore every sound comes back off tiled walls a few metres away: a burst of early
  // reflections, a short dense tail (about 1.1 s) heavy in the low mids, and the outside rain
  // and wind fall away behind the portals. Traffic is three nearby cars (tyre roar and engine
  // rumble, pitched by their speed toward or away from you) and a bed for the rest.
  const tunIR = (() => {
    const sr = ctx.sampleRate, n = Math.floor(sr * 1.3), b = ctx.createBuffer(2, n, sr);
    let seed = 0x7a11; // its own noise: the score's random stream (the improvisation) stays untouched
    const noise = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const taps = [[[0.009, 0.55], [0.017, -0.4], [0.026, 0.33], [0.041, 0.26], [0.058, -0.2], [0.079, 0.15]],
      [[0.011, 0.5], [0.021, 0.42], [0.031, -0.3], [0.046, 0.24], [0.064, 0.19], [0.088, -0.13]]];
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      for (const [t, g] of taps[k]) d[Math.floor(t * sr)] += g;
      let a = 0, c = 0;
      for (let i = Math.floor(0.012 * sr); i < n; i++) {
        const t = i / sr, w = noise() * 2 - 1;
        a += 0.22 * (w - a); c += 0.05 * (w - c); // warm the tail: tiled walls, a vault, wet asphalt
        d[i] += (0.55 * a + 0.9 * c) * Math.exp(-t / 0.165) * Math.min(1, (t - 0.012) / 0.02) * 0.42;
      }
    }
    // Unit energy per channel, so the send level is the wet level (measured with audio.mjs).
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let e = 0; for (const v of d) e += v * v; const g = 1 / Math.sqrt(e || 1); for (let i = 0; i < d.length; i++) d[i] *= g; }
    return b;
  })();
  const tunSend = ctx.createGain(); tunSend.gain.value = 0;
  const tunMusic = ctx.createGain(); tunMusic.gain.value = 0;
  const tunVerb = ctx.createConvolver(); tunVerb.normalize = false; tunVerb.buffer = tunIR;
  const tunBody = biquad('peaking', 190, 0.8); tunBody.gain.value = 3.5;
  const tunFloor = biquad('highpass', 70, 0.6); // no boom below the engines' rumble
  const tunTop = biquad('lowpass', 3800, 0.6);
  const tunRet = ctx.createGain(); tunRet.gain.value = 0.9;
  envBus.connect(tunSend); recGain.connect(tunMusic); tunMusic.connect(tunSend);
  tunSend.connect(tunFloor); tunFloor.connect(tunVerb); tunVerb.connect(tunBody); tunBody.connect(tunTop); tunTop.connect(tunRet); tunRet.connect(master);
  // Traffic: tyre roar (band-passed noise, pitched by approach) over an engine rumble.
  const carVoice = (rate, f) => {
    const n = loopSrc(airBuf); n.playbackRate.value = rate;
    const bp = biquad('bandpass', f, 0.7), rum = biquad('lowpass', 140, 0.9), mix = ctx.createGain();
    const rg = ctx.createGain(); rg.gain.value = 2.2;
    n.connect(bp); bp.connect(mix); n.connect(rum); rum.connect(rg); rg.connect(mix);
    const S = spatial(mix, 7, 1, 7000); S.src = n; S.f = f; S.bp = knob(bp.frequency, 8);
    return S;
  };
  const carS = [carVoice(0.94, 640), carVoice(1.03, 760), carVoice(1.11, 560)];
  const carBedSrc = loopSrc(airBuf); carBedSrc.playbackRate.value = 0.71;
  const carBedLp = biquad('lowpass', 260, 0.7);
  const carBed = ctx.createGain(); carBed.gain.value = 0;
  carBedSrc.connect(carBedLp); carBedLp.connect(carBed); carBed.connect(envBus);

  // ================================================= the vertical arc (2026-12-15)
  // Floor (y -325): close, warm, muffled, human. The record sinks behind walls and the
  // same station leaks from radios in the lodgings; drips, steam, a stall murmur.
  // Mid city: the full band. Above the towers (300-800 m): sparse, cold and wide;
  // the rain falls away below, wind and a held high G, distant bells, and the band
  // thins section by section until the tune walks on alone.
  const envWarm = biquad('peaking', 260, 0.7); envWarm.gain.value = 0;
  const envTone = biquad('lowpass', 16000, 0.5);
  envBus.connect(envWarm); envWarm.connect(envTone); envTone.connect(master);

  // Radios: the station itself, band-limited and a little overdriven.
  const radioIn = biquad('highpass', 420, 0.7), radioLp = biquad('lowpass', 2900, 0.9);
  const radioMid = biquad('peaking', 1300, 1.1); radioMid.gain.value = 6;
  const radioPre = ctx.createGain(); radioPre.gain.value = 1.4;
  const radioDrive = ctx.createWaveShaper();
  {
    const n = 512, c = new Float32Array(n), k = 2.2;
    for (let i = 0; i < n; i++) c[i] = Math.tanh(k * ((i / (n - 1)) * 2 - 1)) / Math.tanh(k);
    radioDrive.curve = c;
  }
  const radio = ctx.createGain();
  musicBus.connect(radioIn); radioIn.connect(radioLp); radioLp.connect(radioMid);
  radioMid.connect(radioPre); radioPre.connect(radioDrive); radioDrive.connect(radio);
  // Two windows somewhere along the floor streets, a beat apart, through brick.
  const floorRadio = ctx.createGain(); floorRadio.gain.value = 0;
  for (const [d, p, f] of [[0.071, -0.62, 1500], [0.123, 0.55, 2100]]) {
    const dl = ctx.createDelay(0.2); dl.delayTime.value = d;
    const lp = biquad('lowpass', f, 0.6), pn = ctx.createStereoPanner(); pn.pan.value = p;
    radio.connect(dl); dl.connect(lp); lp.connect(pn); pn.connect(floorRadio);
  }
  floorRadio.connect(envBus);

  // Floor beds that belong to the whole street level, not to one spot.
  const dripSrc = loopSrc(dripBuf);
  const dripAmb = ctx.createGain(); dripAmb.gain.value = 0;
  const dripWet = ctx.createGain(); dripWet.gain.value = 0.4;
  dripSrc.connect(dripAmb); dripAmb.connect(envBus); dripAmb.connect(dripWet); dripWet.connect(cityIn);
  const yardChatSrc = loopSrc(marketBuf); yardChatSrc.playbackRate.value = 0.92;
  const floorChatLp = biquad('lowpass', 900, 0.5);
  const floorChat = ctx.createGain(); floorChat.gain.value = 0;
  yardChatSrc.connect(floorChatLp); floorChatLp.connect(floorChat); floorChat.connect(envBus);

  // Wick Yard: stall talk, a radio on a trestle, the trough, steam from the arcade grate.
  const yardChatS = spatial(yardChatSrc, 12, 1, 2400);
  const yardRadioS = spatial(radio, 8, 1, 3200);
  const troughSrc = loopSrc(dripBuf); troughSrc.playbackRate.value = 0.81;
  const troughS = spatial(troughSrc, 5, 1, 7000);
  const ventHp = biquad('highpass', 1500, 0.6);
  airSrc.connect(ventHp);
  const ventS = spatial(breathe(ventHp, 0.11, 0.45), 6, 1, 9000);

  // Lamplighters' Bridge: gas mantles hissing at each lamp, and the planks easing.
  const hissHp = biquad('highpass', 3200, 0.5);
  airSrc.connect(hissHp);
  const hissS = spatial(hissHp, 4, 1, 12000);
  const creakSrc = loopSrc(creakBuf);
  const creakS = spatial(creakSrc, 8, 1, 5000);

  // Tallow Roof: the stove, the tables, and a gramophone playing the same station.
  const fireSrc = loopSrc(fireBuf);
  const fireS = spatial(fireSrc, 5, 1, 9000);
  const roofChatSrc = loopSrc(marketBuf); roofChatSrc.playbackRate.value = 1.09;
  const roofChatS = spatial(roofChatSrc, 10, 1, 2800);
  const gramS = spatial(radio, 6, 1, 3400);

  // Loggia of Hours: the brass clock ticks (it strikes the real hour; see the clock below).
  const tickSrc = loopSrc(tickBuf);
  const tickS = spatial(tickSrc, 5, 1, 9000);

  // The Undercity (r6-under): the Crucible Works smithy's two anvils, and the works at large
  // (furnace blast, steam engine, belt). Positions are UNDERCITY.forge / .foundry in undercity.js.
  const forgeSrc = forgeBuf ? loopSrc(forgeBuf) : null;
  const forgeS = forgeSrc ? spatial(forgeSrc, 9, 1, 9000) : null;
  const millSrc = millBuf ? loopSrc(millBuf) : null;
  const millS = millSrc ? spatial(millSrc, 22, 1, 3000) : null;
  const FORGE = [92, -322, -383], WORKS = [160, -316, -408];

  // The Loggia of Hours clock (the ivory face on the Wick's first setback, spine.js) strikes
  // the player's real local time. Close and soft at the Loggia; a faint, dark, reverberant
  // trace of it carries across the mid city and the Terrace, and dies out above and below.
  const LOGGIA_CLOCK = [WICK.x + 4.05, WICK.loggia + 12, WICK.z + 3];
  const strikeIn = ctx.createGain();
  const strikeSoft = biquad('lowpass', 2400, 0.5);
  strikeIn.connect(strikeSoft);
  const strikeS = spatial(strikeSoft, 26, 2.2, 4200);
  const strikeFarLp = biquad('lowpass', 850, 0.5);
  const strikeFar = ctx.createGain(); strikeFar.gain.value = 0;
  const strikeFarDry = ctx.createGain(); strikeFarDry.gain.value = 0.3;
  strikeSoft.connect(strikeFarLp); strikeFarLp.connect(strikeFar);
  strikeFar.connect(strikeFarDry); strikeFarDry.connect(envBus); strikeFar.connect(cityIn);

  // Moon Belvedere: wind singing across the column ring, Bb and Eb.
  const singSrc = loopSrc(airBuf); singSrc.playbackRate.value = 1.13;
  const sing = ctx.createGain();
  for (const [f, r, d] of [[932.3, 0.061, 0.6], [1244.5, 0.043, 0.7]]) {
    const bp = biquad('bandpass', f, 18);
    singSrc.connect(bp); breathe(bp, r, d).connect(sing);
  }
  const singS = spatial(sing, 14, 1, 6000);

  // Above the towers: a cold whistle in the wind.
  const galeSrc = loopSrc(airBuf); galeSrc.playbackRate.value = 0.71;
  const galeBp = biquad('bandpass', 760, 4);
  lfo(0.031, 260, galeBp.frequency);
  const galeGain = ctx.createGain(); galeGain.gain.value = 0;
  const galePan = ctx.createStereoPanner();
  lfo(0.017, 0.6, galePan.pan);
  galeSrc.connect(galeBp); galeBp.connect(galeGain); galeGain.connect(galePan); galePan.connect(envBus);

  // air.js: air pressure. The rush of a fast dive (a roar that brightens with speed, and a thin
  // whistle over it), the low whump of a hard pull-out, and the shove of a passing train's air.
  const rushSrc = loopSrc(airBuf); rushSrc.playbackRate.value = 1.31;
  const rushBp = biquad('bandpass', 420, 0.6), rushG = ctx.createGain(); rushG.gain.value = 0;
  const whistleBp = biquad('bandpass', 1700, 11), whistleG = ctx.createGain(); whistleG.gain.value = 0;
  lfo(0.23, 140, whistleBp.frequency);
  const whumpLp = biquad('lowpass', 95, 0.9), whumpG = ctx.createGain(); whumpG.gain.value = 0;
  rushSrc.connect(rushBp); rushBp.connect(rushG); rushG.connect(envBus);
  rushSrc.connect(whistleBp); whistleBp.connect(whistleG); whistleG.connect(envBus);
  rushSrc.connect(whumpLp); whumpLp.connect(whumpG); whumpG.connect(envBus);
  rushSrc.start();
  const airK = { rush: knob(rushG.gain, 0.0008), rushF: knob(rushBp.frequency, 10), whistle: knob(whistleG.gain, 0.0005),
    whistleQ: knob(whistleBp.Q, 0.2), whump: knob(whumpG.gain, 0.002) };

  // A held high G (in every chord of the tune), two voices a slow beat apart.
  const noteLp = biquad('lowpass', 2400, 0.5);
  for (const [f, p, a] of [[mtof(79) * 0.9997, -0.55, 0.5], [mtof(79) * 1.0004, 0.55, 0.5], [mtof(91), 0.1, 0.06]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), pn = ctx.createStereoPanner();
    o.frequency.value = f; g.gain.value = a; pn.pan.value = p;
    o.connect(g); g.connect(pn); pn.connect(noteLp); o.start();
  }
  const noteGain = ctx.createGain(); noteGain.gain.value = 0;
  const noteWet = ctx.createGain(); noteWet.gain.value = 0.5;
  breathe(noteLp, 0.047, 0.35).connect(noteGain);
  noteGain.connect(envBus); noteGain.connect(noteWet); noteWet.connect(cityIn);

  // Distant bells, far across the roofs; always rung, heard only up high.
  const bellBus = ctx.createGain();
  const bellLp = biquad('lowpass', 1900, 0.5);
  const bellGain = ctx.createGain(); bellGain.gain.value = 0;
  const bellWet = ctx.createGain(); bellWet.gain.value = 0.9;
  bellBus.connect(bellLp); bellLp.connect(bellGain); bellGain.connect(envBus);
  bellGain.connect(bellWet); bellWet.connect(cityIn);

  // Sirens somewhere far off across the city (round 3): a low, slow, two-note wail heard
  // through distance. Soft wave, two low-pass stages and a dip at 2.8 kHz so nothing pierces;
  // mostly canyon reverb. Each one drifts past with a slow Doppler fall, its own air filter
  // opening as it nears and closing as it goes. A few every few minutes.
  const sirenWave = ctx.createPeriodicWave(new Float32Array(5), Float32Array.from([0, 1, 0.3, 0.11, 0.03]));
  const sirenBus = ctx.createGain();
  const sirenLp = biquad('lowpass', 900, 0.5), sirenLp2 = biquad('lowpass', 1500, 0.6);
  const sirenDip = biquad('peaking', 2800, 0.7); sirenDip.gain.value = -14;
  const sirenGain = ctx.createGain(); sirenGain.gain.value = 0;
  const sirenDry = ctx.createGain(); sirenDry.gain.value = 0.22;
  sirenBus.connect(sirenLp); sirenLp.connect(sirenLp2); sirenLp2.connect(sirenDip); sirenDip.connect(sirenGain);
  sirenGain.connect(sirenDry); sirenDry.connect(envBus);
  sirenGain.connect(cityIn);
  const dopplerCurve = (cents) => Float32Array.from({length: 33}, (_, i) => -cents * Math.tanh((i / 32 - 0.45) * 3.6));
  function siren(t, dest, len, pan) {
    const o = ctx.createOscillator(), sweep = ctx.createOscillator(), depth = ctx.createGain();
    const amp = ctx.createGain(), air = ctx.createBiquadFilter(), pn = ctx.createStereoPanner();
    const lo = 370 + rnd() * 60, hi = lo * (1.3 + rnd() * 0.12); // about a fourth: a sigh, not an alarm
    o.setPeriodicWave(sirenWave);
    o.frequency.value = (lo + hi) / 2;
    sweep.frequency.value = 1 / (5.2 + rnd() * 2.2); depth.gain.value = (hi - lo) / 2;
    sweep.connect(depth); depth.connect(o.frequency);
    o.detune.setValueCurveAtTime(dopplerCurve(38 + rnd() * 22), t, len); // passing by, far off, slowly
    air.type = 'lowpass'; air.Q.value = 0.4;
    air.frequency.setValueAtTime(520, t);
    air.frequency.linearRampToValueAtTime(1250, t + len * 0.45);
    air.frequency.linearRampToValueAtTime(430, t + len);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.7, t + len * 0.42);
    amp.gain.linearRampToValueAtTime(0.5, t + len * 0.66);
    amp.gain.linearRampToValueAtTime(0, t + len);
    pn.pan.setValueAtTime(pan, t); pn.pan.linearRampToValueAtTime(clamp(pan + (rnd() - 0.5) * 0.6, -0.9, 0.9), t + len);
    o.connect(air); air.connect(amp); amp.connect(pn); pn.connect(dest);
    o.start(t); sweep.start(t); o.stop(t + len + 0.05); sweep.stop(t + len + 0.05);
    o.onended = () => pn.disconnect();
  }
  let sirenAt = -1;

  // The blimp (optional): a slow two-engine drone with propeller throb, placed where
  // the getter says, and now and then a siren passing beneath it. Built on first use.
  let blimpFn = null, blimpS = null, blimpSirenIn = null, blimpSirenS = null;
  function setBlimp(fn) {
    blimpFn = typeof fn === 'function' ? fn : null;
    if (!blimpFn || blimpS) return;
    // Round 3: felt, not heard. Two engines a slow beat apart on a low G, a breath of the fifth,
    // near-sine, everything above ~130 Hz filtered away; the propellers are a slow pressure pulse.
    const hum = ctx.createGain();
    const soft = ctx.createPeriodicWave(new Float32Array(4), Float32Array.from([0, 1, 0.22, 0.05]));
    for (const [f, a] of [[mtof(31) * 0.9975, 0.5], [mtof(31) * 1.0035, 0.5], [mtof(38), 0.16]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.setPeriodicWave(soft); o.frequency.value = f; g.gain.value = a;
      o.connect(g); g.connect(hum); o.start();
    }
    const throb = breathe(hum, 2.3, 0.2);
    const lp = biquad('lowpass', 105, 0.6), lp2 = biquad('lowpass', 170, 0.5);
    throb.connect(lp); lp.connect(lp2);
    blimpS = spatial(lp2, 45, 1, 260);
    blimpSirenIn = ctx.createGain();
    blimpSirenS = spatial(blimpSirenIn, 50, 1, 1500);
  }

  // r7-sky — the Overhead and the sky limousines (src/monorail.js). Near a rail car: a low
  // traction hum that rises with its speed and the clack of the girder's joints (a pulse train
  // gating band-passed noise, one knock per 6 m); near a limousine: a soft turbine purr.
  // Built once here; skyListen() only places and steers them.
  const skyNoise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = skyNoise.getChannelData(0); let k = 12345; for (let i = 0; i < d.length; i++) { k = (k * 1103515245 + 12345) >>> 0; d[i] = k / 2147483648 - 1; } }
  const skyHum = ctx.createGain(), skyHumF = [];
  for (const [f, a] of [[mtof(38), 0.6], [mtof(50) * 1.004, 0.25], [mtof(57), 0.08]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = a;
    o.connect(g); g.connect(skyHum); o.start(); skyHumF.push([o, f]);
  }
  const skyClackSrc = loopSrc(skyNoise), skyClackBp = biquad('bandpass', 900, 1.4), skyGate = ctx.createGain(); skyGate.gain.value = 0;
  const skyPulse = ctx.createOscillator();
  { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) re[i] = 1; skyPulse.setPeriodicWave(ctx.createPeriodicWave(re, im)); }
  skyPulse.frequency.value = 1; skyPulse.connect(skyGate.gain); skyPulse.start();
  skyClackSrc.connect(skyClackBp); skyClackBp.connect(skyGate); skyClackSrc.start();
  const skyRailIn = ctx.createGain(), skyClackLvl = ctx.createGain(); skyClackLvl.gain.value = 0.05;
  skyHum.connect(skyRailIn); skyGate.connect(skyClackLvl); skyClackLvl.connect(skyRailIn);
  const skyRailS = spatial(skyRailIn, 22, 1, 1800);
  const skyPurr = ctx.createGain(), skyPurrO = ctx.createOscillator(), skyPurrLp = biquad('lowpass', 320, 0.7);
  skyPurrO.type = 'sawtooth'; skyPurrO.frequency.value = 58; skyPurrO.connect(skyPurrLp); skyPurrLp.connect(skyPurr); skyPurrO.start();
  const skyWhoosh = loopSrc(skyNoise), skyWhooshBp = biquad('bandpass', 1300, 0.9), skyWhooshG = ctx.createGain(); skyWhooshG.gain.value = 0.25;
  skyWhoosh.playbackRate.value = 0.83; skyWhoosh.connect(skyWhooshBp); skyWhooshBp.connect(skyWhooshG); skyWhooshG.connect(skyPurr); skyWhoosh.start();
  const skyLimoS = spatial(breathe(skyPurr, 0.7, 0.25), 14, 1, 1400);
  const skyK = { pulse: knob(skyPulse.frequency, 0.02), clack: knob(skyClackLvl.gain, 0.002) };
  const skyHumK = skyHumF.map(([o, f]) => [knob(o.frequency, 0.05), f]);
  function skyListen() {
    let n; try { n = skyNear(L.x, L.y, L.z); } catch { n = null; }
    const r = n?.rail, m = n?.limo;
    if (r && r.d < 400) {
      const run = Math.min(1, r.v / 16);
      for (const [k, f] of skyHumK) steer(k, f * (0.8 + 0.45 * run), 0.4);
      steer(skyK.pulse, Math.max(0.2, r.v / 6), 0.2);
      steer(skyK.clack, 0.12 * run, 0.3);
      place(skyRailS, r.p[0], r.p[1], r.p[2], 0.12 + 0.16 * run, 10);
    } else { steer(skyRailS.g, 0, 0.5); steer(skyRailS.wet, 0, 0.5); }
    if (m && m.d < 260) place(skyLimoS, m.p[0], m.p[1], m.p[2], 0.07 + 0.08 * Math.min(1, m.v / 10), 3);
    else { steer(skyLimoS.g, 0, 0.5); steer(skyLimoS.wet, 0, 0.5); }
  }
  // r7-sky end

  // r7-labour — the floor at work (src/labour.js, src/canal.js). Four quiet positional voices,
  // each at the nearest place of its kind (positions copied from labour.js; score.js stays
  // three-free): paternoster and bucket chains clanking, crane and winding-house winches, the
  // street traffic (hooves and iron tyres on cobbles, now and then a motorcycle's putter), and
  // water lapping in the canal. Heard on the floor only.
  const labNoise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = labNoise.getChannelData(0); let k = 777; for (let i = 0; i < d.length; i++) { k = (k * 1103515245 + 12345) >>> 0; d[i] = k / 2147483648 - 1; } }
  const labPulse = (f, sharp) => { const o = ctx.createOscillator(), n = 24, re = new Float32Array(n), im = new Float32Array(n);
    for (let i = 1; i < n; i++) re[i] = Math.pow(sharp, i); o.setPeriodicWave(ctx.createPeriodicWave(re, im)); o.frequency.value = f; o.start(); return o; };
  const labGated = (bpF, q, rate, sharp, lvl) => { const s = loopSrc(labNoise), bp = biquad('bandpass', bpF, q), g = ctx.createGain(), out = ctx.createGain();
    g.gain.value = 0; out.gain.value = lvl; s.connect(bp); bp.connect(g); labPulse(rate, sharp).connect(g.gain); g.connect(out); s.start(); return out; };
  const labChain = labGated(2300, 3, 2.1, .93, .5);                       // a car's shoe on each guide joint
  const labWinch = ctx.createGain();
  { const o = ctx.createOscillator(), lp = biquad('lowpass', 420, 1.2); o.type = 'sawtooth'; o.frequency.value = 96; o.connect(lp); breathe(lp, .09, .5).connect(labWinch); o.start();
    labGated(1500, 6, 7.5, .8, .12).connect(labWinch); }                    // the pawl ratchet
  const labStreet = ctx.createGain();
  labGated(1100, 2.5, 2.6, .9, .55).connect(labStreet);                   // hooves on setts
  { const s = loopSrc(labNoise), lp = biquad('lowpass', 260, .7), g = ctx.createGain(); g.gain.value = .5; s.playbackRate.value = .5; s.connect(lp); lp.connect(g); g.connect(labStreet); s.start(); } // iron tyres
  { const o = ctx.createOscillator(), lp = biquad('lowpass', 180, 2), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = 17; g.gain.value = .35;
    o.connect(lp); lp.connect(g); lfo(.05, .35, g.gain); g.connect(labStreet); o.start(); }   // a motorcycle, coming and going
  const labWater = ctx.createGain();
  { const s = loopSrc(labNoise), lp = biquad('lowpass', 380, .9); s.playbackRate.value = .35; s.connect(lp); breathe(lp, .23, .7).connect(labWater); s.start(); }
  const labS = { chain: spatial(labChain, 8, 1.2, 6000), winch: spatial(labWinch, 10, 1.2, 3000), street: spatial(labStreet, 9, 1.1, 4000), water: spatial(labWater, 7, 1.3, 2000) };
  const LAB_G = -325;
  const LAB_CHAIN = [[-70, LAB_G + 3, -601.3], [-150, LAB_G + 3, -495], [12, LAB_G + 3, -443], [229, LAB_G + 3, -382]];
  const LAB_WINCH = [[-40, LAB_G + 4, -610.8], [22, LAB_G + 3, -428], [244, LAB_G + 18, -385], [-150.6, LAB_G + 43, -472], [-205, LAB_G + 10, -491], [44, LAB_G + 27, -605]];
  const LAB_STREETS = [[[-164, -430], [-50, -430]], [[-164, -430], [-164, -452], [-179, -474], [-179, -540]], [[-179, -540], [200, -540]], [[-298, -606], [-88, -606]]];
  const LAB_CANAL = [[[-462, -617], [-37, -617]]];
  const labNear = (lines) => { let best = Infinity, bx = 0, bz = 0;
    for (const P of lines) for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [ex, ez] = P[i + 1], dx = ex - ax, dz = ez - az;
      const q = clamp(((L.x - ax) * dx + (L.z - az) * dz) / (dx * dx + dz * dz), 0, 1), px = ax + dx * q, pz = az + dz * q, d = (L.x - px) ** 2 + (L.z - pz) ** 2;
      if (d < best) { best = d; bx = px; bz = pz; } }
    return [bx, bz]; };
  const labPick = (pts) => { let best = Infinity, b = pts[0]; for (const p of pts) { const d = (p[0] - L.x) ** 2 + (p[1] - L.y) ** 2 + (p[2] - L.z) ** 2; if (d < best) { best = d; b = p; } } return b; };
  function labourListen() {
    const on = (1 - Math.min(1, Math.max(0, (L.y + 230) / 80))) ** 2;   // 1 below y -310, gone above -230
    if (on <= 0) { for (const k in labS) { steer(labS[k].g, 0, .5); steer(labS[k].wet, 0, .5); } return; }
    const c = labPick(LAB_CHAIN), w = labPick(LAB_WINCH), s = labNear(LAB_STREETS), q = labNear(LAB_CANAL);
    place(labS.chain, c[0], c[1], c[2], .09 * on, 3);
    place(labS.winch, w[0], w[1], w[2], .06 * on, 4);
    place(labS.street, s[0], LAB_G + .6, s[1], .07 * on, 12);
    place(labS.water, q[0], LAB_G + 1.8, q[1], .08 * on, 6);
  }
  // r7-labour end

  // Wide, slow echoes of the tune: two delay lines thrown far left and right.
  const wideSend = ctx.createGain(); wideSend.gain.value = 0;
  const wideTone = biquad('lowpass', 2400, 0.5);
  melBus.connect(wideSend); wideSend.connect(wideTone);
  for (const [d, p] of [[0.43, -0.85], [0.61, 0.85]]) {
    const dl = ctx.createDelay(1), fb = ctx.createGain(), pn = ctx.createStereoPanner();
    dl.delayTime.value = d; fb.gain.value = 0.38; pn.pan.value = p;
    wideTone.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(pn); pn.connect(musicBus);
  }

  const trainStart = ctx.currentTime;
  for (const s of [trainSrc, steamSrc, marketSrc, chasmSrc, airSrc, dripSrc, yardChatSrc, troughSrc,
    creakSrc, fireSrc, roofChatSrc, tickSrc, singSrc, galeSrc, forgeSrc, millSrc, carBedSrc, ...carS.map(c => c.src)]) s?.start(trainStart);

  const K = {
    rec: knob(recGain.gain, 0.003), recTone: knob(tone.frequency, 25), crackle: knob(crackleGain.gain, 0.003), rev: knob(revRet.gain, 0.003),
    rain: knob(rainGain.gain, .003), rainLp: knob(rainLp.frequency, 20), rainVerb: knob(rainVerb.gain, 0.002),
    wind: knob(windGain.gain, 0.002), windF: knob(windBp.frequency, 4),
    chasm: knob(chasmGain.gain, 0.002), chasmLp: knob(chasmLp.frequency, 8),
    air: knob(airGain.gain, 0.0008), airF: knob(airBp.frequency, 10),
    comp: knob(compBus.gain, 0.003), mel: knob(melBus.gain, 0.003), bass: knob(bassBus.gain, 0.003),
    brush: knob(brushBus.gain, 0.003), horn: knob(hornBus.gain, 0.003), pianoSend: knob(pianoSend.gain, 0.003),
    wide: knob(wideSend.gain, 0.002), rumble: knob(rumble.frequency, 2), cityOut: knob(cityOut.gain, 0.003),
    envTone: knob(envTone.frequency, 30), envWarm: knob(envWarm.gain, 0.05),
    floorRadio: knob(floorRadio.gain, 0.001), drip: knob(dripAmb.gain, 0.001), floorChat: knob(floorChat.gain, 0.001),
    gale: knob(galeGain.gain, 0.001), siren: knob(sirenGain.gain, 0.001), sirenLp: knob(sirenLp.frequency, 10), note: knob(noteGain.gain, 0.0004), bell: knob(bellGain.gain, 0.003),
    trim: knob(trim.gain, 0.003), strikeFar: knob(strikeFar.gain, 0.0005),
    tun: knob(tunSend.gain, 0.002), tunMusic: knob(tunMusic.gain, 0.002), carBed: knob(carBed.gain, 0.0005), // r7-roads
  };

  // ------------------------------------------------------------------ listen
  // Round 3 balance, set from offline loudness measurements (audio.mjs --r3; TECH-NOTES).
  const TRIM_FLOOR = 0.3, TRIM_UNDER = 0.1, TRIM_SKY = 0.42;
  const SIREN_LEVEL = 0.2, BLIMP_LEVEL = 0.19, STRIKE_NEAR = 0.75, STRIKE_FAR = 0.3;
  const L = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  const WX = WICK.x, WZ = WICK.z;
  // Nearest point on the bridge deck (plan view), so its lamps follow you along it.
  function onBridge(x, z) {
    let best = Infinity, bx = 0, bz = 0;
    for (let i = 0; i + 1 < MARKET_PATH.length; i++) {
      const [ax, , az] = MARKET_PATH[i], [ex, , ez] = MARKET_PATH[i + 1];
      const dx = ex - ax, dz = ez - az, q = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const px = ax + dx * q, pz = az + dz * q, d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best) { best = d; bx = px; bz = pz; }
    }
    return [bx, bz];
  }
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
    let tq; try { tq = tunnelAt(L.x, L.y, L.z); } catch { tq = { k: 0 }; }
    const tun = tq.k || 0, open = 1 - 0.85 * tun; // r7-roads: inside a road tunnel the open air falls away

    // The roof intercepts the bright wash of rain first. Let the street
    // sound swell back in slowly as the glider emerges into open air.
    const cover = clamp(num(o.cover, 0), 0, 1);
    const tau = cover > .2 ? .16 : .74;
    const yy = num(o.y, 0);
    const rainOn = clamp(num(o.rain, 1), 0, 1); // r7-polish: the page's Rain switch (eased 0..1) fades the rain out
    steer(K.rain, rainOn * (.33 - .21 * cover) * (1 - 0.4 * smooth(-215, -305, yy)) * (1 - 0.8 * smooth(250, 560, yy)) * open, tau); // r7-roads: open

    // Train
    const tx = num(o.trainX, NaN), ty = num(o.trainY, NaN), tz = num(o.trainZ, NaN);
    if (tx === tx && ty === ty && tz === tz) {
      // r7-train: the express runs a curved loop, slows for curves and stands at stations. main.js
      // sends the body's nearest point, the distance along the loop, the speed and how much of the
      // train is inside the West Tower's tunnel. Old callers (no such fields) keep the straight model.
      const vT = clamp(num(o.trainV, TRAIN_V), 0, 60), moving = smooth(0.3, 9, vT);
      const hid = clamp(num(o.trainHidden, 0), 0, 1);
      const along = num(o.trainAlong, tx * TDx + tz * TDz);
      const jump = fresh || !(Math.abs(along - tr.along - vT * dt) < 40); // wrap / resume
      tr.along = along;
      const k = clamp((L.x - tx) * TDx + (L.z - tz) * TDz, -TAIL, 0); // nearest point on a straight body
      const nx = num(o.trainNearX, tx + TDx * k), ny = num(o.trainNearY, ty), nz = num(o.trainNearZ, tz + TDz * k);
      place(trainS, nx, ny, nz, 0.34 * (0.12 + 0.88 * moving) * (1 - 0.55 * hid), 0);
      place(steamS, tx, ty + 4, tz, 0.15 * (0.55 + 0.45 * moving) * (1 - 0.8 * hid), 0);
      if (hid > 0.01) steer(trainS.lp, trainS.hiCut * (1 - 0.7 * hid) * Math.exp(-trainS.r / 420) + 180, 0.2); // in the bore: dull, boxed in
      // r7-train end
      if (jump || dt <= 0) { tr.vB = 0; tr.vL = 0; }
      else {
        const a = Math.min(1, dt / 0.3);
        tr.vB += a * (clamp((trainS.r - tr.rB) / dt, -120, 120) - tr.vB);
        tr.vL += a * (clamp((steamS.r - tr.rL) / dt, -120, 120) - tr.vL);
      }
      tr.rB = trainS.r; tr.rL = steamS.r;

      const lat = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
      const ret = along + vT * (lat - trainS.r / SOUND); // r7-train: real speed (was TRAIN_V)
      let err = (((ret / CAR) % 1) + 1) % 1 * P_CAR - (tr.est % P_CAR);
      err -= P_CAR * Math.round(err / P_CAR);
      const lim = trainS.g.v > 0.05 ? 0.035 : 0.15; // slew gently when audible
      const rate = clamp(NOM * (vT / TRAIN_V) * (1 - tr.vB / SOUND) + clamp(err / 1.2, -lim, lim), 0.2, 1.25); // r7-train: wheels slow with the train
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
    // The record opens out, grand, at the exposed high vista and closes in, darker and
    // nearer, far below; long time constants keep every change a soft cross-fade.
    // Below the abyss floor line the record sinks behind walls; above the towers it opens,
    // cold and thin, and the arrangement falls away to the tune alone.
    const vista = smooth(55, 150, L.y) * (1 - cover), under = smooth(-25, -150, L.y);
    const floor = smooth(-215, -305, L.y), sky = smooth(250, 560, L.y), lone = smooth(430, 760, L.y);
    steer(K.rec, (1 - 0.22 * p) * (0.9 + 0.1 * vista) * (1 - 0.24 * under) * (1 - 0.3 * floor), 1.8);
    steer(K.recTone, 6000 + 1600 * vista - 3300 * under - 1400 * floor, 2.2);
    steer(K.crackle, 0.5 * (1 - 0.75 * p) * (1 - 0.4 * sky), 0.7);
    steer(K.rev, 0.85 + 0.3 * p - .38 * cover + 0.25 * sky, tau);
    steer(K.comp, 1 - 0.55 * sky - 0.33 * lone, 2.4);
    steer(K.bass, 1 - 0.72 * sky - 0.24 * lone, 2.4);
    steer(K.brush, (1 - 0.85 * sky) * (1 - lone), 2.4);
    steer(K.horn, 1 - 0.6 * sky, 2.4);
    steer(K.mel, 1 + 0.22 * sky + 0.12 * lone, 2.4);
    steer(K.pianoSend, 0.38 + 0.32 * sky, 2.4);
    steer(K.wide, 0.42 * sky, 2.4);
    steer(K.rumble, 36 + 150 * sky, 2.4);

    // Market
    place(marketS, num(o.marketX, -48), num(o.marketY, -118), num(o.marketZ, -181), 0.24, 35);

    // The floor and the sky as places in their own right.
    steer(K.envTone, Math.min(16000 - 10500 * floor, 16000 - 12000 * tun), tun > 0.01 ? 0.4 : 2);
    steer(K.envWarm, 4 * floor, 2);
    steer(K.cityOut, 0.8 * (1 - 0.45 * floor), 2);
    steer(K.floorRadio, 0.05 * floor, 2);
    steer(K.drip, 0.12 * floor, 2);
    steer(K.floorChat, 0.06 * floor, 2);
    steer(K.gale, 0.12 * sky * (1 - 0.6 * cover), 2.2);
    steer(K.note, 0.02 * smooth(300, 650, L.y), 3);
    steer(K.bell, 0.55 * sky, 2.5);
    const far = smooth(-260, 420, L.y);
    steer(K.siren, SIREN_LEVEL * (1 - 0.28 * far), 2.5);
    steer(K.sirenLp, 520 + 620 * far, 2.5);
    steer(K.trim, 1 + TRIM_FLOOR * floor + TRIM_UNDER * under * (1 - floor) + TRIM_SKY * sky, 2.4);
    const reach = smooth(-170, -60, L.y) * (1 - smooth(220, 360, L.y));
    place(strikeS, LOGGIA_CLOCK[0], LOGGIA_CLOCK[1], LOGGIA_CLOCK[2], STRIKE_NEAR * reach, 6);
    steer(K.strikeFar, STRIKE_FAR * smooth(-100, -20, L.y) * (1 - smooth(170, 300, L.y)), 2.5);
    chimeClock();
    if (blimpFn && blimpS) {
      let q; try { q = blimpFn(); } catch { q = null; }
      const bx = num(q?.[0] ?? q?.x, NaN), by = num(q?.[1] ?? q?.y, NaN), bz = num(q?.[2] ?? q?.z, NaN);
      if (bx === bx && by === by && bz === bz) {
        place(blimpS, bx, by, bz, BLIMP_LEVEL, 15);
        place(blimpSirenS, bx, by - 30, bz, 0.05, 20);
      } else { steer(blimpS.g, 0, 0.5); steer(blimpS.wet, 0, 0.5); steer(blimpSirenS.g, 0, 0.5); steer(blimpSirenS.wet, 0, 0.5); }
    }
    skyListen(); // r7-sky
    labourListen(); // r7-labour

    // The Wick's places (spine.js); each speaks only near its own landing.
    const G = WICK.ground;
    place(yardChatS, WX, G + 1.6, WZ - 15, 0.2, 9);
    place(yardRadioS, WX + 3, G + 1.3, WZ - 15, 0.09, 0);
    place(troughS, WX - 9, G + 0.6, WZ - 7, 0.35, 0);
    place(ventS, WX, G + 0.8, WZ - 5.5, 0.05, 2);
    const b = onBridge(L.x, L.z);
    place(hissS, b[0], WICK.market + 1.3, b[1], 0.04, 3);
    place(creakS, b[0], WICK.market - 0.4, b[1], 0.1, 4);
    place(fireS, WX + 25.5, WICK.tallow + 1, WZ - 4, 0.14, 0);
    place(roofChatS, WX + 21, WICK.tallow + 1.6, WZ + 2, 0.13, 6);
    place(gramS, WX + 17.5, WICK.tallow + 1.2, WZ + 6, 0.05, 0);
    place(tickS, WX + 4.05, WICK.loggia + 12, WZ, 0.45, 0);
    place(singS, WX, WICK.belvedere + 3.5, WZ, 0.25, 8);

    // The Undercity's works: heard on the floor and up the lower canyon, gone by the city band.
    const works = smooth(-110, -250, L.y);
    if (forgeS) place(forgeS, FORGE[0], FORGE[1], FORGE[2], 0.5 * works, 6);
    if (millS) place(millS, WORKS[0], WORKS[1], WORKS[2], 0.3 * works, 30);

    // Height: the chasm opens below, wind and exposed rain above, air with speed.
    const depth = smooth(-30, -280, L.y), alt = smooth(-60, 190, L.y);
    steer(K.chasm, (0.05 + 0.13 * depth - 0.05 * floor + 0.03 * sky) * (1 - 0.7 * tun), 0.8);
    steer(K.chasmLp, 450 + 1100 * depth - 750 * floor - 150 * sky, 0.8);
    steer(K.rainLp, (3800 + 8000 * (1 - depth)) * (1 - .82 * cover) * (1 - 0.55 * sky) * (1 - 0.6 * tun), tau); // r7-roads: tun
    steer(K.rainVerb, rainOn * (0.03 + 0.12 * depth - 0.06 * floor), 0.8); // r7-polish: rainOn
    steer(K.wind, (0.075 + 0.11 * alt + 0.08 * sky + 0.04 * s) * (1 - .48 * cover) * (1 - 0.6 * floor) * (1 - 0.8 * tun), tau); // r7-roads: tun
    steer(K.windF, 230 + 160 * alt, 0.8);
    steer(K.air, 0.16 * Math.pow(s, 1.6) * (0.75 + 0.25 * alt), 0.25);
    steer(K.airF, 380 + 2400 * Math.pow(s, 1.3), 0.3);
    { // air.js: rush, whistle and whump (o.rush 0..1.4, o.whump 0..1, o.wake: a train's air shoving past)
      const rush = clamp(num(o.rush, 0), 0, 1.4), wk = clamp(num(o.wake, 0), 0, 1.5), wh = clamp(num(o.whump, 0), 0, 1);
      steer(airK.rush, 0.3 * Math.pow(rush, 1.4) + 0.12 * wk, rush > airK.rush.v ? 0.12 : 0.3);
      steer(airK.rushF, 320 + 1500 * Math.min(1, rush) + 260 * wk, 0.15);
      steer(airK.whistle, 0.05 * smooth(0.5, 1.2, rush), 0.25);
      steer(airK.whump, 0.9 * wh * wh, wh > 0.05 ? 0.04 : 0.25);
    }
    roads(o, tun);
  }

  // r7-roads: in a tunnel the walls answer and the outside falls away; the nearest cars pass.
  // Every change is steered (0.25-0.6 s), so portals cross-fade rather than switch.
  function roads(o, k) {
    steer(K.tun, 0.32 * k, 0.35);
    steer(K.tunMusic, 0.18 * k, 0.5);
    const clock = num(o.roadClock, tNow);
    let cars;
    try { cars = carsAt(clock, [L.x, L.y, L.z], 140); } catch { cars = []; }
    let bed = 0;
    for (const c of cars) {
      c.r = Math.hypot(c.x - L.x, c.y - L.y, c.z - L.z);
      bed += (c.type === 2 ? 2.2 : 1) * c.speed / 15 / (1 + c.r / 18);
    }
    cars.sort((a, b) => a.r - b.r);
    // In a bore traffic is loud and close; in the open it is a passing hiss below the music.
    const lift = 1 + 1.3 * k;
    steer(K.carBed, Math.min(0.08, 0.012 * bed) * lift, 0.5);
    for (let i = 0; i < carS.length; i++) {
      const S = carS[i], c = cars[i];
      if (!c) { steer(S.g, 0, 0.4); steer(S.wet, 0, 0.4); continue; }
      const vr = ((c.x - L.x) * c.vx + (c.y - L.y) * c.vy + (c.z - L.z) * c.vz) / Math.max(1, c.r); // + leaving
      steer(S.bp, clamp(S.f * (0.75 + c.speed / 40) * (1 - vr / 120), 250, 2200), 0.12);
      place(S, c.x, c.y + 0.6, c.z, (c.type === 2 ? 0.13 : 0.08) * clamp(c.speed / 14, 0.3, 1.2) * lift, 1.5);
    }
  }

  // ------------------------------------------------------------ instruments
  function hit(buf, t, rate, gain, dest) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g); g.connect(dest);
    s.onended = () => g.disconnect();
    s.start(t);
  }

  function piano(t, midi, vel, dur, dest = pianoBus) {
    const f = mtof(midi);
    const wave = midi < 54 ? wLow : midi < 73 ? wMid : wHigh;
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp((midi - 62) / 50, -0.3, 0.3);
    pan.connect(dest);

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
    amp.connect(hornBus);
    for(const source of [osc,vibrato]){source.start(t);source.stop(t+length+.6)}
    osc.onended=()=>amp.disconnect();
  }

  // A struck bell: hum, prime, minor tierce, quint, nominal and upper partials,
  // each slightly stretched and dying at its own rate.
  const BELL = [[0.5, 0.45, 1], [1, 0.55, 0.7], [1.2, 0.5, 0.55], [1.5, 0.18, 0.35], [2.003, 0.8, 0.4], [2.52, 0.22, 0.2], [3.01, 0.12, 0.12]];
  function bell(t, midi, vel, dest, pan, life) {
    const f = mtof(midi), pn = ctx.createStereoPanner();
    pn.pan.value = pan; pn.connect(dest);
    for (const [ratio, a, tau] of BELL) {
      const o = ctx.createOscillator(), g = ctx.createGain(), T60 = tau * life;
      o.frequency.value = f * ratio * (1 + (rnd() - 0.5) * 0.002);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a * vel, t + 0.004);
      g.gain.setTargetAtTime(0, t + 0.004, T60);
      o.connect(g); g.connect(pn);
      o.start(t); o.stop(t + T60 * 5 + 0.1);
      // The hum (first, longest) ends last and takes the panner with it.
      o.onended = ratio === 0.5 ? () => { g.disconnect(); pn.disconnect(); } : () => g.disconnect();
    }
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

  // ------------------------------------------------------- the Loggia clock
  // Quarter phrases in our own tune: four bells on the melody's opening rise (G, Bb, D) and the
  // tonic C, in five orders of our own. One phrase at quarter past, two at the half, three at
  // quarter to, four before the hour, timed so the first hour stroke (a low C) lands on the
  // hour; then the count, twelve-hour. Read from the player's own clock (local time).
  const Q_PHRASES = [[67, 70, 74, 72], [74, 70, 72, 67], [72, 74, 70, 67], [67, 72, 70, 74], [74, 72, 70, 67]];
  const Q_ORDER = { 1: [0], 2: [1, 2], 3: [3, 4, 0], 0: [1, 2, 3, 4] };
  const Q_STEP = 1.15, Q_PHRASE = 6.2, HOUR_LEAD = 4 * Q_PHRASE + 1.2, HOUR_STEP = 3.3;
  let wallClock = () => new Date(), struck = 0, clockCheck = 0;
  function ring(t, quarter, hour) {
    Q_ORDER[quarter].forEach((p, i) => Q_PHRASES[p].forEach((m, k) =>
      bell(t + i * Q_PHRASE + k * Q_STEP, m, k === 3 ? 0.2 : 0.17, strikeIn, 0, k === 3 ? 1.5 : 1)));
    if (quarter === 0) for (let k = 0, n = hour % 12 || 12; k < n; k++) bell(t + HOUR_LEAD + k * HOUR_STEP, 48, 0.26, strikeIn, 0, 2.4);
  }
  function chimeClock() {
    if (tNow < clockCheck) return;
    clockCheck = tNow + 0.4;
    let d; try { d = wallClock(); } catch { return; }
    const ms = d.getTime();
    if (!(ms === ms)) return;
    const next = new Date(ms - ((d.getMinutes() % 15) * 60 + d.getSeconds()) * 1000 - d.getMilliseconds() + 900000);
    const quarter = Math.round(next.getMinutes() / 15) % 4;
    const start = next.getTime() - (quarter === 0 ? HOUR_LEAD * 1000 : 0), wait = (start - ms) / 1000;
    if (start === struck || wait > 1.2 || wait < -2) return;
    struck = start;
    ring(tNow + Math.max(0.05, wait), quarter, next.getHours());
  }

  // -------------------------------------------------------------- scheduler
  let bar = 0, pass = 0, total = 0, nextT = 0;
  const ledger = []; // recent bars as scheduled: start, beat length, ritardando, bar number

  // The beat being heard now: invert each bar's T(b) = t0 + bd (b + r b^2 / 4).
  function beat() {
    if (!playing || !ledger.length) return null;
    const now = ctx.currentTime - (ctx.outputLatency || 0);
    let B = ledger[0];
    for (let i = ledger.length - 1; i >= 0; i--) if (ledger[i].t0 <= now) { B = ledger[i]; break; }
    const x = now - B.t0;
    if (x < 0) return Math.max(0, B.n * 4 + x / B.bd);
    const b = B.r ? (Math.sqrt(1 + (B.r * x) / B.bd) - 1) / (B.r / 2) : x / B.bd;
    return B.n * 4 + Math.min(4, b);
  }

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
    // Distant bells answer on the tonic and dominant, rung only on chords where a minor
    // tierce agrees. Always scheduled; position decides who hears. (The Loggia clock's old
    // three-note chime is gone: it now strikes the real hour, see "the Loggia clock".)
    const chord = B.c[0][1];
    if (sirenAt < 0) sirenAt = t0 + 14 + rnd() * 20;
    if (t0 >= sirenAt) {
      const len = 9 + rnd() * 6, pan = (rnd() * 2 - 1) * 0.8;
      if (blimpS && rnd() < 0.35) siren(t0, blimpSirenIn, len, 0);
      else siren(t0, sirenBus, len, pan);
      sirenAt = t0 + 40 + rnd() * 65;
    }
    const peal = { Cm9: [55, 60], Fm9: [60], Eb: [55], Cm69: [60] }[chord];
    if (peal && rnd() < 0.5) {
      const m = peal[(rnd() * peal.length) | 0], side = (rnd() * 2 - 1) * 0.75;
      bell(T(rnd() * 2), m, 0.32 + rnd() * 0.12, bellBus, side, 1.6);
      if (rnd() < 0.3) bell(T(2.5 + rnd()), m - 5, 0.24, bellBus, -side * 0.6, 1.8);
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
        piano(tc + k * roll, n, base + (k === ch.v.length - 1 ? 0.05 : 0) + (rnd() - 0.5) * 0.04, dur, compBus);
      });
      if (B.c.length === 1 && !B.hush && rnd() < 0.55) {
        const rb = rnd() < 0.5 ? 2.5 : 3;
        const tr = T(rb) + (rnd() - 0.5) * 0.04;
        ch.v.slice(1).forEach((n, k) => piano(tr + k * 0.02, n, 0.18 + rnd() * 0.05, T(4.2) - T(rb), compBus));
      }
    }

    // Right hand
    const up = pass % 2 === 1 && bar < 8 ? 12 : 0;
    const mScale = (up ? 0.8 : last ? 0.9 : 1) * lift;
    for (const [beat, midi, beats, vel] of B.m) {
      const tm = T(beat) + 0.025 + rnd() * 0.045 + (beats < 1 ? (rnd() - 0.5) * 0.04 : 0);
      const v = clamp(vel * mScale + (rnd() - 0.5) * 0.08, 0.2, 0.8);
      const dur = T(beat + beats) - T(beat) + 0.3;
      if (beats >= 1.5 && rnd() < 0.16) piano(tm - 0.075, midi + up - (rnd() < 0.5 ? 1 : 2), v * 0.55, 0.12, melBus);
      piano(tm, midi + up, v, dur, melBus);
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
    ledger.push({ t0, bd, r, n: total });
    if (ledger.length > 24) ledger.shift();
    total++;
    if (++bar >= BARS.length) { bar = 0; pass++; }
  }

  let timer = null, suspendTimer = null, playing = false, begun = false;

  // Round 4: three seconds of score are always scheduled ahead, so a main-thread
  // stall (shader compiles as new parts of the city come into view, GC) never
  // drains the band. The ticker runs in a tiny worker: page timers are throttled
  // to once a second (or worse) in a background window, worker timers are not.
  const AHEAD = 3.0;
  function tick() {
    const now = ctx.currentTime;
    if (!begun) { begun = true; nextT = now + 1.6; }
    if (nextT < now + 0.05) nextT = now + 0.15;
    while (nextT < now + AHEAD) scheduleBar();
  }
  let ticker = null;
  function startTicker() {
    if (ticker) return;
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),250)'], { type: 'text/javascript' }));
      const w = new Worker(url); URL.revokeObjectURL(url);
      w.onmessage = tick; ticker = { stop: () => w.terminate() };
    } catch {
      const id = setInterval(tick, 250); ticker = { stop: () => clearInterval(id) };
    }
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
      if (!timer) { fade(0.68, 2.5); tick(); startTicker(); timer = true; }
    };
    if (ctx.state === 'running') { go(); return Promise.resolve(); }
    return ctx.resume().then(go);
  }

  function pause() {
    playing = false;
    fade(0, 0.9);
    ticker?.stop(); ticker = null; timer = null;
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => { if (!playing) ctx.suspend(); }, 1000);
  }

  return { play, pause, listen, beat, setBlimp };
}
