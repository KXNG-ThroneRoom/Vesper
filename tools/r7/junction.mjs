// r7-roads: Well Junction geometry: where the Spur leaves Meridian's deck.
import {ROADS,roadPath} from '../../src/roads-net.js'
const M=roadPath(ROADS[0]),S=roadPath(ROADS[3])
const iJ=M.at(...ROADS[0].junction.at),q=M.P[iJ]
console.log('iJ',iJ,'p',q.p.map(v=>v.toFixed(1)),'t',q.t.map(v=>v.toFixed(2)),'hl',q.hl.toFixed(2),'hr',q.hr.toFixed(2))
for(let i=0;i<40;i+=2){const p=S.P[i].p,k=M.at(p[0],p[2]),m=M.P[k],d=(p[0]-m.p[0])*m.r[0]+(p[2]-m.p[2])*m.r[2]
 console.log('spur',i,p.map(v=>v.toFixed(1)).join(','),'mer idx',k,'lateral',d.toFixed(2),'dy',(p[1]-m.p[1]).toFixed(2),'cos',(S.P[i].t[0]*m.t[0]+S.P[i].t[2]*m.t[2]).toFixed(2))}
