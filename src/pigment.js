import * as T from 'three'
import {assetsAvailable,loadKTX2} from './assets.js'

// Pigment: one sheet of gouache, generated once and repeated across the city.
// Every stroke carries four things, one per channel, each levelled so its mean
// sits at one half and the mipmaps fade to nothing with distance:
//  r  the value of the paint
//  g  its warm or cool cast, so neighbouring strokes break the colour
//  b  impasto: a lit rim and a pooled dark rim, bristle grooves, dry tracks
//  a  the load of the brush; low where it ran dry and the ground shows through

const N=1024, K=N/1024

const LAYIN ={count:100,wid:[60,135],len:[200,470],body:[.5,.8],tone:34,hue:52,alpha:.93,rim:6,grooves:6,tracks:10,load:[225,165]}
const DRAG  ={count:24,wid:[50,120],len:[160,400],body:[0,0],tone:60,hue:40,alpha:.8,rim:0,grooves:0,tracks:14,load:[0,150]}
const FINISH={count:300,wid:[16,46],len:[60,220],body:[.45,.85],tone:44,hue:44,alpha:.96,rim:3.5,grooves:3,tracks:7,load:[255,200]}
// Broad pulls first, a dry drag across them, the decided strokes, then a last scumble.
const LAYERS=[LAYIN,DRAG,FINISH,DRAG]

function seeded(s){
 return ()=>{
  s=s+0x6D2B79F5|0
  let t=Math.imul(s^s>>>15,1|s)
  t=t+Math.imul(t^t>>>7,61|t)^t
  return ((t^t>>>14)>>>0)/4294967296
 }
}
function sheet(ground){
 const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(N,N)
  :Object.assign(document.createElement('canvas'),{width:N,height:N})
 const ctx=c.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle=ground;ctx.fillRect(0,0,N,N)
 return ctx
}
const byte=v=>Math.max(0,Math.min(255,Math.round(v)))
const rgb=(r,g,b)=>`rgb(${byte(r)},${byte(g)},${byte(b)})`
function poly(path,pts){
 path.moveTo(pts[0][0],pts[0][1])
 for(let i=1;i<pts.length;i++)path.lineTo(pts[i][0],pts[i][1])
 path.closePath()
}
function fill(ctx,path,style,alpha,x,y){
 ctx.setTransform(1,0,0,1,x,y);ctx.globalAlpha=alpha;ctx.fillStyle=style;ctx.fill(path)
}
// A thin ribbon riding the stroke's spine at a fraction of its width, pointed at the end.
function strip(path,at,width,t0,t1,off,hw){
 const n=10,l=[],r=[]
 for(let i=0;i<=n;i++){
  const s=i/n,[px,py,nx,ny]=at(t0+(t1-t0)*s),c=off*width(t0+(t1-t0)*s)/2
  const e=hw*Math.min(1,s*5+.25)*Math.min(1,(1-s)*2.5)
  l.push([px+nx*(c+e),py+ny*(c+e)]);r.push([px+nx*(c-e),py+ny*(c-e)])
 }
 poly(path,l.concat(r.reverse()))
}

function lay(ink,load,rnd,L){
 const g=()=>(rnd()+rnd()+rnd()+rnd()-2)*1.73
 const pick=([a,b])=>a+(b-a)*rnd()
 const x=rnd()*N,y=rnd()*N,len=pick(L.len)*K,wid=pick(L.wid)*K,tb=pick(L.body)
 // Mostly upright pulls, up or down the sheet; now and then a slant.
 const ang=(rnd()<.5?-1:1)*Math.PI/2+.2*g()+(rnd()<.16?(rnd()<.5?-1:1)*(.55+.4*rnd()):0)
 const dx=Math.cos(ang),dy=Math.sin(ang),bend=.3*(rnd()-.5)*len
 const x2=x+dx*len,y2=y+dy*len,cx=(x+x2)/2-dy*bend,cy=(y+y2)/2+dx*bend
 const at=t=>{
  const u=1-t,tx=u*(cx-x)+t*(x2-cx),ty=u*(cy-y)+t*(y2-cy),l=Math.hypot(tx,ty)||1
  return [u*u*x+2*u*t*cx+t*t*x2,u*u*y+2*u*t*cy+t*t*y2,-ty/l,tx/l]
 }
 // The brush lands round and full, and thins as it runs out.
 const land=tb>0?.07:.02
 const width=t=>wid*Math.sqrt(Math.min(1,t/land))*(1-.45*t*t)
 const ph=[rnd(),rnd(),rnd(),rnd()].map(v=>v*6.2832)
 const edge=(t,a,b)=>1+.07*Math.sin(9*t+ph[a])+.04*Math.sin(23*t+ph[b])+.05*(rnd()-.5)

 const body=new Path2D()
 if(tb>0){
  const n=16,l=[],r=[],foot=[]
  for(let i=0;i<=n;i++){
   const t=tb*i/n,[px,py,nx,ny]=at(t),h=width(t)/2,a=h*edge(t,0,1),b=h*edge(t,2,3)
   l.push([px+nx*a,py+ny*a]);r.push([px-nx*b,py-ny*b])
  }
  // A ragged foot where the loaded paint gives way to the bristles.
  for(let k=1;k<6;k++){
   const t=tb*(1-.18*rnd()),[px,py,nx,ny]=at(t),o=(1-k/3)*width(t)/2
   foot.push([px+nx*o,py+ny*o])
  }
  poly(body,[...l,...foot,...r.reverse()])
 }
 const grooves=[new Path2D(),new Path2D()]
 if(tb>0)for(let k=Math.floor(L.grooves*(.5+rnd()));k>0;k--){
  const t0=.3*rnd()*tb,t1=Math.min(1,tb*(.55+.5*rnd()))
  strip(grooves[k&1],at,width,t0,t1,(rnd()*2-1)*.8,(.7+1.4*rnd())*K)
 }
 // Dry tracks: the bristles part and drag on past the body, each ending on its own.
 const tracks=[new Path2D(),new Path2D()],m=3+Math.floor(rnd()*L.tracks)
 for(let k=0;k<m;k++){
  if(rnd()<.14)continue
  const off=-1+(2*k+1+(rnd()-.5)*.7)/m
  const t0=Math.max(0,tb-.12-.12*rnd()),t1=Math.min(1,tb+(1-tb)*(.2+.8*Math.pow(rnd(),.6)))
  strip(tracks[k&1],at,width,t0,t1,off,wid/m*(.2+.28*rnd()))
 }

 const tone=128+L.tone*g(),hue=128+L.hue*g(),d=L.rim*K*(.7+.6*rnd()),a=L.alpha
 const dark=rgb(tone-16,hue,58),lit=rgb(tone+5,hue,198),flat=rgb(tone,hue,128+6*g())
 const gDark=rgb(tone-12,hue,78),gLit=rgb(tone+12,hue,178)
 const trA=rgb(tone,hue,165),trB=rgb(tone-8,hue,92)
 const loadB=rgb(L.load[0],L.load[0],L.load[0]),loadT=rgb(L.load[1],L.load[1],L.load[1])
 const pad=wid+12*K
 const x0=Math.min(x,x2,cx)-pad,x1=Math.max(x,x2,cx)+pad,y0=Math.min(y,y2,cy)-pad,y1=Math.max(y,y2,cy)+pad
 // Repeat across the edges of the sheet so it tiles without a seam.
 for(const ox of [-N,0,N])for(const oy of [-N,0,N]){
  if(x1+ox<0||x0+ox>N||y1+oy<0||y0+oy>N)continue
  if(tb>0){
   if(d>0){fill(ink,body,dark,a,ox+d,oy+d);fill(ink,body,lit,a,ox-d,oy-d)}
   fill(ink,body,flat,a,ox,oy)
   fill(ink,grooves[0],gDark,.55,ox,oy);fill(ink,grooves[1],gLit,.55,ox,oy)
   fill(load,body,loadB,1,ox,oy)
  }
  fill(ink,tracks[0],trA,a,ox,oy);fill(ink,tracks[1],trB,a,ox,oy)
  fill(load,tracks[0],loadT,1,ox,oy);fill(load,tracks[1],loadT,1,ox,oy)
 }
}

// Shift a channel so its mean is one half after clamping: far mips stay neutral.
function level(d,ch){
 const h=new Float64Array(256),n=d.length/4
 for(let i=ch;i<d.length;i+=4)h[d[i]]++
 const mean=s=>{let m=0;for(let v=0;v<256;v++)m+=h[v]*byte(v+s);return m/n}
 let lo=-255,hi=255
 while(hi-lo>1){const s=(lo+hi)>>1;if(mean(s)<127.5)lo=s;else hi=s}
 const s=Math.abs(mean(lo)-127.5)<Math.abs(mean(hi)-127.5)?lo:hi
 const lut=new Uint8Array(256)
 for(let v=0;v<256;v++)lut[v]=byte(v+s)
 return lut
}

// The raw sheet, N×N RGBA bytes. Shared by makePigment and the offline KTX2 bake
// (scripts/baking/export-textures.mjs), so both start from identical pixels.
export function pigmentPixels(){
 const rnd=seeded(0x5e57e7),ink=sheet('rgb(128,128,128)'),load=sheet('#000')
 for(const L of LAYERS)for(let i=0;i<L.count;i++)lay(ink,load,rnd,L)
 const out=new Uint8Array(N*N*4),b=load.getImageData(0,0,N,N).data
 out.set(ink.getImageData(0,0,N,N).data)
 for(let i=3;i<out.length;i+=4)out[i]=b[i-3]
 for(let ch=0;ch<4;ch++){const lut=level(out,ch);for(let i=ch;i<out.length;i+=4)out[i]=lut[out[i]]}
 return out
}

// The sheet is brush data, not colour: keep it linear (NoColorSpace) whatever its source.
function dress(tex){
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
 tex.anisotropy=4;tex.colorSpace=T.NoColorSpace;tex.name='pigment'
 return tex
}

export function makePigment(){
 const tex=dress(new T.DataTexture(pigmentPixels(),N,N,T.RGBAFormat,T.UnsignedByteType))
 tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}

const mark=(key,state)=>{if(typeof document!=='undefined')document.documentElement.dataset[key]=state}

// r5-gpu: the baked normal/roughness/height detail sheet (pigmentDetail.ktx2). Loaded after
// initAssets; over file:// or on failure pigmentDetailOn stays 0 and layPigment is unchanged.
let detailShared=null
export function pigmentDetailUniform(){
 if(detailShared)return detailShared
 const dummy=new T.DataTexture(new Uint8Array([128,128,128,128]),1,1);dummy.needsUpdate=true
 detailShared={pigmentDetail:{value:dummy},pigmentDetailOn:{value:0}}
 if(!assetsAvailable())return detailShared
 loadKTX2('textures/pigmentDetail.ktx2').then(tex=>{
  if(!tex)return
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.anisotropy=4;tex.colorSpace=T.NoColorSpace;tex.needsUpdate=true
  const old=detailShared.pigmentDetail.value
  detailShared.pigmentDetail.value=tex;detailShared.pigmentDetailOn.value=1
  old.dispose?.()
 }).catch(()=>{})
 return detailShared
}

// Frame 0 texture. Over HTTP a 1×1 neutral sheet (every channel at its mean of one half)
// stands in so the CPU painting is skipped; loadPigment swaps in the pre-baked KTX2.
// Over file:// (standalone Vesper.html) the sheet is painted here, synchronously, as before.
export function startPigment(){
 if(!assetsAvailable()){mark('pigment','procedural');return makePigment()}
 const tex=new T.DataTexture(new Uint8Array([128,128,128,128]),1,1)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.NoColorSpace;tex.needsUpdate=true
 mark('pigment','placeholder')
 return tex
}

// Call after initAssets(renderer). Swaps uniform.value; on a failed load paints the sheet on the CPU.
export function loadPigment(uniform){
 if(!assetsAvailable())return Promise.resolve(uniform.value)
 return loadKTX2('textures/pigment.ktx2').then(tex=>{
  const old=uniform.value
  uniform.value=tex?dress(tex):makePigment()
  mark('pigment',tex?'ktx2':'procedural-fallback')
  if(old!==uniform.value)old?.dispose?.()
  return uniform.value
 })
}

// Three taps of the one sheet at unrelated sizes: massing swaths (131 m) that
// also bend the others, the lay-in (29 m), and finishing strokes (7.3 m) that
// cover it where loaded and melt into it with distance.
export const pigmentGLSL=`
 uniform sampler2D pigment;
 uniform sampler2D pigmentDetail;
 uniform float pigmentDetailOn;
 vec3 layPigment(vec3 c,vec3 p,vec3 N,float metres){
  vec3 q=p/metres;
  // Walls take upright pulls measured down the fall of the face, so seams on
  // curved walls run with the strokes; floors and roofs take a slanted lay.
  vec3 fall=normalize(vec3(0.,1.,0.)-N*N.y+vec3(0.,1e-4,0.));
  vec2 uv=vec2(abs(N.x)>abs(N.z)?q.z+37.:q.x,dot(q,fall));
  if(abs(N.y)>.75)uv=mat2(.82,.57,-.57,.82)*q.xz+vec2(11.,5.);
  // Parallel walls at different depths get different passages of the sheet.
  float depth=abs(N.y)>.75?q.y:(abs(N.x)>abs(N.z)?q.x:q.z);
  uv+=depth*vec2(.37,.21);
  vec4 mass=texture2D(pigment,uv/131.+vec2(.31,.67));
  vec2 w=uv+3.*(mass.rg-.5);
  vec4 lay=texture2D(pigment,mat2(.9976,.0698,-.0698,.9976)*w/29.+vec2(.53,.11));
  vec4 fin=texture2D(pigment,mat2(.995,-.0998,.0998,.995)*w/7.3+vec2(.27,.71));
  float over=smoothstep(.5,.72,fin.a);
  vec4 d=mix(lay,fin,over)-.5;
  // Up close (inside ~40 m) a sixth-size octave of the same sheet comes in: short bristle
  // strokes 2–6 cm wide, still running down each face, while the broad lay-in steps back.
  // It is fixed to the surface like every other tap; only its weight follows the footprint
  // of a pixel on the wall, so nothing swims and the far city is untouched.
  float mpp=max(length(dFdx(uv)),length(dFdy(uv)));
  float near=1.-smoothstep(.02,.075,mpp);
  if(near>0.){
   // The swathes' warp shears the near strokes into marble, so the fine octave takes
   // only a gentle bend of its own, and the warped lay-in is held well back.
   vec2 wn=uv+.35*(mass.rg-.5);
   vec4 hair=texture2D(pigment,mat2(.999,.044,-.044,.999)*wn/1.22+vec2(.61,.19));
   vec4 fine=texture2D(pigment,mat2(.995,-.0998,.0998,.995)*wn/3.4+vec2(.17,.43));
   vec4 dn=mix(fine,hair,smoothstep(.4,.68,hair.a))-.5;
   d=mix(d,.28*d+.9*dn,near);
  }
  float value=.6*(mass.r-.5)+(.6+.8*mass.a)*d.r;
  float tintShift=.7*(mass.g-.5)+d.g;
  // r5-gpu: the baked normal/roughness/height detail sheet adds surface grit up close (stone,
  // brass wear, asphalt grain) on top of the brush sheet; fades out with distance via near.
  if(pigmentDetailOn>.5&&near>0.){
   vec4 pd=texture2D(pigmentDetail,uv/1.37+vec2(.43,.29));
   vec2 pn=pd.rg*2.-1.;
   value+=near*(.55*(pd.a-.5)+.20*dot(pn,vec2(.6,.8)));
   tintShift+=near*.35*(pd.b-.5);
  }
  float lum=max(c.r,max(c.g,c.b));
  float gold=smoothstep(.03,.12,min(c.r,c.g)-c.b)*smoothstep(.16,.5,lum);
  float glint=smoothstep(.75,1.1,lum);
  // Value breaks in swaths, rims and bristles stand proud, dry gaps let the
  // dark ground through. Gilt is dragged harder, so it sparkles on a dark sheet.
  float k=mix(.48,.84,smoothstep(.02,.2,lum));
  vec3 s=c*max(.15,1.+k*value+.5*d.b+mix(.7,1.3,gold)*d.a);
  s*=mix(mix(vec3(.86,.97,1.17),vec3(1.14,1.,.83),clamp(.5+1.6*tintShift,0.,1.)),vec3(1.),.5*gold);
  // Darker strokes go richer, lighter ones chalkier, as gouache does.
  s=max(mix(vec3(dot(s,vec3(.3,.59,.11))),s,1.-.8*value),0.);
  return mix(s,c,max(glint,.16+.39*near));
 }
`
