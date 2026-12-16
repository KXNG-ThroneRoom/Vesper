import * as T from 'three'

// Bake lamp radiance in world space once. Fine cells for the narrow lower streets,
// broader pools higher up. Sample on the lit side of each surface in the shader.
const volumes=[
  {key:'cityLight',size:[128,144,120],origin:[-448,-336,-686],step:7},
  {key:'laneLight',size:[192,32,224],origin:[-208,-336,-396],step:2}
]
export function bakeSpill(scene,u){
  const pos=new T.Vector3()
  for(const {key,size:[w,h,d],origin,step} of volumes){
    const bytes=new Uint8Array(w*h*d*4)
    scene.traverse(o=>{
      const a=o.geometry?.attributes,lamps=a?.centerRadius
      if(!lamps||!a.radiance)return
      const tint=a.radiance
      for(let i=0;i<lamps.count;i++){
        const r=lamps.getW(i),power=tint.getW(i)
        if(power<.27||r<step*.55||r>32)continue
        pos.fromBufferAttribute(lamps,i).applyMatrix4(o.matrixWorld)
        const x=(pos.x-origin[0])/step-.5,y=(pos.y-origin[1])/step-.5,z=(pos.z-origin[2])/step-.5
        const radius=Math.max(1.65,Math.min(6,1.68*r/step)),rr=1/(radius*radius)
        const strength=Math.min(1,power)*Math.min(1,6/r)*185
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
    const tex=new T.Data3DTexture(bytes,w,h,d)
    tex.magFilter=tex.minFilter=T.LinearFilter
    tex.needsUpdate=true
    u[key]={value:tex}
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
   return light/(.82+light);
 }
`
