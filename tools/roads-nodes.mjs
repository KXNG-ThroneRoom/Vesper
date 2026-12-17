// List auto-fly nodes within 25 m (plan) of each road, with their heights and links.
import {autoGraph} from '../src/auto-fly.js'
import {ROADS,roadPath} from '../src/roads.js'
for(const road of ROADS){const {P}=roadPath(road);const out=[]
 for(const n of autoGraph.nodes){let best=1e9,s=0;for(const q of P){const d=Math.hypot(n.p[0]-q.p[0],n.p[2]-q.p[2]);if(d<best){best=d;s=q.s}}
  if(best<25)out.push(`${n.i}:[${n.p}] plan ${best.toFixed(0)} s${s.toFixed(0)} links ${n.links.length}`)}
 console.log(road.id,'\n  '+out.join('\n  '))}
