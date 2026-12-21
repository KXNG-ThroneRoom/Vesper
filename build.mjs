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
// The opening screen (#boot) has to paint before the city is built, so the program runs on the
// frame after next; a hidden tab cannot wait for rAF and starts at once. A failure hides the
// screen so the #problem message shows.
const deferred=`(function(){var started=false;function start(){if(started)return;started=true;try{${program}}catch(e){document.documentElement.dataset.boot='failed';throw e}}if(document.visibilityState==='hidden'){setTimeout(start,0)}else{requestAnimationFrame(function(){requestAnimationFrame(function(){setTimeout(start,0)})})}})()`
const html=read('src/page.html','utf8')
  .replace('/*house*/',()=>css)
  .replace('/*program*/',()=>deferred)
writeFileSync('Vesper.html',html)
writeFileSync('index.html',html)
