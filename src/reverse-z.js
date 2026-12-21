import * as T from 'three'

// Reversed depth (2026-12-21). The frame's depth runs from 1 at the near plane to 0 at the far one
// (EXT_clip_control, zero-to-one clip depth) in a 32-bit float buffer. Float precision is relative,
// so reversing spends it evenly with distance: two faces at 2 km separate at well under a
// millimetre, where a 24-bit buffer with a 0.24 m near plane needs about a metre. Floodlit panels
// 8-14 cm off their towers stop fighting.
//
// three 0.180 does the projections, the frustum, the clear and LessEqual (drawn as GreaterEqual).
// What it leaves out is here:
//  - its table turns Equal into NotEqual and Always into Never. The colour twins of the depth
//    prepass test EQUAL (src/depth-pass.js), so those four are swapped back.
//  - polygon offset: negative pulls toward the eye, and reversed that is up. Materials keep the
//    usual values; the GL call is negated.
//  - it re-projects a camera only once that camera is drawing. Anything that reads or jitters the
//    projection before that (src/lens.js, src/temporal.js) needs reverseCamera() first.
//  - a plain T.Camera has nothing to re-project and would throw.
//  - bakes that place or read depth themselves (moon shadow, rain map) run in standardDepth(), so
//    their shaders and their maps stay exactly as they were.
// Without EXT_clip_control, or with ?depth=standard, none of this applies: 24-bit, near 0, far 1.

export function wantReversed(){
 try{return !/[?&]depth=standard\b/.test(location.search)}catch{return true}
}
export const isReversed=renderer=>!!renderer?.state?.buffers?.depth?.getReversed?.()
// The frame's depth buffer. Anything drawn with the city's materials uses the same type.
export const depthType=renderer=>isReversed(renderer)?T.FloatType:T.UnsignedIntType
// GLSL: distance along the view axis = near/mix(<this>,z), for a stored depth z and vec2(near,far).
export const depthSpan=(renderer,range)=>isReversed(renderer)?`${range}.x/${range}.y,1.`:`1.,${range}.x/${range}.y`

const swap={[T.EqualDepth]:T.NotEqualDepth,[T.NotEqualDepth]:T.EqualDepth,[T.AlwaysDepth]:T.NeverDepth,[T.NeverDepth]:T.AlwaysDepth}
T.Camera.prototype.updateProjectionMatrix??=function(){}

function patchState(renderer){
 const depth=renderer.state.buffers.depth,set=depth.setFunc
 depth.setFunc=function(f){return set.call(this,this.getReversed()&&f in swap?swap[f]:f)}
}

// Call once, right after creating the renderer. Returns whether depth is reversed.
export function settleDepth(renderer){
 const on=isReversed(renderer)
 if(typeof document!=='undefined')document.documentElement.dataset.depth=on?'reversed':'standard'
 if(!on)return false
 patchState(renderer)
 const gl=renderer.getContext(),offset=gl.polygonOffset
 gl.polygonOffset=(factor,units)=>isReversed(renderer)?offset.call(gl,-factor,-units):offset.call(gl,factor,units)
 // A restored context gets a new state object; three has reversed it again by now.
 renderer.domElement.addEventListener('webglcontextrestored',()=>{if(isReversed(renderer))patchState(renderer)})
 return true
}

export function reverseCamera(renderer,camera){
 if(camera.reversedDepth||!isReversed(renderer))return
 camera._reversedDepth=true;camera.updateProjectionMatrix()
}

// Draw in the usual convention (clip z -1..1, depth 0 near, 1 far). The polygon offset is flushed on
// both sides so none carries over with the wrong sign. three carries the raw clear value across
// setReversed, so the far-plane clear is set again each way.
export function standardDepth(renderer,draw){
 if(!isReversed(renderer))return draw()
 const {state}=renderer,{depth}=state.buffers
 const turn=reversed=>{state.setPolygonOffset(true,0,0);state.setPolygonOffset(false);depth.setReversed(reversed);depth.setClear(1)}
 turn(false)
 try{return draw()}finally{turn(true)}
}
