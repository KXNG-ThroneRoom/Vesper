// r5-cloth probe: build the district with cloth debug on; print per-site tallies and stats.
import * as T from 'three'
import {banners,clothPieces} from '../src/banners.js'
banners.debug=process.argv.includes('-v')
const {architecture}=await import('../src/architecture.js')
architecture(new T.Scene(),{})
console.log(JSON.stringify(banners.stats))
const k={};for(const p of clothPieces)k[p.kind]=(k[p.kind]||0)+1
console.log('pieces',clothPieces.length,JSON.stringify(k))
if(process.argv.includes('-k')){const k=process.argv[process.argv.indexOf('-k')+1];for(const p of clothPieces)if(p.kind===k)console.log(p.site,p.centre.join(','))}
