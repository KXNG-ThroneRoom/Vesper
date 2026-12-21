// The Lyric, a dance hall facing the bend above the rail viaduct. A pair of
// warm bow windows and a single blade of hand-bent glass against green enamel.
// Local +Z points out of the façade. Attachment is in the district layout.
import {GILT} from './gold.js' // the one city gold
export function lyric({box,quad,glow}){
 const ink=0x0c0b14,enamel=0x102629,red=0xff472c,gold=GILT,cream=0xffdf90
 const bronze=0x754729,wine=0x4a131c
 const line=(x,y,z,a,b,c,w,tint)=>{
  const dx=a-x,dy=b-y,s=w*.5/Math.hypot(dx,dy),u=-dy*s,v=dx*s
  quad([x+u,y+v,z],[x-u,y-v,z],[a-u,b-v,c],[a+u,b+v,c],tint)
 }
 const letters={
   L:[[[-1.7,3],[-1.7,-3],[1.7,-3]]],
   Y:[[[-2,3],[0,.24],[2,3]],[[0,.24],[0,-3]]],
   R:[[[-1.75,-3],[-1.75,3],[.8,3],[1.7,2.3],[1.7,.8],[.8,0],[-1.75,0]],[[0,0],[2,-3]]],
   I:[[[0,3],[0,-3]],[[-1,3],[1,3]],[[-1,-3],[1,-3]]],
   C:[[[1.7,2],[.8,3],[-.8,3],[-1.75,2],[-1.75,-2],[-.8,-3],[.8,-3],[1.7,-2]]]
 }
 box(0,49,-.65,12,66,4,ink)
 box(0,49,1.32,9.3,64,.8,enamel)
 for(const sign of [-1,1]){
  for(let j=0;j<3;j++){
   const x=sign*(5.26+j*1.1),h=59-j*9
   box(x,48,.1,1.09,h,3.9,bronze)
   box(x,48,2.1,.39,h-.8,.25,j===0?cream:red)
   box(x,48+h*.5,1.2,.65,3.6,1.1,gold)
  }
  for(let j=0;j<4;j++){
   const y=21+j*2
   line(sign*4,y+2,1.89,0,y,1.89,.46,j===0?cream:red)
  }
  for(let j=0;j<5;j++){
   const a=j*.28
   line(0,71,1.9,sign*4.3*Math.sin(a),71+8.3*Math.cos(a),1.9,.28,gold)
  }
  glow(sign*6,48,3,26,red,.19)
 }
 ;[...'LYRIC'].forEach((char,i)=>{
  const y=66-8.4*i
  for(const path of letters[char])for(let j=1;j<path.length;j++){
   const [x0,y0]=path[j-1],[x1,y1]=path[j]
   line(x0,y+y0,1.8,x1,y+y1,1.8,.93,bronze)
   line(x0,y+y0,1.91,x1,y+y1,1.91,.48,cream)
  }
  glow(0,y,2.5,7,cream,.24)
 })
 for(const side of [-1,1]){
  const x=side*19,w=10
  box(x,42,-.9,22,31,3.4,ink)
  for(let k=-4;k<=4;k++){
   const u=x+k*2.22,z=1.95-.056*k*k
   box(u,42,z-1.3,2.23,26,2.4,wine)
   box(u-1.08,42,z,.24,27,.48,gold)
   for(let j=0;j<3;j++){
    const y=28+j*9
    quad([u-1,y,z],[u+1,y,z],[u+1,y+7.9,z],[u-1,y+7.9,z],j===1?0xfda84a:0x9e5735,true)
    box(u,y+7.7,z,2.35,.41,.38,bronze)
   }
  }
  for(const y of [27,36,45,54]){
   box(x,y,1,w*2+1,.93,3.7,ink)
   box(x,y+.41,2.9,w*2+1,.28,.38,gold)
   box(x,y-.34,2.9,w*2+1,.16,.36,red)
  }
  for(let k=0;k<5;k++){
   box(x,55+k*1.28,1,20-3.6*k,1.32,2.65,bronze)
   box(x,55+k*1.28,2.4,20-3.6*k,.27,.35,cream)
  }
  glow(x,40,4,24,0xff8827,.33)
 }
}
