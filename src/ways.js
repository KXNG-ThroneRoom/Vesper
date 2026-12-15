// The exchange streets. One kit of blue limestone, riveted metal and
// opaline lamps recurs at several elevations, from the substructure to
// the enclosed private crossings. Each link runs between structural cores.
import {district} from './district.js'
import {randomSequence} from './batch.js'
const ink=0x080b15,blue=0x172136,slate=0x374057,brass=0xa97947
const gold=0xffcb75,peach=0xff8b47

// [x, z, floor, clear width, pier spacing, glazed]
// Start, end, deck height, breadth, maximum span, enclosed.
const streets=[
  [[-66,-455],[194,-455],-12,12,65,true], // north concourse
  [[46,-387],[46,-469],-44,7,44,false],   // service crossing from the Belfry
  [[19,-209],[109,-209],-51,8,66,false],  // market-side feeder
  [[109,-192],[109,-311],-51,9,65,true],
  [[104,-202],[266,-222],-77,8,60,false],
  [[222,-311],[194,-481],16,9,74,true],
  [[193,-190],[318,-163],96,8,66,true],
  [[236,-110],[318,-163],141,10,68,false],
  [[55,-489],[117,-323],89,7,91,true],
  [[318,-163],[384,-226],202,7,58,true],
]
export function causeways({box,quad,glow}){
 const rand=randomSequence(710)
 function street([[x0,z0],[x1,z1],y,w,spacing,glass],idx){
  const x=(x0+x1)/2,z=(z0+z1)/2,dx=x1-x0,dz=z1-z0
  const length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length
  const half=w/2,L=length/2,n=Math.ceil(length/spacing),bay=length/n
  const P=(s,h,t)=>[x+s*ux-t*uz,y+h,z+s*uz+t*ux]
  function beam(a,b,h,j,t,l,c){
   if(!ux||!uz){
    box(...P((a+b)/2,(h+j)/2,(t+l)/2),ux?b-a:l-t,j-h,ux?l-t:b-a,c)
    return
   }
   for(const u of [a,b])quad(P(u,h,t),P(u,j,t),P(u,j,l),P(u,h,l),c)
   for(const v of [h,j])quad(P(a,v,t),P(b,v,t),P(b,v,l),P(a,v,l),c)
   for(const o of [t,l])quad(P(a,h,o),P(b,h,o),P(b,j,o),P(a,j,o),c)
  }
  beam(-L,L,-2.1,0,-half,half,blue)
  beam(-L,L,-2.46,-2,-half-.21,half+.21,ink)
  if(glass)beam(-L,L,5.3,6,-half-.2,half+.2,ink)
  for(const side of [-1,1]){
   const t=side*half
   beam(-L,L,-.52,-.22,t-.15,t+.15,brass)
   beam(-L,L,1.11,1.27,t-.18,t+.18,glass?ink:brass)
   const count=Math.ceil(length/3.7),step=length/count
   if(glass){
    beam(-L,L,5.19,5.46,t-.29,t+.29,brass)
    beam(-L,L,4.71,4.91,t-.29,t+.29,idx===0?peach:gold)
   }
   for(let i=0;i<count;i++){
    const a=-L+i*step,b=a+step
    beam(a,a+.21,0,glass?5.4:1.21,t-.16,t+.16,slate)
    if(glass){
     const v=t-side*.24
     const lit=rand()<.38||i%13===4
     const tint=lit?[0xd79652,0xefba72,0xe39249,0xa6baca][i%4]:0x232437
     quad(P(a,0,v),P(b,0,v),P(b,4.86,v),P(a,4.86,v),tint,lit)
     if(i%6===1)beam(a-.32,a+.55,-2.8,6.5,t-.41,t+.41,blue)
    }
    if(i%5===2){
     const r=t+side*.3,h=glass?3.4:2.9
     beam(a-.15,a+.15,-1,h,r-.15,r+.15,ink)
     beam(a-.36,a+.36,h-.95,h,r-.32,r+.32,gold)
     beam(a-.47,a+.47,h,h+.24,r-.42,r+.42,brass)
     glow(...P(a,h-.5,r+.4*side),6,gold,.38)
    }
   }
   // A paired row of elliptical haunches from pier to pier.
   for(let i=0;i<n;i++){
    const x0=-L+i*bay,depth=Math.min(20,bay*.33)
    const edge=j=>[x0+bay*(1-Math.cos(j*Math.PI/16))*.5,-3-depth*(1-Math.sin(j*Math.PI/16))]
    for(let j=0;j<16;j++){
     const [a,b]=edge(j),[c,d]=edge(j+1),e=t-side*.4
     quad(P(a,-2.34,e),P(c,-2.34,e),P(c,d,e),P(a,b,e),blue)
     quad(P(a,b,e),P(c,d,e),P(c,d,e-side*1.2),P(a,b,e-side*1.2),slate)
     quad(P(a,b,t),P(c,d,t),P(c,d+.29,t),P(a,b+.29,t),idx===0?brass:slate)
    }
   }
  }
  for(let i=0;i<=n;i++){
   const u=-L+i*bay
   if(i>0&&i<n){
    beam(u-2.1,u+2.1,district.ground-y,-2,-half,half,ink)
    for(const t of [-half,half]){
     beam(u-.8,u+.8,district.ground-y,-2,t-.59,t+.59,slate)
     beam(u-2.6,u+2.6,-7,-3,t-.7,t+.7,blue)
    }
   }
   beam(u-2.7,u+2.7,-5,-1,-half-.4,half+.4,slate)
  }
 }
 streets.forEach(street)
}
