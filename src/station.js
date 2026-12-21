// Meridian interchange. The paving at the lookout is the roof of a public lift hall.
// Passengers cross the gorge at -53. The last car continues down to the old quarter.
import {GILT} from './gold.js' // the one city gold
export function station({box,quad,glow}){
 const ink=0x090b14,stone=0x1e2332,blue=0x313e50,verdigris=0x1c3844
 const brass=0xa16539,gilt=GILT,opal=0xffdb89,wine=0x601925,neon=0xe84523
 const pi=Math.PI
 const face=(x,y,z,w,h,c,light=false)=>quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],
     [x+w/2,y+h/2,z],[x-w/2,y+h/2,z],c,light)
 // Broken stepped ribs, dark enamel and a warm edge along the roof.
 for(const [h,w,d,c] of [[-1.88,36.6,16.6,brass],[-2.29,37,17,ink],[-2.62,37.2,17.2,gilt],
   [-2.99,37,17,ink],[-3.42,36.8,16.8,blue]])box(0,h,4.44,w,.32,d,c)
 for(const s of [-1,1]){
   for(let k=0;k<5;k++){
     const x=s*(10.3+k*1.65),top=-4.1-k*.85
     box(x,top-22,-4.04,1.46,44,1.4,stone)
     box(x,top-22,-4.88,.9,44,.35,ink)
     box(x+s*.55,top-22,-4.8,.12,44,.18,brass)
     box(x,top-6,-5.08,.31,10,.1,k%2?0x932822:neon)
     box(x,top-1,-5.12,.58,.24,.13,opal)
     face(x,top-16,-5.11,1.15,21,0xf64324,-1.8)
     glow(x,top-10,-5.4,6,neon,.39)
   }
   // Service lifts, landings and illuminated cars in the lower shadows.
   for(const x of [s*7,s*13]){
     box(x,-167,-4.1,4,231,1.4,ink)
     for(const k of [-1,1]){
       box(x+k*1.92,-167,-5,.31,231,1,blue)
       box(x+k*1.75,-167,-5.52,.08,231,.09,brass)
     }
     for(let k=0;k<28;k++){
       const y=-61-k*8
       box(x,y,-4.98,3.8,.42,.34,stone)
       box(x,y+.36,-5.11,1.66,.17,.17,k%4===0?opal:brass)
       if((k+Math.floor(x))%9===0){
         box(x,y+2.6,-5.26,3.1,4.4,1.1,verdigris)
         for(let f=-1;f<=1;f++)face(x+f*.9,y+2.9,-5.84,.73,2.1,opal,true)
         box(x,y+4.85,-5.32,3.17,.27,1.21,gilt)
         glow(x,y+3,-6.2,8,0xff842f,.59)
       }
     }
   }
 }
 // Radiating opaline dial, glass facets set between concentric metal bands.
 const point=(angle,r,z,offset=0)=>[r*Math.sin(angle)-offset*Math.cos(angle),
   -14.6+r*Math.cos(angle)+offset*Math.sin(angle),z]
 for(let i=0;i<60;i++){
   const a=i*pi/30,b=(i+1)*pi/30
   for(const [r,d,R,D,c] of [[0,-5.29,4.35,-5.29,0xab6634],[4.35,-5.29,4.48,-5.29,brass],
    [4.48,-5.29,7.45,-5.29,0xe1ae62],[7.45,-5.29,7.7,-5.42,ink],[7.7,-5.42,7.94,-5.6,gilt],
    [7.94,-5.6,8.68,-5.76,ink],[8.68,-5.76,8.86,-5.66,brass],[8.86,-5.66,9.52,-3.51,stone]]){
     quad(point(a,r,d),point(b,r,d),point(b,R,D),point(a,R,D),c)
   }
   const w=i%5?.055:.23,l=i%5?6.96:5.37
   quad(point(a,l,-5.37,-w),point(a,l,-5.37,w),point(a,7.47,-5.37,w),point(a,7.47,-5.37,-w),ink)
   if(i%5===0){
     quad(point(a,.65,-5.31),point(a,4,-5.31,.6),point(a,4.4,-5.31),point(a,4,-5.31,-.6),0xdb9650)
     box(...point(a,8.28,-5.71),.22,.22,.26,opal)
   }
 }
 for(const [a,r,w,z] of [[-pi*.37,4.81,.58,-5.5],[pi*.31,6.76,.45,-5.57]]){
   quad(point(a,-1.56,z),point(a,2,z,w),point(a,r,z),point(a,2,z,-w),ink)
 }
 box(0,-14.6,-5.7,.72,.72,.19,ink)
 glow(0,-14.6,-6,24,0xff8430,.17)
 // Tall waiting room with a fanlight and recessed ticket windows.
 for(let i=-6;i<=6;i++){
   const x=i*1.42,h=14-.16*i*i
   face(x,-40+h/2,-3.64,1.34,h,i%3===0?0xffc670:0xd97535,true)
   box(x-.71,-40+h/2,-3.99,.16,h+.5,.65,brass)
   box(x,-40+h,-3.99,1.47,.28,.61,gilt)
   for(let k=0;k<4;k++)box(x,-40+h*(k+1)/5,-3.82,1.4,.09,.18,ink)
   face(x,-47.6,-3.69,1.21,7.49,i%2?opal:0xbc6333,true)
   box(x-.71,-47.6,-4,.2,7.88,.78,ink)
 }
 for(const [y,w,d,c] of [[-41,23,5,stone],[-41.5,24,5.6,neon],[-42,25,6,ink],[-42.4,25,6,gilt],
   [-43,23,5,wine],[-52.8,41,10,blue],[-53.22,42,10.4,gilt],[-53.6,42,10.4,ink],[-54.42,41,10,stone]]){
   box(0,y,-3.15-d/2,w,.52,d,c)
 }
 for(let i=-4;i<=4;i++){
   box(i*2.47,-42.98,-6.12,1.82,.13,2.1,opal)
   glow(i*2.47,-43.2,-7.35,6,0xff782b,.4)
 }
 for(let i=-24;i<=24;i++)box(i*.85,-51.82,-13.11,.07,1.6,.08,brass)
 box(0,-51,-13.11,41,.11,.12,gilt)
 for(const s of [-1,1]){
   for(let i=0;i<7;i++)box(s*15,-55.3-i*1.1,-8+i*.61,2.4,1.12,9.4-i*1.19,stone)
   // Ticket lanterns hung on bronze brackets.
   for(const x of [s*9,s*16]){
     box(x,-49,-9,.15,7.2,.15,brass)
     box(x,-45.9,-9,1.52,.14,.14,brass)
     for(const i of [-1,1]){
       box(x+i*.62,-46.55,-9,.46,1.23,.46,opal)
       box(x+i*.62,-47.21,-9,.52,.12,.52,ink)
       glow(x+i*.62,-46.55,-9.4,4.2,0xff7e21,.69)
     }
   }
   // Short transfers to the neighbouring towers, enclosed in amber glass.
   box(s*30,-53.3,-10.1,23,1.22,5.9,ink)
   box(s*30,-47.8,-10.1,23,.6,5.8,blue)
   for(let i=0;i<13;i++){
     const x=s*(20+i*1.7)
     box(x,-50.3,-10.1,.18,5.2,5.75,verdigris)
     for(const z of [-12.6,-7.6])face(x+s*.85,-50.4,z,1.48,3.9,i%4?0xcb7435:opal,true)
   }
   box(s*35,-53,-18,6.4,1,17,stone)
   for(const side of [-1,1])box(s*35+side*3.1,-51.86,-18,.15,1.4,17,brass)
 }

 // Figures cluster under the awning, with fractured streaks of its light on wet paving.
 for(let i=-10;i<=10;i++){
   const x=i*.95,len=3.2+1.6*Math.cos(i*4.3)
   for(let k=0;k<5;k++){
     const z=-4-len*k/4.5
     box(x,-52.518,z,.52+.18*Math.sin(i+k),.02,len/5.6,k===0?brass:0x693b29)
   }
 }
 for(const [x,z,c] of [[-6.8,-8,ink],[-5.9,-8.4,wine],[-5.2,-7.8,ink],[.4,-6.4,ink],[4,-10,blue],[4.7,-10,ink],[12,-9,ink]]){
   for(const i of [-1,1])box(x+.11*i,-52.19,z,.14,.7,.16,ink)
   box(x,-51.52,z,.46,1.02,.35,c)
   box(x,-50.88,z,.28,.31,.28,ink)
   box(x,-50.79,z,.52,.052,.43,ink)
   box(x+.4,-52.14,z,.36,.49,.23,0x532e23)
 }
 // Intermediate stops. Darkness between them keeps the descent legible.
 for(const [y,w] of [[-93,17],[-157,15],[-221,13],[-269,11]]){
   box(0,y-.6,-5.95,w*2,1.2,5.8,stone)
   box(0,y+.05,-8.91,w*2,.12,.21,brass)
   box(0,y+4.29,-5.6,w*2,.48,5.2,ink)
   for(let x=-w+1;x<w;x+=2){
     box(x,y+2,-7.74,.18,4,.26,verdigris)
     face(x,y+2.11,-5.98,1.57,3.66,(x+y)%5?0x955437:opal,true)
     if(x%6===0){
       box(x,y+3.4,-8.13,.32,1.19,.32,opal)
       glow(x,y+3.4,-8.4,5,0xff9b43,.5)
     }
   }
   box(0,y+1.21,-8.91,w*2,.08,.08,brass)
   for(let x=-w;x<=w;x++)box(x,y+.61,-8.91,.07,1.2,.08,ink)
 }
}
