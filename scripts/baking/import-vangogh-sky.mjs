// Import the Colab Van Gogh sky zip and encode KTX2 textures into assets/textures/.
//
//   node scripts/baking/import-vangogh-sky.mjs ~/Downloads/vesper-vangogh-sky.zip
//
// Produces:
//   assets/textures/skyVanGogh.ktx2  (UASTC 4x4 + Zstd, sRGB, full mip chain)
//   assets/textures/skyImpasto.ktx2  (UASTC 4x4 + Zstd, linear RGBA normal + height)
//   assets/textures/cloudStudy.ktx2  (ETC1S q255, linear, drop-in stroke relief)
//   assets/textures/sky-manifest.json
import {execFileSync} from 'node:child_process'
import {copyFileSync, existsSync, mkdirSync, readFileSync, statSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {root} from './lib.mjs'

const zipArg = process.argv[2]
if (!zipArg) {
  console.error('Usage: node scripts/baking/import-vangogh-sky.mjs <path/to/vesper-vangogh-sky.zip>')
  process.exit(1)
}
const zipPath = resolve(zipArg)
if (!existsSync(zipPath)) {
  console.error('Zip not found:', zipPath)
  process.exit(1)
}

const TMP = '/tmp/vesper-baking/vangogh-sky'
const DST = join(root, 'assets/textures')
mkdirSync(TMP, {recursive: true})
mkdirSync(DST, {recursive: true})

execFileSync('unzip', ['-oq', zipPath, '-d', TMP], {stdio: 'inherit'})

for (const f of ['skyVanGogh.png', 'skyImpasto.png', 'cloudStudy.png', 'manifest.json']) {
  if (!existsSync(join(TMP, f))) {
    console.error('Missing expected file in zip:', f)
    process.exit(1)
  }
}

const manifest = JSON.parse(readFileSync(join(TMP, 'manifest.json'), 'utf8'))
console.log('Manifest:', manifest.width + 'x' + manifest.height, '| seed:', manifest.seed, '| seam MAE:', manifest.seamLRMeanAbsError)

const basisu = (args) => execFileSync('basisu', args, {stdio: ['ignore', 'ignore', 'inherit']})

// Full-colour Van Gogh sky: UASTC preserves rich impasto brushstrokes without ETC1S block artifacts
basisu([
  '-uastc', '-uastc_level', '3', '-mipmap', '-ktx2',
  '-output_file', join(DST, 'skyVanGogh.ktx2'),
  join(TMP, 'skyVanGogh.png')
])

// Brushstroke normal + height: linear UASTC so normal vectors stay crisp
basisu([
  '-uastc', '-uastc_level', '3', '-mipmap', '-mip_linear', '-linear', '-ktx2',
  '-output_file', join(DST, 'skyImpasto.ktx2'),
  join(TMP, 'skyImpasto.png')
])

// Drop-in replacement for cloudStudy.ktx2 (same contract as export-textures.mjs)
basisu([
  '-etc1s', '-q', '255', '-comp_level', '4', '-mipmap', '-mip_linear', '-linear', '-ktx2',
  '-output_file', join(DST, 'cloudStudy.ktx2'),
  join(TMP, 'cloudStudy.png')
])

copyFileSync(join(TMP, 'manifest.json'), join(DST, 'sky-manifest.json'))

for (const f of ['skyVanGogh.ktx2', 'skyImpasto.ktx2', 'cloudStudy.ktx2']) {
  const bytes = statSync(join(DST, f)).size
  console.log(`  ${f.padEnd(18)} ${(bytes / 1024).toFixed(1)} KB`)
}
console.log('Done. Drop-in cloudStudy.ktx2 is live immediately; skyVanGogh.ktx2 + skyImpasto.ktx2 are ready for paint.js.')
