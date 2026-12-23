(()=>{
const A=window.__A,{T,scene,renderer,camera,film,u,south,heavens}=A,gl=renderer.getContext(),px=new Uint8Array(4)
const P=window.__perf={}
const q=(a,x)=>{const s=[...a].sort((m,n)=>m-n);return s[Math.min(s.length-1,Math.floor(x*s.length))]}
const r2=x=>+x.toFixed(2),r3=x=>+x.toFixed(3)
P.info=()=>{
 const e=gl.getExtension('WEBGL_debug_renderer_info')
 return {renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),vendor:e?gl.getParameter(e.UNMASKED_VENDOR_WEBGL):null,version:gl.getParameter(gl.VERSION),ua:navigator.userAgent,cores:navigator.hardwareConcurrency,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],quality:document.getElementById('view').dataset.quality,temporal:film.temporal.enabled,samples:film.frame.samples}
}
P.size=(w,h)=>{renderer.setPixelRatio(1);renderer.setSize(w,h,false);film.resize(w,h,0)}
const label=i=>{const m=window.__marks||[];let s=null;for(const [n,t] of m){if(n<=i)s=t;else break}return s}
P.groups=()=>scene.children.map((c,i)=>{
 let tris=0,meshes=0
 c.traverse(o=>{if(!o.geometry||!o.isMesh)return;meshes++;const g=o.geometry,n=o.isInstancedMesh?o.count:g.isInstancedBufferGeometry?g.instanceCount:1;tris+=(g.index?g.index.count:g.attributes.position?.count||0)/3*(Number.isFinite(n)?n:1)})
 return {i,name:c.name||'',from:label(i),visible:c.visible,tris:Math.round(tris),meshes}
})
P.frame=()=>{u.clock.value+=1/60;const t0=performance.now();film.render(scene,camera);const t1=performance.now();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return [performance.now()-t0,t1-t0]}
const count=()=>{renderer.info.autoReset=false;renderer.info.reset();P.frame();const c=renderer.info.render.calls,t=renderer.info.render.triangles;renderer.info.autoReset=true;return [c,t]}
const hide=list=>{const was=list.map(o=>o.visible);for(const o of list)o.visible=false;return ()=>list.forEach((o,i)=>o.visible=was[i])}
const all=f=>{const l=[];scene.traverse(o=>{if(o.material&&f(o,Array.isArray(o.material)?o.material[0]:o.material))l.push(o)});return l}
const flat=new Map()
function trivial(){
 const saved=[]
 scene.traverse(o=>{const m=o.material;if(!m?.isShaderMaterial||!o.isMesh)return
  if(!flat.has(m)){
   const raw=m.isRawShaderMaterial,C=raw?T.RawShaderMaterial:T.ShaderMaterial
   const re=/void\s+main\s*\(\s*(void)?\s*\)\s*\{/
   const ok=m.glslVersion!==T.GLSL3&&re.test(m.fragmentShader)&&m.onBeforeCompile===T.Material.prototype.onBeforeCompile
   if(!ok)flat.set(m,null)
   else{
    const n=new C({uniforms:m.uniforms,vertexShader:m.vertexShader,fragmentShader:m.fragmentShader.replace(re,s=>s+'\nif(true){gl_FragColor=vec4(.5,.4,.3,1.);return;}\n'),defines:{...m.defines},side:m.side,transparent:m.transparent,depthWrite:m.depthWrite,depthTest:m.depthTest,blending:m.blending,polygonOffset:m.polygonOffset,polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits})
    n.extensions=m.extensions;flat.set(m,n)
   }
  }
  const n=flat.get(m);if(n){saved.push([o,m]);o.material=n}
 })
 return ()=>{for(const [o,m] of saved)o.material=m}
}
const airZero=()=>{
 const before=scene.onBeforeRender
 scene.onBeforeRender=function(...a){before?.apply(this,a);const f=window.__floorAir;f.busFloorOn.value=0;for(const k of ['busFloorHotC','busFloorShaft'])for(const v of f[k].value)v.w=0}
 return ()=>{scene.onBeforeRender=before}
}
const glowish=(o,m)=>!!(o.geometry?.attributes.centerRadius)
const seeThrough=(o,m)=>o.parent!==heavens&&(m.transparent||m.blending===T.AdditiveBlending)
const C=P.configs={
 full:()=>()=>{},
 control:()=>()=>{},
 'post off (scene passes only)':()=>{const r=film.render;film.render=(s,c)=>{renderer.setRenderTarget(film.frame);film.depth(s,c);renderer.setRenderTarget(null)};return ()=>{film.render=r}},
 'temporal off':()=>{const e=film.temporal.enabled;film.temporal.enabled=false;return ()=>{film.temporal.enabled=e;film.temporal.reset()}},
 'depth prepass off':()=>{const r=film.render;film.render=(s,c)=>r.call(film,s,c,false);return ()=>{film.render=r}},
 'depth twins off':()=>{film.depth.cutByDepth=false;return ()=>{film.depth.cutByDepth=true}},
 'floor air off':airZero,
 'city reflections off':()=>{const U=window.__reflectU,v=U.reflOn.value;U.reflOn.value=0;return ()=>{U.reflOn.value=v}},
 'lamp halos off':()=>hide(all(glowish)),
 'all see-through layers off':()=>hide(all(seeThrough)),
 'sky off':()=>hide([heavens]),
 'smoke off':()=>hide(scene.children.filter(o=>o.name==='smoke')),
 'rain on':()=>{window.__setRain(true,true);return ()=>window.__setRain(false,true)},
 'empty scene (post only)':()=>hide(scene.children.filter(o=>o.visible)),
 'trivial fragment, no prepass':()=>{const a=trivial(),r=film.render;film.render=(s,c)=>{renderer.setRenderTarget(film.frame);renderer.render(s,c);renderer.setRenderTarget(null)};return ()=>{a();film.render=r}},
 'no prepass, no post':()=>{const r=film.render;film.render=(s,c)=>{renderer.setRenderTarget(film.frame);renderer.render(s,c);renderer.setRenderTarget(null)};return ()=>{film.render=r}}
}
const small=(w,h)=>()=>{const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight;P.size(w,h);return ()=>P.size(W,H)}
C['tiny 160x90']=small(160,90)
C['half 640x360']=small(640,360)
const kin=c=>{const f=c.from||'',n=c.name
 const t=[['skyline',/add\(skyline/],['levels+strata+gallery',/add\((levels|strata|gallery)/],['hotel',/landmark/],['rail',/viaduct|railway\(/],['terrace+heights+crescent',/add\((terrace|heights|causeways|crescent)/],['hollow+lyric+belfry+crown+arcade+spine',/hollow|lyric|belfry|crown|arcade|spine/],['life+traffic',/add\(life\)|^traffic\(/],['sky liner',/add\(sky\)/],['gondolas',/gondola/i],['depths+links',/depths|links/],['roads',/add\(roads\)|roadTraffic/],['civic',/civic/i],['sky rail',/skyrail|skyTransit/],['south',/const south|station,u|hall|avenue|for\(const \[root/],['details',/dressed/],['ornament',/^ornament\(/],['drift',/^drift/],['greenery',/^greenery/],['banners',/^banners/],['swing',/^swing/],['smoke',/^smoke/],['blimp',/^blimp/],['eye',/^eye\(/],['outskirts',/outskirts/],['undercity',/undercity\(/],['labour',/labour\(/]]
 for(const [k,re] of t)if(re.test(f))return k
 return n||'other'}
P.kinds=()=>{const by={};for(const g of P.groups()){const k=kin(g);(by[k]??=[]).push(g.i)}return by}
P.groupConfigs=()=>{const by=P.kinds();const out={}
 for(const [k,ids] of Object.entries(by))out['no '+k]=()=>hide(ids.map(i=>P.base[i]).filter(o=>o.visible))
 return out}
P.base=[...scene.children]
P.pose=async v=>{await window.__freeze();window.pose({...v,noRender:true,clock:v.clock??40})}
P.run=(names,{rounds=6,frames=12,skip=3,budget=60000}={})=>{
 const cs={...C,...P.extra},acc=Object.fromEntries(names.map(n=>[n,{ms:[],js:[],med:[]}])),started=performance.now()
 for(const n of names){const back=cs[n]();for(let i=0;i<4;i++)P.frame();acc[n].count=count();back()}
 let done=0
 for(let r=0;r<rounds;r++){
  if(r>=3&&performance.now()-started>budget)break
  const order=r%2?[...names].reverse():[...names],shift=(r*5)%order.length
  const seq=[...order.slice(shift),...order.slice(0,shift)]
  for(const n of seq){
   const back=cs[n]();for(let i=0;i<skip;i++)P.frame()
   const t=[];for(let i=0;i<frames;i++){const [a,b]=P.frame();t.push(a);acc[n].ms.push(a);acc[n].js.push(b)}
   acc[n].med.push(q(t,.5));back()
  }
  done++
 }
 const out={}
 for(const n of names){const a=acc[n],ref=acc[names[0]],ratio=a.med.map((m,i)=>m/ref.med[i])
  out[n]={median:r2(q(a.ms,.5)),p95:r2(q(a.ms,.95)),js:r2(q(a.js,.5)),ratio:r3(q(ratio,.5)),lo:r3(Math.min(...ratio)),hi:r3(Math.max(...ratio)),calls:a.count[0],tris:a.count[1],rounds:done}}
 return out
}
const tileable=o=>o.isMesh&&o.material&&!Array.isArray(o.material)&&o.frustumCulled&&!o.geometry.isInstancedBufferGeometry&&o.geometry.attributes.position
const shown=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true}
const cache=new Map()
function tiles(o,S){
 const key=o.uuid+S;if(cache.has(key))return cache.get(key)
 const g=o.geometry,p=g.attributes.position,idx=g.index,map=new Map(),v=new T.Vector3(),m=new T.Matrix4(),M=o.matrixWorld
 const put=(i,cx,cz,min,max,n)=>{const k=Math.floor(cx/S)+','+Math.floor(cz/S);let t=map.get(k);if(!t)map.set(k,t={box:new T.Box3(),items:[],tris:0,c:[0,0,0]});t.box.expandByPoint(min);t.box.expandByPoint(max);t.items.push(i);t.tris+=n}
 const lo=new T.Vector3(),hi=new T.Vector3()
 if(o.isInstancedMesh){
  if(!g.boundingBox)g.computeBoundingBox()
  const n=(idx?idx.count:p.count)/3,b=new T.Box3()
  for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(M);b.copy(g.boundingBox).applyMatrix4(m);put(i,(b.min.x+b.max.x)/2,(b.min.z+b.max.z)/2,b.min,b.max,n)}
 }else{
  const n=(idx?idx.count:p.count)/3
  for(let i=0;i<n;i++){lo.set(1e9,1e9,1e9);hi.set(-1e9,-1e9,-1e9)
   for(let k=0;k<3;k++){v.fromBufferAttribute(p,idx?idx.getX(i*3+k):i*3+k).applyMatrix4(M);lo.min(v);hi.max(v)}
   put(i,(lo.x+hi.x)/2,(lo.z+hi.z)/2,lo,hi,1)}
 }
 const out=[...map.values()];cache.set(key,out);return out
}
const frustum=()=>{camera.updateMatrixWorld();const c=new T.PerspectiveCamera(camera.fov,camera.aspect,camera.near,camera.far);c.zoom=camera.zoom;c.updateProjectionMatrix();return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,new T.Matrix4().copy(camera.matrixWorld).invert()))}
P.cull=()=>{
 const F=frustum(),eye=camera.position,out={now:0,fixed:0,tileable:0,s:{}}
 for(const S of [64,128])out.s[S]={inFrustum:0,drawTiles:0,beyond300:0,beyond600:0,in300:0,in600:0}
 scene.updateMatrixWorld()
 scene.traverse(o=>{
  if(!o.isMesh||!shown(o)||!o.geometry)return
  const g=o.geometry,n=o.isInstancedMesh?o.count:g.isInstancedBufferGeometry?g.instanceCount:1,t=(g.index?g.index.count:g.attributes.position?.count||0)/3*(Number.isFinite(n)?n:0)
  if(!tileable(o)){out.fixed+=t;return}
  out.tileable+=t
  for(const S of [64,128]){const a=out.s[S]
   for(const c of tiles(o,S)){const d=c.box.distanceToPoint(eye),vis=F.intersectsBox(c.box)
    if(d>300)a.beyond300+=c.tris;if(d>600)a.beyond600+=c.tris
    if(vis){a.inFrustum+=c.tris;a.drawTiles++;if(d>300)a.in300+=c.tris;if(d>600)a.in600+=c.tris}}}
 })
 out.now=count()[1]
 return out
}
function culled(S,far=1e9){
 const F=frustum(),eye=camera.position,made=[],list=[]
 scene.traverse(o=>{if(tileable(o)&&shown(o)&&(o.isInstancedMesh?o.count:o.geometry.attributes.position.count/3)>200)list.push(o)})
 for(const o of list){
  const ids=[];for(const c of tiles(o,S))if(F.intersectsBox(c.box)&&c.box.distanceToPoint(eye)<far)for(const i of c.items)ids.push(i)
  let n=null
  if(ids.length){
   if(o.isInstancedMesh){
    const g=new T.BufferGeometry();g.index=o.geometry.index
    for(const [k,a] of Object.entries(o.geometry.attributes)){
     if(!a.isInstancedBufferAttribute){g.setAttribute(k,a);continue}
     const s=a.itemSize,b=new a.array.constructor(ids.length*s);ids.forEach((i,j)=>{for(let e=0;e<s;e++)b[j*s+e]=a.array[i*s+e]});g.setAttribute(k,new T.InstancedBufferAttribute(b,s,a.normalized))}
    g.boundingSphere=o.geometry.boundingSphere;g.boundingBox=o.geometry.boundingBox
    n=new T.InstancedMesh(g,o.material,ids.length)
    ids.forEach((i,j)=>{for(let e=0;e<16;e++)n.instanceMatrix.array[j*16+e]=o.instanceMatrix.array[i*16+e]})
    if(o.instanceColor){const c=new Float32Array(ids.length*3);ids.forEach((i,j)=>{for(let e=0;e<3;e++)c[j*3+e]=o.instanceColor.array[i*3+e]});n.instanceColor=new T.InstancedBufferAttribute(c,3)}
   }else{
    const g=new T.BufferGeometry();for(const [k,a] of Object.entries(o.geometry.attributes))g.setAttribute(k,a)
    const ix=new Uint32Array(ids.length*3),src=o.geometry.index;ids.forEach((i,j)=>{for(let e=0;e<3;e++)ix[j*3+e]=src?src.getX(i*3+e):i*3+e});g.setIndex(new T.BufferAttribute(ix,1))
    n=new T.Mesh(g,o.material)
   }
   n.frustumCulled=false;n.name=o.name;n.userData=o.userData;n.renderOrder=o.renderOrder;n.onBeforeRender=o.onBeforeRender
   n.matrixAutoUpdate=false;n.matrix.copy(o.matrix)
   o.parent.add(n)
  }
  made.push([o,n])
 }
 for(const [,n] of made)if(n)n.visible=false
 const cfg=()=>{for(const [o,n] of made){o.visible=false;if(n)n.visible=true}return ()=>{for(const [o,n] of made){o.visible=true;if(n)n.visible=false}}}
 cfg.dispose=()=>{for(const [o,n] of made)if(n){n.parent.remove(n);if(n.geometry.index&&!n.isInstancedMesh)n.geometry.setIndex(null)}}
 return cfg
}
P.makeCull=()=>{P.extra={...P.groupConfigs(),'cull 64 m':culled(64),'cull 128 m':culled(128),'cull 64 m, nothing past 600 m':culled(64,600)}
 const a=P.extra['cull 64 m'],b=C['tiny 160x90'],t=C['post off (scene passes only)']
 P.extra['cull 64 m, tiny']=()=>{const x=a(),y=b();return ()=>{y();x()}}}
P.dropCull=()=>{for(const k in P.extra)P.extra[k].dispose?.()}
P.settle=n=>{film.settle(scene,camera,n)}
})()
