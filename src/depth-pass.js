import * as T from 'three'

// Keep the original vertex path and both tunnel cuts. Only the expensive
// surface shading after those cuts can be skipped when writing depth.
function depthMaterial(m){
 if(!m?.isShaderMaterial||!m.userData.roadCarve||m.transparent||!m.depthTest||!m.depthWrite)return null
 const d=m.defines
 // Cloth trims its fringe later. Rail boxes lose detail when drawn twice.
 if(d.CLOTH||(d.RAIL&&d.BOXES))return null
 const fs=m.fragmentShader,anchor='float dist=distance(world,cameraPosition);'
 if(!fs.includes('#define BUS_PAINT 1')||!fs.includes(anchor))return null
 return new T.ShaderMaterial({
  uniforms:m.uniforms,vertexShader:m.vertexShader,defines:{...d},side:m.side,
  depthFunc:m.depthFunc,polygonOffset:m.polygonOffset,
  polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits,
  colorWrite:false,fragmentShader:fs.replace(anchor,'gl_FragColor=vec4(0.);return;'+anchor)
 })
}

// far-field (2026-12-21): the colour pass of a surface the prepass drew. Its depth is already
// final, so it writes none, and it tests EQUAL: a fragment the tunnel cuts removed has no depth of
// its own in the buffer, so the test drops it exactly as the discard did. Built with CUT_BY_DEPTH,
// the shader carries no discard, so the GPU can reject hidden fragments before shading them
// (a discard anywhere in a shader stops that). Same vertex source, uniforms and offsets as the
// prepass, so both land on the same depth. Materials patched at compile time keep their own pass.
function colourMaterial(m,depth){
 if(!depth||m.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return null
 const c=new T.ShaderMaterial({
  uniforms:m.uniforms,vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,
  defines:{...m.defines,CUT_BY_DEPTH:1},side:m.side,
  depthFunc:T.EqualDepth,depthWrite:false,polygonOffset:m.polygonOffset,
  polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits
 })
 c.extensions=m.extensions;c.userData=m.userData
 // temporal.js: a mover writes its flag to alpha through its blending; the twin must do the same.
 if(m.blending===T.CustomBlending)for(const k of ['blending','blendEquation','blendSrc','blendDst','blendEquationAlpha','blendSrcAlpha','blendDstAlpha'])c[k]=m[k]
 sortAs.set(c,m.id)
 return c
}
// The twins draw in their originals' place: three orders opaque draws by material id, and a
// coplanar pair (a skin on its wall) must keep the same winner. Otherwise three's own order.
const sortAs=new WeakMap(),idOf=m=>sortAs.get(m)??m.id
function colourSort(a,b){
 if(a.groupOrder!==b.groupOrder)return a.groupOrder-b.groupOrder
 if(a.renderOrder!==b.renderOrder)return a.renderOrder-b.renderOrder
 const ia=idOf(a.material),ib=idOf(b.material)
 if(ia!==ib)return ia-ib
 if(a.z!==b.z)return a.z-b.z
 return a.id-b.id
}

export function createDepthPass(renderer){
 const cache=new WeakMap(),colour=new WeakMap(),objects=[],materials=[],masks=[],swapped=[],kept=[],own=[]
 function prepare(o){
  if(!o.isMesh&&!o.isPoints&&!o.isLine&&!o.isSprite)return
  const m=o.material
  objects.push(o);materials.push(m);masks.push(o.layers.mask)
  // Hide just this drawable, leaving its children available for traversal.
  if(!o.isMesh||!m?.userData?.roadCarve){o.layers.mask=0;return}
  if(!cache.has(m))cache.set(m,depthMaterial(m))
  const depth=cache.get(m)
  if(depth){
   o.material=depth
   if(renderWithDepth.cutByDepth){
    // A material edited after its twins were made (needsUpdate, or marked as a mover) gets new ones.
    let c=colour.get(m)
    if(c===undefined||(c&&(c.fragmentShader!==m.fragmentShader||c.blending!==m.blending))){c=colourMaterial(m,depth);colour.set(m,c)}
    if(c){swapped.push(o);kept.push(c)}
   }
  }
  else o.layers.mask=0
 }
 // pass: what to do with the scene once each set of twins is in place (src/reflection.js compiles).
 function renderWithDepth(scene,camera,pass=renderer.render){
  const clearDepth=renderer.autoClearDepth
  swapped.length=kept.length=own.length=0 // a failed prepass leaves none behind
  try{
   scene.traverseVisible(prepare)
   pass.call(renderer,scene,camera)
  }finally{
   for(let i=0;i<objects.length;i++){
    objects[i].material=materials[i]
    objects[i].layers.mask=masks[i]
   }
   objects.length=materials.length=masks.length=0
  }
  try{
   renderer.autoClearDepth=false
   for(let i=0;i<swapped.length;i++){own[i]=swapped[i].material;swapped[i].material=kept[i]}
   if(swapped.length)renderer.setOpaqueSort(colourSort)
   pass.call(renderer,scene,camera)
  }finally{
   for(let i=0;i<swapped.length;i++)swapped[i].material=own[i]
   if(swapped.length)renderer.setOpaqueSort?.(null)
   swapped.length=kept.length=own.length=0
   renderer.autoClearDepth=clearDepth
  }
 }
 // A/B switch: false draws the colour pass with the scene's own materials (LEQUAL, with discards).
 renderWithDepth.cutByDepth=true
 return renderWithDepth
}
