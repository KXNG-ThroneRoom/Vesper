import {createRequire} from 'node:module'
import {readFileSync as read, writeFileSync} from 'node:fs'
const require=createRequire(import.meta.url)
const {build}=require('esbuild')
const bundle=await build({nodePaths:require.resolve.paths('three'),entryPoints:['src/main.js'],bundle:true,minify:true,write:false,target:'es2020'})
const css=read('src/house.css','utf8')
const license=read('THREE-LICENSE.txt','utf8')
const html=read('src/page.html','utf8')
  .replace('/*house*/',()=>css)
  .replace('/*program*/',()=>`/*! ${license} */\n`+bundle.outputFiles[0].text.replaceAll('</script','<\\/script'))
writeFileSync('Vesper.html',html)
