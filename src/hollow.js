// Vesper — the Hollow. A small working neighbourhood that has grown into the chalice pier
// beneath the Crescent rondel (174,-262): stacked lodgings, balconies and one stair, rooms
// implied by light only. Its one piece of strange infrastructure is the lamp-lift, a brass
// counterweighted cage on twin rails with a great sheave wheel under the vault ribs.
// Deterministic, no imports, no IO. World coordinates. Everything hugs the pier (r<5.4 m)
// so the guided circuit and every existing route keep their clearance.
// life: people on the Hollow's ledges, refilled on every build and read by src/life.js.
import {GILT} from './gold.js' // the one city gold
export const hollowFolk=[]
export function hollow({box,quad,glow}){
  hollowFolk.length=0
  const cx=174,cz=-262,R=3
  const C={shell:0x1d2129,shell2:0x262b36,dark:0x0c0f15,gold:GILT,brass:0x7a5a2c,
    lamp:0xffd492,warm:0x4a3524,cloth:0xb9a98a,cloth2:0x6b2a2e}
  let seed=7
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // Reason to return: which rooms are awake changes quietly from night to night (UTC day).
  // Only light varies; every solid, cloth and footprint stays fixed so collision never moves.
  let night=(Math.floor(Date.now()/864e5)*2654435761>>>0)||1
  const wake=()=>((night=Math.imul(night,22695477)+1>>>0)/4294967296)
  const B=(x,y,z,w,h,d,c)=>box(x,y,z,w,h,d,c)
  // face k: 0 +x, 1 -x, 2 +z, 3 -z. u runs along the face, o outwards from the pier centre.
  const F=[[1,0],[-1,0],[0,1],[0,-1]]
  const P=(k,u,o)=>{const [nx,nz]=F[k];return[cx+nx*o-nz*u,cz+nz*o+nx*u]}
  function pane(k,u,y,w,h,o,lit){
    const [nx,nz]=F[k],tx=-nz,tz=nx
    const a=[cx+nx*o+tx*(u-w/2),y,cz+nz*o+tz*(u-w/2)],b=[cx+nx*o+tx*(u+w/2),y,cz+nz*o+tz*(u+w/2)]
    const c=[b[0],y+h,b[2]],d=[a[0],y+h,a[2]]
    // quad's flat normal follows (b-a)x(c-a); order so it faces outward.
    const ux=b[0]-a[0],uz=b[2]-a[2],cxn=-uz*h,czn=ux*h
    if(cxn*nx+czn*nz>=0)quad(a,b,c,d,lit?0xd8a86a:C.dark,lit);else quad(b,a,d,c,lit?0xd8a86a:C.dark,lit)
  }
  const along=(k,u,y,o,lu,h,lo,c)=>{const [x,z]=P(k,u,o);F[k][0]?B(x,y,z,lo,h,lu,c):B(x,y,z,lu,h,lo,c)}

  // Lodgings: added to over decades, so no two alike. Each tier holds a few separate
  // dwellings of differing width, depth, height and set-back; weathered trim, not gilt.
  const tiers=[[-71,3.4],[-63.5,3],[-55,3.2],[-46.5,2.8],[-38,3],[-29.5,2.8],[-22,2.6]]
  const walls=[0x1d2129,0x262b36,0x2a2622,0x23262a,0x2e2420,0x1f2420]
  const trims=[0x5a4a32,0x3d4a44,0x4a2e26,0x4f4535]
  const cloths=[0x8a3a2a,0xb08a5a,0x6b2a2e,0x9a6a3a,0x5d4a6a]
  // oriented quad in face coordinates; flips winding so it faces outward (n=+1) or up.
  function fq(k,pts,col,lit,up=false){
    const w=pts.map(([u,y,o])=>{const [x,z]=P(k,u,o);return[x,y,z]})
    const [a,b,c]=w,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
    const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx],want=up?[0,1,0]:[F[k][0],0,F[k][1]]
    if(n[0]*want[0]+n[1]*want[1]+n[2]*want[2]>=0)quad(w[0],w[1],w[2],w[3],col,lit);else quad(w[1],w[0],w[3],w[2],col,lit)
  }
  tiers.forEach(([ty,th],t)=>{
    const faces=[0,1,2,3].filter(()=>rnd()<.72)
    for(const k of faces){
      const n=rnd()<.45?2:1
      for(let m=0;m<n;m++){
        const wd=n==2?1.9+rnd()*1.2:2.6+rnd()*2.4
        const uc=n==2?(m?1:-1)*(1.6+rnd()*.8):(rnd()-.5)*2.4
        const depth=.9+rnd()*1.4,h=th*(.75+rnd()*.5),y0=ty+(rnd()-.5)*1.4,o=R+depth/2
        along(k,uc,y0+h/2,o,wd,h,depth,walls[(rnd()*walls.length)|0])
        const tr=trims[(rnd()*trims.length)|0]
        if(rnd()<.55)along(k,uc+(rnd()-.5)*.4,y0+h+.06,o+.05,wd*(.6+rnd()*.45),.12,depth+.15,tr)
        // roof: some flat with a chimney, some a lean-to pitched back into the pier
        if(rnd()<.5)fq(k,[[uc-wd/2-.1,y0+h,R+depth+.25],[uc+wd/2+.1,y0+h,R+depth+.25],[uc+wd/2+.1,y0+h+.7,R],[uc-wd/2-.1,y0+h+.7,R]],0x1a1716,false,true)
        else{const [x,z]=P(k,uc+wd*(rnd()-.5)*.6,R+depth*.4);B(x,y0+h+.35,z,.3,.7,.3,0x2a2420)}
        // a small balcony on only some, its rail aged
        const bal=rnd()<.5,bo=R+depth+.45
        if(bal){along(k,uc,y0-.1,R+depth+.45,wd*.7,.16,.9,0x22252c);along(k,uc,y0+.5,bo+.42,wd*.7,.05,.05,tr)}
        const panes=wd>3.2?2:1
        for(let j=0;j<panes;j++){
          const u=panes==1?uc+(rnd()-.5)*.5:uc+(j?1:-1)*wd*.24,keep=rnd()<.68,ww=.6+rnd()*.5
          const lit=wake()<(keep?.8:.35)   // most homes keep their habits; a few change nightly
          pane(k,u,y0+.7+rnd()*.3,ww,Math.min(h-1.2,1.1+rnd()*.7),R+depth+.02,lit)
          if(keep&&rnd()<.55){ // warm cloth shelter over a window, glow pooling beneath when lit
            const cc=cloths[(rnd()*cloths.length)|0],top=y0+h-.25,gr=1.3+rnd(),gi=.3+rnd()*.2
            fq(k,[[u-ww/2-.25,top,R+depth+.02],[u+ww/2+.25,top,R+depth+.02],[u+ww/2+.25,top-.45,R+depth+.75],[u-ww/2-.25,top-.45,R+depth+.75]],cc,false,true)
            const [gx,gz]=P(k,u,R+depth+.7);if(lit)glow(gx,y0+1,gz,gr,0xffb070,gi)
          }
        }
        if(bal&&rnd()<.6){ // laundry on a line, irregular sizes
          for(let j=0;j<3;j++){const [qx,qz]=P(k,uc-wd*.3+j*wd*.28,bo+.3),s=.35+rnd()*.3
            B(qx,y0+1.05-s/2,qz,F[k][0]?.05:s,s+.2*rnd(),F[k][0]?s:.05,cloths[(rnd()*cloths.length)|0])}
        }
      }
    }
    if(rnd()<.6){const [lx,lz]=P((t*3)%4,(rnd()-.5)*4,R+2.4),ly=ty+2+rnd()
      B(lx,ly,lz,.18,.28,.18,C.lamp);B(lx,ly+.4,lz,.03,.5,.03,0x0b0d13);glow(lx,ly,lz,1.8,0xffc07a,.45)}
  })

  // Neighbouring access: one sagging plank bridge from the pier to the Garnet's spine,
  // lantern-strung. Thin, high above the abyss floor, far from the guided circuit.
  {const x0=R+cx+1.2,x1=192,by=-50.5,zb=cz+1.4,N=14
    for(let i=0;i<N;i++){const f=(i+.5)/N,x=x0+(x1-x0)*f,y=by-1.1*Math.sin(Math.PI*f)
      B(x,y,zb,(x1-x0)/N+.04,.1,.9,0x2a2420)
      for(const s of[-.45,.45])B(x,y+.55,zb+s,(x1-x0)/N,.03,.03,0x4f4535)
      if(i%4==2){B(x,y+.9,zb+.45,.16,.22,.16,C.lamp);glow(x,y+.85,zb+.5,1.5,0xffc07a,.5)}}
    B(x1+.3,by-.4,zb,.7,.8,1.4,0x23262a);B(x0-.2,by-.4,zb,.6,.6,1.3,0x2a2622)}

  // Upper lodgings tucked between the chalice fins (quadrants), below the vault ribs.
  for(const [sx,sz] of[[1,1],[1,-1],[-1,1]]){
    for(const [y0,h] of[[-16,3.2],[-11.6,3]]){
      const x=cx+sx*(3.3+rnd()*.6),z=cz+sz*(3.3+rnd()*.6),s=2+rnd()*.7
      B(x,y0+h/2,z,s,h,2.4-rnd()*.5,walls[(rnd()*walls.length)|0])
      if(rnd()<.5)B(x,y0+h+.08,z,s+.2,.14,2.3,trims[(rnd()*trims.length)|0])
      for(const k of[sx>0?0:1,sz>0?2:3]){
        const [nx,nz]=F[k],ox=x+nx*1.22,oz=z+nz*1.22,lit=rnd()<.75
        const a=[ox-nz*.45,y0+.8,oz+nx*.45],b=[ox+nz*.45,y0+.8,oz-nx*.45]
        const q=[a,b,[b[0],y0+h-.7,b[2]],[a[0],y0+h-.7,a[2]]]
        const ux=b[0]-a[0],uz=b[2]-a[2]
        if(-uz*nx+ux*nz>=0)quad(q[0],q[1],q[2],q[3],lit?0xd8a86a:C.dark,lit);else quad(q[1],q[0],q[3],q[2],lit?0xd8a86a:C.dark,lit)
      }
    }
  }

  // One stair climbing the north face between the lower tiers, lit at each landing.
  for(let t=0;t<tiers.length-1;t++){
    const y0=tiers[t][0]+tiers[t][1]+.2,y1=tiers[t+1][0]-.1,n=10,dir=t%2?1:-1
    for(let i=0;i<n;i++){const f=i/n,u=dir*(2.6-5.2*f)
      const [x,z]=P(3,u,R+3.05);B(x,y0+(y1-y0)*f,z,.62,.12,.9,C.shell)}
    const [x,z]=P(3,dir*-2.6,R+3.05);B(x,y1+.7,z,.12,1.4,.12,C.brass);B(x,y1+1.5,z,.26,.26,.26,C.lamp)
    glow(x,y1+1.5,z,1.6,0xffc88a,.55)
  }

  // A few people on their way home: slim tapering silhouettes, one under an umbrella.
  const home=[[3,1.2,-55,0x2b2230,false],[0,-1.6,-46.5,0x4a1c24,true],[2,.4,-29.5,0x26242a,false],[1,2,-63.5,0x2a2228,true]]
  for(const [k,u,y,coat,umb] of home){
    const t=tiers.find(q=>q[0]===y),[x,z]=P(k,u,R+1.1+.5+.5)
    void t
    // life: recorded here, drawn by src/life.js as a proper silhouette (was a stack of boxes)
    hollowFolk.push([x,y,z,coat,umb,F[k][0],F[k][1]])
  }

  // Festoons strung by the residents between the vault ribs under the rondel: warm, uneven,
  // a few bulbs dark. Hung inside the chalice (r 6–9 m), well above any glide line.
  for(const k of[0,1,3,4,6]){
    const a0=(22.5+45*k)*Math.PI/180,a1=a0+Math.PI/4,r=6.4+(k%3)*.9,yr=-8+12.3*(r-3)/5.3,N=7
    for(let i=1;i<N;i++){const f=i/N,a=a0+(a1-a0)*f,y=yr-.3-1.3*Math.sin(Math.PI*f)
      const x=cx+r*Math.cos(a),z=cz+r*Math.sin(a),on=rnd()<.78
      B(x,y,z,.26,.3,.26,on?C.lamp:0x3a3226);if(on)glow(x,y,z,i%2?2.1:1.5,i%3?0xffc07a:0xff9a68,i%2?.6:.4)}
  }

  // Rooms cut into the chalice fins themselves, implied only by a lit pane flush on the
  // stone (+3 cm). Own seed so the sequence above is untouched; lit state follows wake().
  {let s2=91;const r2=()=>((s2=Math.imul(s2,1664525)+1013904223>>>0)/4294967296)
    const wq=(a,b,c,d,n,lit)=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
      const nx=u[1]*v[2]-u[2]*v[1],nz=u[0]*v[1]-u[1]*v[0]
      const col=lit?0xd8a86a:0x14161c
      if(nx*n[0]+nz*n[2]>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)}
    for(const [dx,dz] of[[1,0],[-1,0],[0,1],[0,-1]])for(let k=1;k<6;k++){
      const Lk=4+1.6*k,yc=-16+3.6*k
      for(const side of[-1,1]){if(r2()<.45)continue
        const d=3.6+r2()*(Lk-4.4),w=.5+r2()*.3,h=1+r2()*.9,y0=yc-h/2+(r2()-.5)*.6
        const off=side*.58,x=cx+dx*d+(dz?off:0),z=cz+dz*d+(dx?off:0),n=dx?[0,0,side]:[side,0,0]
        const tA=dx?[w/2,0]:[0,w/2]
        wq([x-tA[0],y0,z-tA[1]],[x+tA[0],y0,z+tA[1]],[x+tA[0],y0+h,z+tA[1]],[x-tA[0],y0+h,z-tA[1]],n,wake()<.6)}}
  }

  // ── The lamp-lift: twin brass rails on the north-west corner, a lit cage, a great sheave ──
  const lx=cx-R-.9,lz=cz-R-.9
  for(const d of[-.7,.7]){B(lx+d,-37,lz,.12,74,.12,C.brass);B(lx+d,-37,lz-.08,.04,74,.04,C.gold)}
  for(let y=-72;y<-18;y+=6)B(lx,y,lz+.1,1.6,.12,.3,C.brass)
  // The cage itself moves (see liftCage below); here only a warm pool at its home landing.
  glow(lx,-41.5,lz,2.2,0xffc480,.35)
  // counterweight on the far rail, dark and heavy
  B(lx+.7,-26,lz+.25,.5,2.6,.4,C.dark)
  // sheave housing and wheel just under the first chalice fin
  const hy=-12
  B(lx,hy-2.2,lz,2,2.4,2,C.shell2);B(lx,hy-.9,lz,2.3,.2,2.3,C.gold)
  const WR=1.6,wy=hy+.9
  for(let j=0;j<20;j++){const a=j*Math.PI/10,c=Math.cos(a),s=Math.sin(a)
    B(lx+c*WR*.71,wy+s*WR,lz-c*WR*.71,.22,.22,.22,j%2?C.gold:C.brass)
    if(j%4==0)B(lx+c*WR*.35,wy+s*WR*.5,lz-c*WR*.35,.06,.06,.06,C.brass)}
  B(lx,wy,lz,.36,.36,.36,C.gold)
  glow(lx,hy-1.4,lz,2.2,0xffb870,.45)
}

// The lamp-lift cage, drawn at its local origin. architecture.js adds it after collision
// capture (it is small and stays inside its rails) and moves it with liftRide().
export const liftAt=[174-3-.9,-41.5,-262-3-.9]
export function liftCage({box}){
  box(0,0,0,1.25,1.9,1.25,0xe7b77a);box(0,1.05,0,1.5,.18,1.5,0xc8963f);box(0,-1.05,0,1.5,.18,1.5,0x7a5a2c)
  box(0,1.45,0,.5,.6,.5,0x7a5a2c);box(0,1.85,0,.08,.4,.08,0xc8963f)
  for(const s of[-1,1])box(s*.66,0,0,.06,1.9,1.3,0x7a5a2c)
}
// A slow, unhurried round: rise, wait at each landing, descend. About four minutes a trip.
export function liftRide(clock){
  const P=250,t=((clock%P)+P)%P/P,stops=[-66.5,-41.5,-21]
  const k=Math.min(3,Math.floor(t*4)),f=t*4-k
  const path=[stops[0],stops[1],stops[2],stops[1],stops[0]]
  const e=f<.35?0:f>.85?1:(q=>q*q*(3-2*q))((f-.35)/.5)
  return path[k]+(path[k+1]-path[k])*e
}
