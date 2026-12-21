import {createRequire} from 'node:module'
import {copyFileSync, existsSync, mkdirSync, readFileSync as read, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
const require=createRequire(import.meta.url)
const {build}=require('esbuild')
const basisSrc=dirname(require.resolve('three/examples/jsm/libs/basis/basis_transcoder.js'))
const basisDst='assets/basis'
mkdirSync(basisDst,{recursive:true})
mkdirSync('assets/models',{recursive:true})
for(const file of ['basis_transcoder.js','basis_transcoder.wasm']){
 const src=join(basisSrc,file),dst=join(basisDst,file)
 if(existsSync(src))copyFileSync(src,dst)
}
const bundle=await build({nodePaths:require.resolve.paths('three'),entryPoints:['src/main.js'],bundle:true,minify:true,write:false,target:'es2020'})
const css=read('src/house.css','utf8')
const license=read('THREE-LICENSE.txt','utf8')
const program=`/*! ${license} */\n`+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')
// The opening screen (#boot) must be on screen before the city build blocks the main thread.
// On a cold tab requestAnimationFrame can fire before the browser has committed a frame, so
// the program waits for the first paint (PerformanceObserver "paint", buffered) with a short
// timer as fallback; a hidden tab cannot paint and boots at once. A failure hides the screen
// so the #problem message shows.
const deferred=`(function(){var started=false;function start(){if(started)return;started=true;try{${program}}catch(e){document.documentElement.dataset.boot='failed';throw e}}
function wait(){if(document.visibilityState==='hidden'){setTimeout(start,0);return}
var done=false;function go(){if(done)return;done=true;start()}
try{var po=new PerformanceObserver(function(list){var es=list.getEntries();for(var i=0;i<es.length;i++){var n=es[i].name;if(n==='first-paint'||n==='first-contentful-paint'){po.disconnect();go();break}}});po.observe({type:'paint',buffered:true})}catch(e){}
setTimeout(go,600)}
wait()})()`
const html=read('src/page.html','utf8')
  .replace('/*house*/',()=>css)
  .replace('/*program*/',()=>deferred)
writeFileSync('Vesper.html',html)
writeFileSync('index.html',html)
