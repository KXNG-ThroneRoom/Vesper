import {createServer} from 'node:http'
import {createReadStream, statSync} from 'node:fs'
import {extname, join, normalize, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const MIME={
 '.html':'text/html; charset=utf-8',
 '.js':'application/javascript; charset=utf-8',
 '.mjs':'application/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8',
 '.json':'application/json; charset=utf-8',
 '.wasm':'application/wasm',
 '.glb':'model/gltf-binary',
 '.gltf':'model/gltf+json',
 '.ktx2':'image/ktx2',
 '.bin':'application/octet-stream',
 '.jpg':'image/jpeg',
 '.jpeg':'image/jpeg',
 '.png':'image/png',
 '.webp':'image/webp',
 '.svg':'image/svg+xml',
 '.mp3':'audio/mpeg',
 '.ogg':'audio/ogg',
 '.wav':'audio/wav',
}

export function startServer(rootDir=process.cwd(),port=0){
 const root=resolve(rootDir)
 const server=createServer((req,res)=>{
  const raw=(req.url||'/').split('?')[0]
  const reqPath=raw==='/'?'/index.html':decodeURIComponent(raw)
  const safe=normalize(reqPath).replace(/^(\.\.[/\\])+/, '')
  const full=resolve(root,safe.replace(/^[/\\]+/, ''))
  if(!full.startsWith(root)){res.writeHead(403);res.end('Forbidden');return}
  let stat
  try{stat=statSync(full)}catch{
   if(reqPath==='/favicon.ico'){res.writeHead(204);res.end();return}
   res.writeHead(404);res.end('Not Found');return
  }
  if(!stat.isFile()){res.writeHead(404);res.end('Not Found');return}
  const type=MIME[extname(full).toLowerCase()]||'application/octet-stream'
  res.writeHead(200,{'Content-Type':type,'Content-Length':stat.size,'Cache-Control':'no-cache'})
  if(req.method==='HEAD'){res.end();return}
  createReadStream(full).pipe(res)
 })
 return new Promise((ok,fail)=>{
  server.once('error',fail)
  server.listen(port,'127.0.0.1',()=>{
   const addr=server.address()
   ok({server,port:addr.port,url:`http://127.0.0.1:${addr.port}`,close:()=>new Promise(r=>server.close(r))})
  })
 })
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.argv[2]||4173)
 const {url}=await startServer(process.cwd(),port)
 console.log(`Vesper static server listening at ${url}`)
}
