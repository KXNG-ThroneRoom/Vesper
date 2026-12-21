// What this Mac's headless Chrome exposes: WebGL2 renderer string, GPU timer queries, float targets,
// WebGPU adapter and features. node tools/render/gpu-probe.mjs
import {chromium} from 'playwright-core'
const args=['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--enable-features=Vulkan,WebGPU']
const browser=await chromium.launch({channel:'chrome',headless:true,args})
try{
 const p=await browser.newPage()
 await p.goto(process.argv[2]||'file:///private/tmp/claude-501/s/959044738721/scratchpad/blank.html')
 const r=await p.evaluate(async()=>{
  const c=document.createElement('canvas'),gl=c.getContext('webgl2')
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  const out={ua:navigator.userAgent,webgl:{renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
   timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),floatRT:!!gl.getExtension('EXT_color_buffer_float'),
   halfRT:!!gl.getExtension('EXT_color_buffer_half_float'),parallel:!!gl.getExtension('KHR_parallel_shader_compile'),
   max3D:gl.getParameter(gl.MAX_3D_TEXTURE_SIZE),maxSamples:gl.getParameter(gl.MAX_SAMPLES)}}
  if(navigator.gpu){
   const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
   if(a){const info=a.info||{};out.webgpu={vendor:info.vendor,arch:info.architecture,desc:info.description,features:[...a.features],
    limits:{maxStorageBufferBindingSize:a.limits.maxStorageBufferBindingSize,maxComputeWorkgroupSizeX:a.limits.maxComputeWorkgroupSizeX,maxBufferSize:a.limits.maxBufferSize,maxStorageBuffersPerShaderStage:a.limits.maxStorageBuffersPerShaderStage},
    canvasFormat:navigator.gpu.getPreferredCanvasFormat()}}
   else out.webgpu='no adapter'
  }else out.webgpu='no navigator.gpu'
  return out
 })
 console.log(JSON.stringify(r,null,1))
}finally{await browser.close()}
