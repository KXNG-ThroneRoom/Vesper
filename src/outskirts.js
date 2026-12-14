import {randomSequence} from './batch.js'

// Beyond the cross streets: distant, stepped silhouettes on both banks.
// Shallow layers of staggered roofs break the boundary between stone and fog.
export function outskirts({box,quad}){
 const rand=randomSequence(62383)
 const ink=0x0b0e19, slate=0x1c202c, bronze=0x584237
 for(const sign of [-1,1]){
   for(let row=0;row<4;row++){
     const scale=1+row*.36
     for(let z=-472;z<370;){
       const x=sign*(706+row*174+rand()*72)
       const w=(43+rand()*26)*scale,d=w*(.64+.42*rand())
       const high=rand()>.72
       let roof=(high?98:-144)+rand()**1.55*193+row*11
       const tint=rand()>.52?ink:slate
       box(x,(roof-368)/2,z,w,368+roof,d,tint)
       // Amber windows at irregular intervals on the side facing the canyon.
       const face=x-sign*(w/2+.6)
       for(let j=0;j<22;j++){
         const a=z+d*(Math.floor(rand()*8)-3.5)/9
         const y=roof-8-8*Math.floor(rand()*Math.max(1,(roof+195)/8))
         const c=rand()>.66?0xf2b263:0x996a43
         quad([face,y,a],[face,y,a+2.4],[face,y+3,a+2.4],[face,y+3,a],c)
       }
       const tiers=high?4:2
       for(let j=0;j<tiers;j++){
         const r=.79-j*.17,h=6+rand()*14
         box(x,roof+h/2,z,w*r,h,d*r,tint)
         box(x,roof+.34,z,w*r+1,.72,d*r+1,j===1?bronze:ink)
         roof+=h
       }
       if(high){
         for(const k of [-1,0,1]){
           const h=w*(k===0?.55:.2)
           box(x,roof+h/2,z+k*.1*d,3,h,3,ink)
         }
         box(x,roof+w*.55,z,1.8,2.8,1.8,0xff572b)
       }
       z+=d+scale*(11+rand()*20)
     }
   }
 }
}
