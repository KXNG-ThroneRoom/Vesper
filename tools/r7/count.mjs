// r7-roads: quads in the deck batch by colour (to find what costs triangles).
import {roads} from '../../src/roads.js'
const by=new Map();let n=0
roads({quad:(a,b,c,d,col)=>{n++;by.set(col,(by.get(col)||0)+1)}})
console.log('quads',n);console.log([...by].sort((a,b)=>b[1]-a[1]).slice(0,16).map(([c,k])=>c.toString(16).padStart(6,'0')+':'+k).join(' '))
