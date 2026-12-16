// Vesper — the Depths. The Old Quarter on the abyss floor (y -325), north and west of the Wick,
// and three lamp-lit pockets further out, joined by one lamp line a local would follow.
// The glider cannot sink below y -321, so the quarter is built in two layers: ground lanes read
// from above (paving, light pools, awnings, puddles), and tall tenements with gallery shops,
// kitchens, washing and pipes at flying height. Lanes are 9 m or wider; side alleys are 3 m,
// too narrow to enter, so nothing glider-sized can wedge. Deterministic, no imports, no IO.
//
// Old Quarter plan (world metres):
//   Washing Lane  x -108..-94.5, z -166..-135   N-S. South end: Patience Stair on the tower wall.
//                                               North end: Hoist Yard under the viaduct deck.
//   Cinder Row    z -161..-152,  x -94.5..-66   E-W, covered by the viaduct deck (y -200).
//   Pump Court    (-71,-156.5)                  the lantern tree; under the Lamplighters' Bridge.
//   The Cut       x -81..-70,    z -152..-138   south to Wick Yard (src/spine.js, not built on).
//   Lift Court    x -82..-66,    z -173.7..-166 a stair by the Sink wall climbs to the Fluted Lift's door.
// Pockets: Belfry Loop (tram turning loop, north), Glasshouse Row (covered arcade, east),
// Buttress Yard (brazier, west). LAMP_LINE lists the standards that join them.
export const OLD_QUARTER={ground:-325,washing:[-101.25,-150],pump:[-71,-156.5],hoist:[-101.25,-163],
  stairHead:[-94,-118.5,-136],loop:[30,-348],glasshouse:[60,-208],buttress:[-166,-201]}
// The stair-head footbridge meets the Lamplighters' Bridge (spine MARKET_PATH leg 1) here.
export const STAIR_LINK=[[-92,-118.5,-136],[-72.5,-118.5,-136]]

export function depths({box,quad,glow}){
  const G=-325,B=box
  let seed=90217
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const R=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)],chance=p=>rnd()<p
  const walls=[0x2b2321,0x30261f,0x25222a,0x332a22,0x2a2426,0x23262b,0x362820]
  const soot=0x14151a,iron=0x23252c,wood=0x35281d,rust=0x6a3a22,brass=0x8a6a32,pipe=0x2c4440,pave=0x1f2026,wet=0x2f3646
  const lits=[0xd8a86a,0xe8b46a,0xd09a5a,0xf0c27a,0xe2b070,0xe0a060]
  const AMBER=0xffd492,SPILL=0xdc9a5c,EMBER=0xff7a30
  const awns=[0x7a2e24,0x8a6a32,0x2c4c52,0x5a3a2a,0x8c7a5a,0x6b2a2e],linen=[0x555257,0x492e34,0x675345,0x303848,0x49212b,0x524846,0x363949]
  const coats=[0x2b2230,0x4a1c24,0x26242a,0x332a24,0x2a3d3c,0x5a2219]

  const dim=(c,k)=>{const f=s=>Math.min(255,(c>>s&255)*k)|0;return f(16)<<16|f(8)<<8|f(0)}
  // Lamplight lying on wet paving: a warm diamond with a brighter heart. This is what reads from above.
  function patch(x,z,r,c=0xb8743a,y=G+.3){
    quad([x-r,y,z],[x,y,z-r],[x+r,y,z],[x,y,z+r],dim(c,.46));quad([x-r*.5,y+.03,z],[x,y+.03,z-r*.5],[x+r*.5,y+.03,z],[x,y+.03,z+r*.5],dim(c,.78))
  }
  // A quad whose face looks along n. Lit panes and washes keep a-b as their source edge.
  function oq(a,b,c,d,n,col,lit=false){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]
    const m=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]
    if(m[0]*n[0]+m[1]*n[1]+m[2]*n[2]>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)
  }
  const flat=(x0,z0,x1,z1,y,c,lit=false)=>oq([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],[0,1,0],c,lit)
  // Wall frame: u along the wall, y up, t outward. Origin (x,z) on the wall plane.
  function frame(x,z,nx,nz){
    const tx=-nz,tz=nx,p=(u,y,t=0)=>[x+tx*u+nx*t,y,z+tz*u+nz*t]
    return {nx,nz,p,
      b:(u,y,t,du,h,dt,c)=>B(x+tx*u+nx*t,y,z+tz*u+nz*t,nx?dt:du,h,nx?du:dt,c),
      g:(u,y,t,r,c,i)=>glow(...p(u,y,t),r,c,i),
      // rectangle on the wall: centre u, base y, width w, height h
      r:(u,y,w,h,c,lit=false,t=.05)=>oq(p(u-w/2,y,t),p(u+w/2,y,t),p(u+w/2,y+h,t),p(u-w/2,y+h,t),[nx,0,nz],c,lit),
      // light falling down the wall from a lamp at (u,y)
      wash:(u,y,w,h,c=SPILL,k=-1.8)=>oq(p(u-w/2,y,.06),p(u+w/2,y,.06),p(u+w*.8,y-h,.06),p(u-w*.8,y-h,.06),[nx,0,nz],c,k),
      // light thrown across the paving from an opening at u
      pool:(u,w,d,c=SPILL,k=-1.7,y=G+.3)=>{oq(p(u-w/2,y,.1),p(u+w/2,y,.1),p(u+w/2+.6,y,d),p(u-w/2-.6,y,d),[0,1,0],dim(c,.4))
        oq(p(u-w*.4,y+.03,.1),p(u+w*.4,y+.03,.1),p(u+w*.45,y+.03,d*.55),p(u-w*.45,y+.03,d*.55),[0,1,0],dim(c,.66))}}
  }
  function figure(x,y,z,coat,umb=false,lamp=false){
    B(x,y+.35,z,.16,.7,.16,0x0f1115);B(x,y+.95,z,.34,.5,.26,coat);B(x,y+1.32,z,.24,.3,.2,coat)
    B(x,y+1.56,z,.15,.18,.15,0x3b2b22);B(x,y+1.68,z,.3,.04,.3,0x0f1115)
    if(umb){B(x,y+1.9,z,.03,.6,.03,0x0b0d13);flat(x-.7,z-.7,x+.7,z+.7,y+2.2,pick([0x1d2a3a,0x6b2a22,0x232c3c]))}
    if(lamp){B(x+.25,y+.9,z,.14,.2,.14,AMBER);glow(x+.25,y+.9,z,1.2,0xffb070,.5)}
  }
  // The floor's own lamp, cousin of the avenue standards: iron post, amber lantern, rain cap.
  // Its pool of light on the paving is what you follow from above.
  function standard(x,z,h=5.6,y=G){
    B(x,y+.3,z,.5,.6,.5,soot);B(x,y+h/2,z,.14,h,.14,0x100d19);B(x,y+h-.6,z,.3,.12,.3,0xaa6533)
    B(x,y+h+.2,z,.6,1,.6,0xffd785);B(x,y+h+.2,z,.64,1.02,.08,0x3a2c2b);B(x,y+h+.2,z,.08,1.02,.64,0x3a2c2b)
    B(x,y+h+.76,z,1,.12,1,0x15131e)
    for(const [a,b] of[[1,0],[-1,0],[0,1],[0,-1]])
      oq([x+a*.5-b*.5,y+h+.82,z+b*.5-a*.5],[x+a*.5+b*.5,y+h+.82,z+b*.5+a*.5],[x,y+h+1.4,z],[x,y+h+1.4,z],[a,.5,b],0x3a2c2b)
    glow(x,y+h+.1,z,6,0xff8933,.5)
    patch(x,z,3.4,0xc07a3a,y+.3)
  }
  // A lamp on a wall bracket with its wash down the stone.
  function bracket(F,u,y,wash=3.6){
    F.b(u,y+.5,.4,.07,.07,.8,brass);F.b(u,y+.2,.8,.3,.46,.3,AMBER);F.b(u,y+.47,.8,.42,.08,.42,0x3a2c2b)
    F.g(u,y+.1,1.1,2.6,0xffb070,.65);if(wash)F.wash(u,y,1.4,wash)
  }
  // Washing on a line between two points. Each cloth is small, slanted by the draught.
  function washing(a,b,sag=.5,cols=linen){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,N=Math.max(4,Math.round(L/1.5))
    const P=f=>[a[0]+dx*f,a[1]+dy*f-sag*Math.sin(Math.PI*f),a[2]+dz*f]
    for(let i=0;i<N;i++){const p=P(i/N),q=P((i+1)/N);quad(p,q,[q[0],q[1]+.035,q[2]],[p[0],p[1]+.035,p[2]],0x0c0d12)}
    for(let f=R(.06,.14);f<.92;){
      const w=R(.45,.9)/L,h=R(.6,1.05),p=P(f),q=P(f+w),s=R(.15,.45),c=pick(cols)
      if(!chance(.22)){
        // Pleats break the hem into alternating cool folds and warm faces.
        let last=p,hem=[p[0]-uz*s,p[1]-h,p[2]+ux*s]
        for(let k=1;k<=4;k++){
          const t=k/4,top=P(f+w*t),billow=s+.08*Math.sin(k*4+f)
          const low=[top[0]-uz*billow,top[1]-h+.09*Math.cos(6*t+f),top[2]+ux*billow]
          quad(last,top,low,hem,k%2?c:(c&0xfefefe)>>1)
          last=top;hem=low
        }
      }
      f+=w+R(.02,.09)
    }
  }
  // A service pipe across a lane, with a flange and a slow drip of light where it sweats.
  function pipeRun(a,b,c=pipe,r=.24){
    const ax=Math.abs(b[0]-a[0])>Math.abs(b[2]-a[2])
    B((a[0]+b[0])/2,a[1],(a[2]+b[2])/2,ax?Math.abs(b[0]-a[0]):r,r,ax?r:Math.abs(b[2]-a[2]),c)
    for(const f of[.22,.7]){const x=a[0]+(b[0]-a[0])*f,z=a[2]+(b[2]-a[2])*f;B(x,a[1],z,ax?.14:r+.16,r+.16,ax?r+.16:.14,rust)}
  }
  // Steam: a grate at the foot and a column of soft pale breath, widening as it climbs.
  function steam(x,y,z,n=5,warm=false){
    B(x,y+.08,z,1.1,.12,1.1,soot);B(x,y+.15,z,.8,.04,.12,0x6a3a22);B(x,y+.15,z+.3,.8,.04,.12,0x6a3a22)
    for(let k=0;k<n;k++)glow(x+Math.sin(k*1.7+x)*.5*k,y+1+k*2.1,z+Math.cos(k*1.3+z)*.4*k,1.5+k*.75,warm?0xffc9a0:0xb9c6cc,.34-.04*k)
  }
  // A puddle: a dark mirror with the red slit of sky lying in it, and one ember-bright edge.
  function puddle(x,z,w,d,turn=0){
    const c=Math.cos(turn),s=Math.sin(turn),P=(u,v)=>[x+u*c-v*s,G+.34,z+u*s+v*c]
    quad(P(-w/2,-d*.3),P(-w*.2,-d/2),P(w/2,-d*.15),P(w*.35,d/2),0x0a0b12)
    quad(P(-w*.3,-d*.12),P(w*.3,-d*.2),P(w*.34,d*.12),P(-w*.26,d*.16),0x8a2418)
    quad(P(-w*.2,-d*.03),P(w*.24,-d*.07),P(w*.26,d*.02),P(-w*.18,d*.05),0xd8502a)
  }
  const crates=(x,y,z,n=3)=>{for(let i=0;i<n;i++){const s=R(.5,.9);B(x+R(-.8,.8),y+s/2+(i>2?.7:0),z+R(-.6,.6),s,s,s,pick([0x4a3524,0x5a4028,0x3a2c22,0x3d4a44]))}}
  function awning(F,u,y,w,out,c,stripe){
    const n=stripe?Math.max(3,Math.round(w/.55)):1
    for(let i=0;i<n;i++){const a=u-w/2+w*i/n,b=u-w/2+w*(i+1)/n,col=i%2?0x8c7a5a:c
      oq(F.p(a,y,.05),F.p(b,y,.05),F.p(b,y-.55,out),F.p(a,y-.55,out),[F.nx,1,F.nz],col)
      oq(F.p(a,y-.55,out),F.p(b,y-.55,out),F.p(b,y-.78,out),F.p(a,y-.78,out),[F.nx,0,F.nz],col)}
  }
  // Ground-floor shop: lit glass, awning, wares, and its light lying on the paving.
  function shop(F,u,w){
    const c=pick(lits)
    F.r(u,G+.35,w*.78,2.2,c,true);awning(F,u,G+3.15,w*.9,1.5,pick(awns),chance(.5))
    F.pool(u,w*.7,3.4,c);F.g(u,G+1.5,1.4,3,0xffb070,.5)
    if(chance(.7))crates(...F.p(u+R(-.5,.5),G+.1,1.1),2)
  }
  function doorway(F,u,y=G,c=0xd8a86a){
    F.r(u,y+.25,1.05,2.1,c,true);F.b(u,y+2.5,.12,1.5,.18,.3,soot);F.b(u,y+.12,.35,1.4,.24,.7,0x2a2622)
    if(y===G)F.pool(u,1,2.4,c,-1.5)
  }
  // A timber gallery street hung on a facade: deck, stilts, rail, shop openings, lanterns.
  function gallery(F,u0,u1,y,wall,stilts=true){
    const L=u1-u0,um=(u0+u1)/2,n=Math.max(1,Math.round(L/3.1))
    F.b(um,y-.08,.6,L,.14,1.15,wood);F.b(um,y-.3,.3,L,.2,.2,0x1e1712)
    F.b(um,y+1.02,1.12,L,.07,.08,wood);F.b(um,y+.5,1.12,L,.05,.05,wood)
    for(let i=0;i<=n;i++){const u=u0+L*i/n
      F.b(u,y+.5,1.12,.08,1.06,.08,wood)
      if(stilts&&i%2==0)F.b(u,(G+y)/2,1.05,.14,y-G,.14,0x1e1712);else F.b(u,y-.7,.55,.1,.1,1.1,0x1e1712)}
    // roof of the gallery: a lean-to of patched cloth and tin
    for(let i=0;i<n;i++){const a=u0+L*i/n+.08,b=u0+L*(i+1)/n-.08
      if(chance(.16))continue
      oq(F.p(a,y+2.95,.05),F.p(b,y+2.95,.05),F.p(b,y+2.5+R(-.08,.08),1.45),F.p(a,y+2.5+R(-.08,.08),1.45),[F.nx,1,F.nz],pick([0x3a2a22,0x2a3136,0x4a3022,0x26323a,0x5a3a2a]))}
    for(let i=0;i<n;i++){const u=u0+L*(i+.5)/n,w=L/n,r=rnd(),c=pick(lits)
      if(r<.62){ // an open shopfront: counter, half-curtain, goods, a lantern
        F.r(u,y+.1,w*.74,2.15,c,true);F.b(u,y+.95,.22,w*.74,.1,.34,wood)
        F.r(u,y+1.75,w*.74,.5,pick(awns),false,.09)
        for(let j=0;j<3;j++)F.b(u-w*.26+j*w*.26,y+1.12,.22,.24,.24,.24,pick([0x8a3a2a,0x6a4a2a,0x3d4a44,0xb08a5a]))
        F.b(u+w*.3,y+2.25,.9,.2,.3,.2,AMBER);F.g(u+w*.3,y+2.2,.95,1.9,0xffb070,.6)
      }else if(r<.82)doorway(F,u,y,c)
      else{F.r(u,y+.9,.9,1.3,chance(.5)?c:0x141a24,true);F.b(u,y+.82,.1,1.1,.08,.2,soot)}
    }
  }
  // One facade of a tenement: bays of windows, oriels, balconies, a downpipe; no two storeys alike.
  // o.shops: ground floor trade. o.gal: storey index carrying a gallery street. o.lit: share of lit rooms.
  function facade(F,L,h,wall,o={}){
    const st=3.15,n=Math.max(1,Math.round(L/2.8)),bw=L/n,storeys=Math.floor((h-4.4)/st),wall2=pick(walls)
    if(o.shops)for(let i=0;i<n;i++){const u=-L/2+bw*(i+.5),r=rnd()
      if(r<.5)shop(F,u,bw);else if(r<.75)doorway(F,u);else F.r(u,G+1.2,.8,1.1,0x12161e)}
    for(let s=0;s<storeys;s++){const y=G+3.9+s*st
      if(s===o.gal){gallery(F,-L/2+.2,L/2-.2,y,wall);continue}
      for(let i=0;i<n;i++){const u=-L/2+bw*(i+.5),r=rnd(),lit=rnd()<(o.lit??.42),c=lit?pick(lits):0x131a26
        if(o.skip&&o.skip(s,i,u,y))continue
        if(r<.09&&s>0){ // oriel: a room pushed out over the lane
          F.b(u,y+1.25,.4,bw*.72,2.6,.8,wall2);F.b(u,y+2.62,.45,bw*.72+.24,.14,.95,soot);F.b(u,y-.12,.3,bw*.5,.2,.6,soot)
          F.r(u,y+.6,bw*.5,1.5,c,lit,.83)
        }else if(r<.24&&s>0){ // balcony: french window, iron rail, pots, something drying
          F.r(u,y+.15,.95,2.1,c,lit);F.b(u,y+.02,.5,bw*.82,.1,1,iron)
          F.b(u,y+.95,.98,bw*.82,.06,.06,iron);for(const e of[-1,1])F.b(u+e*bw*.4,y+.5,.98,.06,.95,.06,iron)
          if(chance(.6))F.b(u-bw*.25,y+.3,.75,.34,.4,.34,0x3a2a22),F.b(u-bw*.25,y+.7,.75,.5,.45,.5,0x24382a)
          if(chance(.5))F.r(u+bw*.12,y+.35,.7,.6,pick(linen),false,1.03)
        }else if(r<.9){
          const w=chance(.3)?1.5:.95
          F.r(u,y+.75,w,1.45,c,lit);F.b(u,y+.68,.1,w+.24,.09,.22,soot)
          if(chance(.3))F.b(u-w/2-.22,y+1.47,.07,.4,1.45,.07,pick([0x3a4a44,0x4a2e24,0x2a3440]))
          if(lit&&chance(.18))F.g(u,y+1.4,.8,1.6,0xffb070,.4)
        }
      }
      if(chance(.3))F.b(R(-L*.2,L*.2),y-.2,.09,L*R(.3,.6),.16,.18,soot) // a broken string course, never a full band
    }
    const pu=-L/2+bw*(1+Math.floor(rnd()*Math.max(1,n-1)))
    F.b(pu,G+h/2,.14,.17,h-.4,.17,pipe);for(let y=G+3;y<G+h-2;y+=R(4,7))F.b(pu,y,.14,.3,.14,.3,rust)
  }
  // A tenement: a weathered mass in uneven bays, a lived-on roof, facades only where a lane sees them.
  // faces: {E:{...},W:{...},N:{...},S:{...}} options per lane-facing wall.
  function tenement(x0,x1,z0,z1,h,faces,roofKind){
    const cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,d=z1-z0,top=G+h,wall=pick(walls)
    B(cx,G+h/2,cz,w,h,d,wall);B(cx,top+.18,cz,w+.36,.36,d+.36,soot)
    if(faces.E)facade(frame(x1,cz,1,0),d,h,wall,faces.E)
    if(faces.W)facade(frame(x0,cz,-1,0),d,h,wall,faces.W)
    if(faces.S)facade(frame(cx,z1,0,1),w,h,wall,faces.S)
    if(faces.N)facade(frame(cx,z0,0,-1),w,h,wall,faces.N)
    // roof: stair hut with a lit door, water tank on legs, chimney with a breath of smoke
    const hx=cx+w*R(-.25,.25),hz=cz+d*R(-.2,.2)
    B(hx,top+1.5,hz,2.2,2.6,2.4,pick(walls));B(hx,top+2.9,hz,2.5,.16,2.7,soot)
    frame(hx,hz+1.2,0,1).r(0,top+.45,.8,1.7,pick(lits),true)
    const tx=cx-w*.3*Math.sign(hx-cx||1),tz=cz+d*.2
    for(const [a,b] of[[1,1],[1,-1],[-1,1],[-1,-1]])B(tx+a*.6,top+.9,tz+b*.6,.1,1.4,.1,iron)
    B(tx,top+2.3,tz,1.6,1.5,1.6,0x2e2a26);B(tx,top+3.1,tz,1.75,.12,1.75,rust)
    const qx=cx+w*.36,qz=cz-d*.3
    B(qx,top+1.5,qz,.8,2.6,.8,0x2b1c1b);B(qx,top+2.9,qz,1,.16,1,soot);glow(qx,top+3.3,qz,1.6,EMBER,.4)
    for(let k=0;k<3;k++)glow(qx+k*.5,top+4.6+k*2,qz+k*.3,1.8+k*.8,0xaab6bc,.22-.05*k)
    if(roofKind==='garden'){ // allotment beds, a pigeon loft, one chair facing the red slit
      for(let i=0;i<3;i++)B(cx-w*.3+i*w*.22,top+.55,cz-d*.28,w*.16,.4,d*.22,i%2?0x24382a:0x2d4030)
      B(cx+w*.1,top+1.6,cz+d*.3,1.6,1.3,1.3,wood);for(const a of[-1,1])B(cx+w*.1+a*.6,top+.7,cz+d*.3,.1,.8,.1,wood)
      B(cx+w*.1,top+2.35,cz+d*.3,1.9,.12,1.6,0x3a2a22)
      B(cx-w*.05,top+.6,cz+d*.05,.5,.5,.5,wood);figure(cx-w*.05,top+.5,cz+d*.05,pick(coats),false,true)
      washing([x0+.6,top+2.3,cz+d*.36],[x0+w*.45,top+2.3,cz+d*.36],.3)
    }else if(roofKind==='skylight'){
      flat(cx-w*.2,cz-d*.22,cx+w*.12,cz+d*.05,top+.42,pick(lits),true)
      washing([cx-w*.4,top+2.2,cz-d*.36],[cx+w*.3,top+2.2,cz-d*.36],.3)
    }else washing([cx-w*.42,top+2.2,cz+d*.38],[cx+w*.4,top+2.2,cz+d*.38],.35)
    return top
  }
  const stopLamp=standard

  // ── Old Quarter: paving first, so the lanes read from the bridge 200 m above ─────────────
  B(-101.25,G+.07,-150.5,13.5,.14,31,pave);B(-101.25,G+.1,-150.5,.5,.16,31,wet)       // Washing Lane
  B(-80,G+.07,-156.5,29,.14,9,pave);B(-80,G+.1,-156.5,29,.16,.4,wet)                  // Cinder Row
  B(-72.6,G+.07,-145,9.6,.14,14,pave)                                                 // the Cut
  B(-74,G+.07,-170,16,.14,7.4,pave);B(-81,G+.07,-177,2,.14,8,pave)                   // Lift Court
  B(-93,G+.07,-140.3,31,.14,4.2,pave)                                                 // Kettle Lane, along the yard's north edge

  // West side of Washing Lane: two houses with a 3 m alley between them.
  tenement(-127,-108,-147,-135.1,31,{E:{shops:true,lit:.45,gal:2}},'skylight')
  tenement(-126.5,-108,-164.5,-150,25,{E:{shops:true,lit:.4},N:{lit:.3}})
  B(-120,G+29,-141,9,4.5,9,walls[3]);B(-120,G+31.4,-141,9.4,.3,9.4,soot)   // a set-back attic storey
  frame(-115.5,-141,1,0).r(0,G+27.6,1.6,1.6,lits[3],true)
  // the alley: too narrow to enter. A lamp deep inside, a lit door, a bridge room overhead.
  {
    B(-118,G+.06,-148.5,18,.12,3,pave);bracket(frame(-118,-147,0,-1),0,G+4.2,3);doorway(frame(-121,-150,0,1),0)
    B(-113,G+15.5,-148.5,5,3.2,3,walls[4]);frame(-110.5,-148.5,1,0).r(0,G+14.6,1.3,1.4,lits[1],true)
    B(-113,G+17.2,-148.5,5.3,.2,3.3,soot)
    washing([-109,G+9.5,-147.1],[-109,G+9.2,-149.9],.2);washing([-116,G+7,-147.1],[-116.6,G+7.3,-149.9],.2)
}
  // East side: the block between Kettle Lane and Cinder Row, in three uneven bays.
  tenement(-94.5,-86.5,-152,-142.5,32,{W:{shops:true,lit:.5,gal:3},S:{lit:.5,shops:true},N:{lit:.45,gal:3}},'garden')
  tenement(-86.5,-81,-152,-146.5,26,{S:{lit:.55,shops:true},N:{lit:.4,gal:3},E:{lit:.5,shops:true,gal:2}},'skylight')
  // North side of Cinder Row: a thin house against the Sink wall, the old low houses its shopfronts.
  tenement(-94.5,-84,-166,-161,29,{S:{lit:.5,gal:3},W:{lit:.35}})
  tenement(-84,-74,-166,-161,23,{S:{lit:.5,gal:3},E:{lit:.5,shops:true}},'skylight')
  // Three thin houses stepped along the viaduct footing: the east wall of the Cut and Pump Court.
  tenement(-70.2,-66,-146,-141.5,22,{W:{lit:.5,shops:true},S:{lit:.4}})
  tenement(-67.8,-63.4,-152,-146,27,{W:{lit:.55,shops:true,gal:3}},'skylight')
  tenement(-65.6,-60.6,-160.5,-153,20,{W:{lit:.55,shops:true},N:{lit:.4}})

  // Washing Lane overhead: lines at three heights, two pipes, a plank bridge, a lantern string.
  for(const [z,y,a,b] of[[-138.5,17,0,.4],[-141.5,19.5,.6,-.3],[-144,14.6,-.4,.2],[-146.5,25,.2,.5],[-151,15.5,.5,0],[-153.5,22,-.3,.4],[-156,11,0,-.5],[-159,18,.3,.2]])
    washing([-107.9,G+y+a,z],[-94.6,G+y+b,z+R(-.6,.6)],R(.5,.9))
  pipeRun([-108,G+16.8,-149.2],[-94.5,G+16.8,-149.2]);pipeRun([-108,G+23.2,-143],[-94.5,G+23.2,-143],0x3a3026,.2)
  {const y=G+13.9,z=-154.6 // plank bridge between the houses at gallery height
    B(-101.25,y-.08,z,13.5,.12,1.05,wood)
    for(const s of[-1,1]){B(-101.25,y+.95,z+s*.5,13.5,.05,.05,wood);for(let x=-107.5;x<-94.6;x+=2.15)B(x,y+.45,z+s*.5,.05,.95,.05,wood)}
    for(let i=0;i<5;i++){const x=-106.5+i*2.6,yy=y+2.5-.5*Math.sin(Math.PI*(i+.5)/5),on=i!==3
      B(x,yy,z,.2,.26,.2,on?AMBER:0x3a3226);if(on)glow(x,yy,z,1.5,i%2?0xffc07a:0xff9a68,.5)}
    quad([-108,y+2.9,z],[-94.5,y+2.9,z],[-94.5,y+2.93,z],[-108,y+2.93,z],0x0c0d12)
    figure(-99.2,y,z,coats[1],true)}
  // The way in is from above: the lane has no roof between the tower wall and the railway deck.
  // A lantern mast on the east roof and a falling string of lanterns to the west roof mark the
  // gap, so a glider arriving over the roofs sees where to sink. All too slight to collide.
  {const mx=-93.2,mz=-144.6,y0=G+32.4,mh=11
    B(mx,y0+mh/2,mz,.18,mh,.18,0x100d19);for(let y=y0+2.5;y<y0+mh-1;y+=2.8)B(mx,y,mz,.36,.1,.36,brass)
    B(mx,y0+mh+.6,mz,.8,1.3,.8,0xffd785);B(mx,y0+mh+.6,mz,.84,1.32,.1,0x3a2c2b);B(mx,y0+mh+.6,mz,.1,1.32,.84,0x3a2c2b)
    B(mx,y0+mh+1.35,mz,1.2,.12,1.2,0x15131e);glow(mx,y0+mh+.6,mz,5,0xff8933,.6)
    const a=[mx,y0+mh-.4,mz],b=[-109.4,G+31.6,-141.6],N=9,P=f=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f-1.6*Math.sin(Math.PI*f),a[2]+(b[2]-a[2])*f]
    for(let i=0;i<N;i++){const p=P(i/N),q=P((i+1)/N);quad(p,q,[q[0],q[1]+.04,q[2]],[p[0],p[1]+.04,p[2]],0x0c0d12)
      if(i){const on=i!==6;B(p[0],p[1]-.3,p[2],.24,.32,.24,on?AMBER:0x3a3226);if(on)glow(p[0],p[1]-.3,p[2],1.6,i%2?0xffc07a:0xff9a68,.55)}}}
  // lamps down the lane: west wall near the stair, east wall mid-lane, a standard at the hoist
  bracket(frame(-108,-139.5,1,0),0,G+5.4);bracket(frame(-94.5,-147,-1,0),0,G+5.4);bracket(frame(-108,-157.5,1,0),0,G+5.4)
  steam(-97,G+.1,-140.8,6);steam(-105.5,G+.1,-152.4,5,true)
  puddle(-101.6,-144.5,3.6,2.2,.3);puddle(-99.4,-152.2,2.6,1.6,-.5);puddle(-103.8,-158.6,3,1.8,.9)
  figure(-104.5,G+.14,-143,coats[0],true);figure(-97.6,G+.14,-155.5,coats[3],false,true)
  // The gallery kitchen on the east wall, at flying height: the place to slow down in the lane.
  {const F=frame(-94.5,-147.2,-1,0),y=G+3.9+3*3.15
    F.b(0,y+1.05,.95,2.6,.12,.5,wood);for(const u of[-.9,0,.9])F.b(u,y+.45,1.0,.26,.5,.26,0x1e1712)
    figure(...F.p(-.9,y+.5,1.02),coats[4]);figure(...F.p(1.5,y,.55),coats[5])
    B(...F.p(.6,y+1.3,.25),.5,.4,.5,0x3a3a3e);F.g(.6,y+1.8,.5,1.1,0xffd9b8,.3)}

  // ── Patience Stair: 28 flights up the tower wall at the lane's south end, to the bridge ──
  {const z=-135,N=28,y1=-118.5,rise=(y1-G)/N,xe=-95.6,xw=-105.9,T=14,F=frame(-100.75,z,0,-1)
    for(const x of[-107.2,-94.3])B(x,(G+y1)/2,z-1.9,.14,y1-G,.14,iron)
    for(let k=0;k<N;k++){const y0=G+k*rise,a=k%2?xw:xe,b=k%2?xe:xw,dir=Math.sign(b-a),tw=Math.abs(b-a)/T
      for(let i=0;i<T;i++)B(a+dir*tw*(i+.5),y0+rise*(i+1)/T-.08,z-1,tw+.04,.16,1.8,i%2?0x2a2622:0x25222a)
      oq([a,y0-.45,z-1.92],[b,y0+rise-.45,z-1.92],[b,y0+rise+.1,z-1.92],[a,y0+.1,z-1.92],[0,0,-1],k%4==3?rust:iron)
      oq([a,y0+1.05,z-1.92],[b,y0+rise+1.05,z-1.92],[b,y0+rise+1.13,z-1.92],[a,y0+1.05+.08,z-1.92],[0,0,-1],brass)
      // landing on a stone corbel; every landing has a reason: a lamp, a door, a window or a seat
      const lx=b+dir*.85,ly=y0+rise
      B(lx,ly-.1,z-1,1.75,.2,1.9,0x2a2622);B(lx,ly-.9,z-.5,.5,1.4,1,0x1f1d22);B(lx,ly+.55,z-1.92,1.75,1.1,.06,iron)
      const U=lx+100.75 // frame u for world x (north-facing wall: u runs -x)
      const Fu=U
      if(k%3==0){bracket(F,Fu,ly+2.6,4)}
      if(k%3==1){doorway(F,Fu,ly,pick(lits))}
      if(k%3==2){F.r(Fu,ly+.9,.9,1.3,chance(.6)?pick(lits):0x131a26,true);F.b(Fu,ly+.25,.35,1.1,.1,.5,wood)}
      if(k==6)figure(lx,ly,z-1.1,coats[2],false,true)
      if(k==15)figure(lx,ly,z-1.2,coats[0],true)
      if(k==22)figure(lx,ly,z-1,coats[5])
    }
    // lamplighter's niche at the foot: candles in a recess, the first chevron of the climb
    B(-93.6,G+1.2,z-.5,1.6,2.4,1,0x2a2622);F.r(7.15,G+.9,.9,1.1,0x3a2418,-1.9,.5+.52)
    for(let i=0;i<4;i++){B(-94+i*.26,G+1.1,z-1.06,.08,.2+.06*(i%2),.08,0xffe2b0)}
    glow(-93.6,G+1.5,z-1.3,1.6,0xffb070,.7)
    // stair head: a short gallery to the tower corner, then a stayed footbridge to the Lamplighters' Bridge
    const [[x0,by,bz],[x1]]=STAIR_LINK
    B(-93.6,by-.1,bz,3.4,.2,1.9,0x2a2622);B(-93.6,by-1.1,z-.6,3.2,1.8,1.2,0x1f1d22)
    const n=11,seg=(x1-x0)/n
    for(let i=0;i<n;i++){const f=(i+.5)/n,x=x0+seg*(i+.5),y=by+.45*Math.sin(Math.PI*f)
      B(x,y-.08,bz,seg+.04,.14,1.7,wood)
      for(const s of[-1,1])B(x,y+.55,bz+s*.82,.06,1.1,.06,brass)
      if(i==2||i==5||i==8){B(x,y+1.3,bz-.82,.2,.28,.2,AMBER);glow(x,y+1.2,bz-.9,1.8,0xffc07a,.55)}}
    for(const s of[-1,1])for(let i=0;i<n;i++){const P=j=>[x0+seg*j,by+.45*Math.sin(Math.PI*j/n)+1.1,bz+s*.82]
      quad(P(i),P(i+1),[P(i+1)[0],P(i+1)[1]+.06,P(i+1)[2]],[P(i)[0],P(i)[1]+.06,P(i)[2]],brass)}
    // a shallow iron bow under the deck and two stays from a bracket high on the tower corner
    for(const s of[-1,1])for(let i=0;i<n;i++){const yb=j=>by-.25-2.2*(1-Math.sin(Math.PI*j/n)),P=j=>[x0+seg*j,yb(j),bz+s*.8]
      quad(P(i),P(i+1),[P(i+1)[0],P(i+1)[1]-.22,P(i+1)[2]],[P(i)[0],P(i)[1]-.22,P(i)[2]],iron)
      if(i%2==1)B(x0+seg*i,(yb(i)+by)/2-.1,bz+s*.8,.07,by-yb(i),.07,iron)}
    B(x0-.3,by+13,bz+.4,.8,1,.8,0x1f1d22)
    for(const f of[.36,.72]){const x=x0+(x1-x0)*f
      for(const s of[-1,1])quad([x0-.1,by+13,bz+.5],[x,by+1.1,bz+s*.82],[x,by+1.18,bz+s*.82],[x0-.1,by+13.1,bz+.5],0x0c0d12)}
    B(x1+.1,by-.3,bz,.5,.6,2.2,0x2a2622) // the sill where it lands on the bridge's west edge
    figure(x0+7,by+.3,bz+.2,coats[3],false,true)
  }

  // ── Hoist Yard: the cargo lift to the railway deck, at the lane's north end ──────────────
  {const x=-101.25,z=-164.4,topY=-202,car=G+41
    for(const a of[-1.7,1.7])for(const b of[-.9,.9])B(x+a,(G+topY)/2,z+b,.22,topY-G,.22,iron)
    for(let y=G+5,i=0;y<topY-3;y+=6,i++){
      B(x,y,z+.9,3.6,.14,.14,iron);B(x-1.7,y,z,.14,.14,2,iron);B(x+1.7,y,z,.14,.14,2,iron)
      const s=i%2?1:-1
      quad([x-1.7*s,y,z+.92],[x+1.7*s,y+6,z+.92],[x+1.7*s,y+6.16,z+.92],[x-1.7*s,y+.16,z+.92],rust)}
    B(x,topY-1.2,z,4.4,2.4,2.8,0x25222a);B(x,topY-2.5,z,4.7,.2,3.1,soot)
    // the car: a lit platform of crates partway up, its cables, a counterweight lower down
    B(x,car,z,3,.22,1.6,wood);crates(x,car+.1,z,4);B(x+1.2,car+1.7,z+.6,.2,.3,.2,AMBER);glow(x+1.2,car+1.6,z+.7,2.4,0xffb070,.65)
    for(const a of[-1.3,1.3])B(x+a,car+1.1,z+.75,.06,2.2,.06,brass)
    B(x,car+2.2,z,3.1,.1,1.7,brass)
    for(const a of[-.5,.5])B(x+a,(car+2.2+topY-2.4)/2,z,.05,topY-2.4-car-2.2,.05,0x0c0d12)
    B(x-1.2,G+17,z-.5,.7,2.2,.5,0x1a1a20)
    // the dock: plinth, stacked crates, a hand cart, a brazier with two porters warming up
    B(x,G+.5,z+1.2,6.5,1,3.4,0x26242a);B(x,G+1.04,z+2.86,6.5,.1,.14,brass)
    crates(x-2.2,G+1,z+1.3,5);crates(x+2.3,G+1,z+1,3)
    B(x+4.6,G+.7,z+3.4,1.8,.14,1,wood);B(x+4.6,G+.4,z+3.9,.6,.6,.08,iron);B(x+5.8,G+.9,z+3.4,.9,.06,.06,wood)
    B(x-4.4,G+.55,z+4.2,.6,.9,.6,0x1a1a20);B(x-4.4,G+1.05,z+4.2,.5,.14,.5,EMBER);glow(x-4.4,G+1.4,z+4.2,3,0xff7a30,.8)
    for(let k=0;k<3;k++)glow(x-4.4+k*.3,G+3+k*2,z+4.2,1.4+k*.7,0xffc9a0,.25-.06*k)
    patch(x-4.4,z+4.2,3.2,0xff8a40)
    figure(x-5.3,G+.14,z+4.6,coats[5]);figure(x-3.7,G+.14,z+3.5,coats[2])
    bracket(frame(-94.5,-163.5,-1,0),0,G+6);standard(x+4.6,z+6.6)
  }

  // ── Cinder Row and Pump Court ────────────────────────────────────────────────────────────
  // The old low houses on the north side become shopfronts under the gallery: awnings and pools.
  {const F=frame(-84,-156.6,0,1)
    for(const [u,w,st] of[[-8.6,3.2,1],[-4.4,2.6,0],[.8,3.4,1],[6.3,2.8,0]]){const c=pick(lits)
      F.r(u,G+.4,w*.8,2.2,c,true,.12);awning(F,u,G+3.3,w,1.6,pick(awns),st);F.pool(u,w*.7,3.2,c)}
    crates(-88,G+.1,-155.4,3);crates(-79,G+.1,-155.2,2)
    for(const [x,y,a] of[[-91,9,.2],[-86.5,15.5,-.3],[-82.4,8.2,.3],[-77.5,13,0]])washing([x,G+y,-160.9],[x+a,G+y+.3,-152.1],.4)
    pipeRun([-89.5,G+19.5,-161],[-89.5,G+19.5,-152],pipe,.22)
    for(let i=0;i<7;i++){const x=-93+i*3.3,y=G+6.3-.5*Math.sin(Math.PI*(i+.5)/7) // lantern string down the row
      B(x,y,-156.5,.2,.26,.2,i==4?0x3a3226:AMBER);if(i!=4)glow(x,y,-156.5,1.5,i%3?0xffc07a:0xff9a68,.5)}
    steam(-85.6,G+.1,-153.4,5,true);puddle(-88.5,-157.2,2.8,1.6,.2);puddle(-80.4,-155,2.2,1.4,1.1)
    figure(-83,G+.14,-155.6,coats[1]);figure(-90.4,G+.14,-154.2,coats[4],true)}
  {const [x,z]=OLD_QUARTER.pump
    // basin and iron pump
    B(x,G+.4,z,2.6,.6,2.6,0x2a2a30);flat(x-1,z-1,x+1,z+1,G+.72,0x7a2216);flat(x-.5,z-.6,x+.6,z+.3,G+.73,0xc84a26)
    B(x-1.5,G+1,z,.2,1.8,.2,iron);B(x-1.2,G+1.7,z,.7,.1,.1,iron);B(x-1.9,G+1.5,z,.08,.7,.08,brass)
    B(x-1,G+.95,z+.4,.34,.3,.34,0x4a4a50)
    // the lantern tree: a crooked bare tree hung with paper lanterns
    const tx=x+2.4,tz=z-1.6
    B(tx,G+1.6,tz,.42,3.2,.42,0x1c1512);B(tx+.2,G+3.9,tz-.1,.3,1.8,.3,0x1c1512)
    const limbs=[[.9,4.6,.2,1.9,.14],[-.7,4.9,.5,1.6,.12],[.3,5.6,-.9,.12,1.8],[-.2,5.2,1,.12,1.7],[1.2,5.8,-.5,1.5,.1],[-1,6,-.4,1.3,.1],[.4,6.6,.3,.1,1.2]]
    for(const [a,y,b,w,d] of limbs)B(tx+a,G+y,tz+b,w,.12,d,0x1c1512)
    for(const [a,y,b,c] of[[1.7,4.1,.2,0xffd492],[-1.4,4.4,.5,0xff9a68],[.3,5,-1.7,0xffc07a],[-.2,4.6,1.8,0xffd492],[1.9,5.3,-.5,0xff9a68],[-1.6,5.5,-.4,0xffc07a],[.4,6,.9,0xffd492]]){
      B(tx+a,G+y-.25,tz+b,.03,.5,.03,0x0c0d12);B(tx+a,G+y-.7,tz+b,.3,.4,.3,c);glow(tx+a,G+y-.7,tz+b,1.7,c,.55)}
    B(tx-.2,G+.45,tz+1.6,1.8,.1,.5,wood);for(const a of[-.7,.7])B(tx-.2+a,G+.25,tz+1.6,.1,.4,.4,wood)
    figure(tx-.5,G+.5,tz+1.6,coats[0]);figure(x-2.3,G+.14,z+.5,coats[3]);figure(x+.4,G+.14,z+2.6,coats[2],true)
    patch(x+1.6,z-.6,4.6,0xe09a58)
    standard(x-3.6,z+3.8);puddle(x+1.2,z+3.1,2.4,1.5,.7)}
  // The Cut: south to Wick Yard. Lamps on the tenement's east wall lead both ways.
  {const F=frame(-81,-149.2,1,0)
    bracket(F,0,G+13.6);washing([-80.9,G+13,-147.5],[-67.9,G+13.6,-147.6],.6);washing([-80.9,G+19,-150.6],[-67.9,G+19.3,-150.2],.6)
    pipeRun([-81,G+16.4,-149],[-67.8,G+16.4,-149],0x3a3026,.2)
    standard(-70.6,-140.2);puddle(-73.4,-143.6,2.6,1.5,.4);steam(-76.4,G+.1,-139.6,5)}
  // Lift Court: lamps and wet paving lead to the Fluted Lift's door.
  {standard(-74.6,-168.6);puddle(-75.4,-171.5,3.2,1.8,1.2);puddle(-78.6,-169.4,2,1.3,.2)
    B(-66.4,G+.45,-169,2.2,.1,.5,wood);for(const a of[-.9,.9])B(-66.4+a,G+.25,-169,.1,.4,.4,wood)
    figure(-66.6,G+.5,-169,coats[4],false,true);steam(-80.4,G+.1,-174.6,6)
    // The lift's landing. Old houses fill the ground in front of the shaft, so the door is one storey
    // above their roofs, on the car slot: a brass-framed cream door on a railed deck, reached by an
    // iron stair from the court up the gap beside the Sink wall. This is where the court leads.
    {const S=frame(-72,-182.74,0,1),y=G+10.6
      S.r(0,y+.1,2.3,3,0xf3dca6,true,.12);S.b(0,y+3.3,.2,3.2,.3,.4,brass);for(const e of[-1,1])S.b(e*1.45,y+1.6,.2,.26,3.4,.4,brass)
      S.b(0,y+3.9,.25,1.1,.7,.3,0xffe2a8);S.g(0,y+3.9,.6,2.2,0xffc480,.7)
      awning(S,0,y+3.6,4.2,1.9,0x6b2a2e,true)
      S.b(-.6,y-.1,1.3,6.4,.2,2.5,0x2a2622);S.b(-.6,y-.9,.5,6,1.4,.9,0x1f1d22)
      S.b(-.6,y+1,2.5,6.4,.07,.07,brass);for(let u=-3.7;u<=2.6;u+=1.05)S.b(u,y+.5,2.5,.06,1,.06,brass)
      for(const e of[-2.6,2.2]){S.b(e,y+2.3,2.4,.28,.42,.28,AMBER);S.b(e,y+1.2,2.4,.06,2.2,.06,brass);S.g(e,y+2.3,2.5,2,0xffb070,.65)}
      S.pool(0,2,2.3,0xf3dca6,-1.7,y+.04)
      figure(-73.6,y,-181.2,coats[1],false,true);figure(-70.6,y,-181.6,coats[3],true)
      // the stair: west along the house backs, a landing, then south down to the court
      for(let i=0;i<10;i++)B(-76.1-i*.52,y-.3-i*.5,-181.3,.56,.14,1.1,i%2?0x2a2622:0x25222a)
      B(-81.2,y-5.4,-181.3,1.5,.16,1.5,0x2a2622);B(-81.2,(G+y-5.4)/2,-181.9,.14,y-5.4-G,.14,iron)
      for(let i=0;i<11;i++)B(-81.2,y-5.7-i*.48,-180.3+i*.62,1.1,.14,.66,i%2?0x2a2622:0x25222a)
      quad([-75.8,y+.95,-180.75],[-81.2,y-4.4,-180.75],[-81.2,y-4.33,-180.75],[-75.8,y+1.02,-180.75],brass)
      B(-81.75,y-3.4,-181.3,.3,.42,.3,AMBER);glow(-81.5,y-3.4,-181.3,2,0xffb070,.6)}
    // floor lights climbing the shaft's west flutes: the lift is somewhere up there
    for(let y=G+8,i=0;y<G+60;y+=6.5,i++){B(-75.76,y,-186,.08,.7,.5,i%3==1?0x3a3226:0xf3dca6);if(i%3!=1)glow(-76,y,-186,1.3,0xffd9a0,.45)}
    {const mx=-80.6,mz=-170.4,mh=13.5
      B(mx,G+.4,mz,.7,.8,.7,soot);B(mx,G+mh/2,mz,.2,mh,.2,0x100d19);for(let y=G+3;y<G+mh-1;y+=3)B(mx,y,mz,.4,.1,.4,brass)
      B(mx,G+mh+.7,mz,.9,1.5,.9,0xffe2a8);B(mx,G+mh+.7,mz,.94,1.52,.1,0x3a2c2b);B(mx,G+mh+.7,mz,.1,1.52,.94,0x3a2c2b)
      B(mx,G+mh+1.55,mz,1.4,.14,1.4,0x15131e);B(mx,G+mh+1.9,mz,.4,.6,.4,brass);glow(mx,G+mh+.7,mz,5,0xffb060,.6);patch(mx+1.4,mz+1.6,3.2,0xf3dca6)}
    patch(-80.6,-171.6,2.2,0xf3dca6)}
  // Kettle Lane: the yard's north edge, lamp at each end.
  standard(-91.6,-139.2);puddle(-85,-140.2,2.6,1.3,.1)

  // ── The lamp line: standards a local would follow from the Old Quarter to the three pockets ─
  // West, along the cross street to Buttress Yard.
  for(const [x,z] of[[-131,-149.2],[-146,-149.4],[-161,-149.2],[-166.5,-164],[-167.5,-183]])stopLamp(x,z)
  // East, by the street north of the Wick's neighbours to the avenue, then north up the avenue to the loop.
  for(const [x,z] of[[-55,-172],[-40,-184.5],[-24.5,-184.5]])stopLamp(x,z)
  for(let z=-279;z>-336;z-=17)for(const s of[-1,1])stopLamp(s*4.95,z)
  for(const [x,z] of[[14,-340],[23,-355.5]])stopLamp(x,z)
  // East again, from the avenue along a cross street to Glasshouse Row.
  for(const [x,z] of[[19,-184.6],[34,-184.6],[50,-184.4]])stopLamp(x,z)

  // ── Pocket 1. Buttress Yard (west): a brazier, porters, a lean-to against the viaduct footing ─
  {const [x,z]=OLD_QUARTER.buttress
    B(x,G+.07,z,22,.14,7,pave)
    B(x,G+.5,z,.9,1,.9,0x1a1a20);B(x,G+1.05,z,.76,.16,.76,EMBER);B(x,G+1.2,z,.4,.2,.4,0xffb060)
    glow(x,G+1.6,z,4.2,0xff7a30,.85);for(let k=0;k<4;k++)glow(x+k*.4,G+3.4+k*2.2,z-k*.2,1.6+k*.8,0xffc9a0,.28-.05*k)
    patch(x,z,6.2,0xff8a40)
    for(let i=0;i<6;i++){const lx=x-7.5+i*3,ly=G+5.6-.6*Math.sin(Math.PI*(i+.5)/6);B(lx,ly,z+2.6,.26,.34,.26,i==2?0x3a3226:AMBER);if(i!=2)glow(lx,ly,z+2.6,1.6,i%2?0xffc07a:0xff9a68,.5)}
    figure(x-1.4,G+.14,z+.6,coats[5]);figure(x+1.2,G+.14,z-.9,coats[2]);figure(x+.4,G+.14,z+1.6,coats[0],true)
    B(x-2.4,G+.3,z-1.4,.7,.5,.7,wood);B(x+2.6,G+.3,z+1.2,.6,.5,.6,wood)
    // lean-to row on the south side: three lit fronts under patched awnings
    const F=frame(x,z+3.4,0,-1)
    B(x,G+2,z+5,15,4,3.2,walls[0]);B(x,G+4.1,z+5,15.4,.2,3.6,soot)
    for(const [u,w,s] of[[-5,3.4,1],[-.6,3,0],[4.4,3.8,1]]){const c=pick(lits);F.r(u,G+.4,w*.78,2.2,c,true);awning(F,u,G+3.3,w,1.5,pick(awns),s);F.pool(u,w*.7,3,c)}
    B(x+6.4,G+5.6,z+5.4,.8,3,.8,0x2b1c1b);glow(x+6.4,G+7.4,z+5.4,1.6,EMBER,.4)
    crates(x+8,G+.1,z-1.6,5);crates(x-8.4,G+.1,z+1.6,3)
    B(x-7,G+.7,z-2.2,1.8,.14,1,wood);B(x-7,G+.4,z-1.7,.6,.6,.08,iron)
    washing([x-7.4,G+5,z+3.3],[x-9.5,G+5.4,z-3.2],.4);standard(x-10.4,z-2.6);standard(x+10.6,z+2)
    puddle(x+4.6,z-1.4,3,1.8,.5);puddle(x-4.4,z+1.8,2.2,1.4,1.3);steam(x+9.6,G+.1,z+2.6,5)}

  // ── Pocket 2. Glasshouse Row (east): a covered arcade between the house rows at x 60 ─────
  {const x=60,z0=-232,z1=-186.5,hw=3.1,eave=G+9.4,ridge=G+11.4
    B(x,G+.07,(z0+z1)/2,7,.14,z1-z0,pave);B(x,G+.1,(z0+z1)/2,.4,.16,z1-z0,wet)
    const n=11,bay=(z1-z0)/n
    for(let i=0;i<=n;i++){const z=z0+bay*i
      for(const s of[-1,1]){B(x+s*hw,G+eave/2-G/2,z,.2,eave-G,.2,iron);B(x+s*hw,eave-.3,z,.36,.2,.36,brass)}
      // a low iron arch between each pair of posts
      for(let j=0;j<6;j++){const a=j/6*Math.PI,b=(j+1)/6*Math.PI,P=t=>[x-hw*Math.cos(t),eave-.2+1.3*Math.sin(t),z]
        const p=P(a),q=P(b);quad(p,q,[q[0],q[1]+.16,q[2]],[p[0],p[1]+.16,p[2]],iron)}}
    B(x,ridge+.05,(z0+z1)/2,.16,.16,z1-z0,iron)
    for(const s of[-1,1])B(x+s*hw,eave+.02,(z0+z1)/2,.18,.14,z1-z0,iron)
    for(let i=0;i<n;i++){const a=z0+bay*i+.12,b=z0+bay*(i+1)-.12
      for(const s of[-1,1]){const r=rnd()
        if(r<.14)continue // a missing pane: rain comes through here
        const lit=r>.36,c=lit?pick(lits):pick([0x26323a,0x2a3136,0x3a2a22,0x30383c])
        oq([x+s*hw,eave+.1,a],[x+s*hw,eave+.1,b],[x+s*.1,ridge,b],[x+s*.1,ridge,a],[s,1,0],c,lit)}
      const zc=(a+b)/2
      if(i%2==0){B(x,ridge-2,zc,.03,3.4,.03,0x0c0d12);B(x,ridge-3.9,zc,.34,.46,.34,AMBER);glow(x,ridge-3.9,zc,2.6,0xffb070,.65)
        patch(x,zc,2.6,0xe0a060)}
      // stalls under the glass, on alternating sides; never the same twice
      if(i%3!=1){const s=i%2?1:-1,sx=x+s*(hw-1),w=R(2,3)
        B(sx,G+.9,zc,1.2,.12,w,wood);B(sx,G+.45,zc-w/2+.1,1.1,.9,.1,wood);B(sx,G+.45,zc+w/2-.1,1.1,.9,.1,wood)
        for(let j=0;j<3;j++)B(sx,G+1.12,zc-w/3+j*w/3,.4,.3,.4+R(0,.2),pick([0x8a3a2a,0x6a4a2a,0x3d4a44,0xb08a5a,0xc9b98a]))
        B(sx-s*.2,G+2.2,zc,.2,.28,.2,AMBER);glow(sx-s*.2,G+2.1,zc,2,0xffb070,.55)}
    }
    figure(x+.6,G+.14,z1-7,coats[0],true);figure(x-1,G+.14,z1-19,coats[3]);figure(x+1.2,G+.14,z1-21,coats[1])
    figure(x-.4,G+.14,z0+9,coats[4],false,true)
    // a gate arch at each end with a lamp: this is how you find the row from the cross street
    for(const z of[z0-.3,z1+.3]){B(x-hw-.3,G+5.4,z,.8,10.8,.8,walls[2]);B(x+hw+.3,G+5.4,z,.8,10.8,.8,walls[2]);B(x,G+11.2,z,7.6,.9,.9,walls[2])
      B(x,G+12,z,.4,.7,.4,AMBER);glow(x,G+12,z,3,0xffb070,.7)}
    // the lantern mast at the north gate stands above the roofs, so the row can be found from the street
    {const mz=z1+.3,mh=23
      B(x+hw+.3,G+mh/2+5,mz,.34,mh-10,.34,iron);for(let y=G+13;y<G+mh-2;y+=3.2)B(x+hw+.3,y,mz,.6,.12,.6,brass)
      B(x+hw+.3,G+mh+.6,mz,1.3,1.7,1.3,0xffd785);B(x+hw+.3,G+mh+.6,mz,1.36,1.74,.12,0x3a2c2b);B(x+hw+.3,G+mh+.6,mz,.12,1.74,1.36,0x3a2c2b)
      B(x+hw+.3,G+mh+1.6,mz,1.8,.16,1.8,0x15131e);B(x+hw+.3,G+mh+2.2,mz,.5,1,.5,0x3a2c2b);glow(x+hw+.3,G+mh+.6,mz,7,0xff8933,.6)}
    standard(60,-150,9);standard(60.4,-167,9)
    standard(x+5.6,z1+1.7);standard(x-.2,z0-6);puddle(x-3.4,z1+1.6,2.6,1.3,.2);steam(x-2.2,G+.1,z0+15.5,5,true)
    puddle(x-.6,z0+22,2,1.2,1)}

  // ── Pocket 3. Belfry Loop (north): where the avenue tram turns under the Belfry ──────────
  {const [cx,cz]=OLD_QUARTER.loop,r=9.5
    // rails: the avenue lines run on north, then swing east round an island
    for(const o of[-.72,.72]){B(2.7+o,G+.16,-300,.22,.12,76,0x5a6478);B(-2.7+o,G+.16,-300,.22,.12,76,0x5a6478)}
    const P=(a,rr)=>[cx+Math.cos(a)*rr,G+.16,cz+Math.sin(a)*rr]
    for(let i=0;i<40;i++){const a=i/40*Math.PI*2,b=(i+1)/40*Math.PI*2
      for(const rr of[r-.72,r+.72]){const p=P(a,rr),q=P(b,rr),p2=P(a,rr+.22),q2=P(b,rr+.22);oq(p,q,q2,p2,[0,1,0],0x5a6478)}}
    // lead-in curves from both avenue lines to the loop's west side
    for(const [sx,dir] of[[2.7,1],[-2.7,-1]])for(let i=0;i<10;i++){const f=i/10,g=(i+1)/10
      const Q=t=>[sx+(cx-r*.72-sx)*t*t,G+.16,-338+(cz+dir*r*.7+338)*t]
      for(const o of[-.72,.72]){const p=Q(f),q=Q(g);oq([p[0]+o,p[1],p[2]],[q[0]+o,q[1],q[2]],[q[0]+o+.22,q[1],q[2]],[p[0]+o+.22,p[1],p[2]],[0,1,0],0x5a6478)}}
    B(cx,G+.07,cz,2*r+6,.14,2*r+6,pave)
    // the island: a shelter with a bench and a clock lamp, a kiosk, people waiting
    B(cx,G+.2,cz,9,.3,6,0x26242a)
    for(const [a,b] of[[-3,-1.6],[3,-1.6],[-3,1.6],[3,1.6]])B(cx+a,G+1.7,cz+b,.14,2.8,.14,iron)
    oq([cx-3.6,G+3.1,cz-2.2],[cx+3.6,G+3.1,cz-2.2],[cx+3.6,G+3.7,cz],[cx-3.6,G+3.7,cz],[0,1,-1],0x2c4c52)
    oq([cx-3.6,G+3.1,cz+2.2],[cx+3.6,G+3.1,cz+2.2],[cx+3.6,G+3.7,cz],[cx-3.6,G+3.7,cz],[0,1,1],0x26323a)
    B(cx,G+.8,cz,4.6,.1,.5,wood);for(const a of[-2,2])B(cx+a,G+.55,cz,.1,.5,.4,wood)
    B(cx,G+3,cz,.3,.4,.3,AMBER);glow(cx,G+2.9,cz,3,0xffb070,.7);patch(cx,cz,3.6,0xe0a060,G+.4)
    figure(cx-1.2,G+.85,cz,coats[0]);figure(cx+.6,G+.35,cz+1,coats[3],true);figure(cx+2.2,G+.35,cz-.8,coats[1],false,true)
    B(cx-6.6,G+1.5,cz+4.4,2.4,2.6,2,walls[5]);B(cx-6.6,G+2.95,cz+4.2,2.9,.16,2.7,0x6b2a2e)
    frame(cx-6.6,cz+3.4,0,-1).r(0,G+1.1,1.6,1.2,lits[3],true);glow(cx-6.6,G+1.6,cz+2.8,2.4,0xffb070,.6)
    // a tram resting on the north side of the loop, lit and empty, pointing east
    {const tx=cx+1,tz=cz-r,y=G
      B(tx,y+1.9,tz,11,3,2.5,0x2b1714);B(tx,y+2.4,tz,9.6,.9,2.58,0xf5ae65);B(tx,y+1.7,tz,11.18,.12,2.58,0xa3723e)
      B(tx,y+.59,tz,11.27,.14,2.58,0x634b31);B(tx,y+3.5,tz,10.4,.3,2.2,0x30323c);B(tx,y+3.72,tz,8,.2,.8,0xffc875)
      // Fluted front, riveted skirts, handrails and warm cast light on the stop.
      for(const e of [-1,1]){
        for(const x of [-4.74,4.74]){
          B(tx+x,y+1.92,tz+e*1.312,1.08,2.53,.06,0x27191d)
          for(const j of [-1,1]){
            B(tx+x+j*.24,y+2.43,tz+e*1.36,.37,.95,.05,0xe89e54)
            B(tx+x+j*.39,y+1.5,tz+e*1.41,.037,1.52,.07,0xae7841)
          }
          B(tx+x,y+.56,tz+e*1.49,1.2,.08,.33,0x745032)
        }
        for(const dy of [1.86,3.08,3.32])B(tx,y+dy,tz+e*1.34,11,.042,.075,0xb27839)
        for(let k=-15;k<=15;k++)B(tx+k*.26,y+1.12,tz+e*1.27,.046,.8,.055,0x693f28)
        for(const j of [-3,0,3])glow(tx+j,y+2,tz+e*1.86,4,0xff983b,.57)
      }
      for(let k=-4;k<=4;k++)for(const e of[-1,1])B(tx+k,y+2.4,tz+e*1.3,.09,1,.1,0x391b18)
      for(const e of[-1,1]){B(tx+5.58,y+1.05,tz+e*.83,.16,.23,.23,0xffeac7);glow(tx+5.8,y+1.05,tz+e*.83,2.7,0xffbd61,.85)}
      B(tx+5.57,y+3.14,tz,.11,.28,1.27,0xfbbc71);B(tx-2,y+4.8,tz,.12,2.2,.12,0x30323c);glow(tx,y+3,tz,9,0xffb361,.4)
      oq([tx+5.6,y+.24,tz-.6],[tx+5.6,y+.24,tz+.6],[tx+12,y+.24,tz+1.9],[tx+12,y+.24,tz-1.9],[0,1,0],0x6a5334)
      for(const k of[-3.4,0,3.4])patch(tx+k,tz+2.6,1.9,0xf5ae65)}
    // lamps ring the loop; the overhead wire is a thin ink circle on six poles
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2+.5;standard(cx+Math.cos(a)*(r+3.2),cz+Math.sin(a)*(r+3.2),6)}
    for(let i=0;i<30;i++){const a=i/30*Math.PI*2,b=(i+1)/30*Math.PI*2,p=[cx+Math.cos(a)*r,G+5.3,cz+Math.sin(a)*r],q=[cx+Math.cos(b)*r,G+5.3,cz+Math.sin(b)*r]
      quad(p,q,[q[0],q[1]+.035,q[2]],[p[0],p[1]+.035,p[2]],0x090b16)}
    puddle(cx+5,cz+6.5,3.4,2,.4);puddle(cx-8,cz-3,2.6,1.6,1.4);puddle(8,-322,3,1.6,.2);steam(cx+9.5,G+.1,cz+9,6)
    crates(cx-9,G+.1,cz+7.6,4)}
}

// ── Things that move on the scene clock (added outside collision; see architecture.js) ──────
// The lamplighter's round: up Patience Stair, across the footbridge to the Lamplighters' Bridge,
// a pause, and back down. Drawn at the origin; lamplighterAt(clock) places him.
export function lamplighter({box,glow}){
  box(0,.35,0,.18,.7,.18,0x0f1115);box(0,.95,0,.36,.52,.28,0x3a2a22);box(0,1.34,0,.26,.3,.22,0x3a2a22)
  box(0,1.58,0,.16,.18,.16,0x3b2b22);box(0,1.72,0,.42,.05,.42,0x0f1115)
  box(.2,1.9,0,.04,2.6,.04,0x8a6a32)                         // the lighting pole over his shoulder
  box(.2,3.25,0,.16,.2,.16,0xffe2b0);box(-.26,.85,.05,.2,.3,.2,0xffd492)
  glow(.2,3.25,0,1.3,0xffd9a0,.7);glow(-.26,.85,.2,2.4,0xffb070,.8)
}
// Facing: [x,y,z,yaw]. He turns to the way he walks (front is +z), keeps his last heading while resting,
// and bobs a little in step. ROUND 3 (lead): added so he no longer slides sideways up the stair.
let lampYaw=0
export function lamplighterAt(clock){
  const p=lamplighterSpot(clock),q=lamplighterSpot(clock+.25),dx=q[0]-p[0],dz=q[2]-p[2],d=Math.hypot(dx,dz)
  if(d>.02)lampYaw=Math.atan2(dx,dz)
  const walk=Math.min(1,d/.12)
  return [p[0],p[1]+walk*.04*Math.abs(Math.sin(clock*5.4)),p[2],lampYaw]
}
function lamplighterSpot(clock){
  const G=-325,N=28,rise=(-118.5-G)/N,xe=-95.6,xw=-105.9,span=N+3.2,T=520
  const f=clock/T%1,tri=f<.5?f*2:2-f*2,u=Math.min(Math.max(tri*(span+1.2)-.6,0),span) // rests a while at each end
  if(u<N){const k=Math.min(N-1,Math.floor(u)),g=u-k,a=k%2?xw:xe,b=k%2?xe:xw
    return [a+(b-a)*g,G+(k+g)*rise+.02,-136]}
  const x=xe+(-73.4-xe)*(u-N)/3.2,h=x>-92?.45*Math.sin(Math.PI*(x+92)/19.5):0
  return [x,-118.5+h,-136]
}
// Kitchen steam: one puff per mesh. It leaves the pot, bellies out over the lane and is drawn
// back into the wall above, so it never pops. World-bound; phase 0..1 staggers the puffs.
export const KITCHEN_POT=[-94.75,-310.2,-147.8]
export const kitchenPuff=r=>({glow})=>{glow(0,0,0,r,0xffdcc0,.9);glow(.3,.5,.2,r*.7,0xffe8d8,.7)}
export function kitchenPuffAt(clock,phase){
  const f=(clock/7+phase)%1,out=Math.sin(Math.PI*f)
  return [KITCHEN_POT[0]-.2-1.7*out+.25*Math.sin(clock*.7+phase*9),KITCHEN_POT[1]+.2+6.4*f,KITCHEN_POT[2]+.5*Math.sin(f*5+phase*6)-.8*f]
}
