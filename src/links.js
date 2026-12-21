// Vesper — links (r3-reach, 2026-12-15). The connective architecture a local walks between named
// places, and the landings a route may thread through when no single glide reaches.
//
// The Exchange Descent: the deep north floor behind the low exchange blocks (z -450..-525, roofs
// at y -170..-82) had no built way in. Now the north concourse (src/ways.js, y -12) sends a
// lamplit footbridge north over the block roofs to the Exchange Lift, an open rail cage braced to
// the south face of the Exchange (heights.js tower at x 136, z -575). The lift falls 313 m to the
// canyon floor; a railed, lamplit walk leads round the tower's west end to the Exchange night
// door, up five Deco steps. Everything is tied into a tower face or a roof; nothing floats.
// Deterministic, no imports, no IO. World coordinates throughout.

// Open-air landings at built connectors, each verified clear by test/route.mjs.
// A route that cannot glide straight there threads through these, as a local would.
export const landings=[
  {id:'terrace',name:'The Terrace',point:[0,0,-10]},
  {id:'express-arch',name:'Under the Terrace',point:[0,-21,-114]},
  {id:'exchange-head',name:'Exchange Lift head',point:[120,-40,-536]},
  {id:'exchange-foot',name:'Exchange Lift foot',point:[112,-298,-537]},
]

// thread(plan,s,g,cost): plan(a,b) is a full budgeted route search returning waypoints after a,
// or null. Try one landing, then two (one near each end). Returns waypoints after s, or null.
export function thread(plan,s,g,cost){
  const L=landings.map(l=>l.point)
  const viaOne=[...L].sort((a,b)=>cost(s,a)+cost(a,g)-cost(s,b)-cost(b,g))
  const from=new Map(),to=new Map()
  const head=p=>{if(!from.has(p))from.set(p,plan(s,p));return from.get(p)}
  const tail=(p,q)=>{const k=q?q.join():p.join();if(!to.has(k))to.set(k,plan(q||p,g));return to.get(k)}
  for(const p of viaOne){
    const a=head(p);if(!a)continue
    const b=tail(p,a[a.length-1]);if(b)return [...a,...b]
  }
  for(const p of [...L].sort((a,b)=>cost(s,a)-cost(s,b))){
    const a=head(p);if(!a)continue
    for(const q of [...L].sort((a,b)=>cost(a,g)-cost(b,g))){
      if(q===p)continue
      const m=plan(a[a.length-1],q);if(!m)continue
      const b=tail(q,m[m.length-1]);if(b)return [...a,...m,...b]
    }
  }
  return null
}

export function links({box,quad,glow}){
  const ink=0x090b12,stone=0x1b1d27,stone2=0x242733,iron=0x2b2c36,steel=0x4b5568,brass=0xa97947,
    gold=0xffcb75,amber=0xffb35c,cream=0xe9d6ac,wet=0x2f3646,blue=0x172136
  const G=-325
  // Lamp standard: stepped plinth, fluted post, brass cage, rain cap. Its light falls on the deck.
  function lamp(x,y,z,h=3.6){
    box(x,y+.25,z,.6,.5,.6,stone2);box(x,y+.55,z,.42,.1,.42,brass)
    box(x,y+h/2,z,.14,h,.14,ink)
    box(x,y+h+.25,z,.42,.5,.42,gold);box(x,y+h+.56,z,.64,.12,.64,brass);box(x,y+h+.72,z,.2,.2,.2,brass)
    glow(x,y+h+.2,z,6,amber,.55)
    quad([x-1.4,y+.04,z],[x,y+.04,z-1.4],[x+1.4,y+.04,z],[x,y+.04,z+1.4],0xb8743a)
  }
  // Railing along x (ax true) or z, top at y+1.1: posts, brass rail, mid rail.
  function rail(ax,a0,a1,y,o){
    const n=Math.max(1,Math.round(Math.abs(a1-a0)/1.8)),m=(a0+a1)/2,L=Math.abs(a1-a0)
    for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;ax?box(a,y+.55,o,.1,1.1,.1,iron):box(o,y+.55,a,.1,1.1,.1,iron)}
    ax?box(m,y+1.12,o,L,.09,.16,brass):box(o,y+1.12,m,.16,.09,L,brass)
    ax?box(m,y+.6,o,L,.05,.06,iron):box(o,y+.6,m,.06,.05,L,iron)
  }

  // ── The Exchange footbridge: concourse (z -461) north to the lift head (z -536), deck top y -12 ──
  const X=120,Y=-12,W=3.6
  {
    const z0=-461.2,z1=-534,zm=(z0+z1)/2,L=z0-z1
    box(X,Y-.35,zm,W,.7,L,stone)                        // deck
    box(X,Y-1.1,zm,W+.5,.8,L,blue)                      // fascia beam
    box(X,Y+.02,zm,W*.5,.04,L,wet)                      // wet tread line
    for(const s of [-1,1]){
      rail(false,z0,z1,Y,X+s*(W/2-.08))
      box(X+s*(W/2+.15),Y-.85,zm,.3,.3,L,brass)        // brass string course
    }
    // A Deco haunch truss below the deck: bottom chord sagging to midspan pier, verticals every 4.5 m.
    const pz=-496,pierTop=Y-1.5,roof=-88
    for(const s of [-1,1]){
      const xs=X+s*(W/2-.1)
      for(const [a,b] of [[z0,pz],[pz,z1]]){
        const n=Math.round(Math.abs(b-a)/4.5)
        for(let i=0;i<n;i++){
          const u=i/n,v=(i+1)/n,za=a+(b-a)*u,zb=a+(b-a)*v
          const ya=Y-1.5-3.2*Math.sin(Math.PI*u),yb=Y-1.5-3.2*Math.sin(Math.PI*v)
          quad([xs,ya,za],[xs,yb,zb],[xs,yb-.4,zb],[xs,ya-.4,za],steel)
          box(xs,(Y-1.5+ya)/2,za,.16,Y-1.5-ya+.01,.16,iron)
        }
      }
    }
    // Midspan pier: a stepped Deco shaft standing on the block's crown, buried 3 m into the roof.
    const h=pierTop-(roof-3)
    box(X,(pierTop+roof-3)/2,pz,2.4,h,2.4,stone2)
    box(X,roof+4,pz,4.2,8,4.2,stone)                    // plinth on the crown
    box(X,roof+8.3,pz,4.6,.6,4.6,brass)
    for(let k=0;k<4;k++)box(X,pierTop-3-k*14,pz,2.9,.5,2.9,k%2?brass:ink)
    box(X,pierTop-.3,pz,4.4,.8,3.2,stone)                // bearing cap
    // Portal where the bridge leaves the glazed concourse: two piers and a stepped lintel.
    for(const s of [-1,1])box(X+s*(W/2+.6),Y+2.6,z0-.6,.9,5.2,1.2,stone2)
    box(X,Y+5.5,z0-.6,W+2.6,.7,1.4,stone);box(X,Y+6.1,z0-.6,W+1.4,.5,1.2,brass);box(X,Y+6.6,z0-.6,W,.5,1,stone)
    quad([X-W/2,Y+4.9,z0-1.32],[X+W/2,Y+4.9,z0-1.32],[X+W/2,Y+5.2,z0-1.32],[X-W/2,Y+5.2,z0-1.32],gold,true)
    for(const z of [-470,-484,-508,-522])for(const s of [-1,1])lamp(X+s*(W/2-.25),Y,z,2.6)
  }

  // ── The Exchange Lift: open rail cage, shaft centre (120, -548.5), braced to the tower's south face ──
  const LZ=-548.5,T=-553.2,top=Y+9,half=2.6
  {
    // head landing: a cantilevered platform on stepped corbels at deck height, lift gate on its axis
    box(X,Y-.4,-541,13,.8,14,stone)
    box(X,Y-1.2,-541,13.4,.8,14.4,blue)
    for(const s of [-1,1])for(let k=0;k<3;k++)box(X+s*(4.5-k*1.6),Y-2.6-k*1.6,T+1.2-k*.2,1.2,1.6+k*.2,2.4+k*1.4,stone2)
    rail(true,X-6.4,X-2.6,Y,-534.2);rail(true,X+2.6,X+6.4,Y,-534.2)
    rail(false,-534.2,-547.6,Y,X-6.4);rail(false,-534.2,-547.6,Y,X+6.4)
    lamp(X-6,Y,-535,3);lamp(X+6,Y,-535,3)
    // the four rails, ground to the winding house
    for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      box(X+a*half,(G+top)/2,LZ+b*half,.34,top-G,.34,steel)
      box(X+a*half,(G+top)/2,LZ+b*half,.5,top-G,.12,ink)
    }
    // girth rings every 12 m and a brace to the tower face every 24 m
    for(let y=G+6,k=0;y<top-2;y+=12,k++){
      box(X,y,LZ-half,half*2+.4,.22,.22,k%2?brass:iron);box(X,y,LZ+half,half*2+.4,.22,.22,k%2?brass:iron)
      box(X-half,y,LZ,.22,.22,half*2+.4,iron);box(X+half,y,LZ,.22,.22,half*2+.4,iron)
      // r8: the length was negative (T lies behind the shaft), which drew these 28 braces inside out
      if(k%2===0)for(const s of [-1,1])box(X+s*half,y,(LZ+half+T)/2,.3,.3,Math.abs(T-(LZ+half))+.6,iron)
    }
    // winding house: a small stepped Deco pavilion over the shaft, its back in the tower face
    box(X,top+2,LZ-.6,6.6,4,7.6,stone)
    box(X,top+4.3,LZ-.6,7.2,.6,8.2,brass)
    box(X,top+5.3,LZ-.6,5,1.4,6,stone2)
    box(X,top+6.4,LZ-.6,2.6,.8,3.4,ink)
    // its lit door and chevron fan face the head landing (south), over the lift gate
    for(const s of [-1,1])box(X+s*3.4,top+1,LZ+3.3,.6,6,.6,stone2)
    quad([X+1.4,top+.2,LZ+3.25],[X-1.4,top+.2,LZ+3.25],[X-1.4,top+3.2,LZ+3.25],[X+1.4,top+3.2,LZ+3.25],cream,true)
    for(let k=0;k<5;k++){const a=(k-2)*.42
      quad([X,top+3.4,LZ+3.3],[X+Math.sin(a-.12)*2.2,top+3.4+Math.cos(a-.12)*1.4,LZ+3.3],[X+Math.sin(a+.12)*2.2,top+3.4+Math.cos(a+.12)*1.4,LZ+3.3],[X,top+3.4,LZ+3.3],gold)}
    glow(X,top+2.5,LZ+5,7,gold,.6)
    // lift gate on the landing: brass posts, a scissor grille, a lit lamp each side
    for(const s of [-1,1]){box(X+s*2.9,Y+1.6,LZ+3,.4,3.2,.4,brass);lamp(X+s*4.2,Y,LZ+3.4,2.4)}
    for(let k=0;k<7;k++)box(X-2.4+k*.8,Y+1.4,LZ+2.9,.06,2.6,.06,iron)
    box(X,Y+3.25,LZ+3,6.2,.2,.45,brass);box(X,Y+3.5,LZ+3,4,.3,.4,ink);box(X,Y+3.8,LZ+3,2,.3,.35,brass)
    // the cage, parked at the foot: brass frame, lit lattice, lamp on its roof
    const cy=G+1.6
    box(X,cy-1.55,LZ,4.4,.3,4.4,brass);box(X,cy+1.6,LZ,4.6,.3,4.6,brass)
    for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])box(X+a*2.1,cy,LZ+b*2.1,.18,3.1,.18,brass)
    for(const s of [-1,1]){
      quad([X-2,cy-1.3,LZ+s*2.12],[X+2,cy-1.3,LZ+s*2.12],[X+2,cy+1.3,LZ+s*2.12],[X-2,cy+1.3,LZ+s*2.12],0xe7b06a,true)
      quad([X+s*2.12,cy-1.3,LZ-2],[X+s*2.12,cy-1.3,LZ+2],[X+s*2.12,cy+1.3,LZ+2],[X+s*2.12,cy+1.3,LZ-2],0xd79652,true)
    }
    box(X,cy+2.1,LZ,1,.7,1,gold);glow(X,cy+1,LZ+3,8,amber,.7)
    // a lamp beacon on each third girth so the shaft reads as a line of light from the concourse
    for(let y=G+42;y<top-10;y+=48)glow(X-half-.4,y,LZ-half-.4,5,amber,.45)
    for(let y=G+42;y<top-10;y+=48)box(X-half-.3,y,LZ-half-.3,.4,.6,.4,gold)
  }

  // ── The Exchange Walk: canyon floor from the lift foot, round the tower's west end, to the night door ──
  {
    const y=G+.5,w=3.2
    // legs: lift foot west along z -540, north along x 94, east along z -604 to the door at x 120
    const legs=[[[X-3.6,-540],[94,-540]],[[94,-540],[94,-604]],[[94,-604],[X,-604]]]
    for(const [[x0,z0],[x1,z1]] of legs){
      const ax=z0===z1,mx=(x0+x1)/2,mz=(z0+z1)/2,L=Math.abs(ax?x1-x0:z1-z0)+w
      ax?box(mx,y-.25,mz,L,.5,w,stone):box(mx,y-.25,mz,w,.5,L,stone)
      ax?box(mx,y+.02,mz,L,.04,.5,wet):box(mx,y+.02,mz,.5,.04,L,wet)
      for(const s of [-1,1]){
        const o=(ax?mz:mx)+s*(w/2-.06)
        ax?rail(true,Math.min(x0,x1)+(s<0?0:2),Math.max(x0,x1)-(s<0?0:2),y,o):rail(false,Math.min(z0,z1)+2,Math.max(z0,z1)-2,y,o)
      }
      const n=Math.max(1,Math.round((L-w)/11))
      for(let i=1;i<=n;i++){const f=i/(n+1),px=x0+(x1-x0)*f,pz=z0+(z1-z0)*f
        lamp(px+(ax?0:w/2+.5),y,pz+(ax?w/2+.5:0))}
    }
    // corner newels where the walk turns
    for(const [x,z] of [[94,-540],[94,-604]]){box(x,y+.8,z,w+.6,1.6,w+.6,stone2);box(x,y+1.7,z,w+.9,.2,w+.9,brass)}
    // the night door: five Deco steps up to a lit bronze door under a stepped, chevroned hood
    const F=-597.6
    box(X,G+.25,F-3.7,7.4,.5,2.6,stone)                  // landing pad from the walk
    for(let i=0;i<5;i++){const h=.3*(i+1),d=(5-i)*.5;box(X,G+h/2,F-d/2,7-i*.6,h,d,i%2?stone:stone2)}
    box(X,G+1.6,F-.9,4.6,.12,1.6,brass)
    for(const s of [-1,1]){box(X+s*2.9,G+4.4,F-.4,1,8.8,.9,stone2);box(X+s*2.9,G+9,F-.5,1.3,.5,1.1,brass)}
    quad([X-1.9,G+1.7,F-.05],[X+1.9,G+1.7,F-.05],[X+1.9,G+7,F-.05],[X-1.9,G+7,F-.05],0xd9a057,true)
    quad([X-1.9,G+7,F-.05],[X+1.9,G+7,F-.05],[X+.9,G+8.4,F-.05],[X-.9,G+8.4,F-.05],0xf0c27a,true)
    box(X,G+9.3,F-.9,8,.6,2,stone);box(X,G+9.9,F-.8,6.4,.5,1.6,brass);box(X,G+10.5,F-.7,4.4,.6,1.2,stone)
    for(let k=0;k<3;k++)quad([X-3+k*.6,G+9.62+k*.04,F-1.92],[X,G+10.6+k*.04,F-1.92],[X,G+10.35+k*.04,F-1.92],[X-2.6+k*.6,G+9.62+k*.04,F-1.92],gold)
    for(let k=0;k<3;k++)quad([X,G+10.6+k*.04,F-1.92],[X+3-k*.6,G+9.62+k*.04,F-1.92],[X+2.6-k*.6,G+9.62+k*.04,F-1.92],[X,G+10.35+k*.04,F-1.92],gold)
    glow(X,G+5,F-3,10,amber,.8)
    quad([X-3,G+.06,F-1],[X+3,G+.06,F-1],[X+4,G+.06,F-8],[X-4,G+.06,F-8],0xdc9a5c,-1.5)
    // lift-foot gate: two posts and a lit lintel where the walk meets the cage
    for(const s of [-1,1])box(X-3.4,G+2.2,-540+s*1.9,.5,4.4,.5,stone2)
    box(X-3.4,G+4.6,-540,.7,.5,4.6,brass)
    quad([X-9,G+.07,-543],[X-3.6,G+.07,-543],[X-3.6,G+.07,-537],[X-9,G+.07,-537],0xdc9a5c,-1.5)
    quad([X-3.7,G+3.6,-541.4],[X-3.7,G+3.6,-538.6],[X-3.7,G+4.2,-538.6],[X-3.7,G+4.2,-541.4],gold,true)
  }
}
