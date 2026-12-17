// cab.glb: the 1930s streamline taxi. Local frame = life.js car(): +x forward, y up, the car sits
// on y=0, z to the side; the same stations (src/life.js BODY) so its lamps, glows and road wash
// still land where life.js puts them. Parts: `car` (every motor car), `taxi` (chequer band and
// the roof lamp, added for cabs only).
// Roles (life.js paints them from each car's spec): 0 body, 1 lower body, 2 fender, 3 glass,
// 4 bright trim, 5 roof, 6 tyre, 7 hub, 8 headlamp lens, 9 tail lamp, 10 grille core,
// 11 chequer light, 12 chequer dark, 13 roof sign, 14 sign base.
import * as T from 'three'
import {Part,R,ringX,ringZ,slabGeo,boxGeo,at} from './lib.mjs'

// [x, sill, belt, half width, roof, roof half width] — src/life.js BODY
const BODY=[[-2.32,.47,.6,.3,0,0],[-2.12,.38,.8,.58,0,0],[-1.7,.33,.96,.75,1.03,.45],[-1.05,.3,1.02,.81,1.41,.58],
 [-.35,.3,1.01,.83,1.55,.64],[.3,.3,.99,.82,1.52,.62],[.8,.3,.98,.78,1.0,.6],[1.45,.32,.95,.62,0,0],[1.98,.36,.88,.47,0,0],[2.2,.4,.82,.38,0,0],[2.33,.46,.72,.26,0,0]]
// Cubic Hermite through the stations (Catmull-Rom slopes), so the loft flows instead of faceting.
function smooth(xs,ys){
 const m=ys.map((y,i)=>{const a=Math.max(0,i-1),b=Math.min(ys.length-1,i+1);return(ys[b]-ys[a])/(xs[b]-xs[a])})
 return x=>{let i=0;while(i<xs.length-2&&xs[i+1]<x)i++
  const h=xs[i+1]-xs[i],t=Math.min(1,Math.max(0,(x-xs[i])/h)),t2=t*t,t3=t2*t
  return(2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1]}
}
const X=BODY.map(b=>b[0]),col=k=>smooth(X,BODY.map(b=>k(b)))
const sill=col(b=>b[1]),belt=col(b=>b[2]),hw=col(b=>b[3]),top=col(b=>b[4]?b[4]:b[2]+.07),thw=col(b=>b[4]?b[5]:b[3]*.5)
const cabin=x=>x>-1.7&&x<.8
const PILLARS=[-1.05,-.35,.3]
const sideGlass=x=>x>-1.55&&x<.72&&PILLARS.every(p=>Math.abs(x-p)>.035)
const screen=x=>(x>.34&&x<.79)||(x>-1.66&&x<-1.1)

function body(p){
 const xs=[...new Set([...Array.from({length:25},(_,i)=>-2.32+4.65*i/24),-1.7,-1.6,-1.55,...PILLARS.flatMap(x=>[x-.035,x+.035]),.72,.8,.34,-1.1,-1.66].map(x=>+x.toFixed(3)))].sort((a,b)=>a-b)
 const prof=x=>{const yb=sill(x),be=belt(x),w=hw(x),tp=top(x),tw=Math.min(thw(x),w*.96),mid=(yb+be)/2+.03
  return[[w*.84,yb],[w*.96,yb+(mid-yb)*.45],[w,mid],[w*.99,(mid+be)/2],[w*.97,be],[w*.965,be+.03],[w*.94+(tw-w*.94)*.45,be+(tp-be)*.5],[tw,tp],[tw*.55,tp+.032],[.025,tp+.045],[0,tp+.045]]}
 const from=p.tris
 for(let i=0;i<xs.length-1;i++){
  const xa=xs[i],xb=xs[i+1],xm=(xa+xb)/2,A=prof(xa),B=prof(xb)
  const role=k=>k===0?1:k===4?(xm>-2.1&&xm<2.15?4:0):k===5||k===6?(cabin(xm)&&sideGlass(xm)?3:0):k===7||k===8?(cabin(xm)?(screen(xm)?3:5):0):0
  for(const s of[1,-1])for(let k=0;k<A.length-1;k++){
   const P=(Q,x)=>[x,Q[1],s*Q[0]]
   p.quad(P(A[k],xa),P(B[k],xb),P(B[k+1],xb),P(A[k+1],xa),R(role(k)))
  }
  // the floor pan
  p.quad([xa,A[0][1],-A[0][0]],[xb,B[0][1],-B[0][0]],[xb,B[0][1],B[0][0]],[xa,A[0][1],A[0][0]],R(1))
 }
 p.orient(from,m=>[m[0],.75,0])
 // close the nose (under the grille) and the tail
 for(const [x,r,out] of[[xs[0],1,-1],[xs[xs.length-1],10,1]]){
  const P=prof(x),ring=[...P.map(([z,y])=>[x,y,z]),...P.slice(0,-1).reverse().map(([z,y])=>[x,y,-z])],c=[x,(sill(x)+top(x))/2,0],f=p.tris
  for(let j=0;j<ring.length-1;j++)p.tri(c,ring[j],ring[j+1],R(r))
  p.orient(f,m=>[m[0]-out,m[1],m[2]])
 }
}

function fenders(p){
 for(const [wx,len,peak,skirt] of[[1.42,1.36,.73,false],[-1.4,1.5,.76,true]])for(const s of[1,-1]){
  const rows=[],n=14
  for(let i=0;i<=n;i++){
   const u=-1+2*i/n,dx=u*len/2,x=wx+dx-(wx<0?.12*u*u:-.05*u*u)
   const yt=.3+(peak-.3)*Math.sqrt(Math.max(0,1-u*u*.97)),zo=.91-.15*u**4-.03*u*u
   const arch=Math.abs(dx)<.4?.33+Math.sqrt(.16-dx*dx):.22
   const yb=Math.min(yt-.16,skirt?Math.max(.24,yt-.5):Math.max(arch,.2))
   rows.push([[zo*.7,yt],[zo*.8,yt+.012],[zo*.9,yt-.025],[zo*.97,yt-.08],[zo,yt-.15],[zo*.995,yb]].map(([z,y])=>[x,y,s*z]))
  }
  // rows run along x; turn them into rings across the fender for the sweep
  const f=p.tris
  for(let i=0;i<n;i++)for(let k=0;k<5;k++)p.quad(rows[i][k],rows[i+1][k],rows[i+1][k+1],rows[i][k+1],R(2))
  p.orient(f,m=>[m[0],.15,s*.5])
  for(const [r,out] of[[rows[0],-1],[rows[n],1]]){const g=p.tris,c=[r[2][0],(r[0][1]+r[5][1])/2,r[3][2]]
   for(let k=0;k<5;k++)p.tri(c,r[k],r[k+1],R(2));p.orient(g,m=>[m[0]-out,m[1],m[2]])}
 }
 // running boards
 for(const s of[1,-1])p.geo(boxGeo(1.6,.045,.26,.012),R(2),at(.02,.29,s*.76))
}

function wheels(p){
 for(const wx of[1.42,-1.4])for(const s of[1,-1]){
  const tyre=[[.62,.25],[.645,.3],[.69,.33],[.8,.33],[.84,.305],[.85,.25]],hub=[[.85,.2],[.858,.15],[.868,.07],[.871,.012]]
  const ring=([z,r])=>ringZ(s*z,r,r,14,.33,wx)
  p.sweep(tyre.map(ring),R(6),{ref:m=>[wx,.33,m[2]]})
  p.sweep([[.85,.25],...hub].map(ring),R(7),{ref:m=>[wx,.33,s*.6]})
 }
}

function grille(p){
 const gz=.25,gx=z=>2.43-1.5*z*z,gt=z=>.94-.5*z*z,bot=.43,n=8,zs=Array.from({length:n+1},(_,i)=>-gz+2*gz*i/n)
 // the dark core: a curved prow shield
 const core=[0,.5,1].map(t=>zs.map(z=>[gx(z)-.1*t,bot+(gt(z)-bot)*t,z*(1-.1*t)]))
 const f=p.tris;p.sweep(core,R(10));p.orient(f,m=>[m[0]-1,m[1],m[2]])
 // the cowl back to the hood, and the cheeks
 const cowl=[0,1].map(t=>zs.map(z=>[gx(z)-.1-.45*t,gt(z)+.035*t,z*(.9-.1*t)]))
 const g=p.tris;p.sweep(cowl,R(0));p.orient(g,m=>[m[0],m[1]-1,m[2]])
 for(const s of[-1,1]){const z=s*gz,h=p.tris
  p.quad([gx(z),bot,z],[gx(z)-.1,gt(z),z*.9],[gx(z)-.6,gt(z),z*1.3],[gx(z)-.5,bot,z*1.35],R(1));p.orient(h,m=>[m[0]-.5,m[1],0])}
 // a waterfall of bright bars standing proud of the core
 for(let i=0;i<=6;i++){const z=-gz+2*gz*i/6,w=i===0||i===6?.022:.011
  const a=[gx(z)+.012,bot,z-w],b=[gx(z)+.012,bot,z+w],c=[gx(z)-.088,gt(z),(z+w)*.9],d=[gx(z)-.088,gt(z),(z-w)*.9]
  const o=v=>[v[0]-.025,v[1],v[2]]
  const h=p.tris;p.quad(a,b,c,d,R(4));p.quad(o(b),b,a,o(a),R(4));p.orient(h,m=>[m[0]-1,m[1],m[2]])}
 // the valance bar, the hood fin and its strip
 p.geo(new T.TubeGeometry(new T.CatmullRomCurve3([[gx(-gz)+.01,bot,-gz],[2.442,bot,0],[gx(gz)+.01,bot,gz]].map(v=>new T.Vector3(...v))),8,.022,5),R(4))
 p.geo(slabGeo([[2.3,.955],[2.02,.985],[2.04,1.08],[2.18,1.0]],.024,.006),R(4))
 p.geo(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(2.3,.952,0),new T.Vector3(1.5,1.0,0)),2,.014,4),R(4))
}

function lamps(p){
 for(const s of[1,-1]){
  const hz=s*.56,hy=.82
  const rows=[[1.48,.02],[1.62,.075],[1.72,.1],[1.84,.125],[1.93,.135],[2.02,.142]]
  p.sweep(rows.map(([x,r])=>ringX(x,r,r,10,hy,hz)),R(0),{ref:m=>[m[0],hy,hz]})
  p.sweep([[2.02,.142],[2.045,.118]].map(([x,r])=>ringX(x,r,r,10,hy,hz)),R(4),{ref:m=>[m[0]-.2,hy,hz]})
  p.sweep([[2.045,.118],[2.062,.07],[2.066,0.001]].map(([x,r])=>ringX(x,r,r,10,hy,hz)),R(8),{ref:m=>[m[0]-.2,hy,hz]})
  p.geo(boxGeo(.12,.14,.07,.015),R(0),at(1.9,.67,hz))
  // tail lamp: a small teardrop pod
  p.sweep([[-2.1,.01],[-2.14,.05],[-2.19,.06],[-2.215,.045],[-2.225,.001]].map(([x,r])=>ringX(x,r*1.3,r,8,.73,s*.56)),R(9),{ref:m=>[m[0]+.1,.73,s*.56]})
 }
 // bumpers
 const tube=(pts,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),18,r,6)
 p.geo(tube([[2.28,.425,-.84],[2.47,.425,-.45],[2.53,.425,0],[2.47,.425,.45],[2.28,.425,.84]],.046),R(4))
 p.geo(tube([[-2.33,.42,-.72],[-2.43,.42,-.3],[-2.45,.42,0],[-2.43,.42,.3],[-2.33,.42,.72]],.04),R(4))
 for(const z of[-.3,.3])p.geo(boxGeo(.06,.2,.06,.02),R(4),at(2.51,.45,z))
}

function taxi(){
 const p=new Part('taxi',30)
 for(let k=0;k<16;k++){const x0=-1.6+k*.185,x1=x0+.185,w=x=>hw(x)*.985+.012
  for(const s of[1,-1]){const f=p.tris;p.quad([x0,.84,s*w(x0)],[x1,.84,s*w(x1)],[x1,.93,s*w(x1)],[x0,.93,s*w(x0)],R(k%2?11:12));p.orient(f,m=>[m[0],m[1],0])}}
 // the Deco roof lamp: a stepped lit block on a dark plinth
 p.geo(boxGeo(.36,.03,.5,.008),R(14),at(-.25,1.585,0))
 p.geo(boxGeo(.3,.13,.44,.03),R(13),at(-.25,1.655,0))
 p.geo(boxGeo(.2,.035,.32,.012),R(14),at(-.25,1.735,0))
 return p
}

export function cab(){
 const p=new Part('car',32)
 body(p);fenders(p);wheels(p);grille(p);lamps(p)
 return [p,taxi()]
}
