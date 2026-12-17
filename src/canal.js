// Vesper — r7-labour: the Sump Cut, a sewer canal along the north yard of the Undercity.
//
// It comes out of the old outfall house at the west edge (x -462), runs east along the tower
// bases, drops through a lock (x -250..-222), passes under two humpback bridges and ends in
// Heap Wharf, a turning basin at the Heap's foot where a steam crane unloads coal.
//
// Why raised, not sunk: the floor's collision is the flat ground at y -325. A sunk cut would
// show water a few metres down where the ground (and the glider) still meets an invisible floor.
// So the canal is built up on the floor like an embanked cut: brick walls and towpaths rise above
// the street (1.3 m east of the lock, 2.8 m west of it) and the water sits inside at +0.7 / +2.2.
// Every surface you see is at or above the collision ground, and the walls, towpaths, water,
// lock, bridges and outfall house are collision proxies, so what you see is what you hit.
//
// Barges run one loop: out of the tunnel, east along the south lane, through the lock, round the
// basin, west along the north lane, through the lock again, back into the tunnel (the turn there
// is hidden). Every barge shares one time table. The lock fills and empties on its own cycle, and
// the barges' phases (and the hidden wait in the tunnel) are set so an eastbound and a westbound
// barge take turns in the chamber: each waits while the water goes down (or up), then the far
// gates open.
import * as T from 'three'
import {busGLSL} from './bus.js'
import {path,track,figure,K,LIMB,dim} from './labour-kit.js'

const G=-325
export const CANAL={WL1:G+2.2,WL2:G+.7,TP1:G+2.8,TP2:G+1.3,lock:[-250,-222],lockCenter:-236,lockPeriod:0,lockPhase:0,lockDwell:0,lamps:[]}
const BRICK=[0x46291f,0x3e2820,0x4c2e22,0x42261c],COPING=0x5a5550,OAK=0x5a4028,SOOT=0x15121a,COAL=0x141416,LAMP=0xffd785,IRON=0x23252c
const TOW=0x2a2622

export function canal(D,M,reg,solids,R,plan){
  const rr=(a,b)=>a+(b-a)*R(),pick=a=>a[Math.floor(R()*a.length)],chance=p=>R()<p
  const solid=(x,y,z,w,h,d)=>solids.push([x,y,z,w,h,d])
  const {WL1,WL2,TP1,TP2}=CANAL,[LX0,LX1]=CANAL.lock,ZN=-621,ZS=-613
  const BX0=-76,BX1=-38,BZ0=-632            // Heap Wharf basin water: x BX0..BX1, z BZ0..ZS
  const water=[],lamps=CANAL.lamps;lamps.length=0
  const lantern=(x,y,z,s=.36)=>{const h=s*.7
    for(const [n,a,b] of[[[0,0,1],[-1,1],[1,1]],[[0,0,-1],[-1,-1],[1,-1]],[[1,0,0],[1,-1],[1,1]],[[-1,0,0],[-1,-1],[-1,1]]])
      D.oq([x+a[0]*s/2,y,z+a[1]*s/2],[x+b[0]*s/2,y,z+b[1]*s/2],[x+b[0]*s/2,y+h,z+b[1]*s/2],[x+a[0]*s/2,y+h,z+a[1]*s/2],n,LAMP,true)
    D.box(x,y+h+.05,z,s*1.3,.1,s*1.3,SOOT)}
  function lamp(x,z,y,h=3.8){
    D.box(x,y+.15,z,.36,.3,.36,SOOT);D.box(x,y+h/2,z,.11,h,.11,0x15121a);D.box(x,y+h-.55,z,.42,.07,.07,0x15121a)
    lantern(x,y+h-.1,z,.38);D.glow(x,y+h+.1,z,5,0xff9a48,.55);lamps.push([x,y+h+.1,z,1])
    const r=2.6,yy=y+.06;D.oq([x-r,yy,z],[x,yy,z-r],[x+r,yy,z],[x,yy,z+r],[0,1,0],0x5c3a1d,-1.2)}
  const top=(x0,x1,z0,z1,y,col=TOW)=>D.oq([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],[0,1,0],col)
  const faceX=(x0,x1,z,y0,y1,nz,col)=>D.oq([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],[0,0,nz],col)
  const faceZ=(z0,z1,x,y0,y1,nx,col)=>D.oq([x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0],[nx,0,0],col)
  const copeX=(x0,x1,z,y,sz)=>D.box((x0+x1)/2,y+.07,z+sz*.3,x1-x0,.14,.6,COPING)
  const copeZ=(z0,z1,x,y,sx)=>D.box(x+sx*.3,y+.07,(z0+z1)/2,.6,.14,z1-z0,COPING)
  const wetX=(x0,x1,z,wl,nz)=>D.oq([x0,wl-.05,z+nz*.01],[x1,wl-.05,z+nz*.01],[x1,wl+.25,z+nz*.01],[x0,wl+.25,z+nz*.01],[0,0,nz],0x1a1e18)

  // ── the pounds: a towpath each side, walls inside down to the water and outside to the street ──
  for(const [x0,x1,wl,tp] of[[-462,LX0,WL1,TP1],[LX1,BX0,WL2,TP2]]){
    const brick=pick(BRICK)
    top(x0,x1,ZS,-610.5,tp);top(x0,x1,-624,ZN,tp)
    faceX(x0,x1,-610.5,G,tp,1,brick);faceX(x0,x1,-624,G,tp,-1,dim(brick,.9))
    faceX(x0,x1,ZS,wl-.6,tp,-1,dim(brick,.75));faceX(x0,x1,ZN,wl-.6,tp,1,dim(brick,.7))
    copeX(x0,x1,ZS,tp,1);copeX(x0,x1,ZN,tp,-1);wetX(x0,x1,ZS,wl,-1);wetX(x0,x1,ZN,wl,1)
    water.push([x0,ZN,x1,ZS,wl,0])
    solid((x0+x1)/2,(G+tp)/2,-611.75,x1-x0,tp-G,2.5);solid((x0+x1)/2,(G+tp)/2,-622.5,x1-x0,tp-G,3)
    solid((x0+x1)/2,(G+wl)/2,-617,x1-x0,wl-G,8)
    for(let x=x0+12;x<x1-6;x+=rr(22,30))lamp(x,-611.2,tp)
    for(let x=x0+6;x<x1;x+=rr(9,16)){D.cyl(x,tp,ZS+.55,.16,.42,6,0x2a2a2e,true);if(chance(.4))D.cyl(x+rr(-3,3),tp,ZN-.55,.16,.42,6,0x2a2a2e,true)}
    // steps up from the Cut Lane to the south towpath
    for(let x=x0+30;x<x1-10;x+=rr(60,90)){const n=Math.ceil((tp-G)/.22),h=(tp-G)/n
      for(let k=0;k<n;k++)D.box(x+k*.3,G+(k+.5)*h,-610.2,.32,h,.6,0x4a4540)}
    for(let i=0;i<Math.round((x1-x0)/45);i++)figure(M,rr(x0+4,x1-4),tp,rr(-612.5,-611),chance(.5)?0:Math.PI,chance(.25)?'sit':'stand',R)
  }
  // the end walls where the channel narrows into the lock, and the basin widens out
  // ── the lock: chamber walls, two pairs of mitre gates with balance beams, the keeper's hut ──
  {const brick=BRICK[2],cz0=-619.5,cz1=-614.5
   top(LX0,LX1,-613,cz1,TP1,COPING);top(LX0,LX1,cz0,-621,TP1,COPING)
   top(LX0,LX1,-613,-610.5,TP1);top(LX0,LX1,-624,-621,TP1)
   faceX(LX0,LX1,-610.5,G,TP1,1,brick);faceX(LX0,LX1,-624,G,TP1,-1,brick)
   faceX(LX0,LX1,cz1,WL2-.6,TP1,-1,dim(brick,.7));faceX(LX0,LX1,cz0,WL2-.6,TP1,1,dim(brick,.68))
   for(const [z,n] of[[cz1-.01,-1],[cz0+.01,1]])D.oq([LX0,WL2,z],[LX1,WL2,z],[LX1,WL1,z],[LX0,WL1,z],[0,0,n],0x1e2018)
   // the step in the walls where the 8 m channel meets the 5 m chamber, and the upper cill
   for(const [x,nx,wl] of[[LX0,-1,WL1],[LX1,1,WL2]]){faceZ(cz1,ZS,x,wl-.6,TP1,nx,dim(brick,.72));faceZ(ZN,cz0,x,wl-.6,TP1,nx,dim(brick,.72))}
   faceZ(cz0,cz1,LX0+.3,WL2-.6,WL1-.6,1,dim(brick,.6))
   water.push([LX0,cz0,LX1,cz1,WL1,1])
   solid((LX0+LX1)/2,(G+TP1)/2,-611.75,LX1-LX0,TP1-G,2.5);solid((LX0+LX1)/2,(G+TP1)/2,-622.5,LX1-LX0,TP1-G,3)
   solid((LX0+LX1)/2,(G+TP1)/2,-620.25,LX1-LX0,TP1-G,1.5);solid((LX0+LX1)/2,(G+TP1)/2,-613.75,LX1-LX0,TP1-G,1.5)
   solid((LX0+LX1)/2,(G+WL2)/2,-617,LX1-LX0,WL2-G,5)
   // where the lower towpaths rise to the lock: a ramp of setts each side
   for(const [z,d] of[[-611.75,2.5],[-622.5,3]])for(let k=0;k<6;k++){const h=(TP1-TP2)*(1-k/6);D.box(LX1+.3+k*.6,TP2+h/2,z,.6,h,d,0x3a3632)}
   lamp(LX0+3,-611.3,TP1,4);lamp(LX1-3,-611.3,TP1,4);lamp(CANAL.lockCenter,-623.4,TP1,4)
   // the keeper's hut on the street side, a lit window and a stovepipe
   {const hx=CANAL.lockCenter,hz=-607.2;D.box(hx,G+1.4,hz,4,2.8,2.6,pick(BRICK))
    D.oq([hx-2.3,G+2.8,hz+1.5],[hx+2.3,G+2.8,hz+1.5],[hx+2.3,G+4,hz],[hx-2.3,G+4,hz],[0,1,1],0x26282e)
    D.oq([hx-2.3,G+2.8,hz-1.5],[hx+2.3,G+2.8,hz-1.5],[hx+2.3,G+4,hz],[hx-2.3,G+4,hz],[0,1,-1],0x22242a)
    D.oq([hx-.6,G+1,hz+1.32],[hx+.6,G+1,hz+1.32],[hx+.6,G+2,hz+1.32],[hx-.6,G+2,hz+1.32],[0,0,1],0xe8b46a,true)
    D.box(hx+1.3,G+4.4,hz,.25,1.6,.25,SOOT);solid(hx,G+2,hz,4,4,2.6)
    figure(M,hx-1.2,TP1,-612,Math.PI/2,'stand',R)}
   // gates: a leaf from each chamber wall, pivoting on its heel post. Closed they meet in a
   // mitre pointing upstream (west); open they lie back along the wall. Timing is set below,
   // once the barges' table is known.
   const leaf=(x,zHeel,sideZ,upper)=>{
     M.object([K.GATE,0,0,sideZ*1.22],[x,0,zHeel,Math.atan2(sideZ,-.33)],[0,0,upper?1:0,0])
     const bot=(upper?WL1:WL2)-.6,tp=TP1,lw=2.62
     M.box(0,lw,bot,tp-.05,-.14,.14,OAK);for(let y=bot+.6;y<tp;y+=.9)M.box(0,lw,y,y+.12,-.18,.18,dim(OAK,.7))
     M.box(lw-.1,lw+.05,bot,tp+1.1,-.12,.12,dim(OAK,.85))
     M.box(-3.4,.2,tp+.95,tp+1.25,-.13,.13,0x4a4038)
     M.box(lw*.5-.3,lw*.5+.3,tp,tp+.9,-.06,.06,IRON)
     M.use(0)}
   for(const [x,upper] of[[LX0+.7,true],[LX1-.7,false]]){leaf(x,cz0,1,upper);leaf(x,cz1,-1,upper)}
  }
  // ── Heap Wharf: the turning basin, its quays, a moored coal barge, the staithe ──
  {const brick=BRICK[1],QE=BX1+2.5,QS=-608.5,QN=BZ0-2.5
   top(BX0,QE,QN,BZ0,TP2);top(BX1,QE,BZ0,ZS,TP2);top(BX0,QE,ZS,QS,TP2,0x2e2a26)
   faceX(BX0,BX1,BZ0,WL2-.6,TP2,1,dim(brick,.7));faceZ(BZ0,ZS,BX1,WL2-.6,TP2,-1,dim(brick,.72))
   faceX(BX0,BX1,ZS,WL2-.6,TP2,-1,dim(brick,.75));faceZ(BZ0,ZN,BX0,WL2-.6,TP2,1,dim(brick,.7))
   wetX(BX0,BX1,BZ0,WL2,1);wetX(BX0,BX1,ZS,WL2,-1)
   faceX(BX0,QE,QN,G,TP2,-1,brick);faceZ(QN,QS,QE,G,TP2,1,brick);faceX(BX0,QE,QS,G,TP2,1,brick)
   faceZ(QN,-624,BX0,G,TP2,-1,brick)
   top(BX0,BX0+.01,-624,ZN,TP2)
   copeX(BX0,BX1,BZ0,TP2,-1);copeZ(BZ0,ZS,BX1,TP2,1);copeX(BX0,BX1,ZS,TP2,1)
   water.push([BX0,BZ0,BX1,ZS,WL2,0])
   solid((BX0+BX1)/2,(G+WL2)/2,(BZ0+ZS)/2,BX1-BX0,WL2-G,ZS-BZ0);solid((BX0+QE)/2,(G+TP2)/2,(QN+BZ0)/2,QE-BX0,TP2-G,BZ0-QN)
   solid((BX1+QE)/2,(G+TP2)/2,(QN+QS)/2,QE-BX1,TP2-G,QS-QN);solid((BX0+QE)/2,(G+TP2)/2,(ZS+QS)/2,QE-BX0,TP2-G,QS-ZS)
   lamp(BX0+4,-609.6,TP2,4.2);lamp(BX1-6,-609.6,TP2,4.2);lamp(BX0+12,QN+1.2,TP2,4);lamp(QE-1.2,BZ0+8,TP2,4)
   // the staithe: a coal heap on the south quay under the crane's swing, men with shovels
   for(let k=0;k<5;k++){const r=2.2-k*.38;D.cyl(-52+rr(-.2,.2),TP2+k*.36,-610.8,r,.36,10,dim(COAL,1+k*.12),k===4,r*.8)}
   solid(-52,TP2+.9,-610.8,3.6,1.8,3.6)
   for(let i=0;i<4;i++)figure(M,rr(-60,-46),TP2,rr(-612,-609),R()*6.28,'stand',R)
   // the moored barge along the east quay, bow north
   M.at(BX1-3.1,WL2,(BZ0+ZS)/2-.5,-Math.PI/2);barge(M,R,'coal',true);M.at()
   M.use(0)
  }
  // ── bridges: humpback brick arches, towpath to towpath ──
  for(const [bx,tp,wl] of[[-380,TP1,WL1],[-150,TP2,WL2]]){
    const half=1.9,deck=wl+3.8,brick=pick(BRICK),zA=-624,zB=-610.5,n=12
    const arch=f=>{const a=Math.PI*f;return[-617-4*Math.cos(a),wl+.2+2.9*Math.sin(a)]}
    const hump=z=>deck+.5*Math.cos((z+617)/6.75*Math.PI/2)
    for(const s of[-1,1]){const x=bx+s*half
      for(let k=0;k<n;k++){const [za,ya]=arch(k/n),[zb,yb]=arch((k+1)/n)
        D.oq([x,ya,za],[x,yb,zb],[x,hump(zb),zb],[x,hump(za),za],[s,0,0],dim(brick,.9+.1*(k%2)))
        D.oq([x+s*.02,ya,za],[x+s*.02,yb,zb],[x+s*.02,yb+.35,zb],[x+s*.02,ya+.35,za],[s,0,0],0x5a4a40)}
      for(const [z0,z1] of[[zA,-621],[-613,zB]])D.oq([x,tp,z0],[x,tp,z1],[x,hump(z1),z1],[x,hump(z0),z0],[s,0,0],brick)}
    for(let k=0;k<n;k++){const [za,ya]=arch(k/n),[zb,yb]=arch((k+1)/n);D.oq([bx-half,ya,za],[bx+half,ya,za],[bx+half,yb,zb],[bx-half,yb,zb],[0,-1,0],dim(brick,.6))}
    for(let z=zA;z<zB-.01;z+=1.35){const z2=Math.min(zB,z+1.35)
      D.oq([bx-half,hump(z),z],[bx+half,hump(z),z],[bx+half,hump(z2),z2],[bx-half,hump(z2),z2],[0,1,0],0x3a3632)
      for(const s of[-1,1])D.oq([bx+s*half,hump(z),z],[bx+s*half,hump(z2),z2],[bx+s*half,hump(z2)+1,z2],[bx+s*half,hump(z)+1,z],[s,0,0],dim(brick,.95))}
    for(const s of[-1,1])lantern(bx+s*(half-.1),hump(-617)+1.05,-617,.34)
    D.glow(bx,hump(-617)+1.6,-617,4.5,0xff9a48,.5);lamps.push([bx-half,hump(-617)+1.3,-617,.8],[bx+half,hump(-617)+1.3,-617,.8])
    solid(bx,(tp+deck)/2+.5,-622.5,2*half,deck-tp+1,3);solid(bx,(tp+deck)/2+.5,-611.75,2*half,deck-tp+1,2.5);solid(bx,deck,-617,2*half,1.6,8)
    for(let i=0;i<2;i++){const z=-617+rr(-2,2);figure(M,bx+rr(-1,1),hump(z),z,chance(.5)?Math.PI/2:-Math.PI/2,'stand',R)}
  }
  // ── the outfall house: where the cut comes out of the old sewer, under a brick arch ──
  {const x0=-500,x1=-462,z0=-634,z1=-600,h=17,brick=BRICK[0]
   const fx=x1+.02,mz0=-622,mz1=-612,my=WL1,mh=5.6,back=-482
   D.box((x0+x1)/2,G+h/2,(z0+z1)/2,x1-x0,h,z1-z0,brick,0b001000)
   faceZ(z0,mz0,fx,G,G+h,1,dim(brick,.9));faceZ(mz1,z1,fx,G,G+h,1,dim(brick,.9))
   const n=10,arch=f=>{const a=Math.PI*f;return[(mz0+mz1)/2-5*Math.cos(a),my+mh-2.4+2.4*Math.sin(a)]}
   for(let k=0;k<n;k++){const [za,ya]=arch(k/n),[zb,yb]=arch((k+1)/n)
     D.oq([fx,ya,za],[fx,yb,zb],[fx,G+h,zb],[fx,G+h,za],[1,0,0],dim(brick,.9))
     D.oq([fx+.15,ya-.5,za],[fx+.15,yb-.5,zb],[fx+.15,yb+.1,zb],[fx+.15,ya+.1,za],[1,0,0],0x5a4a40)}
   faceZ(mz0,mz1,fx,G,my-.6,1,dim(brick,.8))
   // the tunnel: dark inside, a lamp hung in the mouth
   faceZ(mz0,mz1,back,my-.6,my+mh,1,0x060608)
   D.oq([back,my+mh,mz0],[x1,my+mh,mz0],[x1,my+mh,mz1],[back,my+mh,mz1],[0,-1,0],0x0c0c0e)
   for(const z of[mz0,mz1])D.oq([back,my-.6,z],[x1,my-.6,z],[x1,my+mh,z],[back,my+mh,z],[0,0,z===mz0?1:-1],0x14120f)
   water.push([back,mz0,x1,mz1,WL1,0])
   lantern(x1-.6,my+mh-1.2,(mz0+mz1)/2,.4);D.glow(x1-.4,my+mh-1,(mz0+mz1)/2,5,0xff9a48,.55);lamps.push([x1-.4,my+mh-1,(mz0+mz1)/2,1])
   D.box((x0+x1)/2,G+h+.3,(z0+z1)/2,x1-x0+.8,.6,z1-z0+.8,0x5a5048)
   D.cyl(x0+5,G+h,z0+5,1.6,14,10,dim(brick,.85),false,1.2)
   for(const z of[z0+3,z1-3])for(const y of[G+9,G+12.5])D.oq([fx+.01,y,z-1],[fx+.01,y,z+1],[fx+.01,y+2,z+1],[fx+.01,y+2,z-1],[1,0,0],0xd8a86a,true)
   solid((x0+x1)/2,G+h/2,(z0+mz0)/2,x1-x0,h,mz0-z0);solid((x0+x1)/2,G+h/2,(mz1+z1)/2,x1-x0,h,z1-mz1)
   solid((x0+back)/2,G+h/2,(mz0+mz1)/2,back-x0,h,mz1-mz0);solid((back+x1)/2,(my+mh+G+h)/2,(mz0+mz1)/2,x1-back,G+h-my-mh,mz1-mz0)
   solid((back+x1)/2,(G+my)/2,(mz0+mz1)/2,x1-back,my-G,mz1-mz0)
  }
  plan.foot.push(['canal',(-462+BX1)/2+1,G+3,-618,-BX1+462+3,8,30],['outfall',-481,G+8.5,-617,38,17,34])

  // ── the barges: one loop, one time table, phases tied to the lock ──
  const build=X=>{
    const p=path(-486,WL1,-615,0)
    p.to(-262,-615).turn(8,.505).turn(8,-.505).to(-212,-617)
    p.turn(8,-.505).turn(8,.505).to(-54,-615)
    p.turn(7,Math.PI).turn(7,1.28).turn(7,-1.28).to(-206,-619)
    p.turn(8,.505).turn(8,-.505).to(-256,-617).turn(8,-.505).turn(8,.505).to(-486,-619).turn(2,Math.PI)
    const pts=p.pts.map(([x,,z])=>[x,x<CANAL.lockCenter?WL1:WL2,z])
    return track(pts,{v:.85,aLat:.22,acc:.08,vMin:.18,hide:x=>x<-474,
      dwell:[[CANAL.lockCenter,-617,DWELL,1],[CANAL.lockCenter,-617,DWELL,-1],[-488,-617,X]]})
  }
  const DWELL=46,N=7
  const arrive=(tr,dir)=>{
    let best=-1,bd=1e9
    tr.pts.forEach((a,j)=>{const b=tr.pts[(j+1)%tr.pts.length];if(Math.sign(b[0]-a[0])!==dir)return;const d=Math.hypot(a[0]-CANAL.lockCenter,a[2]+617);if(d<bd){bd=d;best=j}})
    let sj=0;for(let k=0;k<best;k++){const a=tr.pts[k],b=tr.pts[k+1];sj+=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])}
    let lo=0,hi=tr.T;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(tr.sAt(m)>=sj-.02)hi=m;else lo=m}
    return hi}
  let tr=build(0)
  const T0=tr.T,e=((arrive(tr,-1)-arrive(tr,1))%T0+T0)%T0
  const k=Math.max(0,Math.floor(N*e/T0-.5)),X=Math.max(0,N*e/(k+.5)-T0)
  tr=reg(build(X))
  const Dl=tr.T/N,Dp=DWELL/Dl
  CANAL.lockPeriod=Dl;CANAL.lockDwell=Dp
  CANAL.lockPhase=((-arrive(tr,1)/Dl)%1+1)%1          // k = 0 when an eastbound barge stops in the chamber
  // gates: the upper pair open from when the westbound barge is let up until the next eastbound
  // has come in; the lower pair from when the eastbound is let down until the westbound is in
  for(let i=0;i<M.objs.length;i+=3)if(M.objs[i][0]===K.GATE){const up=M.objs[i+2][2]>.5
    M.objs[i][1]=Dl;M.objs[i][2]=CANAL.lockPhase;M.objs[i+2][0]=up?.5+.85*Dp:.85*Dp;M.objs[i+2][1]=.5-.85*Dp}
  // the fleet: coal barges, poled boats, a steam tug with a barge in tow
  const kinds=['coal','tug','poled','coal','tug','coal','poled']
  for(let i=0;i<N;i++){
    const ph=i/N,kind=kinds[i]
    const A=along=>M.object([K.TRACK,tr.row,ph,1/tr.T],[along,tr.L,0,.05])
    if(kind==='tug'){A(8.5);barge(M,R,'tug');A(-6);barge(M,R,'coal',false,true)}
    else{A(0);barge(M,R,kind)}
  }
  M.use(0)
  plan.routes.push({name:'canal',tr,pts:tr.pts,L:tr.L,T:tr.T,count:N,types:kinds,lockPeriod:Dl,hiddenWait:X,phases:kinds.map((_,i)=>i/N),lens:kinds.map(k=>k==='tug'?27:k==='poled'?10:13.5)})
  plan.water={quads:water,lamps:lamps.slice(0,32)}
  plan.sound.push(['water',-300,WL1,-617,1],['water',-120,WL2,-617,1],['water',-56,WL2,-622,1])
}

// ── a barge, in its own frame: +x forward, waterline at y = 0 ─────────────────────────────────
function barge(M,R,kind,moored=false,towed=false){
  const rr=(a,b)=>a+(b-a)*R(),pick=a=>a[Math.floor(R()*a.length)]
  const hull=pick([0x1c1a1a,0x22201e,0x2a1e1a,0x1a2020]),band=pick([0x5a2a22,0x2a3a2c,0x6a5a2a,0x22303a])
  if(kind==='tug'){
    const L=8.5
    hullShape(M,L,2.5,.55,hull,band)
    M.box(-.6,1.8,.55,2.3,-.95,.95,0x2e2622);M.box(-.8,2,2.3,2.45,-1.1,1.1,SOOT)
    M.pane([0,0,1.6]);for(const s of[-1,1])M.box(-.3,1.5,1.3,1.95,s*.96-.03,s*.96+.03,0xe8b46a);M.box(1.78,1.82,1.3,1.95,-.7,.7,0xe8b46a);M.pane(null)
    M.prism([-1.6,2.9,0],.34,1.6,'y',8,0x141414,true);M.prism([-1.6,3.6,0],.36,.25,'y',8,0x7a2a22,false)
    M.box(-3.6,-2.6,.55,.85,-.2,.2,0x2a2a2e)
    figure(M,.4,.55,0,0,'stand',R,{scale:.95})
    M.light([3.8,1.4,0,.4],0xfff0c8,1,[1,0,0,0]);M.light([-4,1.2,0,.22],0xff3020,.8);M.light([.6,2.7,0,.3],0xffc070,.7)
    for(let k=0;k<14;k++)M.light([-1.6,3.8,0,.55],0x000000,.9,[3,9,1.1,k/14])
    return
  }
  const L=kind==='poled'?10:13.5
  hullShape(M,L,2.2,.5,hull,band)
  if(kind==='poled'){
    for(let k=0;k<5;k++)M.box(-3+k*1.3,-2+k*1.3,.5,1.05+rr(0,.3),-.75,.75,pick([0x7a6a4a,0x5a4a3a,0x4a3524]))
    M.quad([-3.4,1.4,-.9],[3.2,1.4,-.9],[3.2,1.0,-1.05],[-3.4,1.0,-1.05],0x2a3a2c)
    figure(M,-L/2+1.6,.5,0,0,'pole',R)
    M.limb([LIMB.POLE,-L/2+1.9,2,R()*6]);M.box(-L/2+1.85,-L/2+1.95,-2.2,2.6,-.38,-.3,0x6a5a40);M.limb(null)
    M.light([L/2-.3,1.3,0,.28],0xffb060,.9)
  }else{
    const sheet=R()<.35
    for(let k=0;k<7;k++){const x=-L/2+3.6+k*1.25
      if(sheet)M.box(x-.65,x+.65,.5,1.05+.15*Math.sin(k),-.95,.95,pick([0x2a2a26,0x3a3a30]))
      else{M.box(x-.65,x+.65,.5,.95,-.9,.9,COAL);M.box(x-.4,x+.4,.95,1.2+rr(0,.25),-.55,.55,0x1a1a1c)}}
    M.box(-L/2+.4,-L/2+3,.5,1.9,-.95,.95,band);M.box(-L/2+.3,-L/2+3.1,1.9,2.02,-1.02,1.02,0x2a2622)
    M.pane([0,0,1.4]);for(const s of[-1,1])M.box(-L/2+1.1,-L/2+2.1,1.1,1.6,s*.96-.03,s*.96+.03,0xe8a85a);M.pane(null)
    M.box(-L/2+2.3,-L/2+2.5,2,2.7,-.1,.1,SOOT)
    if(!moored&&!towed)figure(M,-L/2+.2,.5,0,0,'stand',R)
    else if(moored)figure(M,rr(-2,2),.5,.6,Math.PI/2,'sit',R)
    M.light([L/2-.3,1.2,0,.26],0xffb060,.9);M.light([-L/2+2.4,2.9,0,.2],0xffc070,.3)
    for(let k=0;k<8;k++)M.light([-L/2+2.4,2.8,0,.32],0x000000,.55,[3,7,.7,k/8])
    if(towed)M.box(L/2-.1,L/2+5.6,.95,1.0,-.02,.02,0x2a241c)
  }
}
function hullShape(M,L,B,fb,hull,band){
  // a flat-bottomed hull: sides from below the water to the gunwale, a pointed bow, a square
  // stern with a rudder; a painted band under the gunwale
  const b=B/2,bow=L/2,st=-L/2,y0=-.7
  const S=[[st+.4,-b*.85],[st+1.2,-b],[bow-2,-b],[bow-.6,-b*.55],[bow,0]]
  for(const sg of[1,-1])for(let k=0;k<S.length-1;k++){const [x0,z0]=S[k],[x1,z1]=S[k+1]
    M.quad([x0,y0,sg*z0],[x1,y0,sg*z1],[x1,fb-.18,sg*z1],[x0,fb-.18,sg*z0],hull)
    M.quad([x0,fb-.18,sg*z0],[x1,fb-.18,sg*z1],[x1,fb,sg*z1],[x0,fb,sg*z0],band)
    M.quad([x0,fb,sg*z0],[x1,fb,sg*z1],[x1,fb,sg*z1*.82],[x0,fb,sg*z0*.82],0x3a3028)}
  M.quad([st+.4,y0,-b*.85],[st+.4,y0,b*.85],[st+.4,fb,b*.85],[st+.4,fb,-b*.85],hull)
  M.box(st,st+.4,y0+.2,fb-.1,-.05,.05,0x2a2018)
  M.box(st-.2,st+.6,fb+.6,fb+.66,-.04,.04,0x4a3a2a)
  M.quad([st+.4,fb-.05,-b*.85],[bow-2,fb-.05,-b],[bow-2,fb-.05,b],[st+.4,fb-.05,b*.85],0x2e2820)
}

// ── the water: murky, slow ripples, the towpath lamps laid on it as broken streaks ───────────────
export function waterMesh(W,u){
  const P=[],F=[]
  for(const [x0,z0,x1,z1,y,flag] of W.quads){
    const nx=Math.max(1,Math.ceil((x1-x0)/12)),nz=Math.max(1,Math.ceil((z1-z0)/12))
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const a=x0+(x1-x0)*i/nx,b=x0+(x1-x0)*(i+1)/nx,c=z0+(z1-z0)*j/nz,d=z0+(z1-z0)*(j+1)/nz
      for(const v of[[a,y,c],[b,y,c],[b,y,d],[a,y,c],[b,y,d],[a,y,d]]){P.push(...v);F.push(flag)}}}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('lockFlag',new T.Float32BufferAttribute(F,1))
  const uni=Object.assign(Object.create(u),{canalLamps:{value:Array.from({length:32},(_,i)=>{const l=W.lamps[i]||[0,0,0,0];return new T.Vector4(...l)})}})
  const mat=new T.ShaderMaterial({uniforms:uni,side:T.DoubleSide,
    vertexShader:`
 uniform float clock;uniform vec4 canalLock;uniform vec2 canalLevels;
 attribute float lockFlag;varying vec3 wp;
 float lockLevel(float t){float k=fract(t/max(canalLock.x,1.)+canalLock.y),d=canalLock.z;
  float drain=smoothstep(.2*d,.8*d,k),fill=smoothstep(.5+.2*d,.5+.8*d,k);
  return mix(canalLevels.x,canalLevels.y,drain-fill);}
 void main(){vec3 p=position;if(lockFlag>.5)p.y=lockLevel(clock);wp=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:busGLSL+`
 uniform float clock;uniform vec4 canalLamps[32];
 varying vec3 wp;
 float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
 void main(){
  vec3 V=wp-cameraPosition;float dist=length(V);V/=dist;
  // slow ripples: two drifting octaves tilt the normal
  vec2 q=wp.xz*.9+vec2(clock*.07,clock*.03),q2=wp.xz*2.3-vec2(clock*.11,-clock*.05);
  float e=.15;
  vec2 grad=vec2(vn(q+vec2(e,0.))-vn(q-vec2(e,0.)),vn(q+vec2(0.,e))-vn(q-vec2(0.,e)))/(2.*e)*.5
           +vec2(vn(q2+vec2(e,0.))-vn(q2-vec2(e,0.)),vn(q2+vec2(0.,e))-vn(q2-vec2(0.,e)))/(2.*e)*.22;
  vec3 N=normalize(vec3(-grad.x*.18,1.,-grad.y*.18));
  float fres=.04+.96*pow(1.-clamp(-V.y,0.,1.),5.);
  // the murk: dark green-brown, an oily sheen where it is still
  vec3 c=vec3(.022,.026,.02)*(1.+.4*vn(wp.xz*.12));
  c+=vec3(.03,.025,.04)*smoothstep(.55,.9,vn(wp.xz*.35+7.))*.5;
  c=mix(c,BUS_GLOOM*.5,fres*.5);
  // lamps: each lies on the water as a streak toward the eye, broken by the ripples
  vec3 lamp=vec3(0.);
  for(int i=0;i<32;i++){vec4 L=canalLamps[i];if(L.w<=0.)continue;
   vec3 m=vec3(L.x,2.*wp.y-L.y,L.z);
   vec3 dm=m-cameraPosition;
   float tt=(wp.y-cameraPosition.y)/min(dm.y,-1e-3);vec3 hit=cameraPosition+dm*tt;
   vec2 d=wp.xz-hit.xz+grad*(.5+.03*dist);
   vec2 rad=normalize(hit.xz-cameraPosition.xz+1e-4);
   float al=dot(d,rad),ac=dot(d,vec2(-rad.y,rad.x));
   float far=length(hit.xz-cameraPosition.xz);
   float sl=.7+.05*far,sa=.16+.004*far;
   float k=exp(-ac*ac/(sa*sa)-al*al/(sl*sl));
   lamp+=BUS_LAMP*k*L.w*(.55+.45*vn(wp.xz*3.+clock*.6+float(i)));}
  c+=lamp*1.2*(1.-busAir(wp,dist).a*.6);
  c=bus(c,wp,N);
  gl_FragColor=vec4(c,1.);
 }`})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='labour-water'
  return m
}
