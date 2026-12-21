import {randomSequence} from './batch.js'
import {GILT} from './gold.js'
// gold (2026-12-21): the cornices and gilt lines were one shade per tower, copper to champagne. They are
// all the one city gold now (src/gold.js), lit by angle; only the silver tower keeps its own metal.

// Long, shallow parcels on the uphill side of each cross street. Heights
// refer to the top occupied floor. Lanterns and aerials rise beyond it.
const exchange=[
 // x, z, width, depth, height, stone, cornice, floodlight
 [-365,-577,96,45,386,0x0a101a,GILT,0xac644c],
 [-241,-576,55,44,113,0x17141e,GILT,0xa9c7fb],
 [-84,-576,91,46,401,0x0b1020,GILT,0x6e98bd],
 [136,-575,69,44,236,0x191220,GILT,0xff5038],
 [276,-575,107,43,488,0x101628,0xb6c0cc,0xaccfff],
 [397,-576,73,45,196,0x1c1c28,GILT,0xfd8342],
]
const ridge=[
 [-449,-753,78,42,379],[-302,-755,70,42,225],[-165,-754,74,43,225],
 [-38,-754,52,42,113],[136,-753,70,42,262],[294,-754,85,42,181],
 [479,-753,92,42,334],
 [-507,-947,79,43,291],[-391,-947,86,44,397],[-230,-946,102,44,238],
 [-121,-948,51,41,365],[102,-947,59,41,177],[189,-948,89,42,436],
 [361,-947,106,41,345],[519,-947,74,40,400],
]

// The exchange rises abruptly along the east bound of the Crescent.
// Keep the west market open. Its skyline steps down toward the viaduct.
const needles=[
 [-66,-481,25,56,302,0x0e121e,GILT,0xb08774],
 [194,-481,37,63,452,0x121522,GILT,0x99bbfa],
 [55,-489,34,68,97,0x101624,GILT,0xff843c],
 [266,-224,50,53,306,0x161421,GILT,0xb7baff],
 [318,-163,44,49,491,0x0a0e18,GILT,0xf38246],
 [236,-110,68,60,376,0x101725,GILT,0x719fc2],
 [384,-226,63,58,564,0x101426,GILT,0xc7725c],
 [387,-118,46,54,267,0x161524,GILT,0xa48881],
 [332,-60,56,46,427,0x15111c,GILT,0x769cbf]
]

export function heights({box,quad,glow}){
 const dark=0x080a12,slate=0x27293a
 const random=randomSequence(29731)
 const lamps=[0xffd694,0xf8aa55,0xd88149,0x99afcc]
 function hall([x,z,width,depth,roof,stone=0x13141e,trim=GILT,beam],index){
   const ornate=!!beam
   // The side piers end at different floors. Leave long, quiet uprights
   // between the active bands of offices and the illuminated penthouses.
   const setback=index%3===0?[.44,.71,.91]:index%3===1?[.64,.83,.95]:[.33,.57,.82]
   const landings=[-360,...setback.map(h=>roof*h),roof]
   for(let i=0;i<4;i++){
     const lo=landings[i],hi=landings[i+1],h=hi-lo,mid=lo+h*.5
     const w=width*[1,.8,.57,.36][i],d=depth*(1-i*.14)
     box(x,mid,z,w,h,d,stone)
     box(x,hi-1,z,w+1.6,2,d+1.6,dark,true) // flush on the tier top, 1 cm over the trim: lifted (batch.js)
     box(x,hi-.27,z,w+2.2,.52,d+2.2,i===3||ornate?trim:slate)
     const faces=ornate?4:2
     for(let f=0;f<faces;f++){
       const nx=[0,x>0?-1:1,0,x>0?1:-1][f],nz=[1,0,-1,0][f]
       const span=nx?d:w,wall=(nx?w:d)*.5
       const point=(s,y,t)=>[x+nz*s+nx*(wall+t),y,z-nx*s+nz*(wall+t)]
       function panel(s,a,b,t,l,c,lit=false){
         const p=(u,y)=>point(s+u*l,y,t)
         quad(p(-.5,a),p(.5,a),p(.5,b),p(-.5,b),c,lit)
       }
       function pier(s,a,b,t,l,r,c){
         box(...point(s,(a+b)*.5,t),nx?r:l,b-a,nx?l:r,c)
       }
       const n=2*Math.floor(span/(ornate?14:23))+1,pitch=span/n
       for(let k=0;k<n;k++){
         const s=(k+.5)*pitch-span/2,outer=Math.abs(k-(n-1)*.5)
         const foot=Math.max(lo,-257),top=hi-2.2
         if(ornate){
           pier(s-pitch*.5,lo,top,.34,1.34,1.44,slate)
           panel(s,foot,top,.08,pitch*.78,dark)
           const start=i?lo+1:hi-78-outer*5
           panel(s,start,top,.18,pitch*.7,beam,-1.84+outer*.055)
           if(outer<2){
             panel(s-pitch*.5,start,top,1.1,.44,trim)
             for(const side of [-1,1]) panel(s+side*pitch*.29,top-8,top,.4,.43,trim)
           }
         }
         const rate=ornate?.165:.09
         for(let y=top-4;y>foot+1;y-=5.5){
           if(random()>rate)continue
           const col=lamps[Math.floor(random()*lamps.length)]
           panel(s,y,y+2.85,.32,Math.min(pitch*.42,2.65),col,true)
           if(ornate&&random()<.26)panel(s,y-.46,y-.15,.43,pitch*.62,trim)
         }
       }
       if(ornate){
         for(const side of [-1,1]){
           const s=side*(span*.5-.9)
           pier(s,lo,hi+4,.6,1.8,2,stone)
           pier(s,hi-6,hi+4.2,1.7,.52,.36,trim)
           pier(s,hi+4,hi+8.4,.54,.81,1.58,trim)
         }
         if(f===0&&i>0)glow(...point(0,lo+2,1.8),w*.71,beam,.18)
       }
     }
   }
   // Narrow teeth over the exchange, and a contrasting set of stepped,
   // flat radio decks on the other side of the valley.
   const w=width*.3,d=depth*.49
   if(index%3===0){
     // A copper mansard, with four pointed hoods around the aerial.
     function taper(cx,cz,y,h,a,b,ratio){
       const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
       const pt=(i,t)=>{
         const [u,v]=corners[i%4],r=t?ratio:1
         return [cx+a*u*r,y+h*t,cz+b*v*r]
       }
       for(let i=0;i<4;i++)quad(pt(i,0),pt(i+1,0),pt(i+1,1),pt(i,1),i%2?slate:stone)
     }
     taper(x,z,roof,25,w*.5,d*.5,.34)
     box(x,roof+25,z,w*.37,1.25,d*.37,trim)
     taper(x,z,roof+25,26,w*.17,d*.17,.04)
     for(const side of [-1,1])for(const back of [-1,1]){
       const cx=x+w*side*.48,cz=z+d*back*.48
       box(cx,roof+6,cz,4,15,4,slate)
       box(cx,roof+13,cz,4.6,1,4.6,trim)
       taper(cx,cz,roof+13,19,2.5,2.5,.03)
       box(cx,roof+8,cz+2.1,1.34,6,.3,GILT)
     }
   }else if(index%3===1){
     for(let k=-4;k<=4;k++){
       const h=10+(4-Math.abs(k))*(ornate?6:4)
       box(x+w*k/9,roof+h*.5,z,w/9,h,d,stone)
       box(x+w*k/9,roof+h,z,w/9+.25,1.4,d+.6,trim)
       if(ornate)box(x+w*k/9,roof+h*.5,z+d*.5,w*.038,h,.68,beam)
     }
   }else{
     for(let k=0;k<4;k++){
       const r=1-k*.21
       box(x,roof+3+k*6,z,w*r,6,d*r,stone)
       box(x,roof+5+k*6,z,w*r+1,.76,d*r+1,trim)
     }
   }
   const mast=roof+(index%3===0?77:48)
   box(x,(roof+mast)*.5,z,1.6,mast-roof,1.6,slate)
   box(x,mast,z,1.9,2.4,1.9,0xff5535)
   if(ornate)glow(x,mast,z,10,0xff4423,.62)
 }
 exchange.forEach(hall)
 ridge.forEach(hall)
 needles.forEach(hall)
}
