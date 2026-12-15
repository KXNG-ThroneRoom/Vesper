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
  get S() { return (() => { const o = {}; for (const n of ['blimpS','blimpSirenS','trainS','steamS','marketS','glassS','yardChatS','yardRadioS','troughS','ventS','hissS','creakS','fireS','roofChatS','gramS','tickS','chimeS','singS'])
    try { const v = eval(n); if (v) o[n] = v } catch {} return o })() },
  get nextT() { return nextT }, set nextT(v) { nextT = v } };`)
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
    window.render = async (secs, path, seed, mute = [], blimp = null) => {
      const reseed = () => { let s = seed >>> 0
        Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
      const sr = 44100, ctx = new OfflineAudioContext(2, sr * secs, sr)
      // Deterministic: synthesize the beds on this thread (the shipped fallback path) from the seed.
      reseed(); const keep = window.Worker; window.Worker = undefined
      const samples = await window.prep(ctx)
      window.Worker = keep; reseed()
      const g = window.connectScore(ctx, samples)
      if (blimp) g.setBlimp(() => blimp)
      for (const m of mute) { if (m in g.K) g.K[m].mute = true; else if (g.S[m]) { g.S[m].g.mute = true; g.S[m].wet.mute = true } else throw Error('no layer ' + m) }
      const pose = t => { const [x, y, z] = path(t); return {x, y, z, cover: 0, rightX: 1, rightZ: 0, speed: 12, trainX: NaN, clubX: 117, clubY: 77, clubZ: -270, marketX: -48, marketY: -118, marketZ: -181} }
      g.fade(0.68, 1)
      g.nextT = 0.4
      g.listen(pose(0))
      while (g.nextT < 1.2) g.scheduleBar()
      const step = 1 / 20, snaps = [], beats = []
      ;(async () => {
        for (let i = 1; i < secs / step; i++) {
          const t = i * step
          await ctx.suspend(t)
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
      ['loggia of hours', [-66, 47, -112], {tick: ['tickS'], chime: ['chimeS']}],
      ['terrace mid', [0, 2, -10], {sirens: ['siren'], clock: ['tickS', 'chimeS'], wickAll: ['yardChatS', 'yardRadioS', 'troughS', 'ventS', 'creakS', 'hissS', 'fireS', 'roofChatS', 'gramS', 'singS'], sky: ['gale', 'note', 'bell']}],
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
} finally { await browser.close() }
