import * as T from 'three'
import {assetsAvailable} from './assets.js'

// Bake lamp radiance in world space once. Fine cells for the narrow lower streets,
// broader pools higher up. Sample on the lit side of each surface in the shader.
// The grids are also the contract for the offline occluded bake
// (scripts/baking/bake_vesper_lighting.ipynb): same size, origin and step.
export const volumes=[
  {key:'cityLight',size:[128,144,120],origin:[-448,-336,-686],step:7},
  {key:'laneLight',size:[192,32,224],origin:[-208,-336,-396],step:2},
  // r5-gpu: the elevated road band (y -250..-106); road lamps sit above the abyss floor,
  // so neither cityLight (7 m) nor laneLight (abyss only) resolves their pools on tower flanks.
  {key:'roadLight',size:[160,48,192],origin:[-112,-250,-464],step:3}
]
// Which lamps throw light into a grid, and how far and how bright. Shared with the exporter
// (scripts/baking/export-district-lights.mjs) so the offline bake uses the same lamps.
export const lampFilter=(r,power,step)=>!(power<.27||r<step*.55||r>32)
export function lampShape(r,power,step){
  return {radius:Math.max(1.65,Math.min(6,1.68*r/step)),strength:Math.min(1,power)*Math.min(1,6/r)*185}
}
const mark=state=>{if(typeof document!=='undefined')document.documentElement.dataset.spill=state}

function volumeTexture(bytes,[w,h,d]){
  const tex=new T.Data3DTexture(bytes,w,h,d)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// The CPU bake: unoccluded spheres of light. Always runs, so frame 0 is lit; over HTTP the
// pre-baked occluded volumes replace it when assets/lighting/manifest.json says baked: true.
export function bakeSpill(scene,u){
  const pos=new T.Vector3()
  for(const {key,size:[w,h,d],origin,step} of volumes){
    const bytes=new Uint8Array(w*h*d*4)
    for(let i=3;i<bytes.length;i+=4)bytes[i]=255
    scene.traverse(o=>{
      const a=o.geometry?.attributes,lamps=a?.centerRadius
      if(!lamps||!a.radiance)return
      const tint=a.radiance
      for(let i=0;i<lamps.count;i++){
        const r=lamps.getW(i),power=tint.getW(i)
        if(!lampFilter(r,power,step))continue
        pos.fromBufferAttribute(lamps,i).applyMatrix4(o.matrixWorld)
        const x=(pos.x-origin[0])/step-.5,y=(pos.y-origin[1])/step-.5,z=(pos.z-origin[2])/step-.5
        const {radius,strength}=lampShape(r,power,step),rr=1/(radius*radius)
        const red=strength*tint.getX(i),green=strength*tint.getY(i),blue=strength*tint.getZ(i)
        for(let k=Math.max(0,Math.ceil(z-radius));k<=Math.min(d-1,z+radius);k++)
        for(let j=Math.max(0,Math.ceil(y-radius));j<=Math.min(h-1,y+radius);j++)
        for(let l=Math.max(0,Math.ceil(x-radius));l<=Math.min(w-1,x+radius);l++){
          const q=((l-x)**2+(j-y)**2+(k-z)**2)*rr
          if(q>=1)continue
          const weight=(1-q)**2/(1+6*q),index=4*((k*h+j)*w+l)
          bytes[index]=Math.min(255,bytes[index]+red*weight)
          bytes[index+1]=Math.min(255,bytes[index+1]+green*weight)
          bytes[index+2]=Math.min(255,bytes[index+2]+blue*weight)
        }
      }
    })
    const tex=volumeTexture(bytes,[w,h,d])
    if(u[key])u[key].value=tex
    else u[key]={value:tex}
  }
  mark('cpu')
  if(assetsAvailable())loadBakedSpill(u)
}

// Gzip magic: a host that already sent Content-Encoding: gzip hands us the plain bytes.
async function gunzip(buffer){
  const head=new Uint8Array(buffer,0,2)
  if(head[0]!==0x1f||head[1]!==0x8b)return new Uint8Array(buffer)
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * Swap in the occluded volumes baked offline. Reads `${base}manifest.json`; does nothing
 * unless it says `"baked": true`. Each volume entry gives its file (gzip of raw u8 voxels,
 * x fastest, then y, then z) and channels (3 = RGB, 4 = RGBA); size, origin and step must
 * match `volumes` exactly. All volumes swap together or not at all. Resolves true on swap.
 */
export async function loadBakedSpill(u,base='./assets/lighting/'){
  if(typeof fetch==='undefined'||typeof DecompressionStream==='undefined')return false
  try{
    const res=await fetch(base+'manifest.json',{cache:'no-cache'})
    if(!res.ok)return false
    const manifest=await res.json()
    if(manifest?.baked!==true)return false
    const loaded=await Promise.all(volumes.map(async ({key,size,origin,step})=>{
      const entry=manifest.volumes?.[key]
      const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i])
      if(!entry?.file||!same(entry.size,size)||!same(entry.origin,origin)||entry.step!==step)throw new Error(key+': grid mismatch')
      const channels=entry.channels??4,count=size[0]*size[1]*size[2]
      const file=await fetch(base+entry.file)
      if(!file.ok)throw new Error(key+': HTTP '+file.status)
      const raw=await gunzip(await file.arrayBuffer())
      if(raw.length!==count*channels||(channels!==3&&channels!==4))throw new Error(key+': '+raw.length+' bytes')
      let bytes=raw
      if(channels===3){
        bytes=new Uint8Array(count*4)
        for(let i=0,j=0;i<count;i++,j+=3){bytes[4*i]=raw[j];bytes[4*i+1]=raw[j+1];bytes[4*i+2]=raw[j+2];bytes[4*i+3]=255}
      }
      return [key,volumeTexture(bytes,size)]
    }))
    for(const [key,tex] of loaded){
      const old=u[key]?.value
      if(u[key])u[key].value=tex
      else u[key]={value:tex}
      old?.dispose?.()
    }
    mark('baked')
    return true
  }catch(e){
    console.warn('Vesper: baked light volumes not used ('+e.message+'); keeping the CPU bake.')
    return false
  }
}

export const spillGLSL=volumes.map(({key,size,origin,step})=>`
 uniform highp sampler3D ${key};
 vec3 ${key}At(vec3 p){
   vec3 uvw=(p-vec3(${origin.join(',')}))/vec3(${size.map(n=>n*step).join(',')});
   vec3 e=min(uvw,1.-uvw);
   return texture(${key},uvw).rgb*smoothstep(0.,.05,min(e.x,min(e.y,e.z)));
 }
`).join('')+`
 vec3 spill(vec3 p,vec3 n){
   vec3 light=cityLightAt(p+n*3.2);
   if(p.y < -272.)light+=laneLightAt(p+n*1.35)*1.28;
   if(p.y > -252. && p.y < -104.)light+=roadLightAt(p+n*2.1)*1.12;
   return light/(.82+light);
 }
 float cityAOAt(vec3 p){
   vec3 uvw=(p-vec3(-448,-336,-686))/vec3(896,1008,840);
   vec3 e=min(uvw,1.-uvw);
   return mix(1.,texture(cityLight,uvw).a,smoothstep(0.,.05,min(e.x,min(e.y,e.z))));
 }
`
