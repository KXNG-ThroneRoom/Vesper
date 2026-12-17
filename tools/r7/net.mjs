// r7-roads: network stats (routes, periods, cars, crossings, timetable time).
import {network,ROADS,roadPath,BORES,TRACKS} from '../../src/roads-net.js'
const t0=performance.now()
const {routes,cars,cross,ms}=network()
console.log('timetable ms',ms.toFixed(1),'total',(performance.now()-t0).toFixed(1))
for(const r of ROADS){const p=roadPath(r);console.log(r.id,'L',p.L.toFixed(0),'bores',p.bores.map(b=>b.join('-')).join(' '),'far',JSON.stringify(p.far))}
console.log('bores',BORES.map(b=>`${b.name}${b.far?'(far)':''} ${(b.hl*2).toFixed(0)}m @${b.c.map(v=>v.toFixed(0))}`).join(' | '))
for(const [i,r] of routes.entries())console.log(r.name.padEnd(10),'vis',(r.TM[r.TM.length-1]).toFixed(0),'T',r.T,'k',r.k,'cars',cars.filter(c=>c.route===i).length,'stops',r.stops.map(s=>s[1]).join(''),'cross',r.crossUses.length)
console.log('cars',cars.length,'crossings',cross.length,'tracks',TRACKS.length)
