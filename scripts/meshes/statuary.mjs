// eagle.glb and torchbearer.glb: setback statuary for src/details.js towers.
// Roles: 0 cast metal (the tower's own trim metal), 1 dark stone, 2 burnished edge (eagle) or
// flame (torchbearer).
// eagle local frame: origin on the ledge at the corner, +X thrust out along the corner diagonal,
//   +Y up, +Z across it (details.js eagle(): a, h, b; its K=1.45 is baked in here).
// torchbearer local frame: origin on the ledge at the plinth centre, +X and +Z are the world
//   axes signed by the corner (sx, sz); the figure faces the corner diagonal and lifts its torch
//   to (0.55, 9.6, 0.35), where details.js keeps its flame glow.
import * as T from 'three'
import {Part,R,lathe,boxGeo,slabGeo,at} from './lib.mjs'

const K=1.45
const sq=p=>a=>1/Math.pow(Math.pow(Math.abs(Math.cos(a)),p)+Math.pow(Math.abs(Math.sin(a)),p),1/p)

// A thick plate from four corners, offset along its normal by t.
function plate(p,c,t,col){
 const [a,b,cc,d]=c.map(v=>new T.Vector3(...v))
 const n=new T.Vector3().crossVectors(b.clone().sub(a),d.clone().sub(a)).normalize().multiplyScalar(t/2)
 const top=[a,b,cc,d].map(v=>v.clone().add(n).toArray()),bot=[a,b,cc,d].map(v=>v.clone().sub(n).toArray())
 // corners run counter-clockwise about n, so every face below winds outward
 p.quad(top[0],top[1],top[2],top[3],col);p.quad(bot[3],bot[2],bot[1],bot[0],col)
 for(let i=0;i<4;i++){const j=(i+1)%4;p.quad(bot[i],bot[j],top[j],top[i],col)}
}

export function eagle(){
 const p=new Part('eagle',34)
 // stepped Deco plinth
 p.geo(boxGeo(2.2,.5,2.2,.06),R(1),at(0,.25,0))
 p.geo(boxGeo(1.9,.42,1.9,.06),R(1),at(0,.71,0))
 p.geo(boxGeo(1.5,.3,1.5,.05),R(2),at(0,1.07,0))
 // the body: a hunched, faceted chest thrust out and up along a curved spine
 const spine=t=>{const u=1-t;return[(2*u*t*2.3+t*t*4.0)*K,(u*u*1.45+2*u*t*3.0+t*t*2.95)*K]}
 const prof=[[0,.62,.75],[.12,.78,.82],[.3,.74,.78],[.5,.62,.64],[.7,.48,.48],[.86,.36,.36],[1,.3,.32]]
 const rings=prof.map(([t,ry,rz])=>{const [a,h]=spine(t),r=sq(1.5)
  return Array.from({length:11},(_,j)=>{const an=j/10*Math.PI*2,s=r(an);return[a,h+ry*K*Math.sin(an)*s,rz*K*Math.cos(an)*s]})})
 p.sweep(rings,R(0),{start:true,ref:m=>{let best=null,bd=1e9;for(let i=0;i<=20;i++){const [a,h]=spine(i/20),d=(a-m[0])**2+(h-m[1])**2;if(d<bd){bd=d;best=[a,h,0]}}return best}})
 // head and the hooked beak
 const [ha,hh]=spine(1)
 const head=[[ha-.1*K,.3],[ha+.15*K,.36],[ha+.42*K,.34],[ha+.62*K,.22],[ha+.78*K,.1]]
 const hr=head.map(([a,r],i)=>Array.from({length:11},(_,j)=>{const an=j/10*Math.PI*2;return[a,hh+.25*K+r*K*1.05*Math.sin(an)+(i>2?-.08*K*(i-2):0),r*K*.85*Math.cos(an)]}))
 p.sweep(hr,R(0),{ref:m=>[m[0],hh+.25*K-(m[0]>ha+.42*K?.08*K:0),0]})
 const beak=[[0,.13],[.25,.1],[.45,.06],[.6,.015]].map(([t,r])=>{const a=ha+(.78+.35*t)*K,h=hh+(.25-.1*t-.55*t*t*t)*K;return Array.from({length:7},(_,j)=>{const an=j/6*Math.PI*2;return[a,h+r*K*Math.sin(an),r*K*.7*Math.cos(an)]})})
 p.sweep(beak,R(2),{end:true,ref:m=>[m[0],m[1],0]})
 // wings: broad sails swept back and up, stepped into four feather tiers like a Deco frieze
 for(const s of[-1,1]){
  const A=(a,h,b)=>[a*K,h*K,s*b*K]
  for(let f=0;f<4;f++){
   const k=f*.22,o=f*.05
   plate(p,[A(.6+k*.8,2.2+o,.5+k*.3),A(2.8-k*.6,2.6+o,.5+k*.3),A(1.6-k*1.6,5.6-k*2.6,4.2-k*.9),A(-.4-k*.9,4.8-k*2.4,3.4-k*.9)].map(v=>[v[0],v[1]+o*K*2,v[2]]),.12*K,R(f%2?2:0))
  }
 }
 // a fanned tail
 plate(p,[[-.1*K,1.95*K,-.32*K],[-.1*K,1.95*K,.32*K],[-1.15*K,1.45*K,.62*K],[-1.15*K,1.45*K,-.62*K]],.1*K,R(0))
 return p
}

export function torchbearer(){
 const p=new Part('torchbearer',40)
 p.geo(boxGeo(2,1,2,.06),R(1),at(0,.5,0))
 p.geo(boxGeo(1.8,.42,1.8,.06),R(1),at(0,1.2,0))
 p.geo(boxGeo(1.6,.36,1.6,.05),R(0),at(0,1.6,0))
 // the figure, built facing +z and turned to face the corner diagonal (+x+z)
 const fig=new Part('fig',40),flute=a=>1+.05*Math.cos(10*a)
 lathe(fig,[[1.78,.52,.42,0,0,flute],[2.6,.48,.38,0,0,flute],[3.6,.45,.36,0,0,flute],[4.55,.46,.36,0,0,flute],[5.3,.52,.38]],16,R(1))
 lathe(fig,[[4.55,.475,.375],[4.72,.48,.38]],16,R(0)) // belt
 lathe(fig,[[5.3,.52,.38],[5.9,.6,.4],[6.55,.64,.38,0,0,sq(3)],[6.95,.5,.3,0,0,sq(3)],[7.1,.2,.19]],16,R(1),{end:false})
 lathe(fig,[[7.05,.16,.17,0,.02],[7.3,.24,.27,0,.03],[7.6,.25,.28,0,.03],[7.85,.19,.22,0,.02],[7.97,.04,.05,0,.01]],10,R(1),{end:true})
 // a Deco crest over the head, and a sunburst chevron on the breast
 fig.geo(slabGeo([[-.3,7.7],[.32,7.7],[.18,8.16],[-.2,8.06]],.05,.012),R(0),new T.Matrix4().makeRotationY(Math.PI/2).setPosition(0,0,.03))
 for(let i=0;i<3;i++)fig.geo(slabGeo([[-.34+i*.06,6.3-i*.22],[0,6.02-i*.22],[.34-i*.06,6.3-i*.22],[0,6.12-i*.22]],.04,.008),R(0),at(0,0,.39-i*.01))
 // the lowered arm holds a laurel-plain shield edge against the robe
 const arm=(a,b,r0,r1,col)=>{const d=new T.Vector3(...b).sub(new T.Vector3(...a)),g=new T.CylinderGeometry(r1,r0,d.length(),8,2)
  g.translate(0,d.length()/2,0);fig.geo(g,col,new T.Matrix4().compose(new T.Vector3(...a),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()),new T.Vector3(1,1,1)))}
 arm([-.58,6.55,0],[-.66,4.7,.12],.17,.13,R(1))
 fig.transform(new T.Matrix4().makeRotationY(Math.PI/4))
 p.append(fig)
 // the raised arm from the near shoulder to the torch, a brass cuff, the cup and the flame
 const sh=new T.Vector3(.55,6.6,0).applyMatrix4(new T.Matrix4().makeRotationY(Math.PI/4)).toArray()
 const d=new T.Vector3(.55,8.9,.35).sub(new T.Vector3(...sh)),g=new T.CylinderGeometry(.13,.17,d.length(),8,2)
 g.translate(0,d.length()/2,0)
 p.geo(g,R(1),new T.Matrix4().compose(new T.Vector3(...sh),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()),new T.Vector3(1,1,1)))
 lathe(p,[[8.55,.16,.16,.55,.35],[8.68,.17,.17,.55,.35]],10,R(0))
 lathe(p,[[8.82,.06,.06,.55,.35],[8.9,.14,.14,.55,.35],[9.12,.22,.22,.55,.35],[9.32,.28,.28,.55,.35]],10,R(0),{start:true})
 lathe(p,[[9.3,.24,.24,.55,.35],[9.55,.2,.2,.55,.35],[9.8,.1,.1,.55,.35],[9.98,.008,.008,.55,.35]],8,R(2),{start:true})
 return p
}
