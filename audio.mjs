// Offline audio render of the score at chosen places and altitudes (sound team, 2026-12-15).
// Adapted from work/eye/nocturne-audio.mjs. Renders each scenario in an OfflineAudioContext
// with a seeded score, measures the settled window and prints peak / RMS / bands / width
// and the main layer gains, then a continuous floor-to-ceiling climb for smoothness.
// Usage: node audio.mjs [srcDir] [--wav]   (writes after/audio-*.wav with --wav)
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
const src = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'src')
const wav = process.argv.includes('--wav')
let js = readFileSync(resolve(src, 'score.js'), 'utf8')
const swap = (a, b) => { if (!js.includes(a)) throw Error('harness hook missing: ' + a); js = js.replace(a, b) }
swap('function connectScore(ctx, samples) {', 'window.connectScore = connectScore; function connectScore(ctx, samples) {')
swap("!o || ctx.state !== 'running'", '!o')
swap('function steer(k, v, tau) {', 'function steer(k, v, tau) { if (k.mute) v = 0;')
swap('return { play, pause, listen, beat, setBlimp };', `return { listen, fade, scheduleBar, setBlimp, beat: () => { playing = true; return beat() }, K: typeof K === 'object' ? K : {},
  get S() { return (() => { const o = {}; for (const n of ['strikeS','blimpS','blimpSirenS','trainS','steamS','marketS','glassS','yardChatS','yardRadioS','troughS','ventS','hissS','creakS','fireS','roofChatS','gramS','tickS','chimeS','singS','forgeS','millS'])
    try { const v = eval(n); if (v) o[n] = v } catch {} return o })() },
  get nextT() { return nextT }, set nextT(v) { nextT = v }, set sirenAt(v) { sirenAt = v },
  setWall(f) { try { wallClock = f } catch {} } };`)
const entry = js + `
import {prepareSamples as __prep} from './samples.js'
import {rail as __rail} from './district.js'
window.prep = ctx => __prep(ctx, __rail)
`
const bundle = await build({stdin: {contents: entry, resolveDir: src}, bundle: true, write: false})

const W = {x: -78, z: -116}
const scenes = [
  ['old-quarter floor', [-1, -318, -33]],
  ['wick-yard', [-74, -321, -128]],
  ['station under', [-10, -36, -34]],
  ['lamplighters bridge', [-71, -116, -150]],
  ['tallow roof', [-58, -79.5, -112]],
  ['terrace mid', [0, 2, -10]],
  ['loggia of hours', [-66, 47, -112]],
  ['vista 150', [30, 150, -60]],
  ['moon belvedere', [-66, 251, -110]],
  ['sky 450', [80, 450, -120]],
  ['ceiling 790', [80, 790, -120]],
]
const browser = await chromium.launch({channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required']})
try {
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('PAGE ERROR', e.message))
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().includes('local audio fallback'))) console.log('console:', m.text()) })
  await page.addScriptTag({content: bundle.outputFiles[0].text})
  await page.evaluate(() => {
    window.render = async (secs, path, seed, mute = [], blimp = null, opt = {}) => {
      let T = 0
      const reseed = () => { let s = seed >>> 0
        Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
      const sr = 44100, ctx = new OfflineAudioContext(2, sr * secs, sr)
      // Deterministic: synthesize the beds on this thread (the shipped fallback path) from the seed.
      reseed(); const keep = window.Worker; window.Worker = undefined
      const samples = await window.prep(ctx); window.lastSamples = samples
      window.Worker = keep; reseed()
      const g = window.connectScore(ctx, samples)
      if (blimp) g.setBlimp(() => typeof blimp === 'function' ? blimp(T) : blimp)
      if (opt.wall != null) g.setWall(() => new Date(opt.wall + T * 1000))
      if (opt.solo) { // keep only the named layers: silence every other bed and source
        const keep = new Set(opt.solo)
        for (const m of ['rec', 'crackle', 'rain', 'rainVerb', 'wind', 'chasm', 'air', 'gale', 'note', 'bell', 'floorRadio', 'drip', 'floorChat', 'siren', 'strikeFar', 'rainLp', 'windF'])
          if (!keep.has(m) && m in g.K) g.K[m].mute = true
        for (const [n, v] of Object.entries(g.S)) if (!keep.has(n)) { v.g.mute = true; v.wet.mute = true }
      }
      for (const m of mute) { if (m in g.K) g.K[m].mute = true; else if (g.S[m]) { g.S[m].g.mute = true; g.S[m].wet.mute = true } else throw Error('no layer ' + m) }
      const pose = t => { const [x, y, z] = path(t); return {x, y, z, cover: 0, rightX: 1, rightZ: 0, speed: 12, trainX: NaN, clubX: 117, clubY: 77, clubZ: -270, marketX: -48, marketY: -118, marketZ: -181} }
      g.fade(0.68, 1)
      g.nextT = 0.4
      if (opt.sirenAt != null) g.sirenAt = opt.sirenAt
      g.listen(pose(0))
      while (g.nextT < 1.2) g.scheduleBar()
      const step = 1 / 20, snaps = [], beats = []
      ;(async () => {
        for (let i = 1; i < secs / step; i++) {
          const t = i * step
          await ctx.suspend(t); T = t
          g.listen(pose(t))
          beats.push([t, g.beat()])
          while (g.nextT < t + 1.2) g.scheduleBar()
          if (i % 20 === 0) snaps.push(Object.fromEntries(Object.entries(g.K).map(([k, v]) => [k, v.v])))
          ctx.resume()
        }
      })()
      const buf = await ctx.startRendering()
      const K = Object.fromEntries(Object.entries(g.K).map(([k, v]) => [k, +v.v.toFixed(4)]))
      const S = Object.fromEntries(Object.entries(g.S).map(([k, v]) => [k, +v.g.v.toFixed(4)]))
      window.last = buf
      return {K, S, snaps, beats}
    }
    window.hold = () => { window.ref = [0, 1].map(k => window.last.getChannelData(k).slice()) }
    window.share = (a0, a1) => {
      const b = window.last, sr = b.sampleRate, i0 = Math.floor(a0 * sr), i1 = Math.floor(a1 * sr)
      let e = 0, d = 0
      for (let k = 0; k < 2; k++) { const p = b.getChannelData(k), r = window.ref[k]; for (let i = i0; i < i1; i++) { e += r[i] * r[i]; d += (r[i] - p[i]) ** 2 } }
      return 10 * Math.log10(d / e + 1e-12)
    }
    window.measure = (a0, a1) => {
      const b = window.last, L = b.getChannelData(0), R = b.getChannelData(1), sr = b.sampleRate
      const i0 = Math.floor(a0 * sr), i1 = Math.min(L.length, Math.floor(a1 * sr))
      const pole = f => 1 - Math.exp(-2 * Math.PI * f / sr)
      const pl = pole(250), pm = pole(2000), ph = pole(4000)
      let peak = 0, sum = 0, lo = 0, mid = 0, hi = 0, side = 0, yl = 0, ym = 0, yh = 0, hot = 0
      for (let i = i0; i < i1; i++) {
        const l = L[i], r = R[i], m = (l + r) / 2, sd = (l - r) / 2
        peak = Math.max(peak, Math.abs(l), Math.abs(r)); if (Math.abs(l) > 0.75 || Math.abs(r) > 0.75) hot++
        sum += m * m; side += sd * sd
        yl += pl * (m - yl); ym += pm * (m - ym); yh += ph * (m - yh)
        lo += yl * yl; mid += (ym - yl) ** 2; hi += (m - yh) ** 2
      }
      const n = i1 - i0, db = x => +(10 * Math.log10(x / n + 1e-12)).toFixed(1)
      return {peak: +peak.toFixed(3), rmsDb: db(sum), lowDb: db(lo), midDb: db(mid), highDb: db(hi), widthDb: +(10 * Math.log10(side / (sum + 1e-12))).toFixed(1), overShoulder: hot}
    }
    window.windows = (secs, w) => {
      const b = window.last, L = b.getChannelData(0), R = b.getChannelData(1), sr = b.sampleRate, out = []
      for (let t = 0; t + w <= secs; t += w) {
        let s = 0, pk = 0
        for (let i = Math.floor(t * sr); i < Math.floor((t + w) * sr); i++) { s += L[i] * L[i] + R[i] * R[i]; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])) }
        out.push([+(10 * Math.log10(s / (2 * w * sr) + 1e-12)).toFixed(1), +pk.toFixed(3)])
      }
      return out
    }
    // ---- round 3 analysis: K-weighted loudness (BS.1770-style), spectrum, clicks, DC, loop audit
    window.kBlocks = () => {
      const b = window.last, sr = b.sampleRate
      const bi = (b0, b1, b2, a0, a1, a2) => [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]
      const shelf = (() => { const A = Math.pow(10, 3.99984385397 / 40), w = 2 * Math.PI * 1681.9744509555319 / sr, c = Math.cos(w), al = Math.sin(w) / (2 * 0.7071752369554193), q = 2 * Math.sqrt(A) * al
        return bi(A * ((A + 1) + (A - 1) * c + q), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - q), (A + 1) - (A - 1) * c + q, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - q) })()
      const hp = (() => { const w = 2 * Math.PI * 38.13547087613982 / sr, c = Math.cos(w), al = Math.sin(w) / (2 * 0.5003270373253953)
        return bi((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al) })()
      const hop = Math.floor(0.1 * sr), nb = Math.floor(b.length / hop), e = new Float64Array(nb)
      for (let k = 0; k < 2; k++) {
        const x = b.getChannelData(k); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0
        for (let i = 0; i < nb * hop; i++) {
          const y = shelf[0] * x[i] + shelf[1] * x1 + shelf[2] * x2 - shelf[3] * y1 - shelf[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y
          const v = hp[0] * y + hp[1] * u1 + hp[2] * u2 - hp[3] * v1 - hp[4] * v2; u2 = u1; u1 = y; v2 = v1; v1 = v
          e[(i / hop) | 0] += v * v / hop
        }
      }
      window.kE = e
    }
    // Gated integrated loudness over [a0,a1): 400 ms blocks, 100 ms hop, -70 LUFS absolute and -10 LU relative gates.
    window.lufs = (a0, a1) => {
      const e = window.kE, L = z => -0.691 + 10 * Math.log10(z + 1e-12), bl = []
      for (let i = Math.round(a0 * 10); i + 4 <= Math.min(e.length, Math.round(a1 * 10)); i++) bl.push((e[i] + e[i + 1] + e[i + 2] + e[i + 3]) / 4)
      const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1)
      const g1 = bl.filter(z => L(z) > -70), g2 = g1.filter(z => L(z) > L(mean(g1)) - 10)
      let st = -99; for (let i = 0; i + 30 <= bl.length; i += 5) st = Math.max(st, L(mean(bl.slice(i, i + 30))))
      const sorted = bl.map(L).sort((p, q) => p - q)
      return {I: +L(mean(g2)).toFixed(1), M: +Math.max(...bl.map(L)).toFixed(1), S: +st.toFixed(1), lo10: +sorted[Math.floor(sorted.length * 0.1)].toFixed(1)}
    }
    // Welch spectrum of the mid signal -> band shares (dB re total) and narrow resonances.
    window.spectrum = (a0, a1) => {
      const b = window.last, sr = b.sampleRate, Lc = b.getChannelData(0), Rc = b.getChannelData(1), N = 8192, H = N / 2
      const win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)
      const P = new Float64Array(H), re = new Float64Array(N), im = new Float64Array(N); let frames = 0
      const rev = new Uint32Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let j = 0, x = i; j < 13; j++, x >>= 1) r = (r << 1) | (x & 1); rev[i] = r }
      for (let s0 = Math.floor(a0 * sr); s0 + N <= Math.min(b.length, Math.floor(a1 * sr)); s0 += H) {
        for (let i = 0; i < N; i++) { re[rev[i]] = (Lc[s0 + i] + Rc[s0 + i]) * 0.5 * win[i]; im[rev[i]] = 0 }
        for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang)
          for (let i = 0; i < N; i += len) { let cr = 1, ci = 0
            for (let j = 0; j < len / 2; j++) { const p = i + j, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr
              re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const n = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = n } } }
        for (let k = 1; k < H; k++) P[k] += re[k] * re[k] + im[k] * im[k]
        frames++
      }
      const hz = sr / N, band = (f0, f1) => { let e = 0; for (let k = Math.max(1, Math.ceil(f0 / hz)); k < Math.min(H, Math.ceil(f1 / hz)); k++) e += P[k]; return e }
      const tot = band(0, sr / 2) + 1e-30, db = e => +(10 * Math.log10(e / tot + 1e-12)).toFixed(1)
      // resonances: 1/6-octave bands against the mean of the bands an octave either side (per-Hz density)
      const fr = [], dens = []; for (let f = 50; f < 15000; f *= Math.pow(2, 1 / 6)) { const f1 = f * Math.pow(2, 1 / 6); fr.push(Math.sqrt(f * f1)); dens.push(band(f, f1) / (f1 - f)) }
      const res = []
      for (let i = 6; i < fr.length - 6; i++) { let m = 0, c = 0; for (let j = i - 6; j <= i + 6; j++) if (Math.abs(j - i) >= 3) { m += Math.log10(dens[j] + 1e-30); c++ }
        res.push([Math.round(fr[i]), +(10 * (Math.log10(dens[i] + 1e-30) - m / c)).toFixed(1)]) }
      res.sort((p, q) => q[1] - p[1])
      return {low: db(band(0, 250)), mid: db(band(250, 2000)), pres: db(band(2000, 4000)), high: db(band(4000, sr / 2)), resonances: res.slice(0, 3).map(r => r[0] + ' Hz +' + r[1] + ' dB').join(', ')}
    }
    // Plain (unweighted) level in dBFS: whole signal, and what lies under ~120 Hz (two one-pole stages).
    window.level = (a0, a1) => {
      const b = window.last, sr = b.sampleRate, Lc = b.getChannelData(0), Rc = b.getChannelData(1), p = 1 - Math.exp(-2 * Math.PI * 120 / sr)
      let y1 = 0, y2 = 0, e = 0, es = 0; const i0 = Math.floor(a0 * sr), i1 = Math.min(b.length, Math.floor(a1 * sr))
      for (let i = i0; i < i1; i++) { const m = (Lc[i] + Rc[i]) / 2; y1 += p * (m - y1); y2 += p * (y1 - y2); e += m * m; es += y2 * y2 }
      return {rms: +(10 * Math.log10(e / (i1 - i0) + 1e-12)).toFixed(1), sub: +(10 * Math.log10(es / (i1 - i0) + 1e-12)).toFixed(1)}
    }
    // Sample discontinuities and DC. A step is a first difference far above the local slew.
    window.clicks = (a0, a1) => {
      const b = window.last, sr = b.sampleRate, i0 = Math.max(2, Math.floor(a0 * sr)), i1 = Math.min(b.length, Math.floor(a1 * sr)), out = {steps: 0, worst: 0, at: [], dc: []}
      let peak = 0, hot = 0
      for (let k = 0; k < 2; k++) {
        const x = b.getChannelData(k); let dc = 0, slew = 1e-4
        for (let i = i0; i < i1; i++) {
          const d = Math.abs(x[i] - x[i - 1]), a = Math.abs(x[i]); dc += x[i]; if (a > peak) peak = a; if (a > 0.75) hot++
          if (d > 0.06 && d > 8 * slew) { out.steps++; if (out.at.length < 6) out.at.push(+(i / sr).toFixed(3)) }
          if (d > out.worst) out.worst = d
          slew += 0.002 * (d - slew)
        }
        out.dc.push(+(dc / (i1 - i0)).toExponential(1))
      }
      out.worst = +out.worst.toFixed(3); out.peak = +peak.toFixed(3); out.over075 = hot
      return out
    }
    // Loop audit on the raw beds: wrap step against the bed's own typical step, DC, and level through the crossfade.
    window.loops = () => Object.entries(window.lastSamples).filter(([n]) => !['thumpBuf', 'tapBuf', 'irBuf', 'cityIR'].includes(n)).map(([n, b]) => {
      let worst = 0, dcw = 0, dip = 0
      for (let k = 0; k < b.numberOfChannels; k++) {
        const d = b.getChannelData(k), m = d.length; let s = 0, dc = 0, e = 0, big = 0
        for (let i = 1; i < m; i++) { const q = d[i] - d[i - 1]; s += q * q; dc += d[i]; e += d[i] * d[i]; big = Math.max(big, Math.abs(q)) }
        const rms = Math.sqrt(s / m), wrap = Math.abs(d[0] - d[m - 1])
        worst = Math.max(worst, wrap / (big + 1e-12)); dcw = Math.max(dcw, Math.abs(dc / m) / (Math.sqrt(e / m) + 1e-12))
        const xf = Math.min(4096, m >> 2); let ex = 0; for (let i = xf >> 2; i < (3 * xf) >> 2; i++) ex += d[i] * d[i]
        dip = Math.min(dip, 10 * Math.log10((ex / (xf >> 1)) / (e / m) + 1e-12))
      }
      return n.replace('Buf', '') + ': wrap/maxstep ' + worst.toFixed(2) + ', dc/rms ' + dcw.toFixed(3) + ', xfade ' + dip.toFixed(1) + ' dB'
    })
    window.pcm = (t0, secs) => {
      const b = window.last, n = Math.floor(secs * b.sampleRate), out = new Int16Array(n * 2)
      for (let k = 0; k < 2; k++) { const p = b.getChannelData(k); for (let i = 0; i < n; i++) out[i * 2 + k] = Math.max(-32768, Math.min(32767, 32767 * p[Math.floor(t0 * b.sampleRate) + i])) }
      let raw = new Uint8Array(out.buffer), s = ''
      for (let i = 0; i < raw.length; i += 8192) s += String.fromCharCode(...raw.subarray(i, i + 8192))
      return btoa(s)
    }
  })
  const save = async (name, t0, secs) => {
    if (!wav) return
    mkdirSync('after', {recursive: true})
    const data = Buffer.from(await page.evaluate(([a, b]) => window.pcm(a, b), [t0, secs]), 'base64')
    const h = Buffer.alloc(44)
    h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16)
    h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(44100 * 4, 28)
    h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
    writeFileSync('after/audio-' + name.replace(/\W+/g, '-') + '.wav', Buffer.concat([h, data]))
  }
  if (process.argv.includes('--r3')) {
    // Round 3 listening set: four scenarios rendered to WAV and measured (see TECH-NOTES).
    const tag = process.argv.includes('--tag') ? process.argv[process.argv.indexOf('--tag') + 1] : 'r3'
    const wall = new Date(2026, 11, 15, 2, 59, 20).getTime() // 02:59:20 local: the quarters begin about 14 s in, the first of three hour strokes lands at 40 s
    const run = async (name, secs, body, bands, keepWav = true) => {
      const t0 = Date.now()
      await page.evaluate(body)
      const r = await page.evaluate(([secs, bands]) => { window.kBlocks(); return {all: window.lufs(2, secs), spec: window.spectrum(2, secs), clk: window.clicks(0.5, secs), bands: (bands || []).map(([n, a, b]) => [n, window.lufs(a, b), window.spectrum(a, b), window.level(a, b)])} }, [secs, bands])
      console.log(`\n${name} (${secs} s, rendered in ${((Date.now() - t0) / 1000).toFixed(0)} s)`)
      console.log(`  loudness I ${r.all.I} LUFS, max short-term ${r.all.S}, max momentary ${r.all.M}, quiet tenth ${r.all.lo10}`)
      console.log(`  peak ${r.clk.peak}, samples over 0.75: ${r.clk.over075}, DC L/R ${r.clk.dc.join(' / ')}`)
      console.log(`  spectrum low ${r.spec.low} mid ${r.spec.mid} 2-4k ${r.spec.pres} high ${r.spec.high} dB of total; peaks: ${r.spec.resonances}`)
      console.log(`  steps: ${r.clk.steps} (largest sample-to-sample jump ${r.clk.worst}${r.clk.at.length ? ', at ' + r.clk.at.join(' ') + ' s' : ''})`)
      for (const [n, l, sp, lv] of r.bands) console.log(`    ${n.padEnd(22)} I ${String(l.I).padStart(6)} LUFS  S-max ${l.S}  rms ${lv.rms} dBFS, under 120 Hz ${lv.sub}  | low ${sp.low} mid ${sp.mid} 2-4k ${sp.pres} high ${sp.high}`)
      if (wav && keepWav) await save(tag + '-' + name, 0, secs)
      return r
    }
    // 1. climb: hold on the floor, rise at 6 m/s from -318 to 800, hold. Band windows from the altitude.
    const CS = 210, yAt = t => -318 + 1118 * Math.min(1, Math.max(0, (t - 10) / 186)), tAt = y => 10 + 186 * (y + 318) / 1118
    const cb = [['depths  < -200', 2, tAt(-200)], ['market  -200..-60', tAt(-200), tAt(-60)], ['city    -60..150', tAt(-60), tAt(150)], ['upper   150..400', tAt(150), tAt(400)], ['clouds  400..600', tAt(400), tAt(600)], ['ceiling 600..800', tAt(600), CS]]
    const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : ''
    const want = n => !only || only.split(',').includes(n)
    if (want('climb')) await run('climb', CS, `window.render(${CS}, t => [-40, -318 + 1118 * Math.min(1, Math.max(0, (t - 10) / 186)), -80], 7, [], null, {sirenAt: 1e9, wall: ${wall + 600000}})`, cb)
    // the same climb without the rain and the record's surface noise (drops and pops are meant to be ticks), to count real discontinuities
    if (want('climb')) await run('climb-no-rain-or-crackle', CS, `window.render(${CS}, t => [-40, -318 + 1118 * Math.min(1, Math.max(0, (t - 10) / 186)), -80], 7, ['crackle', 'rain', 'rainLp', 'rainVerb'], null, {sirenAt: 1e9, wall: ${wall + 600000}})`, cb, false)
    if (want('climb')) console.log('  loop audit:\n    ' + (await page.evaluate(() => window.loops())).join('\n    '))
    // 2. three minutes at the Terrace (one siren falls where the score puts it).
    const thirds = [['first minute', 2, 60], ['second minute', 60, 120], ['third minute', 120, 180]]
    if (want('terrace')) await run('terrace', 180, `window.render(180, () => [0, 2, -10], 7, [], null, {wall: ${wall + 600000}})`, thirds)
    // 3. the blimp passes 45 m to the side and 10 m above at 6 m/s; closest at 40 s.
    const blimpPath = 't => [-215, 300, -640 + 6 * t]', here = '() => [-170, 290, -400]'
    const bw = [['approach 0-25 s', 2, 25], ['closest 30-50 s', 30, 50], ['leaving 55-80 s', 55, 80]]
    if (want('blimp')) await run('blimp-pass', 80, `window.render(80, ${here}, 7, [], ${blimpPath}, {sirenAt: 1e9, wall: ${wall + 600000}})`, bw)
    if (want('blimp')) await run('blimp-solo', 80, `window.render(80, ${here}, 7, [], ${blimpPath}, {sirenAt: 1e9, wall: ${wall + 600000}, solo: ['blimpS']})`, bw)
    // 4. a siren event at the Terrace (starts at the first bar after 12 s), in the mix and alone; and alone at the ceiling where it is clearest.
    const sw = [['before 2-12 s', 2, 12], ['siren 14-28 s', 14, 28], ['after 32-50 s', 32, 50]]
    if (want('siren')) await run('siren-terrace', 50, `window.render(50, () => [0, 2, -10], 7, [], null, {sirenAt: 12, wall: ${wall + 600000}})`, sw)
    if (want('siren')) await run('siren-solo-terrace', 50, `window.render(50, () => [0, 2, -10], 7, [], null, {sirenAt: 12, wall: ${wall + 600000}, solo: ['siren']})`, sw, false)
    if (want('siren')) await run('siren-solo-ceiling', 50, `window.render(50, () => [80, 790, -120], 7, [], null, {sirenAt: 12, wall: ${wall + 600000}, solo: ['siren']})`, sw, false)
    // 5. the Loggia of Hours clock: three o'clock heard at the Loggia, across the mid city, from the Terrace, and (hardly) from the Upper Reach.
    const kw = [['before 2-13 s', 2, 13], ['quarters 15-40 s', 15, 40], ['hour 40-56 s', 40, 56]]
    for (const [n, at] of [['clock-at-loggia', [-55, 43, -113]], ['clock-mid-city', [80, 60, -200]], ['clock-terrace', [0, 2, -10]], ['clock-upper-reach', [60, 300, -160]]])
      if (want('clock')) await run(n, 62, `window.render(62, () => [${at}], 7, [], null, {sirenAt: 1e9, wall: ${wall}})`, kw)
    for (const [n, at] of [['clock-solo-mid-city', [80, 60, -200]], ['clock-solo-terrace', [0, 2, -10]], ['clock-solo-upper-reach', [60, 300, -160]], ['clock-solo-depths', [-74, -300, -128]]])
      if (want('clock')) await run(n, 62, `window.render(62, () => [${at}], 7, [], null, {sirenAt: 1e9, wall: ${wall}, solo: ['strikeS', 'strikeFar']})`, kw, false)
    if (want('clock')) await run('clock-solo-loggia', 62, `window.render(62, () => [-55, 43, -113], 7, [], null, {sirenAt: 1e9, wall: ${wall}, solo: ['strikeS', 'strikeFar']})`, kw, false)
    // 6. r6-under: the Undercity works. Hold 12 s by the smithy, then rise straight up at 4 m/s to -60.
    const WS = 80, wy = t => -321 + 261 * Math.min(1, Math.max(0, (t - 12) / 65)), wt = y => 12 + 65 * (y + 321) / 261
    const ww = [['by the smithy', 2, 12], ['floor -321..-250', 12, wt(-250)], ['canyon -250..-150', wt(-250), wt(-150)], ['lower mid -150..-60', wt(-150), WS]]
    if (want('works')) await run('works', WS, `window.render(${WS}, t => [80, ${'-321 + 261 * Math.min(1, Math.max(0, (t - 12) / 65))'}, -380], 7, [], null, {sirenAt: 1e9, wall: ${wall + 600000}})`, ww)
    if (want('works')) await run('works-solo', WS, `window.render(${WS}, t => [80, ${'-321 + 261 * Math.min(1, Math.max(0, (t - 12) / 65))'}, -380], 7, [], null, {sirenAt: 1e9, wall: ${wall + 600000}, solo: ['forgeS', 'millS']})`, ww, false)
    if (want('works')) await run('rag-fair-solo', 40, `window.render(40, () => [-58, -321, -372], 7, [], null, {sirenAt: 1e9, wall: ${wall + 600000}, solo: ['forgeS', 'millS']})`, [['settled', 2, 40]], false)
    if (want('works')) await run('terrace-works-solo', 40, `window.render(40, () => [0, 2, -10], 7, [], null, {sirenAt: 1e9, wall: ${wall + 600000}, solo: ['forgeS', 'millS']})`, [['settled', 2, 40]], false)
    // 7. r7-roads: along Meridian Way through the Hotel Bore at 10 m/s (x 40 -> -200, y -145, z -302;
    // the bore runs x -19 -> -151), with the tunnel and with its acoustics muted for comparison.
    const TS = 26, tw = [['open road', 2, 5], ['mouth', 5.4, 7.4], ['inside', 8, 18], ['west alley', 20, 26]]
    if (want('tunnel')) await run('tunnel', TS, `window.render(${TS}, t => [40 - 10 * t, -145, -302], 7, [], null, {sirenAt: 1e9, wall: ${wall + 600000}})`, tw)
    if (want('tunnel')) await run('tunnel-dry', TS, `window.render(${TS}, t => [40 - 10 * t, -145, -302], 7, ['tun', 'tunMusic'], null, {sirenAt: 1e9, wall: ${wall + 600000}})`, tw, false)
  } else {
  let worst = 0
  const SECS = 26
  for (const [name, at] of process.argv.includes('--layers') ? [] : scenes) {
    const {K, S} = await page.evaluate(([secs, at]) => window.render(secs, () => at, 7), [SECS, at])
    const m = await page.evaluate(() => window.measure(12, 26))
    worst = Math.max(worst, m.peak)
    const top = Object.entries(S).filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]).map(([k, v]) => k.replace(/S$/, '') + ' ' + v).join(', ')
    const pick = ['rec', 'recTone', 'comp', 'bass', 'brush', 'mel', 'wide', 'rain', 'wind', 'gale', 'note', 'bell', 'floorRadio', 'drip', 'floorChat', 'envTone'].filter(k => k in K).map(k => k + ' ' + K[k]).join(', ')
    console.log(`\n${name} @ ${at.join(',')}\n  peak ${m.peak}  rms ${m.rmsDb} dB  low ${m.lowDb}  mid ${m.midDb}  high ${m.highDb}  side/mid ${m.widthDb} dB  >0.75: ${m.overShoulder}\n  layers: ${pick}\n  local: ${top || '-'}`)
    await save(name, 12, 8)
  }
  if (!process.argv.includes('--layers')) {
  // Continuous climb, floor to ceiling at ~16 m/s like a held lift, then back down.
  const CL = 150
  const {snaps, beats} = await page.evaluate(([secs]) => window.render(secs, t => {
    const u = t < 75 ? t / 75 : 1 - (t - 75) / 75
    return [-40, -318 + (790 + 318) * Math.min(1, Math.max(0, u)), -80]
  }, 11), [CL])
  const win = await page.evaluate(([secs]) => window.windows(secs, 2), [CL])
  worst = Math.max(worst, ...win.map(w => w[1]))
  let jump = 0
  for (const name of ['rec', 'comp', 'bass', 'wind', 'rain', 'gale', 'floorRadio', 'note', 'bell', 'envTone', 'recTone']) {
    if (!snaps[0] || !(name in snaps[0])) continue
    const vals = snaps.map(s => s[name]), span = Math.max(...vals) - Math.min(...vals) || 1
    const step = Math.max(...vals.slice(1).map((v, i) => Math.abs(v - vals[i])))
    jump = Math.max(jump, step / span)
    console.log(`  climb ${name.padEnd(10)} target path ${vals.filter((_, i) => i % 15 === 0).map(v => +v.toFixed(3)).join(' > ')}  biggest 1 s step ${(100 * step / span).toFixed(0)}% of range`)
  }
  {
    const v = beats.filter(b => b[1] != null), back = v.slice(1).filter((b, i) => b[1] < v[i][1]).length
    const rate = (v[v.length - 1][1] - v[0][1]) / (v[v.length - 1][0] - v[0][0])
    console.log(`  beat clock: ${v.length} reads, ${back} backwards steps, ${rate.toFixed(3)} beats/s (nominal ${(1 / 1.13).toFixed(3)}), ends at beat ${v[v.length - 1][1].toFixed(2)}`)
    if (back) throw Error('beat clock went backwards')
  }
  console.log('  climb rms per 2 s:', win.map(w => w[0]).join(' '))
  const d = win.slice(1).map((w, i) => Math.abs(w[0] - win[i][0]))
  console.log(`  climb biggest 2 s level change ${Math.max(...d).toFixed(1)} dB; peak ${Math.max(...win.map(w => w[1]))}`)
  await save('climb', 0, CL)
  }
  // Layer presence: energy each new layer adds to the mix where it should (and shouldn't) speak.
  if (!process.argv.includes('--quick')) {
    console.log('\nlayer share of the mix (dB relative to the whole; below -30 is inaudible)')
    const probes = [
      ['wick-yard', [-74, -321, -128], {sirens: ['siren'], radios: ['floorRadio', 'yardRadioS'], chatter: ['floorChat', 'yardChatS'], drips: ['drip', 'troughS'], steam: ['ventS']}],
      ['old-quarter floor', [-1, -318, -33], {radios: ['floorRadio', 'yardRadioS'], chatter: ['floorChat', 'yardChatS'], drips: ['drip', 'troughS']}],
      ['lamplighters bridge', [-71, -116, -150], {creak: ['creakS'], gas: ['hissS']}],
      ['tallow roof', [-58, -79.5, -112], {stove: ['fireS'], tables: ['roofChatS'], gramophone: ['gramS']}],
      ['loggia of hours', [-66, 47, -112], {tick: ['tickS'], strike: ['strikeS']}],
      ['terrace mid', [0, 2, -10], {undercity: ['forgeS', 'millS'], sirens: ['siren'], clock: ['tickS', 'strikeS'], wickAll: ['yardChatS', 'yardRadioS', 'troughS', 'ventS', 'creakS', 'hissS', 'fireS', 'roofChatS', 'gramS', 'singS'], sky: ['gale', 'note', 'bell']}],
      ['crucible works', [80, -321, -380], {forge: ['forgeS'], works: ['millS']}],
      ['rag fair', [-58, -321, -372], {forge: ['forgeS'], works: ['millS']}],
      ['above works -150', [100, -150, -400], {forge: ['forgeS'], works: ['millS']}],
      ['moon belvedere', [-66, 251, -110], {columns: ['singS']}],
      ['blimp at sky 450', [80, 450, -120], {blimp: ['blimpS', 'blimpSirenS']}, [100, 470, -90]],
      ['ceiling 790', [80, 790, -120], {sirens: ['siren'], gale: ['gale'], heldG: ['note'], bells: ['bell'], wind: ['wind']}],
    ]
    for (const [name, at, groups, blimp] of probes) {
      await page.evaluate(([at, blimp]) => window.render(40, () => at, 3, [], blimp), [at, blimp || null])
      const full = (await page.evaluate(() => { window.hold(); return window.measure(10, 40) })).rmsDb
      const parts = []
      for (const [g, mute] of Object.entries(groups)) {
        await page.evaluate(([at, mute, blimp]) => window.render(40, () => at, 3, mute, blimp), [at, mute, blimp || null])
        const share = await page.evaluate(() => window.share(10, 40))
        parts.push(`${g} ${share.toFixed(1)}`)
      }
      console.log(`  ${name.padEnd(20)} mix ${full} dB | ${parts.join(' | ')}`)
    }
  }
  console.log(`\nworst peak ${worst.toFixed(3)} (full scale 1.0, safety shoulder starts at 0.75)`)
  if (!(worst < 1)) throw Error('clipping')
  }
} finally { await browser.close() }
