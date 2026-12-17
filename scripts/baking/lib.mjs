// Shared helpers for the offline baking scripts (run from the repo root).
import {createRequire} from 'node:module'
import {deflateSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {dirname, resolve} from 'node:path'

const require=createRequire(import.meta.url)
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')

// Bundle a browser entry (source text, resolved from the repo root) into an IIFE string.
// `plugins` lets a script swap a module out (see export-district-lights.mjs).
export async function bundle(contents,plugins=[]){
 const {build}=require(resolve(root,'node_modules/esbuild'))
 const out=await build({stdin:{contents,resolveDir:root,loader:'js'},bundle:true,write:false,format:'iife',target:'es2020',
  nodePaths:[resolve(root,'node_modules')],plugins,logLevel:'error'})
 return out.outputFiles[0].text
}

export async function launch(){
 const {chromium}=await import('playwright-core')
 return chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
}

// Minimal PNG writer: 8-bit RGB (channels 3) or RGBA (channels 4), no filtering, straight alpha.
const crcTable=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c})
function crc32(buf){let c=-1;for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);return (c^-1)>>>0}
function chunk(type,data){
 const len=Buffer.alloc(4);len.writeUInt32BE(data.length)
 const td=Buffer.concat([Buffer.from(type,'ascii'),data]),crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(td))
 return Buffer.concat([len,td,crc])
}
export function encodePNG(pixels,width,height,channels){
 const ihdr=Buffer.alloc(13)
 ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4)
 ihdr[8]=8;ihdr[9]=channels===4?6:2;ihdr[10]=0;ihdr[11]=0;ihdr[12]=0
 const stride=width*channels,raw=Buffer.alloc((stride+1)*height)
 for(let y=0;y<height;y++){raw[y*(stride+1)]=0;Buffer.from(pixels.buffer,pixels.byteOffset+y*stride,stride).copy(raw,y*(stride+1)+1)}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
