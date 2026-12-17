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
const html=read('src/page.html','utf8')
  .replace('/*house*/',()=>css)
  .replace('/*program*/',()=>`/*! ${license} */\n`+bundle.outputFiles[0].text.replaceAll('</script','<\\/script'))
writeFileSync('Vesper.html',html)
writeFileSync('index.html',html)
