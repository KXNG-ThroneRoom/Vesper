// Pre-bake the two startup textures to KTX2.
//
//   node scripts/baking/export-textures.mjs            # render PNGs + encode KTX2
//   node scripts/baking/export-textures.mjs --png-only # render PNGs only
//
// 1. Drives headless Chrome (playwright-core) to run the real generators from src/pigment.js
//    (pigmentPixels, 1024×1024 RGBA) and src/clouds.js (cloudCanvas, 3072×768), twice each,
//    and asserts the two runs are byte-identical before writing /tmp/vesper-baking/*.png.
// 2. Encodes them with Binomial's basisu (Homebrew: `brew install basis_universal`, v2.50):
//    pigment.ktx2    UASTC LDR 4x4 + Zstd, full mip chain (wrap), LINEAR transfer -> NoColorSpace
//    cloudStudy.ktx2 ETC1S, full mip chain (wrap), LINEAR transfer (the study is sampled raw)
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync, statSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {bundle, encodePNG, launch, root} from './lib.mjs'

const OUT='/tmp/vesper-baking',DST=join(root,'assets/textures')
mkdirSync(OUT,{recursive:true});mkdirSync(DST,{recursive:true})

const script=await bundle(`
 import {pigmentPixels} from './src/pigment.js'
 import {cloudCanvas} from './src/clouds.js'
 const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)}
 window.bake={
  pigment:()=>b64(pigmentPixels()),
  clouds:()=>{const c=cloudCanvas(),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data
   const rgb=new Uint8Array(c.width*c.height*3)
   for(let i=0,j=0;i<d.length;i+=4,j+=3){rgb[j]=d[i];rgb[j+1]=d[i+1];rgb[j+2]=d[i+2]}
   return b64(rgb)}
 }
`)

const browser=await launch()
const sha=b=>createHash('sha256').update(b).digest('hex')
const runs={pigment:[],clouds:[]}
try{
 for(let pass=0;pass<2;pass++){
  // A fresh page per pass: the generators are seeded, so the bytes must not depend on page state.
  const page=await browser.newPage()
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.setContent('<!doctype html><title>bake</title>')
  await page.addScriptTag({content:script})
  for(const key of ['pigment','clouds'])runs[key].push(Buffer.from(await page.evaluate(k=>window.bake[k](),key),'base64'))
  await page.close()
  if(errors.length)throw new Error(errors.join('\n'))
 }
}finally{await browser.close()}

for(const key of ['pigment','clouds']){
 const [a,b]=runs[key]
 if(!a.equals(b))throw new Error(`${key}: generator output differs between runs`)
}
const pig=runs.pigment[0],cld=runs.clouds[0]
if(pig.length!==1024*1024*4||cld.length!==3072*768*3)throw new Error('unexpected generator size')
writeFileSync(join(OUT,'pigment.png'),encodePNG(pig,1024,1024,4))
writeFileSync(join(OUT,'cloudStudy.png'),encodePNG(cld,3072,768,3))
writeFileSync(join(OUT,'pigment.rgba'),pig)
writeFileSync(join(OUT,'cloudStudy.rgb'),cld)
console.log('pigment    1024x1024 RGBA sha256',sha(pig))
console.log('cloudStudy 3072x768  RGB  sha256',sha(cld))

if(!process.argv.includes('--png-only')){
 const basisu=(args)=>execFileSync('basisu',args,{stdio:['ignore','ignore','inherit']})
 basisu(['-uastc','-uastc_level','3','-mipmap','-mip_linear','-linear','-ktx2',
  '-output_file',join(DST,'pigment.ktx2'),join(OUT,'pigment.png')])
 basisu(['-etc1s','-q','255','-comp_level','4','-mipmap','-mip_linear','-linear','-ktx2',
  '-output_file',join(DST,'cloudStudy.ktx2'),join(OUT,'cloudStudy.png')])
 for(const f of ['pigment.ktx2','cloudStudy.ktx2'])console.log(f,statSync(join(DST,f)).size,'bytes')
}
