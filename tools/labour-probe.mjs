// r7-labour: placement probes against the solid city (labour itself switched off).
//   node tools/labour-probe.mjs '[["label",[x,y,z,w,h,d]], ["face",[x,y,z],[dx,dy,dz]], ...]'
// A box: does any solid of the existing city cut it (rays through it on a 1 m lattice)? A face
// entry: distance along a ray to the first solid (to find tower faces).
import * as T from 'three'
globalThis.VESPER_NO_LABOUR=1
const {architecture}=await import('../src/architecture.js')
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
const a=new T.Vector3(),b=new T.Vector3()
const ray=(p,q,r=.05)=>{a.set(...p);b.set(...q);const h=world.cast(a,b,r);return h?h.t*a.distanceTo(b):null}
for(const e of JSON.parse(process.argv[2])){
  if(e[2]){const [label,p,d]=e,L=Math.hypot(...d),q=p.map((v,i)=>v+d[i]),h=ray(p,q);console.log(label,'hit',h==null?'none':h.toFixed(1),'of',L.toFixed(0));continue}
  const [label,[x,y,z,w,h,d]]=e,hits=[]
  const st=(n)=>Math.max(1,Math.ceil(n))
  for(let j=0;j<=st(h);j++)for(let k=0;k<=st(d);k++){const yy=y-h/2+h*j/st(h),zz=z-d/2+d*k/st(d)
    const t=ray([x-w/2,yy,zz],[x+w/2,yy,zz]);if(t!=null)hits.push([+(x-w/2+t).toFixed(1),+yy.toFixed(1),+zz.toFixed(1)])}
  for(let i=0;i<=st(w);i++)for(let j=0;j<=st(h);j++){const xx=x-w/2+w*i/st(w),yy=y-h/2+h*j/st(h)
    const t=ray([xx,yy,z-d/2],[xx,yy,z+d/2]);if(t!=null)hits.push([+xx.toFixed(1),+yy.toFixed(1),+(z-d/2+t).toFixed(1)])}
  console.log(label,hits.length?`${hits.length} hits, e.g. ${JSON.stringify(hits.slice(0,4))}`:'clear')
}
