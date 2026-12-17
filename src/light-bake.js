// r6-light: progressive, occluded lamp light.
//
// Boot splats every static lamp as an unoccluded sphere (src/spill.js splatLamps), so frame 0 is
// lit in ~30 ms. Right after, a Web Worker re-bakes the same three light volumes with shadow rays:
// for every lamp and every voxel in its reach, one segment from the lamp to the voxel centre is
// tested against the collision world's solids (oriented boxes and loose triangles, plus the
// Undercity's proxy boxes). Bricks of 16³ voxels are baked nearest the player first (the terrace
// and avenue, then outward and downward as he glides), posted back as they finish, and faded in
// over about a second with partial texture uploads, so nothing pops.
//
// Contracts kept: u.cityLight/laneLight/roadLight stay the same RGBA8 Data3DTextures with the same
// grids (the uniform objects and texture objects are never replaced), alpha stays 255, and
// `.image.data` is always what is on the GPU (src/glider-light.js reads it on the CPU).
//
// window.vesperLight = {mode, done, progress, bricks, total, ms, fading} for tests and renders.
import * as T from 'three'
import {volumes,lampFilter,lampShape,lampPool,LAMP} from './spill.js'

export const BRICK=16
const FADE=1000 // ms

// The bake itself. Self-contained (no imports, no outer names), so it can be stringified into a
// blob worker; node and the main-thread fallback call it directly. pool(r,power,kind,step) is
// spill.js's lampPool, passed in. Lamps come with stride 9 (spill.js LAMP).
export function lightCore(pool){
  let lamps=null,boxes=null,faces=null,nb=0,nf=0,brick=16
  const vols=[],stats={pairs:0,rays:0,tests:0,bricks:0,posted:0}
  // Occluder grid (compressed rows): CELL m cells over the volumes' domain -> occluder ids
  // (boxes 0..nb-1, faces nb..). The few huge solids (ground slabs) are kept apart and checked
  // everywhere. Built in slices, with no hash-table growth, so the fallback never stalls.
  const CELL=12,huge=[]
  let G0=null,GX=0,GY=0,GZ=0,start=null,ids=null
  let stamp=null,stampN=0
  const cellRange=(lo,hi,k,n)=>[Math.max(0,Math.floor((lo-G0[k])/CELL)),Math.min(n-1,Math.floor((hi-G0[k])/CELL))]
  // Visit each occluder whose cell range meets the box [x0..x1]x[y0..y1]x[z0..z1] once (plus the huge).
  function near(x0,y0,z0,x1,y1,z1,visit){
    stampN++
    for(const id of huge){stamp[id]=stampN;visit(id)}
    const [i0,i1]=cellRange(x0,x1,0,GX),[j0,j1]=cellRange(y0,y1,1,GY),[k0,k1]=cellRange(z0,z1,2,GZ)
    for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const c=(k*GY+j)*GX+i
      for(let n=start[c];n<start[c+1];n++){const id=ids[n];if(stamp[id]!==stampN){stamp[id]=stampN;visit(id)}}
    }
  }
  // soft shadows: the lamp's light leaves from its centre and up to 8 points on a sphere of
  // radius jr (30% of the halo, 0.2..JR m) around it
  const JR=1.2,TAP=[],SLACK=.65 // slack: cells (capped at 3 m) behind a surface that still take its light
  for(let t=0;t<8;t++){const y=1-(t+.5)/4,r=Math.sqrt(Math.max(0,1-y*y)),a=t*2.39996
    TAP.push(Math.cos(a)*r,y,Math.sin(a)*r)}

  function occBounds(id,out){
    if(id<nb){const b=id*15
      for(let k=0;k<3;k++){const r=Math.abs(boxes[b+3+k])*boxes[b+12]+Math.abs(boxes[b+6+k])*boxes[b+13]+Math.abs(boxes[b+9+k])*boxes[b+14]
        out[k]=boxes[b+k]-r;out[k+3]=boxes[b+k]+r}}
    else{const f=(id-nb)*9
      for(let k=0;k<3;k++){out[k]=faces[f+k]+Math.min(0,faces[f+3+k],faces[f+6+k]);out[k+3]=faces[f+k]+Math.max(0,faces[f+3+k],faces[f+6+k])}}
    return out
  }

  // Init and bake are generators that yield every so often, so the main-thread fallback can
  // slice them to a few ms a frame; the worker and node just run them through (run()).
  const run=g=>{let r;while(!(r=g.next()).done);return r.value}
  function* countCells(count,span,bb){
    let work=0
    for(let id=0;id<nb+nf;id++){
      if(++work>3000){work=0;yield}
      occBounds(id,bb)
      const [i0,i1]=cellRange(bb[0],bb[3],0,GX),[j0,j1]=cellRange(bb[1],bb[4],1,GY),[k0,k1]=cellRange(bb[2],bb[5],2,GZ)
      const cells=i1<i0||j1<j0||k1<k0?0:(i1-i0+1)*(j1-j0+1)*(k1-k0+1),q=id*6
      span[q]=i0;span[q+1]=cells>20000?-1:i1;span[q+2]=j0;span[q+3]=j1;span[q+4]=k0;span[q+5]=k1
      if(!cells)continue
      if(cells>20000){huge.push(id);continue}
      work+=cells
      for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)count[(k*GY+j)*GX+i]++
    }
  }
  function* fillCells(span){
    let work=0
    for(let id=0;id<nb+nf;id++){
      if(++work>3000){work=0;yield}
      const q=id*6,i0=span[q],i1=span[q+1],j0=span[q+2],j1=span[q+3],k0=span[q+4],k1=span[q+5]
      if(i1<i0||j1<j0||k1<k0)continue
      work+=(i1-i0+1)*(j1-j0+1)*(k1-k0+1)
      for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)ids[--start[(k*GY+j)*GX+i]]=id
    }
  }
  function* initSteps(m){
    lamps=m.lamps;boxes=m.boxes;faces=m.faces;nb=boxes.length/15;nf=faces.length/9;brick=m.brick||16
    const bb=new Float64Array(6)
    // the domain: every volume, grown by the farthest reach (9 cells) and the lamp jitter
    G0=[Infinity,Infinity,Infinity];const G1=[-Infinity,-Infinity,-Infinity]
    for(const v of m.vols)for(let k=0;k<3;k++){const pad=10*v.step+JR
      G0[k]=Math.min(G0[k],v.origin[k]-pad);G1[k]=Math.max(G1[k],v.origin[k]+v.size[k]*v.step+pad)}
    GX=Math.ceil((G1[0]-G0[0])/CELL);GY=Math.ceil((G1[1]-G0[1])/CELL);GZ=Math.ceil((G1[2]-G0[2])/CELL)
    const N=GX*GY*GZ,count=new Uint32Array(N),span=new Int32Array((nb+nf)*6)
    yield* countCells(count,span,bb)
    // prefix sums: start[c] is one past the end of cell c's run; fillCells fills it downward
    let total=0
    start=new Uint32Array(N+1)
    for(let c=0;c<N;c++){total+=count[c];start[c+1]=total;if(c%100000===99999)yield}
    for(let c=0;c<N;c++){start[c]=start[c+1];if(c%100000===99999)yield}
    ids=new Uint32Array(total)
    yield
    yield* fillCells(span)
    // now start[c] is the first of cell c's run and start[c+1] its end
    stamp=new Uint32Array(nb+nf)
    for(const v of m.vols){
      yield
      const [w,h,d]=v.size,o=v.origin,s=v.step
      // lamps this grid keeps, stride 9, in grid units: x,y,z (voxel-centre space), radius,
      // r,g,b strength, lamp index, falloff
      const L=[]
      for(let n=0;n<lamps.length;n+=9){
        const sh=pool(lamps[n+3],lamps[n+7],lamps[n+8],s)
        if(!sh)continue
        L.push((lamps[n]-o[0])/s-.5,(lamps[n+1]-o[1])/s-.5,(lamps[n+2]-o[2])/s-.5,sh.radius,
          sh.strength*lamps[n+4],sh.strength*lamps[n+5],sh.strength*lamps[n+6],n/9,sh.falloff)
      }
      const lamp=new Float32Array(L)
      yield
      // bricks, and the lamps whose sphere reaches each (plus a one-voxel apron for the dilation)
      const bw=Math.ceil(w/brick),bh=Math.ceil(h/brick),bd=Math.ceil(d/brick)
      const lists=Array.from({length:bw*bh*bd},()=>[])
      yield
      for(let n=0;n<lamp.length;n+=9){
        if(n%4500===4491)yield
        const x=lamp[n],y=lamp[n+1],z=lamp[n+2],R=lamp[n+3]+1
        const i0=Math.max(0,Math.floor((x-R)/brick)),i1=Math.min(bw-1,Math.floor((x+R)/brick))
        const j0=Math.max(0,Math.floor((y-R)/brick)),j1=Math.min(bh-1,Math.floor((y+R)/brick))
        const k0=Math.max(0,Math.floor((z-R)/brick)),k1=Math.min(bd-1,Math.floor((z+R)/brick))
        for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)lists[(k*bh+j)*bw+i].push(n)
      }
      const vi=vols.length
      const bricks=[]
      lists.forEach((list,id)=>{if(list.length)bricks.push({v:vi,id,i:id%bw,j:(id/bw|0)%bh,k:id/(bw*bh)|0,lamps:list})})
      vols.push({key:v.key,size:v.size,origin:o,step:s,lamp,bricks,cand:new Map()})
    }
    return {lamps:lamps.length/9,boxes:nb,faces:nf,bricks:vols.reduce((a,v)=>a+v.bricks.length,0)}
  }
  const init=m=>run(initSteps(m))

  // Solid mask of a region: voxel centres inside a box. Those voxels take the mean of their open
  // neighbours afterwards, so walls do not darken the light just outside them (trilinear filtering).
  function maskRegion(V,ax0,ay0,az0,rw,rh,rd,solid){
    solid.fill(0,0,rw*rh*rd)
    const s=V.step,o=V.origin,bb=new Float64Array(6)
    const x0=o[0]+ax0*s,y0=o[1]+ay0*s,z0=o[2]+az0*s,x1=x0+rw*s,y1=y0+rh*s,z1=z0+rd*s
    near(x0,y0,z0,x1,y1,z1,id=>{
        if(id>=nb)return
        occBounds(id,bb);const b=id*15
        const i0=Math.max(0,Math.ceil((bb[0]-o[0])/s-.5)-ax0),i1=Math.min(rw-1,Math.floor((bb[3]-o[0])/s-.5)-ax0)
        const j0=Math.max(0,Math.ceil((bb[1]-o[1])/s-.5)-ay0),j1=Math.min(rh-1,Math.floor((bb[4]-o[1])/s-.5)-ay0)
        const k0=Math.max(0,Math.ceil((bb[2]-o[2])/s-.5)-az0),k1=Math.min(rd-1,Math.floor((bb[5]-o[2])/s-.5)-az0)
        for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
          const px=o[0]+(ax0+i+.5)*s-boxes[b],py=o[1]+(ay0+j+.5)*s-boxes[b+1],pz=o[2]+(az0+k+.5)*s-boxes[b+2]
          if(Math.abs(px*boxes[b+3]+py*boxes[b+4]+pz*boxes[b+5])>boxes[b+12])continue
          if(Math.abs(px*boxes[b+6]+py*boxes[b+7]+pz*boxes[b+8])>boxes[b+13])continue
          if(Math.abs(px*boxes[b+9]+py*boxes[b+10]+pz*boxes[b+11])>boxes[b+14])continue
          solid[(k*rh+j)*rw+i]=1
        }
    })
  }

  // Occluders near a lamp (its sphere's bounds), cached per grid and lamp as ids. A box holding
  // the lamp is its own fixture and casts nothing; nor does a face the lamp sits on (within 30 cm),
  // which is its sign or pane.
  function candidates(V,n){
    let c=V.cand.get(n);if(c)return c
    const s=V.step,o=V.origin,R=V.lamp[n+3]*s+s*.9+JR
    const x=o[0]+(V.lamp[n]+.5)*s,y=o[1]+(V.lamp[n+1]+.5)*s,z=o[2]+(V.lamp[n+2]+.5)*s
    const list=[],bb=new Float64Array(6)
    near(x-R,y-R,z-R,x+R,y+R,z+R,id=>{
        occBounds(id,bb)
        if(bb[0]>x+R||bb[3]<x-R||bb[1]>y+R||bb[4]<y-R||bb[2]>z+R||bb[5]<z-R)return
        if(id<nb){const b=id*15,dx=x-boxes[b],dy=y-boxes[b+1],dz=z-boxes[b+2]
          if(Math.abs(dx*boxes[b+3]+dy*boxes[b+4]+dz*boxes[b+5])<=boxes[b+12]+.12&&
             Math.abs(dx*boxes[b+6]+dy*boxes[b+7]+dz*boxes[b+8])<=boxes[b+13]+.12&&
             Math.abs(dx*boxes[b+9]+dy*boxes[b+10]+dz*boxes[b+11])<=boxes[b+14]+.12)return
        }else{const f=(id-nb)*9
          const e1x=faces[f+3],e1y=faces[f+4],e1z=faces[f+5],e2x=faces[f+6],e2y=faces[f+7],e2z=faces[f+8]
          const sx=x-faces[f],sy=y-faces[f+1],sz=z-faces[f+2]
          const nx=e1y*e2z-e1z*e2y,ny=e1z*e2x-e1x*e2z,nz=e1x*e2y-e1y*e2x,nl=Math.hypot(nx,ny,nz)||1
          if(Math.abs(sx*nx+sy*ny+sz*nz)/nl<.3){
            const d00=e1x*e1x+e1y*e1y+e1z*e1z,d01=e1x*e2x+e1y*e2y+e1z*e2z,d11=e2x*e2x+e2y*e2y+e2z*e2z
            const d20=sx*e1x+sy*e1y+sz*e1z,d21=sx*e2x+sy*e2y+sz*e2z,den=d00*d11-d01*d01
            if(den>0){const v=(d11*d20-d01*d21)/den,w=(d00*d21-d01*d20)/den
              if(v>-.1&&w>-.1&&v+w<1.1)return}
          }
        }
        list.push(id)
    })
    // throw lamps (kind 1) carry a reach, not a halo radius: their jitter is a lantern's size
    const li=V.lamp[n+7]*9,size=lamps[li+8]===1?1.5:lamps[li+3]
    c={x,y,z,ids:list,jr:Math.min(JR,Math.max(.2,.3*size))}
    V.cand.set(n,c)
    return c
  }
  // Ray-local data for one origin. Boxes: o (origin in box frame), half sizes (less 3 cm), axes.
  // Faces: e1, e2, s=origin-a, q=s×e1.
  function local(ids,x,y,z){
    let nB=0,nF=0
    for(const id of ids)id<nb?nB++:nF++
    const B=new Float64Array(nB*15),F=new Float64Array(nF*12)
    let i=0,j=0
    for(const id of ids){
      if(id<nb){const b=id*15,dx=x-boxes[b],dy=y-boxes[b+1],dz=z-boxes[b+2]
        B[i]=dx*boxes[b+3]+dy*boxes[b+4]+dz*boxes[b+5];B[i+1]=dx*boxes[b+6]+dy*boxes[b+7]+dz*boxes[b+8];B[i+2]=dx*boxes[b+9]+dy*boxes[b+10]+dz*boxes[b+11]
        B[i+3]=boxes[b+12]-.03;B[i+4]=boxes[b+13]-.03;B[i+5]=boxes[b+14]-.03
        for(let k=0;k<9;k++)B[i+6+k]=boxes[b+3+k]
        i+=15
      }else{const f=(id-nb)*9
        const e1x=faces[f+3],e1y=faces[f+4],e1z=faces[f+5]
        const sx=x-faces[f],sy=y-faces[f+1],sz=z-faces[f+2]
        F[j]=e1x;F[j+1]=e1y;F[j+2]=e1z;F[j+3]=faces[f+6];F[j+4]=faces[f+7];F[j+5]=faces[f+8]
        F[j+6]=sx;F[j+7]=sy;F[j+8]=sz;F[j+9]=sy*e1z-sz*e1y;F[j+10]=sz*e1x-sx*e1z;F[j+11]=sx*e1y-sy*e1x
        j+=12
      }
    }
    return {B,F,x,y,z,last:-1}
  }
  // The lamp as a small sphere: its centre plus up to TAPS-1 points around it that the centre
  // can see (none inside a wall), for soft shadow edges.
  function origins(c){
    const centre=local(c.ids,c.x,c.y,c.z),out=[centre]
    if(!c.ids.length)return out
    for(let t=0;t<TAP.length;t+=3){
      const dx=TAP[t]*c.jr,dy=TAP[t+1]*c.jr,dz=TAP[t+2]*c.jr
      centre.last=-1
      if(!clear(centre,dx,dy,dz,0))continue
      out.push(local(c.ids,c.x+dx,c.y+dy,c.z+dz))
    }
    centre.last=-1
    return out
  }

  // Is the segment origin -> origin+D clear? Occluders that begin within the last `slack` metres
  // before the voxel do not count: that voxel sits just behind the surface the light lands on,
  // and the lit face's samples blend it in (trilinear), so leaving it dark would darken every lit
  // wall and deck. `last` remembers the occluder that blocked the previous voxel (neighbouring
  // voxels are usually blocked by the same wall).
  let tf=1
  function clear(c,Dx,Dy,Dz,slack){
    stats.rays++
    const len=Math.sqrt(Dx*Dx+Dy*Dy+Dz*Dz)
    if(len<=slack)return true
    tf=1-slack/len
    const B=c.B,F=c.F,nB=B.length,nF=F.length,last=c.last
    if(last>=0&&hitAt(B,F,nB,last,Dx,Dy,Dz))return false
    for(let i=0;i<nB;i+=15){if(i!==last&&hitBox(B,i,Dx,Dy,Dz)){c.last=i;return false}}
    for(let i=0;i<nF;i+=12){if(nB+i!==last&&hitFace(F,i,Dx,Dy,Dz)){c.last=nB+i;return false}}
    return true
  }
  function hitAt(B,F,nB,i,Dx,Dy,Dz){return i<nB?hitBox(B,i,Dx,Dy,Dz):hitFace(F,i-nB,Dx,Dy,Dz)}
  function hitBox(B,i,Dx,Dy,Dz){
    stats.tests++
    let t0=0,t1=1
    for(let k=0;k<3;k++){
      const a=i+6+k*3,dd=Dx*B[a]+Dy*B[a+1]+Dz*B[a+2],oo=B[i+k],hh=B[i+3+k]
      if(dd>-1e-9&&dd<1e-9){if(oo>hh||oo<-hh)return false;continue}
      const inv=1/dd;let ta=(-hh-oo)*inv,tb=(hh-oo)*inv
      if(ta>tb){const q=ta;ta=tb;tb=q}
      if(ta>t0)t0=ta;if(tb<t1)t1=tb
      if(t0>t1)return false
    }
    return t0<tf
  }
  function hitFace(F,i,Dx,Dy,Dz){
    stats.tests++
    const px=Dy*F[i+5]-Dz*F[i+4],py=Dz*F[i+3]-Dx*F[i+5],pz=Dx*F[i+4]-Dy*F[i+3]
    const det=F[i]*px+F[i+1]*py+F[i+2]*pz
    if(det>-1e-9&&det<1e-9)return false
    const inv=1/det,u=(F[i+6]*px+F[i+7]*py+F[i+8]*pz)*inv
    if(u<0||u>1)return false
    const v=(Dx*F[i+9]+Dy*F[i+10]+Dz*F[i+11])*inv
    if(v<0||u+v>1)return false
    const t=(F[i+3]*F[i+9]+F[i+4]*F[i+10]+F[i+5]*F[i+11])*inv
    return t>1e-3&&t<tf
  }

  // Bake one brick: returns {v, key, x0,y0,z0, w,h,d, data (RGBA8)}. Yields between lamps.
  let acc=null,solid=null
  function* bakeSteps(b){
    const V=vols[b.v],[W,H,D]=V.size,s=V.step,o=V.origin,lamp=V.lamp
    const x0=b.i*brick,y0=b.j*brick,z0=b.k*brick
    const bw=Math.min(brick,W-x0),bh=Math.min(brick,H-y0),bd=Math.min(brick,D-z0)
    // region with apron
    const ax0=Math.max(0,x0-1),ay0=Math.max(0,y0-1),az0=Math.max(0,z0-1)
    const ax1=Math.min(W-1,x0+bw),ay1=Math.min(H-1,y0+bh),az1=Math.min(D-1,z0+bd)
    const rw=ax1-ax0+1,rh=ay1-ay0+1,rd=az1-az0+1,n=rw*rh*rd
    if(!acc||acc.length<n*3){acc=new Float32Array(n*3);solid=new Uint8Array(n)}
    acc.fill(0,0,n*3)
    maskRegion(V,ax0,ay0,az0,rw,rh,rd,solid)
    for(const ln of b.lamps){
      yield
      const x=lamp[ln],y=lamp[ln+1],z=lamp[ln+2],R=lamp[ln+3],rr=1/(R*R)
      const red=lamp[ln+4],green=lamp[ln+5],blue=lamp[ln+6],fall=lamp[ln+8]
      const k0=Math.max(az0,Math.ceil(z-R)),k1=Math.min(az1,Math.floor(z+R))
      const j0=Math.max(ay0,Math.ceil(y-R)),j1=Math.min(ay1,Math.floor(y+R))
      const i0=Math.max(ax0,Math.ceil(x-R)),i1=Math.min(ax1,Math.floor(x+R))
      if(k0>k1||j0>j1||i0>i1)continue
      const c=candidates(V,ln),O=origins(c),M=O.length,inv=1/M,slack=Math.min(SLACK*s,3)
      for(let k=k0;k<=k1;k++){if(k>k0&&M>1)yield;for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const q=((i-x)**2+(j-y)**2+(k-z)**2)*rr
        if(q>=1)continue
        const r=((k-az0)*rh+(j-ay0))*rw+(i-ax0)
        if(solid[r])continue
        stats.pairs++
        let vis=M
        if(c.ids.length){
          vis=0
          const px=o[0]+(i+.5)*s,py=o[1]+(j+.5)*s,pz=o[2]+(k+.5)*s
          for(let m=0;m<M;m++){const g=O[m];if(clear(g,px-g.x,py-g.y,pz-g.z,slack))vis++}
          if(!vis)continue
        }
        const wgt=(1-q)**2/(1+fall*q)*vis*inv
        acc[3*r]+=red*wgt;acc[3*r+1]+=green*wgt;acc[3*r+2]+=blue*wgt
      }}
    }
    // Voxels inside solids take the mean of their open face-neighbours.
    const out=new Uint8Array(bw*bh*bd*4)
    let any=false
    for(let k=0;k<bd;k++)for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){
      const X=x0+i-ax0,Y=y0+j-ay0,Z=z0+k-az0,r=(Z*rh+Y)*rw+X
      let R=acc[3*r],G=acc[3*r+1],Bl=acc[3*r+2]
      if(solid[r]){
        let m=0;R=G=Bl=0
        const nb6=[X>0?r-1:-1,X<rw-1?r+1:-1,Y>0?r-rw:-1,Y<rh-1?r+rw:-1,Z>0?r-rw*rh:-1,Z<rd-1?r+rw*rh:-1]
        for(const t of nb6)if(t>=0&&!solid[t]){R+=acc[3*t];G+=acc[3*t+1];Bl+=acc[3*t+2];m++}
        if(m){R/=m;G/=m;Bl/=m}
      }
      const p=4*((k*bh+j)*bw+i)
      out[p]=R>255?255:R;out[p+1]=G>255?255:G;out[p+2]=Bl>255?255:Bl;out[p+3]=255
      if(R>=1||G>=1||Bl>=1)any=true
    }
    stats.bricks++
    return {v:b.v,key:V.key,x0,y0,z0,w:bw,h:bh,d:bd,data:out,any}
  }
  const bake=b=>run(bakeSteps(b))

  // The unfinished brick nearest the focus. Below the player counts as nearer than above: he glides down.
  function next(f){
    let best=null,bs=Infinity,bi=-1,bv=null
    for(const V of vols){
      const s=V.step,o=V.origin,e=brick*s
      for(let n=0;n<V.bricks.length;n++){const b=V.bricks[n]
        const lx=o[0]+b.i*e,ly=o[1]+b.j*e,lz=o[2]+b.k*e
        const dx=Math.max(lx-f[0],0,f[0]-lx-e),dz=Math.max(lz-f[2],0,f[2]-lz-e)
        let dy=Math.max(ly-f[1],0,f[1]-ly-e)
        dy*=ly>f[1]?1.6:.55
        const sc=dx*dx+dy*dy+dz*dz
        if(sc<bs){bs=sc;best=b;bi=n;bv=V}
      }
    }
    if(!best)return null
    bv.bricks[bi]=bv.bricks[bv.bricks.length-1];bv.bricks.pop()
    return best
  }
  const left=()=>vols.reduce((a,v)=>a+v.bricks.length,0)
  return {init,initSteps,next,bake,bakeSteps,left,stats}
}

// The worker's message loop. Stringified with lightCore into a blob worker.
function lightWorker(core,lampPool,lampFilter,lampShape){
  const api=core((r,p,k,s)=>lampPool(r,p,k,s,lampFilter,lampShape))
  let focus=[0,0,0],t0=0,total=0
  function run(){
    const end=performance.now()+30
    while(performance.now()<end){
      const b=api.next(focus)
      if(!b){postMessage({type:'done',ms:performance.now()-t0,stats:api.stats,total});return}
      const out=api.bake(b)
      postMessage({type:'brick',...out,left:api.left()},[out.data.buffer])
    }
    setTimeout(run,0)
  }
  onmessage=e=>{
    const m=e.data
    if(m.type==='init'){t0=performance.now();focus=m.focus;const info=api.init(m);total=info.bricks
      postMessage({type:'ready',info,ms:performance.now()-t0});setTimeout(run,0)}
    else if(m.type==='focus')focus=m.p
  }
}

export function lightWorkerSource(){
  return `(${lightWorker})(${lightCore},${lampPool},${lampFilter},${lampShape})`
}

// Occluders for the bake: the collision world's solids and faces, plus the Undercity's proxy boxes
// ([x,y,z,w,h,d], axis-aligned) when given.
export function lightOccluders(world,extra=[]){
  const own=world?.occluders??{boxes:new Float32Array(0),faces:new Float32Array(0)}
  const boxes=new Float32Array(own.boxes.length+extra.length*15)
  boxes.set(own.boxes)
  extra.forEach(([x,y,z,w,h,d],i)=>boxes.set([x,y,z,1,0,0,0,1,0,0,0,1,w/2,h/2,d/2],own.boxes.length+i*15))
  return {boxes,faces:own.faces.slice()}
}

/**
 * Start the progressive bake. `lamps` is spill.js gatherLamps' list; `occ` from lightOccluders.
 * focus() returns the player's (camera's) world position; onChange() is called when the light moved.
 * Runs in a blob Web Worker; without one, time-sliced on the main thread at ≤4 ms a frame.
 */
export function startLightBake(u,renderer,lamps,occ,{focus=()=>[0,0,0],onChange=()=>{}}={}){
  const state={mode:'worker',done:false,progress:0,bricks:0,total:0,ms:0,fading:0,ready:0,error:null}
  if(typeof window!=='undefined')window.vesperLight=state
  const t0=performance.now()
  const tex={},proxy={},box=new T.Box3(),at=new T.Vector3()
  for(const {key} of volumes){
    const t=u[key]?.value
    if(!t?.image?.data)return state
    tex[key]=t
    // Never uploaded: copyTextureToTexture reads a sub-box of its image.data with texSubImage3D.
    proxy[key]=new T.Data3DTexture(t.image.data,t.image.width,t.image.height,t.image.depth)
  }
  const incoming=[],fades=[]
  const here=()=>{const p=focus();return [p.x??p[0],p.y??p[1],p.z??p[2]]}
  // Test hook: window.vesperLightMode='off' keeps the instant splat only (A/B timing).
  if(typeof window!=='undefined'&&window.vesperLightMode==='off'){state.done=true;state.off=true;return state}
  // Test hook: window.vesperLightMode='unoccluded' bakes the same lamps with no solids (the old
  // sphere splat, progressively), for before/after renders of the occlusion.
  if(typeof window!=='undefined'&&window.vesperLightMode==='unoccluded'){occ={boxes:new Float32Array(0),faces:new Float32Array(0)};state.unoccluded=true}
  const init={type:'init',vols:volumes.map(({key,size,origin,step})=>({key,size,origin,step})),
    lamps:lamps.slice(),boxes:occ.boxes,faces:occ.faces,brick:BRICK,focus:here()}
  let worker=null,api=null,focusTimer=0
  function accept(m){
    if(m.type==='ready'){state.total=m.info.bricks;state.ready=m.ms;if(!api)init.lamps=init.boxes=init.faces=null}
    else if(m.type==='brick'){state.bricks++;incoming.push(m);state.progress=state.total?state.bricks/state.total:0}
    else if(m.type==='done'){state.ms=performance.now()-t0;state.workerMs=m.ms;state.stats=m.stats;state.baked=true}
  }
  // Main-thread fallback (no Worker, or it failed): the same core, sliced to ≤4 ms a frame in pump().
  let steps=null,job=null,initMs=0
  function fallback(){
    if(api||!init.lamps)return
    worker?.terminate?.();worker=null;clearInterval(focusTimer)
    state.mode='main'
    api=lightCore(lampPool);steps=api.initSteps(init)
  }
  try{
    // Test hook: window.vesperLightMode='main' runs the main-thread fallback.
    if(typeof window!=='undefined'&&window.vesperLightMode==='main')throw new Error('main thread by request')
    const url=URL.createObjectURL(new Blob([lightWorkerSource()],{type:'text/javascript'}))
    worker=new Worker(url);URL.revokeObjectURL(url)
    worker.onmessage=e=>accept(e.data)
    worker.onerror=e=>{e.preventDefault?.();state.error=String(e.message||'worker error');fallback()}
    // Copies go to the worker; the originals stay for the fallback until the worker is up.
    const sent={...init,lamps:init.lamps.slice(),boxes:init.boxes.slice(),faces:init.faces.slice()}
    worker.postMessage(sent,[sent.lamps.buffer,sent.boxes.buffer,sent.faces.buffer])
    focusTimer=setInterval(()=>worker?.postMessage({type:'focus',p:here()}),250)
    setTimeout(()=>{if(!state.total&&!api)fallback()},10000) // a worker that never answers
  }catch(e){fallback()}

  // Region helpers on a volume's image.data.
  function region(key,m){
    const {width:W,height:H}=tex[key].image,src=tex[key].image.data,out=new Uint8Array(m.w*m.h*m.d*4)
    for(let k=0;k<m.d;k++)for(let j=0;j<m.h;j++){const a=4*(((m.z0+k)*H+m.y0+j)*W+m.x0)
      out.set(src.subarray(a,a+4*m.w),4*((k*m.h+j)*m.w))}
    return out
  }
  function write(f,e){
    const {width:W,height:H}=tex[f.key].image,dst=tex[f.key].image.data,a=f.old,b=f.data,row=4*f.w
    for(let k=0;k<f.d;k++)for(let j=0;j<f.h;j++){
      const o=4*(((f.z0+k)*H+f.y0+j)*W+f.x0),r=4*((k*f.h+j)*f.w)
      for(let i=0;i<row;i++)dst[o+i]=a[r+i]+(b[r+i]-a[r+i])*e+.5
    }
    box.min.set(f.x0,f.y0,f.z0);box.max.set(f.x0+f.w,f.y0+f.h,f.z0+f.d);at.set(f.x0,f.y0,f.z0)
    renderer.copyTextureToTexture(proxy[f.key],tex[f.key],box,at)
  }

  let stopped=false
  function pump(now){
    if(stopped)return
    requestAnimationFrame(pump)
    // A pre-baked swap (loadBakedSpill) takes a grid out of the progressive bake; with none left, stop.
    for(const {key} of volumes)if(tex[key]&&u[key].value!==tex[key])tex[key]=null
    if(volumes.every(({key})=>!tex[key])){stop();return}
    const start=performance.now()
    if(api&&!state.baked){
      // main-thread fallback: ≤4 ms of init and baking a frame
      while(performance.now()-start<4){
        if(steps){const r=steps.next();if(r.done){steps=null;state.total=r.value.bricks;state.ready=initMs}continue}
        if(!job){const b=api.next(here());if(!b){state.baked=true;state.ms=performance.now()-t0;state.stats=api.stats;break};job=api.bakeSteps(b)}
        const r=job.next()
        if(r.done){job=null;accept({type:'brick',...r.value})}
      }
      if(steps)initMs+=performance.now()-start
    }
    // New bricks start fading from what is shown now; skip bricks that change nothing.
    while(incoming.length&&performance.now()-start<6){
      const m=incoming.shift()
      if(!tex[m.key])continue
      const old=region(m.key,m)
      let same=true
      for(let i=0;i<old.length;i++)if(old[i]!==m.data[i]){same=false;break}
      if(!same)fades.push({...m,old,t0:now,last:-1e9})
    }
    // Fades step at up to 20 Hz each, within ~2 ms a frame.
    let changed=false
    for(let n=0;n<fades.length&&performance.now()-start<8;n++){
      const f=fades[n]
      if(!tex[f.key]){fades.splice(n,1);n--;continue}
      if(now-f.last<50)continue
      const x=Math.min(1,(now-f.t0)/FADE),e=x*x*(3-2*x)
      write(f,e);f.last=now;changed=true
      if(x>=1){fades.splice(n,1);n--}
    }
    // round robin: start next frame where this one stopped
    if(fades.length>1)fades.push(...fades.splice(0,Math.min(fades.length-1,8)))
    state.fading=fades.length
    if(changed)onChange()
    if(state.baked&&!fades.length&&!incoming.length&&!state.done){
      state.done=true;state.total=state.total||state.bricks;state.progress=1;state.doneMs=performance.now()-t0
      stop()
      if(typeof document!=='undefined')document.documentElement.dataset.spill='occluded'
    }
  }
  function stop(){stopped=true;clearInterval(focusTimer);worker?.terminate?.();worker=null}
  requestAnimationFrame(pump)
  state.stop=stop
  return state
}
