// pedestrian.glb: the noir street figure as separate parts, so src/life.js can dress any person
// it already places (sex, cut, hat, stride) with curved bodies while keeping the pose-specific
// arms, umbrellas and parcels it draws itself. Local frame = life.js person(): +z is where the
// figure faces, y up, feet at y=0, male proportions (life.js scales women by .94 in its frame).
// Heads and hats are built from the neck line (y=0 here = life.js `ny`).
// Roles: coats 0 cloth, 1 belt, 2 lapel; legs 0 leg, 1 shoe; head 0 skin; hats 0 felt, 1 band/peak.
import {Part,R,lathe,ringZ,TAU} from './lib.mjs'

const SEG=10
const squared=p=>a=>1/Math.pow(Math.pow(Math.abs(Math.cos(a)),p)+Math.pow(Math.abs(Math.sin(a)),p),1/p)
const SHOULDER=squared(2.8)

// Body rows [y, rx, rz, ox, oz, shape]. The lower rows follow life.js exactly so arms still meet
// the shoulders; the trench gains a flared skirt, a belted waist and square Deco shoulders.
const UP_M=[[1.07,.2,.137],[1.18,.216,.145],[1.3,.238,.152,0,0,SHOULDER],[1.38,.252,.148,0,0,SHOULDER],[1.43,.255,.14,0,0,SHOULDER],[1.47,.232,.13,0,0,SHOULDER],[1.505,.175,.108],[1.535,.1,.09]]
const UP_F=[[1.04,.17,.125],[1.16,.186,.133],[1.27,.2,.14],[1.35,.212,.136,0,0,SHOULDER],[1.39,.215,.13,0,0,SHOULDER],[1.43,.19,.118],[1.47,.14,.098],[1.5,.085,.08]]
const BODIES={
 coat_m:{rows:[[.5,.272,.192,0,-.012],[.56,.262,.183,0,-.008],[.66,.244,.17],[.78,.222,.154],[.9,.202,.14],[.99,.19,.131],...UP_M],belt:[.995,1.075,.198,.139],lapel:[1.27,1.5,.21]},
 jacket_m:{rows:[[.84,.236,.166],[.9,.218,.152],[.99,.2,.136],...UP_M],lapel:[1.27,1.5,.21]},
 coat_f:{rows:[[.4,.3,.222,0,-.01],[.47,.287,.212],[.56,.27,.2],[.66,.247,.182],[.8,.205,.15],[.92,.172,.126],[.98,.165,.12],...UP_F],belt:[.975,1.045,.172,.127],lapel:[1.22,1.46,.17]},
 dress_f:{rows:[[.4,.345,.272,0,-.01],[.47,.326,.255],[.56,.3,.228],[.66,.262,.196],[.8,.21,.152],[.92,.172,.126],[.98,.165,.12],...UP_F],belt:[.975,1.045,.172,.127]}
}
// front surface depth of a body at (x,y), for laying lapels on the cloth
function front(rows,x,y){
 let i=0;while(i<rows.length-2&&rows[i+1][0]<y)i++
 const a=rows[i],b=rows[i+1],t=Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0]))),rx=a[1]+(b[1]-a[1])*t,rz=a[2]+(b[2]-a[2])*t
 return rz*Math.sqrt(Math.max(0,1-(x/rx)**2))
}
function body(name,{rows,belt,lapel}){
 const p=new Part(name,50)
 lathe(p,rows,SEG,R(0),{end:true})
 if(belt){const [y0,y1,rx,rz]=belt;lathe(p,[[y0,rx,rz],[y1,rx+.006,rz+.005]],SEG,R(1))
  // a buckle: a small proud plate at the front
  const z=rz+.01;p.quad([-.03,y0+.008,z],[.03,y0+.008,z],[.03,y1-.004,z],[-.03,y1-.004,z],R(1))}
 if(lapel){const [y0,y1,w]=lapel
  // notched lapels: two proud facets forming the V of an open collar
  for(const g of[-1,1]){
   const P=(x,y,o=.008)=>[g*x,y,front(rows,x,y)+o]
   const a=P(.012,y0),b=P(w*.62,y1-.07),c=P(w*.5,y1-.01),d=P(.05,y1-.045),e=P(w*.66,y1-.035,.012)
   g>0?(p.tri(a,b,d,R(2)),p.tri(b,e,c,R(2)),p.tri(b,c,d,R(2))):(p.tri(a,d,b,R(2)),p.tri(b,c,e,R(2)),p.tri(b,d,c,R(2)))
  }
 }
 return p
}

// Legs and shoes. stride: z of each foot; women have slimmer legs and a heeled pump.
function legs(name,stride,f,walk){
 const p=new Part(name,45),lr=f?.048:.07
 ;[1,-1].forEach((g,i)=>{
  const fz=stride[i],kz=fz*.5+(walk?.04:0)
  const z=y=>{const t=(.95-y)/(.95-.07);return 2*kz*t*(1-t)+fz*t*t} // a bezier from hip (z 0) by the knee to the ankle
  lathe(p,[[.07,lr*.72,lr*.72,g*.1,fz],[.2,lr*.82,lr*.84,g*.099,z(.2)],[.42,lr,lr,g*.095,z(.42)],[.66,lr*1.1,lr*1.08,g*.093,z(.66)],[.95,lr*1.16,lr*1.14,g*.09,0]],6,R(0),{start:true})
  // shoe: a loft from heel to toe, flat sole
  const L=f?.8:1,S=[[-.11,.031,.03],[-.06,.04,.035],[0,.043,.036],[.06,.041,.029],[.1,.034,.021],[.125,.018,.011]]
  const rings=S.map(([zz,rx,ry])=>ringZ(fz+.045+zz*L,rx*(f?.85:1),ry*(f?.9:1),8,(f&&zz<-.05?.03:0)+ry*(f?.9:1),g*.1))
  p.sweep(rings,R(1),{start:true,end:true,ref:m=>[g*.1,m[1],m[2]]})
 })
 return p
}

function head(){
 const p=new Part('head',55)
 lathe(p,[[-.03,.045,.05,0,.004],[.02,.05,.056,0,.006],[.05,.078,.088,0,.012],[.09,.09,.101,0,.015],[.14,.093,.107,0,.016],[.19,.088,.1,0,.014],[.225,.074,.084,0,.012],[.25,.045,.052,0,.01]],8,R(0),{end:true})
 // a strong nose plane: from above and beside it, the head turns the way the figure looks
 const a=[-.017,.148,.116],b=[.017,.148,.116],t=[0,.112,.136],c=[0,.1,.114]
 p.tri(a,t,b,R(0));p.tri(a,c,t,R(0));p.tri(b,t,c,R(0))
 return p
}

const HY=.19
function fedora(){
 const p=new Part('hat_fedora',42),n=16
 // snap brim: down at the front, a lift at the sides; three rows so it curls
 const brim=[0,.55,1].map(k=>Array.from({length:n+1},(_,j)=>{const a=j/n*TAU,c=Math.cos(a),s=Math.sin(a)
  const rx=.105+(.2-.105)*k,rz=.115+(.225-.115)*k,oz=.012+.008*k
  const y=HY+.01-k*(.022+.035*Math.max(0,s)-.022*Math.abs(c))+(k>.9?.004*Math.abs(c):0)
  return[rx*c,y,oz+rz*s]}))
 p.sweep(brim,R(0))
 // crown with a front pinch and a centre dent
 const pinch=a=>1-.22*Math.pow(Math.max(0,Math.sin(a)),3)
 lathe(p,[[HY-.005,.108,.118,0,.012],[HY+.03,.106,.116,0,.012],[HY+.075,.102,.112,0,.012,pinch],[HY+.115,.092,.104,0,.01,pinch],[HY+.135,.07,.09,0,.008,pinch],[HY+.12,.025,.055,0,.005]],10,R(0),{end:true})
 lathe(p,[[HY-.004,.112,.122,0,.012],[HY+.03,.11,.12,0,.012]],10,R(1))
 return p
}
function cloche(){
 const p=new Part('hat_cloche',45)
 lathe(p,[[HY-.062,.137,.147,0,.018],[HY-.045,.124,.134,0,.016],[HY-.02,.11,.12,0,.014],[HY+.03,.107,.117,0,.012],[HY+.07,.1,.11,0,.012],[HY+.105,.08,.09,0,.01],[HY+.125,.05,.06,0,.01]],10,R(0),{end:true})
 lathe(p,[[HY-.022,.114,.124,0,.014],[HY+.006,.112,.122,0,.013]],10,R(1))
 return p
}
function cap(){
 const p=new Part('hat_cap',42)
 lathe(p,[[HY,.1,.11,0,.012],[HY+.045,.113,.126,0,.02],[HY+.07,.09,.1,0,.015],[HY+.08,.05,.06,0,.012]],10,R(0),{end:true})
 const row=k=>[-1,-.5,0,.5,1].map(u=>[u*(.085-.025*k),HY+.012-.02*k-.006*k*k,.09+.125*k-.01*u*u])
 p.sweep([row(0),row(.5),row(1)],R(1))
 return p
}

export function pedestrian(){
 return [
  ...Object.entries(BODIES).map(([n,b])=>body(n,b)),
  legs('legs_m_s',[.03,-.02],false,false),legs('legs_m_a',[.2,-.17],false,true),legs('legs_m_b',[-.17,.2],false,true),
  legs('legs_f_s',[.03,-.02],true,false),legs('legs_f_a',[.2,-.17],true,true),legs('legs_f_b',[-.17,.2],true,true),
  head(),fedora(),cloche(),cap()
 ]
}
