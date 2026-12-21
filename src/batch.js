import * as T from 'three'
import {paint,halo} from './paint.js'

export function randomSequence(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]

// Each static neighbourhood costs at most three draw calls (four with lifted boxes).
export function assemble(draw,uniforms,kind="BUILDING",strips=false){
  const group=new T.Group(), blocks=[], lifted=[], vertices=[], panes=[], finishes=[], colors=[], lights=[]
  // strips: long, narrow painted quads (gilt lines running up a tower) are a pixel wide or less
  // from a few hundred metres, so they crawl and flash as the camera moves. With strips on, plain
  // (unlit) quads under 0.6 m wide and at least six times as long go in their own batch, which the
  // vertex shader keeps at least ~1.2 px wide and the fragment shader dims by the true coverage.
  const thin={vertices:[],panes:[],finishes:[],colors:[],across:[]}
  // lift: a band laid flush on (or a centimetre over) another box's face, e.g. a landing band on
  // a tier top. A 24-bit depth buffer cannot order such faces beyond ~200 m, so they flicker in
  // stripes and blocks from a dive. Lifted boxes go in their own batch, drawn a few depth steps
  // toward the eye (GPU state only, as civicRig does for its quads; the depth prepass copies it).
  function box(x,y,z,w,h,d,c,lift=false){(lift?lifted:blocks).push(x,y,z,w,h,d,c)}
  function quad(a,b,c,d,color,window=false){
    const tint=rgb(color)
    let out={vertices,panes,finishes,colors},side=null
    if(strips&&kind==="BUILDING"&&!window){
      const e1=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],e2=[d[0]-a[0],d[1]-a[1],d[2]-a[2]]
      const l1=Math.hypot(...e1),l2=Math.hypot(...e2),lo=Math.min(l1,l2)
      if(lo>1e-4&&lo<.6&&Math.max(l1,l2)>=6*lo){
        // half the short edge, signed per vertex: from the strip's centre line out to its edge
        const h=(l1<l2?e1:e2).map(v=>v/2),m=h.map(v=>-v)
        side=l1<l2?[m,h,h,m,h,m]:[m,m,h,m,h,h] // a,b,c,a,c,d
        out=thin
      }
    }
    if(kind==="BUILDING"){
      // true: a lit room. A negative number: a floodlit wash of that strength on bare stone.
      const id=window===true?1+Math.abs(Math.sin(a[0]*4.79+a[1]*1.57+a[2]*.31)):+window||0
      // Keep the six vertices separate from the pane and wash codes.
      const finish=color>>>24
      out.finishes.push(finish,finish,finish,finish,finish,finish)
      out.panes.push(0,0,id, 1,0,id, 1,1,id, 0,0,id, 1,1,id, 0,1,id)
    }
    for(const v of [a,b,c,a,c,d]) {out.vertices.push(...v); out.colors.push(...tint)}
    if(side)for(const v of side)thin.across.push(...v)
  }
  function glow(x,y,z,r,c,intensity=1){lights.push(x,y,z,r,c,intensity)}
  draw({box,quad,glow})
  function boxes(blocks){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),paint(uniforms,true,kind),blocks.length/7)
    const mat=new T.Matrix4(),col=new T.Color()
    const ids=kind==="BUILDING"?new Uint8Array(mesh.count):null
    for(let i=0;i<blocks.length;i+=7){
      mat.makeScale(blocks[i+3],blocks[i+4],blocks[i+5]).setPosition(blocks[i],blocks[i+1],blocks[i+2])
      if(ids)ids[i/7]=blocks[i+6]>>>24
      mesh.setMatrixAt(i/7,mat)
      mesh.setColorAt(i/7,col.setRGB(...rgb(blocks[i+6])))
    }
    if(ids?.some(Boolean)){
      mesh.geometry.setAttribute('finishId',new T.InstancedBufferAttribute(ids,1))
      mesh.material.defines.FINISH=1
    }
    group.add(mesh)
    return mesh
  }
  if(blocks.length)boxes(blocks)
  if(lifted.length){
    const m=boxes(lifted).material
    m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-4
  }
  function painted({vertices,panes,finishes,colors,across}){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    // The triangles are unindexed, so each retains its own flat normal.
    g.computeVertexNormals()
    if(panes.length)g.setAttribute('paneId',new T.Float32BufferAttribute(panes,3))
    g.setAttribute('tint',new T.Float32BufferAttribute(colors,3))
    const material=paint(uniforms,false,kind)
    if(finishes.some(Boolean)){
      g.setAttribute('finishId',new T.Uint8BufferAttribute(finishes,1))
      material.defines.FINISH=1
    }
    const mesh=new T.Mesh(g,material)
    if(across){
      g.setAttribute('across',new T.Float32BufferAttribute(across,3))
      material.defines.STRIP=1
      // Strips are laid a few cm proud of the face they dress (a gilt line 4 cm over a pier), which
      // a 24-bit depth buffer stops resolving at a few hundred metres; draw them over it, as lift does.
      material.polygonOffset=true;material.polygonOffsetFactor=-1;material.polygonOffsetUnits=-4
      // World size of one drawing-buffer pixel at unit depth, for this frame's camera and target.
      if(!uniforms.stripPx)uniforms.stripPx={value:.001}
      mesh.onBeforeRender=(renderer,scene,camera)=>{
        const t=renderer.getRenderTarget(),h=t?t.height:renderer.getContext().drawingBufferHeight
        if(camera.isPerspectiveCamera&&h>0)uniforms.stripPx.value=2*Math.tan(camera.fov*Math.PI/360)/(camera.zoom*h)
      }
    }
    group.add(mesh)
  }
  if(vertices.length)painted({vertices,panes,finishes,colors})
  if(thin.vertices.length)painted(thin)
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
