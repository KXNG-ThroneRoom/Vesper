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
  {key:'roadLight',size:[160,48,192],origin:[-112,-250,-464],step:3},
  // r6-light: the Undercity's street-scale grid. laneLight's band and step (aligned to its cells),
  // over the floor laneLight never reached: the courts, Long Street, the works, the Retort, Back
  // Lane and the Heap (x -336..304, z -652..-352). Where it overlaps laneLight's fading edge the
  // two are cross-faded in spill(), so there is no seam. Baked only by src/light-bake.js; no
  // offline file (optional: loadBakedSpill does not require it).
  {key:'underLight',size:[320,32,150],origin:[-336,-336,-652],step:2,optional:true}
]
// Which lamps throw light into a grid, and how far and how bright. Shared with the exporter
// (scripts/baking/export-district-lights.mjs) so the offline bake uses the same lamps.
export const lampFilter=(r,power,step)=>!(power<.27||r<step*.55||r>32)
export function lampShape(r,power,step){
  return {radius:Math.max(1.65,Math.min(6,1.68*r/step)),strength:Math.min(1,power)*Math.min(1,6/r)*185}
}
// r6-light: one lamp's pool on a grid of `step` m, or null if the grid skips it: radius (cells),
// peak strength (0..255) and falloff k of the weight (1-q)²/(1+k·q), q = (d/radius)².
//   kind 0, a halo: lampFilter + lampShape, exactly as before (k 6: a hot core, a short tail).
//   kind 1, a lamp-only throw (the Undercity's street lamps, braziers, hearths): r is its reach in
//   metres, power its strength; a broader pool (k 2) so a street between lamps is lit, not dotted.
// Self-contained apart from its arguments: it is stringified into the light worker.
export function lampPool(r,power,kind,step,filter=lampFilter,shape=lampShape){
  if(kind===1)return step>3?null:{radius:Math.max(1.65,Math.min(9,r/step)),strength:Math.min(1,.32*power)*185,falloff:2}
  // A small, bright fixture may sit several metres above its receiving plane.
  // The coarse grid needs a minimum footprint, with energy scaled down by area.
  // Keep the halo itself and the fine street grids unchanged.
  if(step>3 && r>=2 && r<step*.55 && power>=.55){
    const scale=r/(step*.55)
    return {radius:1.85,strength:145*Math.min(1,power)*scale*scale,falloff:3}
  }
  if(!filter(r,power,step))return null
  const s=shape(r,power,step)
  return {radius:s.radius,strength:s.strength,falloff:6}
}
const mark=state=>{if(typeof document!=='undefined')document.documentElement.dataset.spill=state}

function volumeTexture(bytes,[w,h,d]){
  const tex=new T.Data3DTexture(bytes,w,h,d)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// r6-light: every static lamp in the scene as one flat list, stride LAMP: world x,y,z, halo radius,
// tint r,g,b, power, kind (0: a halo; 1: a lamp-only throw, see lampPool). Moving lamps are left out: dynamic attributes (cabs) and meshes that move
// themselves before each draw (lift cages, tram, airship). Lamps no grid would keep are dropped.
export const LAMP=9
export function gatherLamps(scene){
  scene.updateMatrixWorld(true)
  const out=[],pos=new T.Vector3()
  scene.traverse(o=>{
    const a=o.geometry?.attributes,lamps=a?.centerRadius,tint=a?.radiance
    if(!lamps||!tint||lamps.usage===T.DynamicDrawUsage)return
    if(o.onBeforeRender!==T.Object3D.prototype.onBeforeRender)return
    for(let i=0;i<lamps.count;i++){
      const r=lamps.getW(i),power=tint.getW(i)
      if(!volumes.some(v=>lampFilter(r,power,v.step)))continue
      pos.fromBufferAttribute(lamps,i).applyMatrix4(o.matrixWorld)
      out.push(pos.x,pos.y,pos.z,r,tint.getX(i),tint.getY(i),tint.getZ(i),power,0)
    }
  })
  return new Float32Array(out)
}

// r6-light: lamp-only descriptors [x,y,z, reach m, colour, strength] (the Undercity's warm lights
// that people and cloth take a plane from) as lamp-list entries of kind 1 (see lampPool).
export function reachLamps(list){
  const out=[]
  for(const [x,y,z,reach,col,k] of list??[])out.push(x,y,z,reach,((col>>16)&255)/255,((col>>8)&255)/255,(col&255)/255,k,1)
  return new Float32Array(out)
}

// The instant pass: unoccluded spheres of light splatted from a lamp list, so frame 0 is lit.
// The occluded bake (src/light-bake.js) then replaces it brick by brick after boot.
// r6-light: `keys` limits the splat to those grids (the rest start dark, alpha 255, and the
// progressive bake fills them); by default every grid is splatted, as before.
export function splatLamps(list,u,keys=null){
  for(const {key,size:[w,h,d],origin,step} of volumes){
    const bytes=new Uint8Array(w*h*d*4)
    new Uint32Array(bytes.buffer).fill(0xff000000) // alpha 255 (little-endian RGBA)
    const these=keys&&!keys.includes(key)?0:list.length
    for(let n=0;n<these;n+=LAMP){
      const pool=lampPool(list[n+3],list[n+7],list[n+8],step)
      if(!pool)continue
      const x=(list[n]-origin[0])/step-.5,y=(list[n+1]-origin[1])/step-.5,z=(list[n+2]-origin[2])/step-.5
      const {radius,strength,falloff}=pool,rr=1/(radius*radius)
      const red=strength*list[n+4],green=strength*list[n+5],blue=strength*list[n+6]
      for(let k=Math.max(0,Math.ceil(z-radius));k<=Math.min(d-1,z+radius);k++)
      for(let j=Math.max(0,Math.ceil(y-radius));j<=Math.min(h-1,y+radius);j++)
      for(let l=Math.max(0,Math.ceil(x-radius));l<=Math.min(w-1,x+radius);l++){
        const q=((l-x)**2+(j-y)**2+(k-z)**2)*rr
        if(q>=1)continue
        const weight=(1-q)**2/(1+falloff*q),index=4*((k*h+j)*w+l)
        bytes[index]=Math.min(255,bytes[index]+red*weight)
        bytes[index+1]=Math.min(255,bytes[index+1]+green*weight)
        bytes[index+2]=Math.min(255,bytes[index+2]+blue*weight)
      }
    }
    const tex=volumeTexture(bytes,[w,h,d])
    if(u[key])u[key].value=tex
    else u[key]={value:tex}
  }
  mark('cpu')
  if(assetsAvailable())loadBakedSpill(u)
}

// The CPU bake: unoccluded spheres of light. Always runs, so frame 0 is lit; over HTTP the
// pre-baked occluded volumes replace it when assets/lighting/manifest.json says baked: true.
// r6-light: now gather + splat; architecture() calls the two itself, after the Undercity.
export function bakeSpill(scene,u){
  const list=gatherLamps(scene)
  splatLamps(list,u)
  return list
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
    const loaded=await Promise.all(volumes.filter(v=>!v.optional||manifest.volumes?.[v.key]).map(async ({key,size,origin,step})=>{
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

const LANE=volumes.find(v=>v.key==='laneLight')
export const spillGLSL=volumes.map(({key,size,origin,step})=>`
 uniform highp sampler3D ${key};
 vec3 ${key}At(vec3 p){
   vec3 uvw=(p-vec3(${origin.join(',')}))/vec3(${size.map(n=>n*step).join(',')});
   vec3 e=min(uvw,1.-uvw);
   return texture(${key},uvw).rgb*smoothstep(0.,.05,min(e.x,min(e.y,e.z)));
 }
`).join('')+`
 // r6-light: laneLight's own edge fade across x and z (not y), for the cross-fade with underLight
 float laneXZ(vec3 p){
   vec3 uvw=(p-vec3(${LANE.origin.join(',')}))/vec3(${LANE.size.map(n=>n*LANE.step).join(',')});
   vec2 e=min(uvw.xz,1.-uvw.xz);
   return smoothstep(0.,.05,min(e.x,e.y));
 }
 vec3 spill(vec3 p,vec3 n){
   vec3 light=cityLightAt(p+n*3.2);
   if(p.y < -272.){vec3 q=p+n*1.35;light+=(laneLightAt(q)+underLightAt(q)*(1.-laneXZ(q)))*1.28;} // r6-light: + the Undercity
   if(p.y > -252. && p.y < -104.)light+=roadLightAt(p+n*2.1)*1.12;
   return light/(.82+light);
 }
 float cityAOAt(vec3 p){
   vec3 uvw=(p-vec3(-448,-336,-686))/vec3(896,1008,840);
   vec3 e=min(uvw,1.-uvw);
   return mix(1.,texture(cityLight,uvw).a,smoothstep(0.,.05,min(e.x,min(e.y,e.z))));
 }
`
