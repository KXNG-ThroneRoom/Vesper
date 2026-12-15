// Vesper — the Wick. A public stair-tower in the open shaft west of the market, rising from the
// abyss floor (y -325) to a moonlit belvedere far above the old flight ceiling. Each altitude has
// its own build: weathered, buttressed and amber below; Deco brass fins at market and terrace
// height; slender ivory lancets above. The local motif is the Wick lamp: a brass bracket lamp over
// three painted chevrons pointing up. Follow the chevrons up, follow the lamps' glow down.
// Deterministic, no imports, no IO. World coordinates. Solid core sits 45 m+ off the guided circuit.
export const WICK={x:-78,z:-116,ground:-325,tallow:-82,market:-118,loggia:40,belvedere:240,tip:332}
// Market bridge: north from the stair turret's door, then a dog-leg east to the lower market lane.
export const MARKET_PATH=[[-72,-118,-125.6],[-70,-118,-166],[-53,-118,-176]]
export const MARKET_END=MARKET_PATH[MARKET_PATH.length-1]

export function spine({box,quad,glow}){
  const {x:X,z:Z,ground:G}=WICK
  let seed=4111
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const B=box
  const C={low:0x22252a,low2:0x2a2622,soot:0x15171c,mid:0x262b36,brass:0x7a5a2c,gold:0xc8963f,
    ivory:0x6d6a63,ivory2:0x8c877b,bone:0xcfc6b0,amber:0xffd492,moon:0xdfe8ff,wood:0x2a2420}
  const cloths=[0x8a3a2a,0xb08a5a,0x6b2a2e,0x9a6a3a,0x5d4a6a]
  // Lamp tint by altitude: close amber below, moon and ivory above.
  const tint=y=>y<-20?[C.amber,0xffb070]:y<120?[0xffe2b0,0xffd09a]:[C.moon,0xcfe0ff]

  // A quad on a vertical wall facing (nx,nz), corners as [u,v] (u along the wall, v up).
  function wq(x,y,z,nx,nz,pts,col,lit=false,o=.04){
    const tx=-nz,tz=nx
    const w=pts.map(([u,v])=>[x+tx*u+nx*o,y+v,z+tz*u+nz*o])
    const [a,b,c]=w,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
    const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]
    if(n[0]*nx+n[2]*nz>=0)quad(w[0],w[1],w[2],w[3],col,lit);else quad(w[1],w[0],w[3],w[2],col,lit)
  }
  const pane=(x,y,z,nx,nz,w,h,lit,col)=>wq(x,y,z,nx,nz,[[-w/2,0],[w/2,0],[w/2,h],[-w/2,h]],col??(lit?0xd8a86a:0x12141a),lit)
  // A door: lit glass under a small arch head and a lintel. No passage, only light.
  function door(x,y,z,nx,nz,col=0xd8a86a){
    pane(x,y,z,nx,nz,1.3,2.3,true,col)
    wq(x,y+2.3,z,nx,nz,[[-.65,0],[.65,0],[.3,.45],[-.3,.45]],col,true)
    B(x+nx*.15,y+2.95,z+nz*.15,nx?.3:1.9,.22,nz?.3:1.9,C.brass)
  }
  // The Wick: bracket, lamp, cap, and three chevrons under it pointing up.
  function wick(x,y,z,nx,nz){
    const [lamp,halo]=tint(y)
    B(x+nx*.45,y+.1,z+nz*.45,nx?.9:.08,.08,nz?.9:.08,C.brass)
    B(x+nx*.85,y-.1,z+nz*.85,.32,.46,.32,lamp)
    B(x+nx*.85,y+.2,z+nz*.85,.42,.08,.42,C.gold)
    glow(x+nx*1.1,y-.2,z+nz*1.1,y>120?2.6:2.1,halo,y>120?.55:.6)
    for(let i=0;i<3;i++){const v=-1.9+i*.42,c=i==2?C.gold:y>120?C.bone:0xb07a3a
      wq(x,y+v,z,nx,nz,[[-.55,0],[-.37,0],[0,.37],[0,.55]],c)
      wq(x,y+v,z,nx,nz,[[.37,0],[.55,0],[0,.55],[0,.37]],c)}
  }
  // A straight flight of treads with a stringer, rising `rise` over `n` steps toward (dx,dz).
  function flight(x,y,z,dx,dz,n,rise,run,w,col){
    for(let i=0;i<n;i++){const f=i/n
      B(x+dx*run*f,y+rise*f,z+dz*run*f,dx?run/n+.05:w,.16,dz?run/n+.05:w,col)}
    // brass handrail posts every third tread
    for(let i=0;i<n;i+=3){const f=i/n,px=x+dx*run*f+(dz?w/2:0),pz=z+dz*run*f+(dx?w/2:0)
      B(px,y+rise*f+.5,pz,.05,1,.05,C.brass)}
  }
  function figure(x,y,z,coat,umb=false,lamp=false){
    B(x,y+.35,z,.16,.7,.16,0x0f1115);B(x,y+.95,z,.34,.5,.26,coat);B(x,y+1.32,z,.24,.3,.2,coat)
    B(x,y+1.56,z,.15,.18,.15,0x3b2b22);B(x,y+1.68,z,.3,.04,.3,0x0f1115)
    if(umb){B(x,y+1.9,z,.03,.6,.03,0x0b0d13);B(x,y+2.18,z,.95,.05,.95,0x1d2a3a);B(x,y+2.25,z,.6,.06,.6,0x1d2a3a);B(x,y+2.31,z,.25,.05,.25,0x1d2a3a)}
    if(lamp){B(x+.25,y+.9,z,.14,.2,.14,C.amber);glow(x+.25,y+.9,z,1.2,0xffb070,.5)}
  }

  // ── Core and stair turret ───────────────────────────────────────────────────────────────
  // A: weathered base, buttressed. B: Deco shaft with brass fins. C: ivory lancet shaft.
  const A=[G,WICK.tallow-2],Bs=[WICK.tallow-2,WICK.loggia],Cs=[WICK.loggia,WICK.belvedere]
  B(X,(A[0]+A[1])/2,Z,10,A[1]-A[0],10,C.low)
  // The base is built wall-to-wall across the shaft: a west mass binds it to the neighbouring
  // block, an east annex carries the Tallow bridge. No glider-sized slot is left to wedge into.
  B(X-9,(G-100)/2,Z,8.6,-100-G,12,C.low2)
  B(X+8,(G-90)/2,Z+1,8.2,-90-G,10,0x1e2024)
  B(X+8,-89.8,Z+1,8.6,.4,10.4,C.soot)
  B(X,(Bs[0]+Bs[1])/2,Z,9,Bs[1]-Bs[0],9,C.mid)
  B(X,(Cs[0]+Cs[1])/2,Z,8,Cs[1]-Cs[0],8,C.ivory)
  // Stepped buttresses on the base: each corner its own height, tapering in three stages.
  for(const [sx,sz] of[[1,1],[1,-1],[-1,1],[-1,-1]]){
    if(sx>0&&sz<0)continue // the stair turret takes the north-east corner
    let y=G,w=2.2
    for(let s=0;s<3;s++){const h=(70+rnd()*30)*(s==2?.7:1),top=Math.min(y+h,A[1]-6)
      B(X+sx*(5+w/2-.6),(y+top)/2,Z+sz*(5+w/2-.6),w,top-y,w,C.low2)
      B(X+sx*(5+w/2-.6),top+.2,Z+sz*(5+w/2-.6),w+.3,.4,w+.3,C.soot)
      y=top;w-=.5}
  }
  // Ledges between the stages: a brass-dark cornice at the Tallow set-back, ivory at the Loggia.
  B(X,A[1]+.2,Z,11,.5,11,C.brass)
  B(X,Bs[1]-.3,Z,9.8,.6,9.8,C.gold)
  const TX=X+6,TZ=Z-6,TW=4.4 // stair turret, attached at the north-east corner
  B(TX,(G+WICK.belvedere)/2,TZ,TW,WICK.belvedere-G,TW,C.low2)
  B(TX,WICK.belvedere+1.4,TZ,TW+.6,2.8,TW+.6,C.ivory2)
  // The winding stair, read from outside: slit windows climbing the turret in a spiral.
  // N face, E face, then the free part of the S face; then the stair turns inside the core.
  {let i=0
    for(let y=G+5;y<WICK.belvedere-3;y+=1.25,i++){
      const k=i%3,[lamp]=tint(y),lit=rnd()<(y<-20?.82:.66)
      const col=lit?(y<-20?0xd8a86a:y<120?0xe6c79a:0xdfe4ee):0x12141a
      if(k==0)pane(TX+(i%6<3?-1:1)*.9,y,TZ-TW/2,0,-1,.32,.95,lit,col)
      else if(k==1)pane(TX+TW/2,y,TZ+(i%6<3?-1:1)*.9,1,0,.32,.95,lit,col)
      else pane(TX+1.2,y,TZ+TW/2,0,1,.32,.95,lit,col)
      void lamp
    }}

  // ── A. Wick Yard (floor, y -325): a little night market at the foot of the stair ────────
  {const y=G
    B(X,y+.15,Z-14,22,.3,16,0x1a1b1f) // worn paving
    // arcade of three arches on the north face, each with a lit door into the stair foot
    for(const u of[-3.2,0,3.2]){B(X+u+1.5,y+3,Z-5.3,.6,6,.6,C.low2);B(X+u,y+6.3,Z-5.4,3.8,.6,.8,C.soot)
      door(X+u,y+.3,Z-5,0,-1)}
    wick(X+4.7,y+5,Z-5,0,-1);wick(X-4.7,y+5,Z-5,0,-1)
    // stalls: awnings over trestles, each lamp its own warmth, wares in crates
    const stalls=[[-8,-12,0],[-3,-17,1],[3,-15,2],[8,-11,3],[-6,-21,4]]
    for(const [dx,dz,c] of stalls){const sx=X+dx,sz=Z+dz,w=2.6+rnd()*.8
      B(sx,y+.9,sz,w,.12,1.2,C.wood);B(sx-w/2+.1,y+.45,sz,.1,.9,1.1,C.wood);B(sx+w/2-.1,y+.45,sz,.1,.9,1.1,C.wood)
      quad([sx-w/2-.2,y+2.4,sz-1],[sx+w/2+.2,y+2.4,sz-1],[sx+w/2+.2,y+2.9,sz+.6],[sx-w/2-.2,y+2.9,sz+.6],cloths[c])
      for(const p of[-1,1])B(sx+p*(w/2+.1),y+1.35,sz-1,.06,2.7,.06,C.wood)
      for(let j=0;j<3;j++)B(sx-w/3+j*w/3,y+1.1,sz,.4+rnd()*.2,.3,.4,[0x6a4a2a,0x8a3a2a,0x3d4a44][j])
      B(sx,y+2.1,sz-.4,.2,.28,.2,C.amber);glow(sx,y+1.9,sz-.4,2.6,0xffb070,.7)}
    figure(X-5,y+.3,Z-15,0x2b2230,true);figure(X+1,y+.3,Z-13,0x4a1c24);figure(X+5.5,y+.3,Z-16,0x26242a,false,true)
    figure(X-1,y+.3,Z-19,0x2a2228);figure(X+9,y+.3,Z-13,0x332a24,true)
    // a water trough with a brass spout: the reason locals gather here
    B(X-9,y+.5,Z-7,3,.9,1.2,C.soot);B(X-9,y+1.6,Z-6.2,.12,1.4,.12,C.brass);glow(X-9,y+1.1,Z-7,1.4,0xffc07a,.3)
  }

  // Lodgings grown onto the north and west faces of the base: a few lives between floors.
  for(let i=0;i<11;i++){
    const y0=G+20+i*20+rnd()*9,west=false,depth=1.2+rnd(),w=2.4+rnd()*2,h=2.8+rnd()
    const south=i%3==1,nx=0,nz=south?1:-1,o=5+depth/2,u=(rnd()-.5)*4-(south?0:1.2)
    const cx=X+nx*o+(west?0:u),cz=Z+nz*o+(west?u:0)
    B(cx,y0+h/2,cz,west?depth:w,h,west?w:depth,[0x1d2129,0x2a2622,0x2e2420,0x23262a][i%4])
    B(cx,y0-.1,cz,west?depth+.8:w*.8,.16,west?w*.8:depth+.8,0x22252c) // balcony
    const fx=cx+nx*(depth/2),fz=cz+nz*(depth/2),lit=rnd()<.75
    pane(fx,y0+.8,fz,nx,nz,.8,1.3,lit)
    if(rnd()<.6)wq(fx,y0+h-.3,fz,nx,nz,[[-.7,0],[.7,0],[.7,.02],[-.7,.02]],cloths[i%5])
    if(lit)glow(fx+nx*.8,y0+1.2,fz+nz*.8,1.6,0xffb070,.45)
    if(i%4==0)for(let j=0;j<3;j++)B(fx+nx*.9+(west?0:-.6+j*.6),y0+.6,fz+nz*.9+(west?-.6+j*.6:0),west?.05:.4,.5,west?.4:.05,cloths[(i+j)%5])
  }
  // Every 24 m on the turret, a Wick lamp: the chevrons lead a local up the whole height.
  for(let y=G+30;y<WICK.belvedere-6;y+=24+((y*7)%5))wick(TX+TW/2,y,TZ,1,0)

  // ── B. Market bridge (y -118): lantern-strung footbridge to the lower market lane ──────
  for(let L=0;L<MARKET_PATH.length-1;L++){
    const [sx,ey,sz]=MARKET_PATH[L],[ex,,ez]=MARKET_PATH[L+1],len=Math.hypot(ex-sx,ez-sz),N=Math.ceil(len/1.8)
    const dx=(ex-sx)/len,dz=(ez-sz)/len
    for(let i=0;i<N;i++){const f=(i+.5)/N,x=sx+(ex-sx)*f,z=sz+(ez-sz)*f,y=ey-.7*Math.sin(Math.PI*f)
      // planks run across the span; boxes stay axis aligned, so lay them as short squares
      B(x,y,z,1.9,.14,1.9,C.wood)
      for(const s of[-1,1])B(x+dz*s*.95,y+.6,z-dx*s*.95,.06,1.1,.06,C.brass)
      if(i%6==3){B(x+dz*.95,y+1.35,z-dx*.95,.2,.28,.2,C.amber);glow(x+dz*1.1,y+1.2,z-dx*1.1,1.8,0xffc07a,.55)}}
    // hand rails as thin quad ribbons, both sides
    for(const s of[-1,1])quad([sx+dz*s*.95,ey+1.1,sz-dx*s*.95],[ex+dz*s*.95,ey+1.1,ez-dx*s*.95],[ex+dz*s*.95,ey+1.16,ez-dx*s*.95],[sx+dz*s*.95,ey+1.16,sz-dx*s*.95],C.gold)
    // a stone pier and Wick lamp at each turn and at the market end
    B(ex,ey-.5,ez,2.6,.8,2.6,C.low2);B(ex,ey-14,ez,1.4,26,1.4,C.low2)
    B(ex,ey+1.8,ez,.3,.5,.3,C.amber);B(ex,ey+.9,ez,.1,1.6,.1,C.brass);glow(ex,ey+1.8,ez,2.2,0xffb070,.6)
    if(L==0)figure(sx+dx*12,ey-.55,sz+dz*12,0x4a1c24,true)
    else figure(sx+dx*7,ey-.6,sz+dz*7,0x26242a,false,true)
  }
  // stone landing and door where the bridge meets the turret
  {const [sx,ey,sz]=MARKET_PATH[0];B(sx,ey-.4,sz+.2,3,.7,2.2,C.low2);door(TX,ey-.05,TZ-TW/2,0,-1);wick(TX-1.6,ey+3.5,TZ-TW/2,0,-1)}

  // ── C. Tallow Roof (y -82): covered bridge east onto the neighbouring roof, tables under festoons
  {const y=WICK.tallow,x0=X+5,x1=X+17,z=Z+2
    B((x0+x1)/2,y,z,x1-x0,.4,3,C.low2)
    for(const s of[-1,1])B((x0+x1)/2,y+.6,z+s*1.45,x1-x0,.06,.06,C.brass)
    // a pitched cloth-and-iron canopy over the bridge, ribs every 2 m
    quad([x0,y+3,z-1.8],[x1,y+3,z-1.8],[x1,y+3.6,z],[x0,y+3.6,z],0x3a2a22)
    quad([x1,y+3,z+1.8],[x0,y+3,z+1.8],[x0,y+3.6,z],[x1,y+3.6,z],0x3a2a22)
    for(let x=x0;x<=x1;x+=2)for(const s of[-1,1])B(x,y+1.5,z+s*1.5,.08,3,.08,C.soot)
    door(X+5,y+.2,Z+2,1,0);wick(X+5,y+4.8,Z-1.6,1,0)
    // the roof itself: a few tables, a stove, festoons, a lit stair-house hatch
    const rx=X+21,rz=Z+2
    B(rx,y-2.2,rz,12,4.4,16,0x1e1d1f)
    for(const [dx,dz] of[[-2,-4],[2,-3],[-1,1],[3,2],[0,5]]){
      B(rx+dx,y+.45,rz+dz,1,.08,1,C.wood);B(rx+dx,y+.2,rz+dz,.12,.5,.12,C.soot)
      B(rx+dx,y+.6,rz+dz,.12,.16,.12,C.amber);glow(rx+dx,y+.8,rz+dz,1.2,0xffb070,.45)}
    figure(rx-2.6,y,rz-4,0x2b2230);figure(rx+2.7,y,rz-2.4,0x4a1c24);figure(rx+.8,y,rz+5.6,0x26242a)
    B(rx+4.5,y+1.2,rz-6,1.2,2.4,1.2,C.soot);B(rx+4.5,y+2.8,rz-6,.4,1,.4,0x2a2420)
    glow(rx+4.5,y+1,rz-5.2,1.6,0xff9a68,.5)
    B(rx-4,y+1.5,rz+6,2.6,3,2.4,C.low2);door(rx-4,y+.05,rz+4.8,0,-1)
    for(let k=0;k<2;k++){const za=rz-6+k*7,N=8
      for(let i=1;i<N;i++){const f=i/N,x=rx-5+10*f,yy=y+3.6-.9*Math.sin(Math.PI*f),on=rnd()<.8
        B(x,yy,za,.22,.26,.22,on?C.amber:0x3a3226);if(on)glow(x,yy,za,1.5,i%3?0xffc07a:0xff9a68,.45)}}
  }

  // Deco shaft: brass fins and ribbon windows from the Tallow set-back to the Loggia.
  for(const [nx,nz] of[[1,0],[-1,0],[0,-1],[0,1]]){
    for(const u of[-3,0,3]){if(nx>0&&u<0)continue
      B(X+nx*4.7+(nz?u:0),(Bs[0]+Bs[1])/2,Z+nz*4.7+(nx?u:0),nx?.5:.22,Bs[1]-Bs[0]-1,nz?.5:.22,C.brass)}
    for(let y=Bs[0]+6,j=0;y<Bs[1]-6;y+=7+(j%3)*2,j++)for(const u of[-1.5,1.5]){
      if(nx>0&&u<0)continue
      pane(X+nx*4.5+(nz?u:0),y,Z+nz*4.5+(nx?u:0),nx,nz,1.2,4,rnd()<.55)}
  }
  // A brass lift on the south face carries the elderly between the Tallow Roof and the Loggia.
  {const lx=X,lz=Z+4.5+.7
    for(const d of[-.8,.8])B(lx+d,(WICK.tallow+WICK.loggia)/2,lz,.12,WICK.loggia-WICK.tallow,.12,C.gold)
    for(let y=WICK.tallow+4;y<WICK.loggia;y+=9)B(lx,y,lz+.05,1.8,.1,.25,C.brass)
    const cy=-18+rnd()*4
    B(lx,cy,lz+.5,1.4,2,1.3,0xe7b77a);B(lx,cy+1.1,lz+.5,1.7,.18,1.5,C.gold);glow(lx,cy,lz+1.3,2.4,0xffc480,.55)
    B(lx,WICK.loggia+3.5,lz,2.2,2,1.6,C.ivory2)}

  // ── D. Loggia of Hours (y 40): an open ring around the tower, with the clock facing the terrace
  {const y=WICK.loggia,R=7.5
    B(X,y-.4,Z,2*R,.8,2*R,C.ivory2);B(X,y+5.2,Z,2*R+.4,.5,2*R+.4,C.ivory2)
    B(X,y+5.6,Z,2*R-1,.3,2*R-1,C.gold)
    for(let i=0;i<16;i++){const side=i>>2,f=(i&3)/3*2-1,u=f*(R-.4)
      const [px,pz]=side==0?[X+R-.4,Z+u]:side==1?[X-R+.4,Z+u]:side==2?[X+u,Z+R-.4]:[X+u,Z-R+.4]
      B(px,y+2.4,pz,.5,4.8,.5,C.bone)}
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])
      B(X+nx*(R-.2),y+.55,Z+nz*(R-.2),nx?.06:2*R,.06,nz?.06:2*R,C.gold)
    // the clock: a ring of brass on the east face above the Loggia roof, hands at a quarter to ten
    const cx=X+4.05,cy=y+12,cz=Z
    for(let k=0;k<24;k++){const a=k*Math.PI/12,s=k%6==0?.34:.18
      B(cx+.1,cy+Math.sin(a)*2.6,cz+Math.cos(a)*2.6,.12,s,s,k%6==0?C.gold:C.bone)}
    pane(cx,cy-2.2,cz,1,0,4.2,4.4,-0.5,0x3a3428)
    B(cx+.2,cy+.9,cz-.25,.06,1.9,.12,C.gold);B(cx+.2,cy+.2,cz+.8,.06,.12,1.7,C.gold)
    glow(cx+1.4,cy,cz,4.2,0xffe2b0,.35)
    for(const [nx,nz,u] of[[1,0,-3],[1,0,3],[0,1,-4],[-1,0,4],[0,-1,3]])
      wick(X+nx*4.5+(nz?u:0),y+3.2,Z+nz*4.5+(nx?u:0),nx,nz)
    door(X-4.5,y,Z+2,-1,0);door(TX,y,TZ-TW/2,0,-1)
    // west footbridge into the neighbouring tower, where a lit hall door waits
    const wx0=X-R,wx1=X-13.6
    B((wx0+wx1)/2,y-.3,Z-1,wx0-wx1,.5,2.4,C.ivory2)
    for(const s of[-1,1])B((wx0+wx1)/2,y+.55,Z-1+s*1.15,wx0-wx1,.06,.06,C.gold)
    for(let x=wx1+.5;x<wx0;x+=1.5)for(const s of[-1,1])B(x,y+.3,Z-1+s*1.15,.06,.6,.06,C.brass)
    door(wx1,y,Z-1,1,0,0xe6c79a)
    figure(X+5.5,y,Z-3,0x2b2230);figure(X+5,y,Z+4.2,0x4a1c24,true);figure(X-3,y,Z+6,0x26242a)
    figure(wx1+2,y,Z-.7,0x332a24,false,true)
  }

  // Ivory shaft: corner colonettes and tall lancets, spacing widening as the tower climbs.
  for(const [sx,sz] of[[1,1],[-1,1],[-1,-1]])B(X+sx*4.1,(Cs[0]+Cs[1])/2,Z+sz*4.1,.7,Cs[1]-Cs[0],.7,C.ivory2)
  for(const [nx,nz] of[[-1,0],[0,1],[1,0]]){let y=Cs[0]+14,g=9
    while(y<Cs[1]-10){for(const s of[-1,1]){const px=X+nx*4+s*nz*1.6,pz=Z+nz*4+s*nx*1.6
        pane(px,y,pz,nx,nz,.55,5,rnd()<.4,0xdfe4ee)
        // a small pointed head over each lancet, not a band across the face
        wq(px,y+5,pz,nx,nz,[[-.36,0],[.36,0],[.04,.55],[-.04,.55]],C.ivory2)}
      y+=g;g+=4}}
  // Two slim brass galleries ring the ivory shaft, where the lamplighters rest on their round.
  for(const y of[118,186]){B(X,y,Z,10.4,.35,10.4,C.ivory2)
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])B(X+nx*5.1,y+.6,Z+nz*5.1,nx?.05:10.4,.05,nz?.05:10.4,C.gold)
    wick(X-4,y+2.8,Z,-1,0)}

  // ── E. Moon Belvedere (y 240): the highest public perch in Vesper ─────────────────────────
  {const y=WICK.belvedere,R=8
    B(X,y-.5,Z,2*R,1,2*R,C.ivory2);B(X,y-1.4,Z,2*R-2,.8,2*R-2,C.gold)
    // columns on a circle, an ivory entablature, then stepped crowns to the spire
    for(let i=0;i<12;i++){const a=i*Math.PI/6,px=X+Math.cos(a)*(R-.8),pz=Z+Math.sin(a)*(R-.8)
      B(px,y+3,pz,.55,6,.55,C.bone);B(px,y+6.1,pz,.8,.25,.8,C.gold)}
    B(X,y+6.6,Z,2*R-.6,.8,2*R-.6,C.ivory2)
    for(const [w,h,yy] of[[12,1.4,7.7],[9,1.6,9.2],[6.5,2,11]])B(X,y+yy,Z,w,h,w,C.ivory)
    // Gothic needle and four pinnacles, tapering by stages to the tip
    let yy=y+12,w=4.4
    for(let s=0;s<14;s++){const h=4.2+s*.35;B(X,yy+h/2,Z,w,h,w,s%3==2?C.bone:C.ivory);yy+=h;w*=.82}
    B(X,yy+1.5,Z,.12,3,.12,C.gold);glow(X,yy+3,Z,3,0xdfe8ff,.6)
    for(const [sx,sz] of[[1,1],[1,-1],[-1,1],[-1,-1]]){let py=y+7,pw=1.1
      for(let s=0;s<3;s++){const ph=2.8-s*.5;B(X+sx*5.6,py+ph/2,Z+sz*5.6,pw,ph,pw,s?C.ivory2:C.ivory);py+=ph;pw*=.62}}
    // brass rail and moon lamps; telescope on a pier, two figures at the rail
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])B(X+nx*(R-.1),y+.6,Z+nz*(R-.1),nx?.06:2*R,.06,nz?.06:2*R,C.gold)
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,px=X+Math.cos(a)*(R-.3),pz=Z+Math.sin(a)*(R-.3)
      B(px,y+1.1,pz,.22,.32,.22,C.moon);glow(px,y+1.1,pz,2.2,0xcfe0ff,.5)}
    B(X+6,y+.6,Z-2,.4,1.2,.4,C.brass);B(X+6.4,y+1.4,Z-2,1.3,.18,.18,C.gold)
    figure(X+6.6,y,Z+1.6,0x2b2230);figure(X+6.2,y,Z+2.5,0x6b2a2e)
    figure(X-2,y,Z-6.6,0x26242a,false,true)
    door(TX-1.4,y,TZ-TW/2+3.9,-1,0,0xe6e0d0);wick(X+4,y+4.6,Z+3.9,0,1)
  }
}
