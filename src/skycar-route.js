// r7-sky — sky lanes of the coachbuilt limousines (no three.js; tools and tests import it).
// Two loops in the open air on the east and north of the rich needles, 320–410 m up, each a
// drive-through circuit of landing stages: the craft sinks onto a stage's deck, settles on its
// wheels under a porte-cochère, waits, lifts and goes on.
//   Ballroom run  Solace south terrace (330) → the Cordon mast at the south-east (360) → a turn
//                 north of the Pinnacle → the Pinnacle's east terrace (400) → down past Tower 387
//   Exchange run  the Exchange's east terrace (405) → north and east behind the Exchange row →
//                 the Cordon mast at the north-east (385) → back west at 390, 50 m over the
//                 Exchange gondola's ropes
// Plans are straights and fillets like the Overhead's (src/monorail-route.js).
import {buildLoop,swing,arcAt,pointAt} from './monorail-route.js'

export const LIMO={radius:4.2,len:6.5,width:2.0,hover:.95} // hover: craft centre above a deck when settled

// Landing stages: deck rectangle (world, axis-aligned), deck top, the face it hangs off (axis, at),
// and the lane axis (0: the lane runs along x, 2: along z).
export const STAGES=[
 {name:'Solace',x0:318,x1:346,z0:-43.8,z1:-26,deck:338,face:{axis:2,at:-43.5},lane:0,stop:[330,-34]},
 {name:'Cordon south-east',x0:457,x1:477.6,z0:-124,z1:-96,deck:360,face:{axis:0,at:477.45},lane:2,stop:[467,-110]},
 {name:'Pinnacle',x0:401.7,x1:424,z0:-248,z1:-206,deck:400.25,face:{axis:0,at:402},lane:2,stop:[415,-227]},
 {name:'Exchange',x0:306.2,x1:333,z0:-588,z1:-562,deck:405.25,face:{axis:0,at:306.5},lane:2,stop:[325,-575]},
 {name:'Cordon north-east',x0:457,x1:477.6,z0:-584,z1:-556,deck:385,face:{axis:0,at:477.45},lane:2,stop:[467,-570]},
]
const S=Object.fromEntries(STAGES.map(s=>[s.name,s]))
const dockY=s=>s.deck+LIMO.hover
export const LANES=[
 {name:'Ballroom',count:3,
  corners:[[274,-34,24],[274,30,28],[467,30,26],[467,-282,24],[415,-282,24],[415,-34,28]],
  heights:[[300,-34,dockY(S.Solace)],[346,-34,dockY(S.Solace)],[274,0,334],[370,30,334],[467,-40,345],
   [467,-92,dockY(S['Cordon south-east'])],[467,-128,dockY(S['Cordon south-east'])],[467,-250,394],[440,-282,399],
   [415,-252,dockY(S.Pinnacle)],[415,-200,dockY(S.Pinnacle)],[415,-100,366],[372,-34,dockY(S.Solace)]],
  docks:[S.Solace,S['Cordon south-east'],S.Pinnacle]},
 {name:'Exchange',count:2,
  corners:[[325,-628,26],[467,-628,26],[467,-480,26],[325,-480,26]],
  heights:[[325,-560,dockY(S.Exchange)],[325,-590,dockY(S.Exchange)],[400,-628,409],[467,-600,394],
   [467,-555,dockY(S['Cordon north-east'])],[467,-585,dockY(S['Cordon north-east'])],[440,-480,390],[337,-480,392]],
  docks:[S.Exchange,S['Cordon north-east']]},
]

let cache=null
export function limoRoutes(){
 if(cache)return cache
 cache=LANES.map(l=>{
  const R=buildLoop({corners:l.corners,heights:l.heights,halts:l.docks.map(d=>({name:d.name,at:d.stop})),
   vCruise:12.5,aLat:1.9,aAcc:.8,aDec:.9,dwell:14,hold:LIMO.len})
  const sw=swing(R,{arm:7,zeta:.45,pitchK:.45,rollK:.85})
  const q=[0,0,0]
  const docked=s=>R.halts.some(h=>{let d=Math.abs(s-h.s);d=Math.min(d,R.L-d);return d<LIMO.len*1.2})
  return {...l,R,sw,L:R.L,P:R.P,docked,at:s=>pointAt(R,s,[0,0,0]),
   // table rows for src/monorail.js: time → (s/L, pitch, running), arc → (x, y, z, bank)
   time:u=>{const t=u*R.P,s=arcAt(R,t),k=Math.min(sw.pitchT.length-1,Math.floor(t/sw.dt));return[s/R.L,sw.pitchT[k],sw.runT[k],0]},
   arc:u=>{const s=u*R.L;pointAt(R,s,q);let lo=0,hi=R.n;while(hi-lo>1){const m=(lo+hi)>>1;if(R.S[m]<=s)lo=m;else hi=m}return[q[0],q[1],q[2],sw.rollS[lo]]}}
 })
 return cache
}
// Where every limousine is at clock t (sound, tests).
export function limoPositions(t){
 const out=[]
 for(const lane of limoRoutes())for(let j=0;j<lane.count;j++){const s=arcAt(lane.R,t+j/lane.count*lane.P);out.push({lane:lane.name,p:lane.at(s),s})}
 return out
}
