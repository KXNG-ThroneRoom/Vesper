import {randomSequence} from './batch.js'
import {BOUNDS} from './pilot.js' // r5-air: the cordon stands on the flight bounds

// Beyond the cross streets: the far city on both banks, composed as a skyline rather than rolled.
// Edges, 2026-12-15. Each bank has a long-wavelength profile read along its bearing from the
// district: massifs that pile up over four rows, a few giants with shoulders, and low reaches
// where the roofs sink into the fog and the ember sky comes down to the horizon. Each quarter
// keeps one silhouette worth flying toward: the Gasworks (west), the Long Bridge (east), the
// Rotunda (south-west) and the Twin Spires (south-east). Windows sit on floor lines in runs,
// and roofs are dressed because the glider now looks down on them from 820 m.
// No collision: all of this lies beyond the flight bounds. Tips stay under y 610.
export function outskirts({box,quad,glow}){
 cordon({box,glow}) // r5-air
 const rand=randomSequence(62383)
 const ink=0x0b0e19, slate=0x1c202c, umber=0x17131a, bronze=0x584237
 const warm=0xf2b263, low=0x996a43, cream=0xf6d9a0, ember=0xff572b
 const FLOOR=9, BAY=4.4, TAU=Math.PI*2
 // Bearing from the district, measured as the z where the sight line crosses the first row.
 const bearing=(x,z)=>-200+(z+200)*706/Math.abs(x)
 // [centre, half-width, gain] massifs; [from, to] low reaches; giants [bearing, row, roof, width].
 const banks={
  '-1':{massif:[[-385,70,.75],[-170,85,1.05],[215,70,.8]],reach:[[-322,-268],[20,118],[300,345]],
    giant:[[-176,1,452,92],[-118,2,384,104],[226,1,418,88],[-360,1,366,96]]},
  '1':{massif:[[-330,80,.95],[-200,45,.5],[150,62,.85],[318,48,.6]],reach:[[-128,66],[232,262]],
    giant:[[-318,1,468,96],[-262,2,372,108],[152,1,404,86],[332,2,350,90]]}
 }
 const ring=(x,z,y0,y1,r0,r1,n,c,c2=c,ph=0)=>{
   for(let i=0;i<n;i++){
     const a=ph+i/n*TAU,b=ph+(i+1)/n*TAU,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
     quad([x+ca*r0,y0,z+sa*r0],[x+cb*r0,y0,z+sb*r0],[x+cb*r1,y1,z+sb*r1],[x+ca*r1,y1,z+sa*r1],i%2?c2:c)
   }
 }
 // Lit rooms on floor lines: runs of three to nine bays, a few whole floors, the odd stair column.
 // A face is given by its fixed coordinate and the axis it runs along.
 function rooms(axis,fixed,from,to,y0,y1,runs){
   const bays=Math.floor((to-from-6)/BAY),floors=Math.floor((y1-y0)/FLOOR)
   if(bays<3||floors<2)return
   const pane=(u,y,h,c)=>axis
     ?quad([u,y,fixed],[u+2.3,y,fixed],[u+2.3,y+h,fixed],[u,y+h,fixed],c)
     :quad([fixed,y,u],[fixed,y,u+2.3],[fixed,y+h,u+2.3],[fixed,y+h,u],c)
   const left=from+(to-from-bays*BAY)/2+1
   for(let r=0;r<runs;r++){
     // Rooms gather toward the upper storeys, where the air is clear enough to live in.
     const f=Math.floor((1-rand()**1.7)*floors),y=y0+f*FLOOR+2.6
     const n=Math.min(bays,3+Math.floor(rand()*7)),start=Math.floor(rand()*(bays-n+1))
     const c=rand()>.62?warm:low
     for(let i=0;i<n;i++)if(rand()>.16)pane(left+(start+i)*BAY,y,3.4,rand()>.93?cream:c)
   }
   if(rand()>.55){ // a stair or lift lobby: one bay lit through many floors
     const bay=Math.floor(rand()*bays),f0=Math.floor(rand()*floors*.5),n=3+Math.floor(rand()*Math.min(9,floors-f0-1))
     for(let i=0;i<n;i++)pane(left+bay*BAY+.5,y0+(f0+i)*FLOOR+2.6,5.2,low)
   }
 }
 // One tower: shaft, setbacks, a crown, and a roof that reads from above.
 function tower(x,z,w,d,roof,sign,row,giant){
   const tint=giant?umber:rand()>.52?ink:slate
   box(x,(roof-368)/2,z,w,368+roof,d,tint)
   const runs=giant?16:row<2?7:4,base=Math.max(-190,roof-260)
   rooms(0,x-sign*(w/2+.6),z-d/2,z+d/2,base,roof-4,runs)
   if(row<3)for(const s of [-1,1])rooms(1,z+s*(d/2+.6),x-w/2,x+w/2,base,roof-4,giant?9:3)
   if(roof<-40){ // sunk in the fog: a flat roof with a tank and one lit skylight is all that shows
     box(x+w*.2,roof+3,z-d*.15,w*.22,6,d*.2,ink)
     if(rand()>.5)quad([x-w*.3,roof+.4,z],[x-w*.05,roof+.4,z],[x-w*.05,roof+.4,z+d*.3],[x-w*.3,roof+.4,z+d*.3],low)
     return
   }
   // Setbacks: the giants step in long, the ordinary blocks in short tiers.
   const tiers=giant?5:roof>120?3+Math.floor(rand()*2):2
   let top=roof,r=1
   for(let j=0;j<tiers;j++){
     r-=giant?.13:.15+rand()*.05
     const h=giant?(24-j*3)*(.8+.4*rand()):(8+rand()*16)*(roof>120?1.5:1)
     box(x,top+h/2,z,w*r,h,d*r,tint)
     box(x,top+.5,z,w*r+1.6,1,d*r+1.6,j%2?bronze:ink)
     if(giant||rand()>.6){ // a lit floor under each cornice: the people who live above the weather
       const y=top+h-6.5
       for(let u=-w*r/2+2;u<w*r/2-3;u+=BAY)if(rand()>.25)quad([x-sign*(w*r/2+.5),y,z+u*d/w],[x-sign*(w*r/2+.5),y,z+u*d/w+2.3],[x-sign*(w*r/2+.5),y+3.6,z+u*d/w+2.3],[x-sign*(w*r/2+.5),y+3.6,z+u*d/w],j>1?cream:warm)
     }
     top+=h
   }
   const cw=w*r,cd=d*r,style=giant?1+Math.floor(rand()*3):Math.floor(rand()*5)
   if(style===0){ // works roof: tank on legs, a stair hut, a skylight
     box(x-cw*.2,top+5,z+cd*.15,cw*.3,7,cd*.3,ink);box(x+cw*.25,top+2,z-cd*.2,cw*.2,4,cd*.25,tint)
     quad([x-cw*.1,top+.4,z-cd*.35],[x+cw*.1,top+.4,z-cd*.35],[x+cw*.1,top+.4,z-cd*.1],[x-cw*.1,top+.4,z-cd*.1],low)
   }else if(style===1){ // ziggurat, mast and beacon
     for(let j=0;j<3;j++){const q=.78-j*.24,h=cw*.16;box(x,top+h/2,z,cw*q,h,cd*q,tint);top+=h}
     const mast=Math.min(cw*(giant?.95:.7),608-top)
     box(x,top+mast/2,z,2.4,mast,2.4,ink);box(x,top+mast*.4,z,5,1.2,5,bronze)
     box(x,top+mast+1.4,z,2,2.8,2,ember)
   }else if(style===2){ // pyramid cap with a lit lantern under it
     const lh=cw*.14,ph=Math.min(cw*(giant?1.1:.8),600-top-lh)
     box(x,top+lh/2,z,cw*.72,lh,cd*.72,cream);for(const a of [-1,1])for(const b of [-1,1])box(x+a*cw*.36,top+lh/2,z+b*cd*.36,cw*.1,lh,cd*.1,ink)
     ring(x,z,top+lh,top+lh+ph,cw*.56,0,4,tint,ink,TAU/8);box(x,top+lh+.5,z,cw*.84,1,cd*.84,bronze)
     box(x,top+lh+ph+3,z,1.6,8,1.6,ink)
   }else if(style===3){ // twin fins either side of a lit slot
     const h=cw*(giant?.8:.55)
     for(const s of [-1,1])box(x,top+h/2,z+s*cd*.3,cw*.5,h,cd*.16,tint)
     box(x,top+h*.42,z,cw*.3,h*.84,cd*.3,ink);box(x-sign*cw*.16,top+h*.4,z,.6,h*.62,cd*.2,warm)
     box(x,top+h+.6,z,cw*.56,1.2,cd*.8,bronze);box(x,top+h+7,z,1.8,13,1.8,ink);box(x,top+h+14.6,z,1.8,2.4,1.8,ember)
   }else{ // octagonal lantern and spirelet: the restrained Gothic note
     const rr=Math.min(cw,cd)*.32,h=rr*1.1
     ring(x,z,top,top+h,rr,rr,8,tint,ink,TAU/16);ring(x,z,top+h*.25,top+h*.8,rr+.3,rr+.3,8,low,tint,TAU/16)
     ring(x,z,top+h,top+h+rr*3.2,rr*1.15,0,8,ink,tint,TAU/16);box(x,top+h+.4,z,rr*2.5,.8,rr*2.5,bronze)
   }
 }
 for(const sign of [-1,1]){
   const bank=banks[sign]
   const plots=[]
   for(const [b,row,roof,w] of bank.giant){
     const x=sign*(742+row*174),z=-200+(b+200)*Math.abs(x)/706
     plots.push([z,w])
     tower(x,z,w,w*.82,roof,sign,row,true)
     // Shoulders: lesser towers leaning on the giant so it rises out of a group, not a row.
     for(const s of [-1,1]){
       const sw=w*.62,sz=z+s*(w*.41+sw*.5+3)
       tower(x+sign*w*.1,sz,sw,sw*.9,roof*(.52+.16*rand()),sign,row,false)
     }
   }
   for(let row=0;row<4;row++){
     const scale=1+row*.36
     for(let z=-472;z<370+row*46;){
       const x=sign*(706+row*174+rand()*72)
       const w=(40+rand()*30)*scale,d=w*(.64+.42*rand()),b=bearing(x,z+d/2)
       let lift=0
       for(const [c,s,g] of bank.massif)lift+=g*Math.exp(-(((b-c)/s)**2))
       const reach=bank.reach.some(([a,e])=>b>a-18&&b<e+18)
       let roof=reach?-205+rand()*55:-150+(52+250*lift)*(.5+.72*rand()**1.3)+row*12
       const zc=z+d/2
       const taken=bank.giant.some(([gb,gr,,gw])=>gr===row&&Math.abs(bearing(x,zc)-gb)<(gw*1.5+w*.5)*706/Math.abs(x))
       if(!taken)tower(x,zc,w,d,roof,sign,row,false)
       // Clusters stand close; elsewhere streets open between the blocks.
       z+=d+scale*(lift>.5?5+rand()*9:14+rand()*26)
     }
   }
 }

 // ---- The Gasworks, west: three guide-framed holders in the low reach, one telescoped high.
 function holder(x,z,r,top,fill){
   const n=14,drum=-90+(top+90)*fill
   for(let i=0;i<n;i++){
     const a=i/n*TAU,b=(i+1)/n*TAU,p=(t,y,k=r)=>[x+Math.cos(t)*k,y,z+Math.sin(t)*k]
     box(x+Math.cos(a)*r,(top-368)/2,z+Math.sin(a)*r,3.2,top+368,3.2,ink)
     box(x+Math.cos(a)*r,top+2.5,z+Math.sin(a)*r,4.6,5,4.6,bronze)
     for(let y=-110,j=0;y<top-1;y+=(top+110)/4,j++){
       const y1=y+(top+110)/4
       quad(p(a,y1-2.6),p(b,y1-2.6),p(b,y1),p(a,y1),ink)          // ring girder
       quad(p(a,y),p(a,y+2),p(b,y1),p(b,y1-2),j%2?slate:ink)       // lattice, one diagonal each way
       quad(p(b,y),p(b,y+2),p(a,y1),p(a,y1-2),j%2?ink:slate)
     }
   }
   ring(x,z,-368,drum,r-5,r-5,28,slate,umber)
   ring(x,z,drum,drum+r*.16,r-5,0,28,umber,slate)
   ring(x,z,drum-7,drum-3.4,r-4.8,r-4.8,28,low,slate)             // inspection gallery lamps
   box(x,drum+r*.16+2,z,3,6,3,ember)
 }
 holder(-812,-134,74,128,.82);holder(-968,-52,88,150,.42);holder(-838,34,58,96,.6)
 // works chimney with a banked glow at its lip
 ring(-900,-210,-368,232,11,6.5,10,umber,ink);ring(-900,-210,232,238,7.4,7.4,10,bronze);ring(-900,-210,222,230,6.8,6.6,10,ember,low)

 // ---- The Long Bridge, east: two portal pylons and a lamp-lit deck across the low reach.
 {
   const x=842,z0=-262,z1=118,deck=64,tip=318,half=13
   const cable=t=>deck+16+(tip-22-deck-16)*(2*t-1)**2
   for(const z of [z0,z1]){
     for(const s of [-1,1]){
       box(x+s*half,(tip-368)/2,z,7,tip+368,11,umber)
       box(x+s*half,tip+6,z,4.4,12,6,ink);box(x+s*half,tip+13.5,z,2,3,2,ember)
     }
     for(const y of [deck-9,deck+70,tip-52,tip-8])box(x,y,z,half*2+7,y>deck?9:12,9,y>deck?ink:umber)
     box(x,tip-30,z,half*2-7,34,1,low)                               // lit portal glass under the top tie
     // back stays running down into the fog beyond each pylon
     const out=z===z0?-1:1
     for(const s of [-1,1])quad([x+s*half,tip-22,z],[x+s*half,tip-19.4,z],[x+s*half,deck-40,z+out*96],[x+s*half,deck-42.6,z+out*96],ink)
   }
   box(x,deck,(z0+z1)/2,half*2+5,5,z1-z0+190,umber);box(x,deck-5.5,(z0+z1)/2,half*2-6,6,z1-z0+190,ink)
   const N=38
   for(let i=0;i<N;i++){
     const a=i/N,b=(i+1)/N,za=z0+(z1-z0)*a,zb=z0+(z1-z0)*b
     for(const s of [-1,1]){
       quad([x+s*half,cable(a),za],[x+s*half,cable(a)+2.4,za],[x+s*half,cable(b)+2.4,zb],[x+s*half,cable(b),zb],ink)
       if(i%2)quad([x+s*half,deck,za],[x+s*half,deck,za+.9],[x+s*half,cable(a),za+.9],[x+s*half,cable(a),za],slate)
     }
   }
   // deck lamps in pairs, seen as a dotted amber line from the district and from above
   for(let z=z0-88;z<=z1+88;z+=12.5)for(const s of [-1,1]){
     box(x+s*(half+1),deck+6,z,.9,7,.9,ink);box(x+s*(half+1),deck+10.4,z,2,1.8,2,low)   // dim, so the tram is the brightest thing on the bridge
   }
   // the lit parapet: one unbroken amber thread from bank to bank
   for(const s of [-1,1])box(x+s*(half+2.6),deck+3.3,(z0+z1)/2,.5,.9,z1-z0+176,low)
 }

 // ---- The Rotunda, south-west: a domed hall on a lit drum, with its lantern and needle.
 {
   const x=-884,z=266,r=62,y=118,n=20
   box(x,(y-60-368)/2,z,r*2.5,368+y-60,r*2.5,umber);box(x,y-59,z,r*2.5+4,2,r*2.5+4,bronze)
   for(const a of [-1,1])for(const b of [-1,1]){box(x+a*r*1.05,y-34,z+b*r*1.05,r*.34,52,r*.34,ink);ring(x+a*r*1.05,z+b*r*1.05,y-8,y+22,r*.2,0,4,ink,umber,TAU/8)}
   ring(x,z,y-60,y,r,r,n,umber,ink);ring(x,z,y-34,y-10,r+.5,r+.5,n*2,warm,umber)   // arcade of tall lit windows
   ring(x,z,y,y+5,r+3,r+3,n,bronze,ink);ring(x,z,y+5,y+5,r+3,r*.9,n,ink)
   let r0=r*.92,y0=y+5
   for(let k=1;k<=6;k++){ // ribbed dome in six courses
     const t=k/6*Math.PI/2*.94,r1=r*.92*Math.cos(t),y1=y+5+r*.86*Math.sin(t)
     ring(x,z,y0,y1,r0,r1,n,slate,umber);r0=r1;y0=y1
   }
   ring(x,z,y0,y0+13,r0,r0,10,cream,ink);ring(x,z,y0+13,y0+34,r0*1.2,0,10,ink,umber)
   box(x,y0+44,z,1.6,22,1.6,ink);box(x,y0+56,z,2,2.6,2,ember)
 }

 // ---- The Twin Spires, south-east: two slender steeples over a gable with a lit rose.
 {
   const x=872,z=292,sp=31,y=92,tip=396
   box(x,(y-368)/2,z,60,368+y,sp*2+28,umber)
   for(const s of [-1,1]){
     const zz=z+s*sp
     box(x,(y+96-368)/2,zz,24,368+y+96,24,ink)
     for(const j of [0,1,2])box(x-12.4,y+14+j*27,zz,.6,17,3.4,j===2?cream:low)       // belfry lights, one over another
     for(const a of [-1,1])for(const b of [-1,1])ring(x+a*10.5,zz+b*10.5,y+96,y+134,3.4,0,4,ink,umber,TAU/8)
     ring(x,zz,y+96,y+110,13.5,10.5,8,umber,ink,TAU/16);ring(x,zz,y+110,tip,10.5,0,8,ink,umber,TAU/16)
     box(x,tip+1,zz,1.4,5,1.4,ember)
   }
   // nave gable between the towers, rose window toward the district
   quad([x-30,y,z-sp+12],[x-30,y,z+sp-12],[x-30,y+38,z],[x-30,y+38,z],umber)
   for(let i=0;i<12;i++){
     const a=i/12*TAU,b=(i+.62)/12*TAU,q=(t,k)=>[x-30.6,y+15+Math.sin(t)*k,z+Math.cos(t)*k]
     quad(q(a,3.2),q(b,3.2),q(b,10.5),q(a,10.5),i%3?warm:cream)
   }
   for(let u=-22;u<=22;u+=8.8)box(x-30.4,y-30,z+u,.6,24,3,low)                        // lancets below the rose
 }
}

// ---- The Cordon (r5-air, 2026-12-17): beacon masts standing just outside the flight bounds
// (BOUNDS in src/pilot.js), so the soft wall the glider meets is a line you can see: slender
// Deco mooring masts from the floor to above the cloud deck, ringed with red warning lamps at
// every gallery and a lantern and needle at the top. Beyond them the air thickens into the veil
// (busOut in src/bus.js) and the outskirts fall back as flat silhouettes. From above the deck their
// lanterns and needles ring the district. Sites were checked against the collision columns: none
// stands in or against a modelled tower. No collision (added after createWorld, outside the bounds).
function cordon({box,glow}){
 const [[x0,x1],,[z0,z1]]=BOUNDS,out=32
 const W=x0-out,E=x1+out,N=z0-out,S=z1+out
 const sites=[[W,N],[E,N],[W,S],[E,S],
   [W,-620],[W,-380],[W,-140],[E,-570],[E,-330],[E,-110],[-130,N],[100,N],[330,N]]
 const ink=0x0b0e19,umber=0x17131a,bronze=0x6a4a36,red=0xff3919,lantern=0xf6d9a0
 for(const [x,z] of sites){
  const corner=(x===W||x===E)&&(z===N||z===S),s=corner?1.6:1.3
  box(x,(380-330)/2,z,7*s,710,7*s,umber)                       // shaft, floor to the upper gallery
  for(const a of [-1,1])for(const b of [-1,1])box(x+a*3.1*s,(380-330)/2,z+b*3.1*s,1.4,710,1.4,ink) // corner reeds
  box(x,425,z,5*s,90,5*s,umber)                                 // the upper shaft, stepped in
  // A lit slot runs up each face that looks into the district: a thread of lamplight from the
  // floor to the deck, so the cordon reads as a line of light towers from anywhere inside.
  const faces=[]
  if(x===W)faces.push([1,0]);if(x===E)faces.push([-1,0]);if(z===N)faces.push([0,1]);if(z===S)faces.push([0,-1])
  for(const [fx,fz] of faces)for(const [y0,y1] of [[-310,-205],[-195,-65],[-55,75],[85,215],[225,345]]){
   const h=y1-y0,o=3.5*s+.3
   box(x+fx*o,(y0+y1)/2,z+fz*o,fx?.4:1.8,h,fz?.4:1.8,lantern)
   glow(x+fx*(o+2),(y0+y1)/2,z+fz*(o+2),22,0xffb361,.3)
  }
  // Galleries: a bronze ring and a red lamp at each corner; the lamps keep the line legible
  // from the floor to the deck, the galleries step the shaft down in scale as it rises.
  for(const y of [-200,-60,80,220,350,468]){
   const r=(y>380?3.2:4.4)*s
   box(x,y,z,2*r+1.6,1.4,2*r+1.6,bronze)
   for(const a of [-1,1])for(const b of [-1,1])box(x+a*r,y+1.6,z+b*r,1.1,1.6,1.1,red)
   // The halo hangs off the inner face, so the shaft never swallows it.
   for(const [fx,fz] of faces)glow(x+fx*(r+2.5),y+2,z+fz*(r+2.5),corner?34:28,red,1.5)
  }
  // Lantern, stepped cap and needle above the cloud deck.
  box(x,476,z,6*s,1,6*s,bronze)
  box(x,481,z,3.6*s,9,3.6*s,lantern)
  for(const a of [-1,1])for(const b of [-1,1])box(x+a*1.8*s,481,z+b*1.8*s,.7,9,.7,ink)
  box(x,486.5,z,5.4*s,1.2,5.4*s,bronze)
  box(x,489,z,3.4*s,3.6,3.4*s,umber);box(x,492.5,z,2*s,3.4,2*s,umber)
  box(x,507,z,.8,26,.8,ink)
  box(x,521,z,1.6,2.2,1.6,red)
  glow(x,481,z,16*s,0xffc27a,.55)
  glow(x,521.5,z,corner?22:17,red,1)
 }
}

// ---- The bridge tram (Edges, 2026-12-15): three lit cars that cross the Long Bridge and come back,
// slowly, on the scene clock. Boxes only, so it costs one draw call; architecture.js moves the
// batch along z with tramRide(). Local origin is the middle of the train at rail level.
export const tramAt=[842-6,66.5,-72]
export function bridgeTram({box}){
 // Drawn large for the distance: 19 m cars, a tall band of lit glass, a lit clerestory for the view from above.
 for(const k of [-1,0,1]){
   const z=k*20
   box(0,3.8,z,5.6,6.4,19,0x1a1012);box(0,4.6,z,5.8,3.6,17.6,0xffe2b0)
   for(const j of [-1,1])box(0,4.6,z+j*5.9,5.9,3.7,.5,0x1a1012)
   box(0,7.4,z,4.8,.8,18.2,0x0b0e19);box(0,8.5,z,1.5,1.5,15,0xffe2b0);box(0,9.4,z,2,.3,15.6,0x0b0e19)
   box(0,.6,z,4.2,1,14,0x0b0e19)
 }
 for(const s of [-1,1])box(0,2.6,s*29.7,2.2,1.8,.6,0xfff0cf)
}
// Out and back in 300 s (about 3.4 m/s), easing to a stop in the fog at each bank.
export function tramRide(clock){
 const t=(clock/300)%1,u=t<.5?t*2:2-t*2
 return (u*u*(3-2*u)-.5)*500
}
