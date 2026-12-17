// Regenerate every hero mesh: node scripts/meshes/build.mjs
// Raw intermediates go to /tmp/vesper-meshes; compressed results to assets/models/.
import {build} from './lib.mjs'
import {glider} from './glider.mjs'
import {blimpParts} from './blimp.mjs'
import {cab} from './cab.mjs'
import {eagle,torchbearer} from './statuary.mjs'
import {pedestrian} from './pedestrian.mjs'

const out=[
 build('glider',glider()),
 build('blimp',blimpParts()),
 build('cab',cab()),
 build('eagle',[eagle()]),
 build('torchbearer',[torchbearer()]),
 build('pedestrian',pedestrian())
]
const total=out.reduce((s,o)=>s+o.bytes,0)
console.log(`total ${(total/1024).toFixed(1)} KB of 500 KB budget, ${out.reduce((s,o)=>s+o.tris,0)} tris`)
if(total>=500*1024){console.error('over the 500 KB budget');process.exit(1)}
