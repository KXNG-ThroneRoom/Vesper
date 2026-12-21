// Vesper — the Wick. A public stair-tower in the open shaft west of the market, rising from the
// abyss floor (y -325) to a moonlit belvedere far above the old flight ceiling. Each altitude has
// its own build: weathered, buttressed and amber below; Deco brass fins at market height; then
// three heavy Gothic-Deco setbacks in calm warm-grey stone, each with buttress piers and pinnacles,
// to a dark crown, a moon lantern and a needle. The local motif is the Wick lamp: a brass bracket
// lamp over three painted chevrons pointing up. Each altitude zone also carries one great painted
// chevron on the face the guided circuit sees, so a local can follow the spine up and down.
// Deterministic, no imports, no IO. World coordinates. Solid core sits 45 m+ off the guided circuit.
import {GILT} from './gold.js' // the one city gold
export const WICK={x:-78,z:-116,ground:-325,yard:-311,tallow:-82,market:-118,loggia:40,belvedere:240,tip:332}
// Market bridge: north from the stair turret's door, then a dog-leg east to the lower market lane.
export const MARKET_PATH=[[-72,-118,-125.6],[-70,-118,-166],[-53,-118,-176]]
export const MARKET_END=MARKET_PATH[MARKET_PATH.length-1]

export function spine({box,quad,glow}){
  const {x:X,z:Z,ground:G}=WICK
  let seed=4111
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const B=box
  // Stone tones keep red and blue within a hair of each other: the shader reads anything warmer
  // as bronze (sheen and verdigris), which made the old ivory swirl like glossy marble. Trim that
  // should read as calm ivory is bright enough to be laid flat.
  const C={low:0x22252a,low2:0x2a2622,soot:0x15171c,mid:0x262b36,brass:0x7a5a2c,gold:GILT,
    stone:0x6a6866,stone2:0x5c5b5a,ivory:0xa6a092,roof:0x25262b,roof2:0x1c1d22,
    bone:0xb5ae9e,amber:0xffd492,moon:0xdfe8ff,wood:0x2a2420,iron:0x16161b}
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
  // Three nested chevrons pointing up, s metres to the unit; the top one gilt.
  function chevrons(x,y,z,nx,nz,s,col,top,o=.04){
    for(let i=0;i<3;i++){const v=i*.42*s,c=i==2?top:col
      wq(x,y+v,z,nx,nz,[[-.55*s,0],[-.37*s,0],[0,.37*s],[0,.55*s]],c,false,o)
      wq(x,y+v,z,nx,nz,[[.37*s,0],[.55*s,0],[0,.55*s],[0,.37*s]],c,false,o)}
  }
  // The great chevron of an altitude zone: painted large, lit from a brass bar below it.
  function sign(x,y,z,nx,nz,s,col,top,halo){
    chevrons(x,y,z,nx,nz,s,col,top,.06)
    B(x+nx*.35,y-.5,z+nz*.35,nx?.5:s*.7,.25,nz?.5:s*.7,C.brass)
    glow(x+nx*1.4,y+.5*s,z+nz*1.4,s*.95,halo,.32)
  }
  // The Wick: bracket, lamp, cap, and three chevrons under it pointing up.
  function wick(x,y,z,nx,nz){
    const [lamp,halo]=tint(y)
    B(x+nx*.45,y+.1,z+nz*.45,nx?.9:.08,.08,nz?.9:.08,C.brass)
    B(x+nx*.85,y-.1,z+nz*.85,.32,.46,.32,lamp)
    B(x+nx*.85,y+.2,z+nz*.85,.42,.08,.42,C.gold)
    glow(x+nx*1.1,y-.2,z+nz*1.1,y>120?2.6:2.1,halo,y>120?.55:.6)
    chevrons(x,y-1.9,z,nx,nz,1,y>120?C.bone:0xb07a3a,C.gold)
  }
  // A straight flight of treads rising `rise` over `n` steps toward (dx,dz).
  function flight(x,y,z,dx,dz,n,rise,run,w,col){
    for(let i=0;i<n;i++){const f=i/n
      B(x+dx*run*f,y+rise*f,z+dz*run*f,dx?run/n+.05:w,.16,dz?run/n+.05:w,col)}
    for(let i=0;i<n;i+=3){const f=i/n,px=x+dx*run*f+(dz?w/2:0),pz=z+dz*run*f+(dx?w/2:0)
      B(px,y+rise*f+.5,pz,.05,1,.05,C.brass)}
  }
  function figure(x,y,z,coat,umb=false,lamp=false){
    B(x,y+.35,z,.16,.7,.16,0x0f1115);B(x,y+.95,z,.34,.5,.26,coat);B(x,y+1.32,z,.24,.3,.2,coat)
    B(x,y+1.56,z,.15,.18,.15,0x3b2b22);B(x,y+1.68,z,.3,.04,.3,0x0f1115)
    if(umb){B(x,y+1.9,z,.03,.6,.03,0x0b0d13);B(x,y+2.18,z,.95,.05,.95,0x1d2a3a);B(x,y+2.25,z,.6,.06,.6,0x1d2a3a);B(x,y+2.31,z,.25,.05,.25,0x1d2a3a)}
    if(lamp){B(x+.25,y+.9,z,.14,.2,.14,C.amber);glow(x+.25,y+.9,z,1.2,0xffb070,.5)}
  }
  // A stepped pinnacle: three diminishing stages and a gilt finial.
  function pinnacle(x,y,z,w,h,col,fin=C.gold,lamp=0){
    for(let s=0;s<3;s++){const ph=h*(.42-s*.08);B(x,y+ph/2,z,w,ph,w,col);B(x,y+ph,z,w+.25,.18,w+.25,C.roof2);y+=ph;w*=.62}
    B(x,y+h*.12,z,.12,h*.24,.12,fin)
    // a lamp at the shoulder of each crowning pinnacle, so the setbacks read at night
    if(lamp){B(x,y+.25,z,w*.9,.5,w*.9,lamp);glow(x,y+.3,z,2.6+w,lamp==C.moon?0xcfe0ff:0xffd9a0,.55)}
  }

  // ── Core and stair turret ───────────────────────────────────────────────────────────────
  // A: weathered base, buttressed. B: Deco shaft with brass fins. C1–C3: three setbacks.
  const A=[G,WICK.tallow-2],Bs=[WICK.tallow-2,WICK.loggia]
  const C1=[WICK.loggia+6,150],C2=[151,205],C3=[206,233]
    B(X,(A[0]+A[1])/2,Z,10,A[1]-A[0],10,C.low)
  // The base is built wall-to-wall across the shaft: a west mass binds it to the neighbouring
  // block, an east annex carries the Tallow bridge. No glider-sized slot is left to wedge into.
  B(X-9,(G-100)/2,Z,8.6,-100-G,12,C.low2)
  B(X+8,(G-90)/2,Z+1,8.2,-90-G,10,0x1e2024)
  B(X+8,-89.8,Z+1,8.6,.4,10.4,C.soot)
  B(X,(Bs[0]-56)/2,Z,10,-56-Bs[0],10,C.mid)
  // Stepped buttresses on the base: each corner its own height, tapering in three stages.
  for(const [sx,sz] of[[1,1],[-1,1],[-1,-1]]){
    let y=G,w=2.4
    for(let s=0;s<3;s++){const h=(70+rnd()*30)*(s==2?.7:1),top=Math.min(y+h,A[1]-6)
      B(X+sx*(5+w/2-.6),(y+top)/2,Z+sz*(5+w/2-.6),w,top-y,w,C.low2)
      B(X+sx*(5+w/2-.6),top+.2,Z+sz*(5+w/2-.6),w+.3,.4,w+.3,C.soot)
      y=top;w-=.5}
  }
  B(X,A[1]+.2,Z,11.6,.5,11.6,C.brass)
  const TX=X+6,TZ=Z-6,TW=4.4 // stair turret, attached at the north-east corner
  B(TX,(G+WICK.belvedere)/2,TZ,TW,WICK.belvedere-G,TW,C.low2)
  B(TX,WICK.belvedere+1.4,TZ,TW+.6,2.8,TW+.6,C.roof)
  B(TX,WICK.belvedere+2.9,TZ,TW+.8,.25,TW+.8,C.gold)
  // The winding stair, read from outside: slit windows climbing the turret in a spiral.
  // Amber below the terrace line, pale gold to the galleries, moonlit above.
  {let i=0
    for(let y=G+5;y<WICK.belvedere-3;y+=1.25,i++){
      const k=i%3,lit=rnd()<(y<0?.92:.7)
      const col=lit?(y<0?0xffb45c:y<120?0xf0d2a0:0xdfe4ee):0x12141a
      if(k==0)pane(TX+(i%6<3?-1:1)*.9,y,TZ-TW/2,0,-1,.42,1.15,lit,col)
      else if(k==1)pane(TX+TW/2,y,TZ+(i%6<3?-1:1)*.9,1,0,.42,1.15,lit,col)
      else pane(TX+1.2,y,TZ+TW/2,0,1,.42,1.15,lit,col)
    }}

  // ── A. Wick Yard (y -311): a stone yard built over the terrace roofs at the foot of the stair ──
  // The flyer's floor is far above the true ground, so the yard is raised to meet it: a market-hall
  // roof spanning from the tower's north face to the street, shopfronts lit along its foot.
  {const Y=WICK.yard,x0=-95,x1=-64,zs=-121.1,zn=-134.5,xc=(x0+x1)/2,zc=(zs+zn)/2
    B(xc,Y-1,zc,x1-x0,2,zs-zn,0x2d2b2c) // the yard floor
    B(xc,Y-.02,zc,x1-x0-1,.06,zs-zn-1,0x332f2c)
    // walls down to the street on the three open sides, the north one an arcade of shopfronts
    const wall=0x24232a
    B(xc,(G+Y-2)/2,zn+.3,x1-x0,Y-2-G,.8,wall)
    B(x0+.4,(G+Y-2)/2,zc,.8,Y-2-G,zs-zn,wall);B(x1-.4,(G+Y-2)/2,zc,.8,Y-2-G,zs-zn,wall)
    B(xc,Y-2.2,zn+.1,x1-x0+.4,.5,1.2,C.soot)
    for(let x=x0+2,i=0;x<x1-1;x+=4,i++){
      B(x-2,(G+Y-2)/2,zn,.8,Y-2-G,.6,0x1d1c22)
      const lit=i%4!=2
      pane(x,G+.3,zn-.1,0,-1,2.4,3,lit,lit?[0xd88a4a,0xe0a050,0xc8783a][i%3]:0x14151b)
      B(x,G+3.6,zn-.4,2.8,.3,.6,C.brass)
      if(lit)glow(x,G+2,zn-1.6,3.4,0xffa860,.5)
      pane(x+(i%2?-.7:.7),G+7,zn-.1,0,-1,.8,1.4,rnd()<.6)
    }
    // balustrade on the north edge, stone posts and a brass rail
    for(let x=x0+.6;x<=x1-.6;x+=2.05)B(x,Y+.6,zn+.35,.28,1.2,.28,0x3a3836)
    B(xc,Y+1.25,zn+.35,x1-x0,.12,.34,C.brass)
    for(let x=x0+2.65;x<x1-1;x+=8.2){B(x,Y+1.55,zn+.35,.24,.34,.24,C.amber);glow(x,Y+1.6,zn+.2,2.4,0xffb070,.6)}
    // the west stair: from the street up the yard's west wall to a landing on the yard
    flight(x0-1.1,G+.1,-149,0,1,40,Y-G-.2,26,1.8,0x2f2d2e)
    B(x0-1.1,Y-.5,-122.5,1.9,1,2.4,0x2f2d2e)
    for(const z of[-146,-136,-126]){B(x0-2.2,G+(z+149)/26*(Y-G)+1.6,z,.12,3.2,.12,C.iron)
      B(x0-2.2,G+(z+149)/26*(Y-G)+3.3,z,.3,.38,.3,C.amber);glow(x0-2.5,G+(z+149)/26*(Y-G)+3.2,z,2.8,0xffb070,.6)}

    // the stair door: a tall pointed portal into the tower's north face, steps, lamps, and the
    // yard's great chevron above it
    const px=X-1,fz=Z-5
    pane(px,Y,fz,0,-1,3.4,5.2,true,0xffc070)
    wq(px,Y+5.2,fz,0,-1,[[-1.7,0],[1.7,0],[.22,1.7],[-.22,1.7]],0xffc070,true)
    for(const s of[-1,1]){B(px+s*2.15,Y+3.5,fz-.55,.9,7,1.1,0x34322f);B(px+s*2.15,Y+7.1,fz-.6,1.2,.3,1.3,C.gold)}
    B(px,Y+7.5,fz-.6,5.4,.6,1.3,C.brass)
    for(let k=0;k<3;k++)B(px,Y+.1+k*.18,fz-2.2+k*.5,4.4-k*.4,.18,.6,0x3a3633)
    glow(px,Y+2.4,fz-2.4,6,0xffb060,.85)
    sign(px,Y+9.5,fz,0,-1,5,0xe0a048,0xffd37a,0xffb060)
    wick(px-3.3,Y+5,fz,0,-1);wick(px+3.3,Y+5,fz,0,-1)
    // the open yard: a worn brass path of chevrons leads from the rail to the door
    for(let k=0;k<3;k++){const z=zn+3+k*2.6,y=Y+.03
      quad([px-2.2,y,z],[px-1.6,y,z],[px,y,z+1.6],[px,y,z+2.2],0xb08040)
      quad([px+1.6,y,z],[px+2.2,y,z],[px,y,z+2.2],[px,y,z+1.6],0xb08040)}
    // night stalls backed against the tower, facing the open yard and the rail
    const stalls=[[-92.2,0,1],[-88.6,2,0],[-85,4,1],[-67,1,1]]
    for(const [sx,c,food] of stalls){const w=3.4,bz=sx>-70?-124.7:-123.6,fz2=bz-3
      B(sx,Y+1.5,bz,w,3,.2,C.wood)
      B(sx,Y+.55,fz2+.3,w,1.1,.7,0x3a2a20)
      pane(sx,Y+.15,fz2-.06,0,-1,w-.4,.8,true,0xb8783c)
      for(let j=0;j<4;j++)B(sx-w/2+.5+j*.8,Y+1.25,fz2+.3,.4+rnd()*.2,.3,.4,[0x6a4a2a,0x8a3a2a,0x3d4a44,0x9a6a3a][j])
      quad([sx-w/2-.2,Y+3.1,bz],[sx+w/2+.2,Y+3.1,bz],[sx+w/2+.2,Y+2.55,fz2-.4],[sx-w/2-.2,Y+2.55,fz2-.4],cloths[c])
      for(const p of[-1,1])B(sx+p*(w/2),Y+1.3,fz2-.3,.08,2.6,.08,C.wood)
      for(const p of[-.8,.8]){B(sx+p,Y+2.15,fz2-.2,.26,.34,.26,C.amber);glow(sx+p,Y+1.9,fz2-.5,3.6,0xffac60,.75)}
      figure(sx+.3,Y,bz-.6,[0x2b2230,0x4a1c24,0x26242a,0x332a24,0x2a2228][c])
      // steam off the food stalls, lit from beneath
      if(food)for(let k=0;k<5;k++)glow(sx-.6+k*.15,Y+3.3+k*1.2,fz2+.4-k*.2,1.2+k*.5,0xd8bea2,.38-k*.06)
    }
    // festoons along the stall fronts and lamp standards at the edges of the open yard
    for(const [a,b] of[[-94.5,-84],[-74,-64.5]]){const N=8
      const at=f=>[a+(b-a)*f,Y+3.6-.7*Math.sin(Math.PI*f)]
      for(let i=0;i<=N;i++){const [x,y]=at(i/N)
        B(x,y-.14,-127.2,.2,.24,.2,i%3?C.amber:0xff9a68);glow(x,y-.14,-127.2,1.5,0xffb070,.45)
        if(i<N){const [x2,y2]=at((i+1)/N);quad([x,y,-127.2],[x2,y2,-127.2],[x2,y2+.04,-127.2],[x,y+.04,-127.2],0x0c0d12)}}
      for(const x of[a,b])B(x,Y+1.85,-127.2,.1,3.7,.1,C.iron)}
    for(const [lx,lz] of[[-87,-131.5],[-71,-131.5],[-65.5,-131.5]]){
      B(lx,Y+2.5,lz,.16,5,.16,C.iron);B(lx,Y+5.2,lz,.5,.6,.5,C.amber);B(lx,Y+5.6,lz,.7,.12,.7,C.gold)
      glow(lx,Y+5,lz,8,0xffb060,.8);glow(lx,Y+.4,lz,5,0xff9a50,.35)}
    // pools of lamplight painted on the wet stone under every lamp
    const pool=(x,z,r)=>{for(const [rr,c,dy] of[[r,0x5c3410,.04],[r*.62,0x8a5022,.05],[r*.3,0xb0702e,.06]])for(let k=0;k<10;k++){
      const a=k*Math.PI/5,b=a+Math.PI/5
      quad([x,Y+dy,z],[x+Math.cos(b)*rr,Y+dy,z+Math.sin(b)*rr],[x+Math.cos(a)*rr,Y+dy,z+Math.sin(a)*rr],[x,Y+dy,z],c)}}
    for(const [sx] of stalls)pool(sx,-128.6+(sx>-70?-1.1:0),3)
    pool(-87,-131.5,3.4);pool(-71,-131.5,3.4);pool(-65.5,-131.5,2.6);pool(px,fz-3.6,3.6)
    figure(X-5,Y,-129,0x2b2230,true);figure(X+1.5,Y,-128.5,0x4a1c24);figure(X+5.5,Y,-130,0x26242a,false,true)
    figure(-90,Y,-128.4,0x2a2228);figure(-66.5,Y,-128.6,0x332a24,true);figure(X+.6,Y,-124,0x3a2a2a,false,true)
    // a water trough with a brass spout: the reason locals gather here
    B(-93.2,Y+.5,-129.5,1.2,.9,3,C.soot);B(-94,Y+1.6,-129.5,.12,1.4,.12,C.brass);glow(-93.2,Y+1.1,-129.5,1.6,0xffc07a,.35)
  }

  // Lodgings grown onto the north and south faces of the base: a few lives between floors.
  for(let i=0,y0=G+46;y0<-120;i++,y0=G+46+i*19+rnd()*9){
    const depth=1.2+rnd(),w=2.4+rnd()*2,h=2.8+rnd()
    const south=i%3==1,nz=south?1:-1,o=5+depth/2,u=(rnd()-.5)*4-(south?0:1.2)
    const cx=X+u,cz=Z+nz*o
    B(cx,y0+h/2,cz,w,h,depth,[0x1d2129,0x2a2622,0x2e2420,0x23262a][i%4])
    B(cx,y0-.1,cz,w*.8,.16,depth+.8,0x22252c) // balcony
    const fz=cz+nz*(depth/2),lit=rnd()<.8
    pane(cx,y0+.8,fz,0,nz,.8,1.3,lit,lit?0xe09a52:undefined)
    if(rnd()<.6)wq(cx,y0+h-.3,fz,0,nz,[[-.7,0],[.7,0],[.7,.02],[-.7,.02]],cloths[i%5])
    if(lit)glow(cx,y0+1.2,fz+nz*.8,1.8,0xffb070,.5)
    if(i%4==0)for(let j=0;j<3;j++)B(cx-.6+j*.6,y0+.6,fz+nz*.9,.4,.5,.05,cloths[(i+j)%5])
  }
  // Every 24 m on the turret, a Wick lamp: the chevrons lead a local up the whole height.
  for(let y=G+30;y<WICK.belvedere-6;y+=24+((y*7)%5))if(y<WICK.yard-2||y>WICK.yard+12)wick(TX+TW/2,y,TZ,1,0)

  // ── B. Market bridge (y -118): lantern-strung footbridge to the lower market lane ──────
  for(let L=0;L<MARKET_PATH.length-1;L++){
    const [sx,ey,sz]=MARKET_PATH[L],[ex,,ez]=MARKET_PATH[L+1],len=Math.hypot(ex-sx,ez-sz),N=Math.ceil(len/1.8)
    const dx=(ex-sx)/len,dz=(ez-sz)/len
    for(let i=0;i<N;i++){const f=(i+.5)/N,x=sx+(ex-sx)*f,z=sz+(ez-sz)*f,y=ey-.7*Math.sin(Math.PI*f)
      B(x,y,z,1.9,.14,1.9,C.wood)
      for(const s of[-1,1])B(x+dz*s*.95,y+.6,z-dx*s*.95,.06,1.1,.06,C.brass)
      if(i%6==3){B(x+dz*.95,y+1.35,z-dx*.95,.2,.28,.2,C.amber);glow(x+dz*1.1,y+1.2,z-dx*1.1,1.8,0xffc07a,.55)}}
    for(const s of[-1,1])quad([sx+dz*s*.95,ey+1.1,sz-dx*s*.95],[ex+dz*s*.95,ey+1.1,ez-dx*s*.95],[ex+dz*s*.95,ey+1.16,ez-dx*s*.95],[sx+dz*s*.95,ey+1.16,sz-dx*s*.95],C.gold)
    B(ex,ey-.5,ez,2.6,.8,2.6,C.low2);B(ex,ey-14,ez,1.4,26,1.4,C.low2)
    B(ex,ey+1.8,ez,.3,.5,.3,C.amber);B(ex,ey+.9,ez,.1,1.6,.1,C.brass);glow(ex,ey+1.8,ez,2.2,0xffb070,.6)
    if(L==0)figure(sx+dx*12,ey-.55,sz+dz*12,0x4a1c24,true)
    else figure(sx+dx*7,ey-.6,sz+dz*7,0x26242a,false,true)
  }
  {const [sx,ey,sz]=MARKET_PATH[0];B(sx,ey-.4,sz+.2,3,.7,2.2,C.low2);door(TX,ey-.05,TZ-TW/2,0,-1);wick(TX-1.6,ey+3.5,TZ-TW/2,0,-1)}
  // the market zone's great chevron on the north face, above the bridge door, seen from the circuit
  sign(X-1.5,-108,Z-5,0,-1,7.5,0xe0a048,0xffd37a,0xffb060)

  // ── C. Tallow Roof (y -82): covered bridge east onto the neighbouring roof, tables under festoons
  {const y=WICK.tallow,x0=X+5,x1=X+17,z=Z+2
    B((x0+x1)/2,y,z,x1-x0,.4,3,C.low2)
    for(const s of[-1,1])B((x0+x1)/2,y+.6,z+s*1.45,x1-x0,.06,.06,C.brass)
    quad([x0,y+3,z-1.8],[x1,y+3,z-1.8],[x1,y+3.6,z],[x0,y+3.6,z],0x3a2a22)
    quad([x1,y+3,z+1.8],[x0,y+3,z+1.8],[x0,y+3.6,z],[x1,y+3.6,z],0x3a2a22)
    for(let x=x0;x<=x1;x+=2)for(const s of[-1,1])B(x,y+1.5,z+s*1.5,.08,3,.08,C.soot)
    door(X+5,y+.2,Z+2,1,0);wick(X+5,y+4.8,Z-1.6,1,0)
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

  // ── Massing above the Tallow Roof ───────────────────────────────────────────────────────
  // Each stage is a box [x0,x1]×[z0,z1]. From the market up the tower swells south and east, the
  // faces that the terrace and the circuit see; the west stays tight to its neighbour, into which
  // the first setback is bound above the Loggia so no glider-sized slot remains. Then three heavy
  // Gothic-Deco setbacks in calm warm-grey stone, each with corner buttress piers ending in
  // stepped pinnacles (the stair turret runs up inside the north-east ones).
  const Bu={x0:X-5,x1:X+9,z0:Z-5,z1:Z+9}
  const S1={x0:X-6,x1:X+12,z0:Z-6,z1:Z+12},S2={x0:X-4.6,x1:X+8.6,z0:Z-4.6,z1:Z+8.6},S3={x0:X-4.6,x1:X+4.6,z0:Z-4.6,z1:Z+4.6}
  const mid=s=>[(s.x0+s.x1)/2,(s.z0+s.z1)/2]
  const mass=(s,[y0,y1],col)=>B((s.x0+s.x1)/2,(y0+y1)/2,(s.z0+s.z1)/2,s.x1-s.x0,y1-y0,s.z1-s.z0,col)
  const corners=s=>[[s.x1,s.z1],[s.x0,s.z1],[s.x0,s.z0],[s.x1,s.z0]]
  const ledge=(s,y,o,h,col)=>B((s.x0+s.x1)/2,y,(s.z0+s.z1)/2,s.x1-s.x0+2*o,h,s.z1-s.z0+2*o,col)
  // A lit cornice line: a band of lamp-glow painted along the soffit edge of a step, all four faces,
  // with its lamps' halos thrown out from the wall, so each setback reads as a line of light from below.
  const litLine=(s,y,o,col=0xffd27a,halo=0xffc880)=>{
    const x0=s.x0-o,x1=s.x1+o,z0=s.z0-o,z1=s.z1+o
    for(const [nx,nz,fx,fz,L] of[[1,0,x1,(z0+z1)/2,z1-z0],[-1,0,x0,(z0+z1)/2,z1-z0],[0,1,(x0+x1)/2,z1,x1-x0],[0,-1,(x0+x1)/2,z0,x1-x0]]){
      wq(fx,y-.2,fz,nx,nz,[[-L/2,0],[L/2,0],[L/2,.75],[-L/2,.75]],col,false,.05)
      for(let u=-L/2+2;u<L/2-1;u+=5)glow(fx+nx*1.1+nz*u,y-.6,fz+nz*1.1+nx*u,4.2,halo,.42)}}
  // B: the Deco shaft. Narrow below -56 over the Tallow bridge, then corbelled out to its full width.
  const BU=[-56,WICK.loggia]
  mass(Bu,BU,C.mid)
  for(const [o,yy] of[[-1.4,-59.4],[-.7,-58.2],[0,-57]])ledge(Bu,yy,o,1.2,o?C.low2:C.brass)
  for(const [sx,sz] of[[1,1],[-1,1],[-1,-1]])B(X+sx*5,(Bs[0]+BU[0])/2,Z+sz*5,2.4,BU[0]-Bs[0],2.4,C.mid)
  for(const [px,pz] of corners(Bu)){B(px,(BU[0]+BU[1])/2,pz,2.4,BU[1]-BU[0],2.4,C.mid);B(px,-16,pz,2.8,.5,2.8,C.brass)}
  {const [cx,cz]=mid(Bu),hw=(Bu.x1-Bu.x0)/2
    for(const [nx,nz] of[[1,0],[-1,0],[0,-1],[0,1]]){
      const fx=nx>0?Bu.x1:nx<0?Bu.x0:cx,fz=nz>0?Bu.z1:nz<0?Bu.z0:cz
      for(const u of[-3.5,0,3.5]){if(nz<0&&u>2)continue // the stair turret
        B(fx+nx*.2+(nz?u:0),(BU[0]+BU[1])/2,fz+nz*.2+(nx?u:0),nx?.5:.22,BU[1]-BU[0]-1,nz?.5:.22,C.brass)}
      for(let y=BU[0]+5,j=0;y<BU[1]-6;y+=7+(j%3)*2,j++)for(const u of[-hw+3.2,-1.75,1.75,hw-3.2]){
        if(nz<0&&u>2)continue
        pane(fx+(nz?u:0),y,fz+(nx?u:0),nx,nz,1.2,4,rnd()<.5,0xe0b070)}}}
  // the lower shaft's faces: ribbon windows on the north and west only
  for(const [nx,nz] of[[-1,0],[0,-1]])for(let y=Bs[0]+6;y<BU[0]-6;y+=8)for(const u of[-1.5,1.5])
    if(!(nz<0&&y<-92))pane(X+nx*5+(nz?u:0),y,Z+nz*5+(nx?u:0),nx,nz,1.2,4,rnd()<.6,0xe0b070)
  // the Tallow zone's great chevron on the east face, over the covered bridge
  sign(X+5,-72,Z,1,0,7,0xe0a048,0xffd37a,0xffb060)
  // A brass lift on the south face carries the elderly between the Tallow Roof and the Loggia.
  {const lx=X+2,lz=Bu.z1+.7
    for(const d of[-.8,.8])B(lx+d,(WICK.tallow+WICK.loggia)/2,lz,.12,WICK.loggia-WICK.tallow,.12,C.gold)
    for(let y=WICK.tallow+4;y<WICK.loggia;y+=9)B(lx,y,lz+.05,1.8,.1,.25,C.brass)
    for(let y=WICK.tallow+3;y<BU[0];y+=8)B(lx,y,(Z+5+lz)/2,.3,.3,lz-Z-5,C.brass)
    B(lx,WICK.tallow-.2,(Z+5+lz)/2+.4,3,.4,lz-Z-4,C.low2);door(lx,WICK.tallow,Z+5,0,1)
    const cy=-18+rnd()*4
    B(lx,cy,lz+.5,1.4,2,1.3,0xe7b77a);B(lx,cy+1.1,lz+.5,1.7,.18,1.5,C.gold);glow(lx,cy,lz+1.3,2.4,0xffc480,.55)
    B(lx,WICK.loggia+3.5,lz,2.2,2,1.6,C.stone2)}

  // ── D. Loggia of Hours (y 40): an open ring around the tower; the first setback rises off its roof
  {const y=WICK.loggia,R=9.5,[LX,LZ]=mid(Bu)
    B(LX,y-.4,LZ,2*R,.8,2*R,C.stone2)
    for(let i=0;i<20;i++){const side=i/5|0,f=(i%5)/4*2-1,u=f*(R-.4)
      const [px,pz]=side==0?[LX+R-.4,LZ+u]:side==1?[LX-R+.4,LZ+u]:side==2?[LX+u,LZ+R-.4]:[LX+u,LZ-R+.4]
      B(px,y+2.4,pz,.5,4.8,.5,C.ivory)}
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])
      B(LX+nx*(R-.2),y+.55,LZ+nz*(R-.2),nx?.06:2*R,.06,nz?.06:2*R,C.gold)
    // the clock: an ivory face on the first setback's east wall, facing the terrace
    const cx=S1.x1+.05,cy=y+12,cz=Z+3
    for(let k=0;k<16;k++){const a=k*Math.PI/8,b=a+Math.PI/8
      wq(cx,cy,cz,1,0,[[0,0],[0,0],[Math.cos(a)*2.9,Math.sin(a)*2.9],[Math.cos(b)*2.9,Math.sin(b)*2.9]],0xeadfc6)}
    for(let k=0;k<12;k++){const a=k*Math.PI/6,s=k%3==0?.42:.22
      B(cx+.12,cy+Math.sin(a)*3.25,cz+Math.cos(a)*3.25,.14,s,s,k%3==0?C.gold:C.brass)}
    B(cx+.2,cy+1.05,cz-.3,.06,2.2,.16,0x15120f);B(cx+.2,cy+.25,cz+.95,.06,.16,2,0x15120f)
    B(cx+.25,cy,cz,.08,.34,.34,C.gold)
    glow(cx+1.8,cy,cz,5.4,0xffe2b0,.4)
    for(const [nx,nz,u] of[[1,0,-3.5],[1,0,3.5],[0,1,-4],[-1,0,4],[0,-1,-2]])
      wick(nx>0?Bu.x1:nx<0?Bu.x0:LX+u,y+3.2,nz>0?Bu.z1:nz<0?Bu.z0:LZ+u,nx,nz)
    door(Bu.x0,y,Z+2,-1,0);door(TX+TW/2,y,TZ,1,0)
    // west footbridge into the neighbouring tower, where a lit hall door waits
    const wx0=LX-R,wx1=X-13.6
    B((wx0+wx1)/2,y-.3,Z-1,wx0-wx1,.5,2.4,C.stone2)
    for(const s of[-1,1])B((wx0+wx1)/2,y+.55,Z-1+s*1.15,wx0-wx1,.06,.06,C.gold)
    for(let x=wx1+.5;x<wx0;x+=1.5)for(const s of[-1,1])B(x,y+.3,Z-1+s*1.15,.06,.6,.06,C.brass)
    door(wx1,y,Z-1,1,0,0xe6c79a)
    figure(Bu.x1+1.2,y,Z-1,0x2b2230);figure(Bu.x1+1.4,y,Z+6,0x4a1c24,true);figure(X-1,y,Bu.z1+1.3,0x26242a)
    figure(wx1+2,y,Z-.7,0x332a24,false,true)
  }

  // ── Three Gothic-Deco setbacks ──────────────────────────────────────────────────────────
  // the Loggia roof spreads into a podium slab for the first setback
  ledge(S1,C1[0]-.5,1.6,1,C.stone2);ledge(S1,C1[0]+.1,1.2,.2,C.gold);litLine(S1,C1[0]-.95,1.62)
  mass(S1,C1,C.stone)
  B(X-6-4.2,(58+140)/2,Z,8.6,82,8,C.stone2)
  for(const yb of[58,140])B(X-6-4.2,yb,Z,8.9,.5,8.3,C.brass)
  for(const [px,pz] of corners(S1)){
    B(px,(C1[0]+C1[1])/2,pz,4,C1[1]-C1[0],4,C.stone2)
    for(const yb of[98,124])B(px,yb,pz,4.3,.5,4.3,C.brass)
    pinnacle(px,C1[1]+.8,pz,3.8,17,C.stone2,C.gold,0xffe0a8)}
  ledge(S1,C1[1]-1.4,1,1,C.roof);ledge(S1,C1[1]+.2,2.6,1.6,C.roof);ledge(S1,C1[1]+1.15,2.8,.3,C.gold);litLine(S1,C1[1]-.75,2.62)
  wick(S2.x0,C1[1]+3.6,Z+2,-1,0)
  mass(S2,C2,C.stone)
  for(const [px,pz] of corners(S2)){
    B(px,(C2[0]+C2[1])/2,pz,3,C2[1]-C2[0],3,C.stone2)
    pinnacle(px,C2[1]+.6,pz,2.8,13,C.stone2,C.gold,C.moon)}
  ledge(S2,C2[1]-1.2,.9,.9,C.roof);ledge(S2,C2[1]+.2,2.2,1.4,C.roof);ledge(S2,C2[1]+1.05,2.4,.3,C.gold);litLine(S2,C2[1]-.65,2.22,0xf2e6c8,0xdfe8ff)
  // C3: the drum under the crown, with corbels stepping out to carry the belvedere.
  mass(S3,C3,C.stone2)
  for(const [w,yy] of[[10.6,234],[12.8,236],[15,238]])B(X,yy,Z,w,1.4,w,C.roof)
  litLine({x0:X-6.4,x1:X+6.4,z0:Z-6.4,z1:Z+6.4},235.4,.05,0xf2e6c8,0xdfe8ff)
  // Lancets: tall pointed openings on the seen faces (east, south, north), few of them lit.
  const lancets=(s,y0,y1,us,g,skip,col,p)=>{
    const [cx,cz]=mid(s)
    for(const [nx,nz] of[[1,0],[0,1],[0,-1]]){let y=y0
      while(y<y1-g*.6){for(const u of us){if(skip(nx,nz,y))continue
          const px=nx>0?s.x1:cx+u,pz=nz>0?s.z1:nz<0?s.z0:cz+u
          pane(px,y,pz,nx,nz,.9,g*.55,rnd()<p,col)
          wq(px,y+g*.55,pz,nx,nz,[[-.55,0],[.55,0],[.05,.9],[-.05,.9]],C.ivory)}
        y+=g}}}
  lancets(S1,C1[0]+14,C1[1],[-5,-2,2,5],12,(nx,nz,y)=>nx>0&&y>76&&y<106,0xf0c890,.18)
  lancets(S2,C2[0]+6,C2[1],[-3,3],13,(nx,nz,y)=>nx>0&&y>158&&y<184,0xdfe4ee,.18)
  // Gilt ribs up the middle of the south faces.
  B(mid(S1)[0],(C1[0]+C1[1])/2+8,S1.z1+.1,.3,C1[1]-C1[0]-16,.2,C.brass)
  B(mid(S2)[0],(C2[0]+C2[1])/2,S2.z1+.1,.3,C2[1]-C2[0]-4,.2,C.brass)
  // The great chevrons of the upper zones, on the east faces that the terrace and the circuit see.
  sign(S1.x1,82,mid(S1)[1],1,0,11,0xcfc3a6,0xffd37a,0xffe0b0)
  sign(S2.x1,164,mid(S2)[1],1,0,9,0xcfc3a6,0xffe7b0,0xdfe8ff)
  sign(S3.x1,216,Z,1,0,6,0xcfc3a6,0xffe7b0,0xdfe8ff)

  // ── E. Moon Belvedere (y 240): the highest public perch in Vesper ─────────────────────────
  {const y=WICK.belvedere,R=8
    B(X,y-.5,Z,2*R,1,2*R,C.stone2);B(X,y-1.05,Z,2*R+.3,.15,2*R+.3,C.gold)
    litLine({x0:X-R,x1:X+R,z0:Z-R,z1:Z+R},y-.75,.02,0xf2e6c8,0xdfe8ff)
    // columns on a circle, a dark entablature, then a dark stepped crown: the moon lamps lead
    for(let i=0;i<12;i++){const a=i*Math.PI/6,px=X+Math.cos(a)*(R-.8),pz=Z+Math.sin(a)*(R-.8)
      B(px,y+3,pz,.55,6,.55,C.ivory);B(px,y+6.1,pz,.8,.25,.8,C.gold)}
    B(X,y+6.6,Z,2*R-.6,.8,2*R-.6,C.roof)
    B(X,y+7.05,Z,2*R-.4,.12,2*R-.4,C.gold)
    for(const [w,h,yy] of[[12.4,1.4,7.8],[9.6,1.6,9.3],[7.6,1.8,11]])B(X,y+yy,Z,w,h,w,C.roof)
    // The crown. Four corner towers rise off the belvedere and throw flying buttresses inward to
    // a tall moon lantern; from the lantern the needle climbs. Dark stone, gilt edges, moon light.
    const LH=12,LW=7,ly0=y+12 // lantern drum: 7 m square, 12 m tall
    B(X,ly0+LH/2,Z,LW,LH,LW,C.roof2)
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])for(const u of[-2,0,2]){
      const px=X+nx*LW/2+nz*u,pz=Z+nz*LW/2+nx*u
      pane(px,ly0+1.2,pz,nx,nz,.8,8.2,true,0xe6ecf6)
      wq(px,ly0+9.4,pz,nx,nz,[[-.4,0],[.4,0],[.04,.8],[-.04,.8]],0xe6ecf6,true)}
    for(const [sx,sz] of[[1,1],[1,-1],[-1,1],[-1,-1]])B(X+sx*LW/2,ly0+LH/2,Z+sz*LW/2,.9,LH+.4,.9,C.roof)
    B(X,ly0+LH+.2,Z,LW+.8,.4,LW+.8,C.gold);B(X,ly0+LH+.8,Z,LW+.2,.8,LW+.2,C.roof)
    glow(X,ly0+LH*.5,Z,11,0xcfe0ff,.4)
    const CT=7.1,ch=30 // corner towers
    for(const [sx,sz] of[[1,1],[1,-1],[-1,1],[-1,-1]]){const cx=X+sx*CT,cz=Z+sz*CT
      B(cx,y+ch/2,cz,2.4,ch,2.4,C.roof)
      for(const yb of[y+7,y+18])B(cx,yb,cz,2.7,.35,2.7,C.brass)
      for(const [nx,nz] of[[sx,0],[0,sz]])pane(cx+nx*1.2,y+20,cz+nz*1.2,nx,nz,.5,5,true,0xe6ecf6)
      pinnacle(cx,y+ch,cz,2.2,13,C.roof,C.gold,C.moon)
      // the flying buttress: a gilt-edged arm from the tower to the lantern's shoulder,
      // thick at both springings, arched thin in the middle
      const ax=cx-sx*1.2,az=cz-sz*1.2,ay=y+ch-3,bx=X+sx*(LW/2+.45),bz=Z+sz*(LW/2+.45),by=ly0+LH-2.5
      const N=10,hw=.5,px=-sz*.7071*hw*2,pz=sx*.7071*hw*2
      const top=t=>[ax+(bx-ax)*t,ay+(by-ay)*t,az+(bz-az)*t],bot=t=>{const p=top(t);p[1]-=.8+2.6*(1-Math.sin(Math.PI*t));return p}
      const off=(p,s2)=>[p[0]+px*s2/2,p[1],p[2]+pz*s2/2]
      for(let i=0;i<N;i++){const t0=i/N,t1=(i+1)/N
        for(const s2 of[-1,1])quad(off(top(t0),s2),off(top(t1),s2),off(bot(t1),s2),off(bot(t0),s2),C.roof)
        quad(off(top(t0),-1),off(top(t1),-1),off(top(t1),1),off(top(t0),1),C.gold)
        quad(off(bot(t0),1),off(bot(t1),1),off(bot(t1),-1),off(bot(t0),-1),C.roof2)}
      const m=top(.5);B(m[0],m[1]+.35,m[2],.3,.5,.3,C.moon);glow(m[0],m[1]+.5,m[2],2.4,0xcfe0ff,.55)
    }
    // Gothic needle, dark, gilt at every third stage, tapering to the tip
    let yy=ly0+LH+1.2,w=4.6
    for(let s=0;s<12;s++){const h=4.6+s*.4;B(X,yy+h/2,Z,w,h,w,s%3==2?C.brass:C.roof);yy+=h;w*=.8}
    B(X,yy+1.5,Z,.12,3,.12,C.gold);glow(X,yy+3,Z,3,0xdfe8ff,.6)
    // brass rail and moon lamps; telescope on a pier, two figures at the rail
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])B(X+nx*(R-.1),y+.6,Z+nz*(R-.1),nx?.06:2*R,.06,nz?.06:2*R,C.gold)
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4,px=X+Math.cos(a)*(R-.3),pz=Z+Math.sin(a)*(R-.3)
      B(px,y+1.1,pz,.26,.36,.26,C.moon);glow(px,y+1.2,pz,3,0xcfe0ff,.62)}
    B(X+6,y+.6,Z-2,.4,1.2,.4,C.brass);B(X+6.4,y+1.4,Z-2,1.3,.18,.18,C.gold)
    figure(X+6.6,y,Z+1.6,0x2b2230);figure(X+6.2,y,Z+2.5,0x6b2a2e)
    figure(X-2,y,Z-6.6,0x26242a,false,true)
    door(TX-1.4,y,TZ-TW/2+3.9,-1,0,0xe6e0d0);wick(X+4,y+4.6,Z+3.9,0,1)
  }
}
