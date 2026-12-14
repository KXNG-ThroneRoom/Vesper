import * as T from 'three'

// Stone, gallery and rail stay put. Capture their shadows once from the
// opening in the clouds. Trains and weather arrive after this pass.
export function bakeMoon(scene,renderer,u){
 const size=Math.min(3072,renderer.capabilities.maxTextureSize)
 const target=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)})
 const eye=new T.OrthographicCamera(-335,335,330,-330,1,1470)
 const centre=new T.Vector3(0,-14,-192)
 eye.position.copy(centre).addScaledVector(u.moon.value,762)
 eye.lookAt(centre)
 eye.updateMatrixWorld()
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide})
 depth.colorWrite=false
 const hidden=[]
 scene.traverse(o=>{if(o.isMesh&&(o.material.transparent||!o.material.depthWrite)){hidden.push(o);o.visible=false}})
 scene.overrideMaterial=depth
 renderer.setRenderTarget(target);renderer.render(scene,eye);renderer.setRenderTarget(null)
 scene.overrideMaterial=null
 hidden.forEach(o=>o.visible=true)
 u.shadowMatrix.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
 u.shadowMapStatic.value=target.depthTexture
 u.texel.value=1/size
 depth.dispose()
}

export const illumination=`
uniform mat4 shadowMatrix;
uniform sampler2D shadowMapStatic;
uniform float texel, nose;
uniform vec3 moon;
float brushK=1.;          // how loaded the brush is here; set by the surface painter
vec3 edgeTint=vec3(0.);   // the light an upturned arris would catch
float exposed(vec3 p,vec3 N){
 // Cast shadows are brushed in: their edge wanders along the wall by under a metre.
 vec3 o=vec3(n(p.xy*.6+p.z*.43),n(p.zy*.6+p.x*.43+31.),n(p.xz*.6+p.y*.43+57.))-.5;
 o-=N*dot(o,N);
 vec3 uvw=(shadowMatrix*vec4(p+N*.23+o*1.5,1.)).xyz*.5+.5;
 float edge=max(abs(uvw.x-.5),abs(uvw.y-.5));
 if(edge>.5)return .35;
 vec2 uv=uvw.xy/texel-.5;
 vec2 f=fract(uv), b=(floor(uv)+.5)*texel;
 float d=uvw.z-.000105;
 vec2 a=vec2(texel,0.);
 float top=mix(step(d,texture2D(shadowMapStatic,b).x),step(d,texture2D(shadowMapStatic,b+a).x),f.x);
 float bottom=mix(step(d,texture2D(shadowMapStatic,b+a.yx).x),step(d,texture2D(shadowMapStatic,b+a.xx).x),f.x);
 return mix(mix(top,bottom,f.y),.35,smoothstep(.44,.5,edge));
}
vec3 lightScene(vec3 c, vec3 old, vec3 p, vec3 N, float dist){
 vec3 V=normalize(cameraPosition-p);
 float light=exposed(p,N);
 float face=max(0.,dot(moon,N));
 float dark=1.-smoothstep(.19,.58,max(old.r,max(old.b,old.g)));
 float wet=smoothstep(.17,.78,n(p.xz*.26+vec2(.03,p.y*.033)));
 float rim=pow(1.-max(0.,dot(N,V)),3.);
 float gleam=pow(max(0.,dot(normalize(V+moon),N)),12.);
 // The higher ledges see the sky. Lower shafts pick up reflected blue light.
 vec3 cool=vec3(.38,.74,.93);
 float edge=light*(face*(.45+.95*wet)+rim*.7+gleam*(.28+wet));
 // Moonlit planes are designed shapes: a pale slate wash against ink shadow.
 vec3 surface=c*mix(vec3(.46,.56,.74),vec3(1.22,1.36,1.48),light*face);
 surface+=vec3(.03,.048,.066)*light*face*(.55+.8*wet);
 surface+=cool*(.102*edge+.028*max(0.,-N.y));
 surface+=vec3(.32,.075,.029)*(.19+.81*wet)*smoothstep(32.,177.,p.y)*(.48+.52*N.x);
 vec3 lit=mix(c,surface,dark);
 edgeTint=cool*(.03+.08*light)+vec3(.09,.021,.009)*smoothstep(32.,177.,p.y);
 #ifdef RAIL
   vec3 r=p-vec3(0.,-44.,-127.);
   vec2 track=mat2(.932327,-.361615,.361615,.932327)*r.xz;
   float along=track.x-nose;
   float head=smoothstep(-1.,2.,along)*exp(-abs(along)*.052);
   float cone=length(vec2(track.y,r.y-4.8))/(3.3+max(0.,along)*.147);
   lit+=vec3(.93,.65,.28)*head*(1.-smoothstep(.2,1.5,cone));
   edgeTint+=vec3(.3,.2,.08)*head;
   lit+=vec3(.08,.078,.053)*wet*exp(-.3*abs(r.y))*(.15+.85*head);
 #endif
 #ifdef TERRACE
   vec3 lamp=vec3(sign(p.x)*2.32,p.x<0.?.17:1.16,-3.38);
   vec3 ray=lamp-p;
   float attn=1./(.15+dot(ray,ray));
   float key=max(0.,dot(N,normalize(ray)));
   // Lamplight is laid on in strokes and turns ember red where it gives out into shadow.
   float glowI=attn*(.08+.3*key)*brushK;
   vec3 warm=mix(vec3(.82,.17,.045),vec3(1.,.47,.13),smoothstep(.04,.4,glowI));
   lit+=warm*min(.6,glowI)*(.4+.6*wet)*dark;
   edgeTint=edgeTint*.5+vec3(1.,.5,.16)*min(.55,attn*.5);
 #endif
 return lit;
}`
