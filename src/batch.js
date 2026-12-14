import * as T from 'three'
import {paint,halo} from './paint.js'

export function randomSequence(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]

// Each static neighbourhood costs at most three draw calls.
export function assemble(draw,uniforms,kind="BUILDING"){
  const group=new T.Group(), blocks=[], vertices=[], panes=[], colors=[], lights=[]
  function box(x,y,z,w,h,d,c){blocks.push(x,y,z,w,h,d,c)}
  function quad(a,b,c,d,color,window=false){
    const tint=rgb(color)
    if(kind==="BUILDING"){
      // true: a lit room. A negative number: a floodlit wash of that strength on bare stone.
      const id=window===true?1+Math.abs(Math.sin(a[0]*4.79+a[1]*1.57+a[2]*.31)):+window||0
      panes.push(0,0,id, 1,0,id, 1,1,id, 0,0,id, 1,1,id, 0,1,id)
    }
    for(const v of [a,b,c,a,c,d]) {vertices.push(...v); colors.push(...tint)}
  }
  function glow(x,y,z,r,c,intensity=1){lights.push(x,y,z,r,c,intensity)}
  draw({box,quad,glow})
  if(blocks.length){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),paint(uniforms,true,kind),blocks.length/7)
    const mat=new T.Matrix4(),col=new T.Color()
    for(let i=0;i<blocks.length;i+=7){
      mat.makeScale(blocks[i+3],blocks[i+4],blocks[i+5]).setPosition(blocks[i],blocks[i+1],blocks[i+2])
      mesh.setMatrixAt(i/7,mat)
      mesh.setColorAt(i/7,col.setRGB(...rgb(blocks[i+6])))
    }
    group.add(mesh)
  }
  if(vertices.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    // The triangles are unindexed, so each retains its own flat normal.
    g.computeVertexNormals()
    if(panes.length)g.setAttribute('paneId',new T.Float32BufferAttribute(panes,3))
    g.setAttribute('tint',new T.Float32BufferAttribute(colors,3))
    group.add(new T.Mesh(g,paint(uniforms,false,kind)))
  }
  if(lights.length){
    const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
    const centers=[],tints=[]
    g.instanceCount=lights.length/6
    for(let i=0;i<lights.length;i+=6){
      centers.push(...lights.slice(i,i+4))
      tints.push(...rgb(lights[i+4]),lights[i+5])
    }
    g.setAttribute('centerRadius',new T.InstancedBufferAttribute(new Float32Array(centers),4))
    g.setAttribute('radiance',new T.InstancedBufferAttribute(new Float32Array(tints),4))
    const m=new T.Mesh(g,halo(uniforms))
    m.frustumCulled=false
    group.add(m)
  }
  return group
}
