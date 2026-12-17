// r6-civic: posed views along the guided night-flight circuit (approximate chase camera: 9 m behind,
// 2.5 m above, looking 30 m ahead), for tools/shot.mjs.   node tools/civic-route-views.mjs <out.json> t1,t2,... [prefix]
import {writeFileSync} from 'node:fs'
import {nightFlight} from '../src/night-flight.js'
const [out,times,prefix='route']=process.argv.slice(2),want=times.split(',').map(Number)
const g=nightFlight(),views=[];let t=0
for(let i=0;i<1400&&views.length<want.length;i++){const s=g(.05);t+=.05
 for(const w of want)if(Math.abs(t-w)<.026){const p=s.point,hx=-Math.sin(s.yaw),hz=-Math.cos(s.yaw)
  views.push({name:`${prefix}${w}`,eye:[p.x-hx*9,p.y+2.5,p.z-hz*9],at:[p.x+hx*30,p.y+2.5*0+Math.sin(s.pitch)*30,p.z+hz*30],clock:20+w})}}
writeFileSync(out,JSON.stringify(views,null,1));console.log(views.length,'views')
