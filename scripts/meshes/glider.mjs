// glider.glb: the flyer's body under the cape, in src/glider.js's frames. The cape (the wing) stays
// the live shader surface it already is; these parts replace the lofted body tubes.
//   torso  rig frame: origin at body centre, facing -Z, Y up
//   head   head pivot frame (glider.js pivots it at (0, .02, -.68))
//   arm    limb frame: the limb runs along +Z from its root; glider.js aims it per side
//   leg    limb frame, likewise
// COLOR_0 carries glider.js's aInk exactly: r gold, g seam, b tone, a angle round the limb (0..1,
// 0.25 at the top, where the seam stripe is drawn).
// New: a ribbed flight-suit belly (gold ribs under the chest, read from below), a Deco crest fin
// on the helmet, flared gauntlet cuffs and boot cuffs, and rounder sections throughout.
import * as T from 'three'
import {Part,ringZ,slabGeo} from './lib.mjs'

// rings: [z, rx, ry, cy, tone, gold, seam]; gold may be a function of the angle a (0..1).
function tube(p,rings,seg){
 const R=rings.map(r=>ringZ(r[0],r[1],r[2],seg,r[3]||0))
 p.sweep(R,(i,j)=>{const [, , , ,tone=0,gold=0,seam=0]=rings[i],a=j/seg;return[typeof gold==='function'?gold(a):gold,seam,tone,a]},
  {ref:m=>{let i=0;while(i<rings.length-2&&rings[i+1][0]<m[2])i++;return[0,rings[i][3]||0,m[2]]}})
}
// Insert sharp-edged bands into a ring table: each band is [z0, z1, tone, gold, seam].
function banded(rings,bands){
 const lerp=z=>{let i=0;while(i<rings.length-2&&rings[i+1][0]<z)i++
  const a=rings[i],b=rings[i+1],t=(z-a[0])/(b[0]-a[0]);return[z,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,(a[3]||0)+((b[3]||0)-(a[3]||0))*t,a[4]||0,a[5]||0,a[6]||0]}
 let out=rings.map(r=>[...r])
 for(const [z0,z1,tone,gold,seam] of bands){
  const A=lerp(z0),B=lerp(z1),base=r=>[r[0],r[1],r[2],r[3],r[4],r[5],r[6]]
  out=out.filter(r=>r[0]<z0-1e-4||r[0]>z1+1e-4)
  out.push(base(A),[...A.slice(0,4),tone,gold,seam],[...B.slice(0,4),tone,gold,seam],base(B))
  out.sort((a,b)=>a[0]-b[0])
 }
 return out
}

const underside=a=>Math.sin(a*Math.PI*2)<-.42?1:0

const TORSO=banded([
 [-0.70,0.045,0.045],[-0.66,0.05,0.05],[-0.62,0.09,0.065],[-0.59,0.16,0.088],[-0.55,0.188,0.1],[-0.48,0.193,0.112],
 [-0.39,0.185,0.112],[-0.30,0.163,0.106],[-0.22,0.142,0.098],[-0.14,0.127,0.091],[-0.115,0.127,0.092],
 [-0.11,0.133,0.097,0,0,1],[-0.075,0.135,0.098,0,0,1],[-0.07,0.131,0.095],[-0.02,0.143,0.099],[0.04,0.155,0.1],
 [0.12,0.15,0.095],[0.17,0.128,0.085],[0.21,0.09,0.064],[0.235,0.035,0.03],[0.242,0.001,0.001]],
 [[-0.45,-0.437,0,underside,0],[-0.37,-0.357,0,underside,0],[-0.29,-0.277,0,underside,0],[-0.21,-0.197,0,underside,0],
  [-0.115,-0.07,0,1,1]])

// streamlined flying helmet: crest seam, one gold band (glider.js HEAD, finer)
const HEAD=Array.from({length:22},(_,i)=>{const t=-1+2*(i/21)**1.05
 return t}).map(t=>{
 const r=Math.sqrt(Math.max(1-t*t,1e-4))
 return[-0.14+t*(t<0?0.12:0.15),0.088*r,0.098*r,0.035,1,0,1]})
const HELMET=banded(HEAD,[[-0.14+.335*.15,-0.14+.435*.15,1,1,1]])

const ARM=banded([
 [0,0.05,0.05],[0.06,0.07,0.066],[0.14,0.062,0.06],[0.2,0.056,0.054],[0.3,0.05,0.05],[0.38,0.046,0.046],
 [0.5,0.048,0.048],[0.545,0.046,0.046],[0.552,0.074,0.074,0,1,1,1],[0.585,0.066,0.066,0,1,1,1],
 [0.59,0.062,0.062,0,1,0,1],[0.64,0.05,0.05,0,1,0,1],[0.68,0.04,0.04,0,1,0,1],
 [0.72,0.047,0.051,0.004,1],[0.79,0.045,0.049,0.004,1],[0.808,0.03,0.032,0.004,1],[0.82,0.001,0.001,0.004,1]],[])

const LEG=banded([
 [0,0.06,0.06],[0.05,0.085,0.085],[0.13,0.086,0.084],[0.2,0.082,0.08],[0.29,0.074,0.072],[0.36,0.066,0.064],
 [0.375,0.066,0.064],[0.38,0.088,0.086,0,1,1,1],[0.412,0.084,0.082,0,1,1,1],
 [0.418,0.078,0.076,0,1,0,1],[0.47,0.064,0.064,0,1,0,1],[0.6,0.066,0.068,0.006,1,0,1],[0.7,0.054,0.054,0,1,0,1],
 [0.76,0.046,0.046,0,1,0,1],[0.82,0.04,0.042,0,1,0,1],[0.87,0.04,0.052,0.014,1,0,1],
 [0.93,0.032,0.034,0.004,1],[0.96,0.022,0.022,0.002,1],[0.98,0.012,0.012,0,1],[0.985,0.001,0.001,0,1]],[])

export function glider(){
 const torso=new Part('torso',50),head=new Part('head',50),arm=new Part('arm',50),leg=new Part('leg',50)
 tube(torso,TORSO,20)
 tube(head,HELMET,18)
 // the Deco crest: a gold fin rising toward the back of the helmet (thin, along the seam line)
 const crest=slabGeo([[.2,.12],[.08,.15],[-.01,.162],[-.02,.128]],.012,.003)
 head.geo(crest,[1,1,1,.25],new T.Matrix4().makeRotationY(Math.PI/2))
 tube(arm,ARM,14)
 tube(leg,LEG,14)
 return [torso,head,arm,leg]
}
