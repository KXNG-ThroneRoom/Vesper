// r7-sky — small geometry kit shared by the Overhead and the limousine stages (static quads for
// architecture's add(), which paints them with the city's BUILDING brush and makes them solid).
import {GILT} from './gold.js' // the one city gold
export const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const len=a=>Math.hypot(a[0],a[1],a[2])
export const unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
export const UP=[0,1,0]

// Palette (sRGB hex, as the city's draw calls take them).
export const K={iron:0x1c1e24,iron2:0x23262e,lead:0x2b2f37,bronze:0x5c4428,brass:0x7d5f2c,gilt:GILT,
 ivory:0x857c70,ivory2:0x8d8478,bone:0x968c7f,slate:0x1f2333,ink:0x0b0e17,champ:0xc8904e,
 green:0x16302c,cream:0xb7a68a,warm:0xffc27a,moon:0xcfdcff,lamp:0xffe4b0,red:0xff5535,wine:0x5a1622}

export function kit(draw){
 const quad=(a,b,c,d,col,lit=false)=>draw.quad(a,b,c,d,col,lit)
 // A quad that faces away from `from` (a point inside the solid it skins).
 function face(a,b,c,d,col,lit,from){
  const n=cross(sub(b,a),sub(c,a)),m=[(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2]
  if(dot(n,sub(m,from))>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)
 }
 // An oriented box: centre and three half-axis vectors. skip: face indices to leave out.
 function obox(c,U,V,W,col,lit=false,skip){
  let k=0
  for(const [A,B,C] of[[U,V,W],[V,W,U],[W,U,V]])for(const s of[-1,1]){
   if(skip&&skip.includes(k++))continue
   const q=(a,b)=>add(add(add(c,A,s),B,a),C,b)
   face(q(-1,-1),q(1,-1),q(1,1),q(-1,1),col,lit,c)
  }
 }
 // A square beam of width w (across) and depth h (up-ish) between two points.
 function beam(p0,p1,w,h,col,lit){
  const d=sub(p1,p0),f=unit(d),l=len(d)
  let s=cross(f,UP);if(len(s)<1e-3)s=[1,0,0];s=unit(s)
  const v=cross(s,f)
  obox(add(p0,d,.5),[f[0]*l/2,f[1]*l/2,f[2]*l/2],[v[0]*h/2,v[1]*h/2,v[2]*h/2],[s[0]*w/2,s[1]*w/2,s[2]*w/2],col,lit)
 }
 // An axis-aligned box from its centre and half sizes.
 const box=(x,y,z,hx,hy,hz,col,lit)=>obox([x,y,z],[hx,0,0],[0,hy,0],[0,0,hz],col,lit)
 // A box in a local frame: origin o, forward f (unit, flat), right r; a along f, b across, c up.
 function fbox(o,f,r,a,b,c,ha,hb,hc,col,lit){
  obox(add(add(add(o,f,a),r,b),UP,c),[f[0]*ha,f[1]*ha,f[2]*ha],[0,hc,0],[r[0]*hb,r[1]*hb,r[2]*hb],col,lit)
 }
 const glow=(p,r,c,k)=>draw.glow(p[0],p[1],p[2],r,c,k)
 // A figure in a long coat and hat (clerks, porters), or evening dress; f faces the way they look.
 function figure(P,f,r,kind,col){
  const b=(a,c,w,h,d,k)=>fbox(P,f,r,a,0,c,d/2,w/2,h/2,k)
  if(kind==='gown'){b(0,.45,.62,.9,.55,col);b(0,1.05,.4,.5,.32,col);b(0,1.38,.26,.18,.22,K.bone);b(0,1.58,.17,.22,.17,0x3a2a24);b(0,1.72,.2,.08,.2,K.gilt)}
  else if(kind==='tails'){b(0,.42,.3,.84,.22,K.ink);b(0,1.08,.44,.56,.28,K.ink);b(.12,1.12,.12,.36,.1,K.bone);b(0,1.58,.17,.22,.17,0x3a2a24);b(0,1.8,.24,.22,.24,K.ink)}
  else{ // coat and hat
   b(0,.5,.5,1.0,.36,col);b(0,1.2,.46,.44,.3,col);b(0,1.58,.17,.22,.17,0x3a2a24);b(0,1.74,.36,.04,.36,K.ink);b(0,1.8,.22,.12,.22,K.ink)
   if(kind==='case')b(.05,.55,.1,.3,.42,0x2a1d14)
  }
 }
 return {quad,face,obox,beam,box,fbox,glow,figure}
}
