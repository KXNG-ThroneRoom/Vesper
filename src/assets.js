// Shared static asset loader singletons for Vesper (Phase 1).
// Provides Meshopt-enabled GLTFLoader and Basis/KTX2Loader with graceful
// null fallback when running standalone over file:// (Vesper.html).
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'

const DEFAULT_TRANSCODER_PATH='./assets/basis/'

export const ktx2Loader=new KTX2Loader()
ktx2Loader.setTranscoderPath(DEFAULT_TRANSCODER_PATH)

export const gltfLoader=new GLTFLoader()
gltfLoader.setMeshoptDecoder(MeshoptDecoder)
gltfLoader.setKTX2Loader(ktx2Loader)

let detectedRenderer=null
const glbCache=new Map()
const ktx2Cache=new Map()

/**
 * Returns true when running over HTTP(S) where /assets/ can be fetched cleanly.
 * Returns false on file:// (standalone Vesper.html) so callers fall back silently
 * without triggering CORS or console fetch errors.
 */
export function assetsAvailable(){
 if(typeof location==='undefined')return false
 return location.protocol==='http:'||location.protocol==='https:'
}

/**
 * Normalizes an asset path to a subpath-safe relative URL under ./assets/.
 * Accepts 'models/glider.glb', './assets/models/glider.glb', or '/assets/models/glider.glb'.
 */
export function assetUrl(path){
 if(!path)return './assets/'
 if(/^https?:\/\//.test(path)||path.startsWith('blob:')||path.startsWith('data:'))return path
 const clean=String(path).replace(/^\/+/, '').replace(/^\.\//, '')
 return clean.startsWith('assets/')?'./'+clean:'./assets/'+clean
}

/**
 * Bind WebGL compressed-texture support detection to the singleton KTX2Loader.
 * Call once in src/main.js right after creating the WebGLRenderer (and again
 * if a new renderer is ever instantiated).
 */
export function initAssets(renderer,{transcoderPath=DEFAULT_TRANSCODER_PATH}={}){
 ktx2Loader.setTranscoderPath(transcoderPath)
 if(renderer&&renderer!==detectedRenderer){
  ktx2Loader.detectSupport(renderer)
  detectedRenderer=renderer
 }
 gltfLoader.setMeshoptDecoder(MeshoptDecoder)
 gltfLoader.setKTX2Loader(ktx2Loader)
 return {gltfLoader,ktx2Loader}
}

/**
 * Load a .glb/.gltf model via the shared Meshopt+KTX2 GLTFLoader.
 * Returns Promise<GLTF | null>. Resolves to null (never rejects) if assets are
 * unavailable (e.g. file://) or the fetch/parse fails, so scenes keep their
 * procedural fallback geometry without stalling.
 */
export function loadGLB(path,{cache=true}={}){
 if(!assetsAvailable())return Promise.resolve(null)
 const url=assetUrl(path)
 if(cache&&glbCache.has(url))return glbCache.get(url)
 const pending=gltfLoader.loadAsync(url).catch(()=>null)
 if(cache)glbCache.set(url,pending)
 return pending
}

/**
 * Load a .ktx2 compressed texture via the shared KTX2Loader.
 * Returns Promise<CompressedTexture | null>, resolving null on file:// or error.
 */
export function loadKTX2(path,{cache=true}={}){
 if(!assetsAvailable())return Promise.resolve(null)
 const url=assetUrl(path)
 if(cache&&ktx2Cache.has(url))return ktx2Cache.get(url)
 const pending=ktx2Loader.loadAsync(url).catch(()=>null)
 if(cache)ktx2Cache.set(url,pending)
 return pending
}
