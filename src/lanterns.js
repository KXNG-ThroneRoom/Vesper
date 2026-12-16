// Heirloom Art Deco lantern pair and parapet. Standalone: terrace({box,quad,glow}).
export function terrace({box,quad,glow}){
 const marble=0x0c0b12,onyx=0x15121c,sheen=0x2b2838,brass=0x7d5a34,bright=0xb38a4c,bronze=0x4a3024,verdigris=0x132a28
 const TAU=Math.PI*2,Q=Math.SQRT2
 const tint=(c,f)=>{let o=0;for(const s of [16,8,0])o|=Math.min(255,(c>>s&255)*f)<<s;return o}
 for(const sign of [-1,1]){
   const x=sign*2.32,z=-3.38,lit=-sign*.6
   const P=(a,r,y)=>[x+Math.sin(a)*r,y,z+Math.cos(a)*r]
   // Faceted turning: profile rows [radius,y,colour]; facets catch a soft key from the open middle.
   const lathe=(n,ph,prof)=>{
     for(let i=1;i<prof.length;i++){
       const [r0,y0]=prof[i-1],[r1,y1,c]=prof[i]
       for(let k=0;k<n;k++){
         const a=ph+k*TAU/n,e=a+TAU/n
         quad(P(a,r0,y0),P(e,r0,y0),P(e,r1,y1),P(a,r1,y1),tint(c,.6+.62*Math.max(0,Math.cos((a+e)/2-lit))))
       }
     }
   }
   const slab=rows=>lathe(4,Math.PI/4,rows.map(([h,y,c])=>[h*Q,y,c]))

   // ---- Parapet: onyx kerb, slender balusters with patinated knops, chevron frieze.
   const mid=x+sign*4
   box(mid,-1.51,z,8,.25,.38,0x110e17)
   box(mid,-1.382,z,8,.008,.392,bronze)
   box(mid,-1.47,z+.192,8,.012,.006,sheen)
   box(mid,-1.3,z,8,.03,.05,onyx)
   for(let j=0;j<2;j++){
     const y=-.6-j*.135
     box(mid,y,z,8,.059,.067,onyx)
     box(mid,y+.031,z,8,.008,.076,j?bronze:brass)
     box(mid,y+.012,z+.035,8,.007,.004,sheen)
   }
   for(let i=0;i<38;i++){
     const u=x+sign*i*.186,v=u+sign*.093,tall=i%4==0
     box(u,-1.05,z,tall?.04:.022,.91,tall?.04:.024,marble)
     box(u,-1.05,z+(tall?.022:.014),.005,.91,.004,tall?brass:bronze)
     box(u,-.804,z,tall?.07:.046,tall?.07:.04,tall?.07:.046,tall?brass:verdigris)
     if(tall)box(u,-1.262,z,.07,.045,.07,bronze)
     // chevron frieze between the twin rails
     for(const m of [-1,1])quad([u+m*.012,-.632,z+.02],[u+m*.012,-.647,z+.02],[u+m*.093,-.705,z+.02],[u+m*.093,-.69,z+.02],i%2?bronze:brass)
     // cathedral point rising from the lower rail into each bay
     quad([v-.03,-.765,z+.016],[v+.03,-.765,z+.016],[v,-.93,z+.016],[v,-.93,z+.016],i%2?verdigris:bronze)
   }

   // ---- Pedestal: carved black marble with stepped capital.
   slab([[.27,-1.63],[.27,-1.52,marble],[.225,-1.48,brass],[.205,-1.46,onyx],[.205,-.58,marble],[.235,-.53,onyx],
     [.255,-.5,brass],[.255,-.455,onyx],[.2,-.455,sheen],[.2,-.4,onyx],[.185,-.385,brass],[.15,-.385,sheen],[.15,-.33,onyx],[.11,-.27,marble],[0,-.27,onyx]])
   // Inlay on the camera face (f=0) and the face turned to the open middle (f=1).
   for(const f of [0,1]){
     const F=(u,y,e)=>f?[x-sign*(.205+e),y,z+u]:[x+u,y,z+.205+e]
     const seg=(u0,y0,u1,y1,w,c)=>{
       const dx=u1-u0,dy=y1-y0,l=Math.hypot(dx,dy)*2/w,nx=-dy/l,ny=dx/l
       quad(F(u0+nx,y0+ny,.008),F(u0-nx,y0-ny,.008),F(u1-nx,y1-ny,.008),F(u1+nx,y1+ny,.008),c)
     }
     const k=f?1.15:.9
     quad(F(-.15,-1.41,.004),F(.15,-1.41,.004),F(.15,-.63,.004),F(-.15,-.63,.004),tint(verdigris,k))
     for(const s of [-1,1]){
       seg(s*.15,-1.414,s*.15,-.626,.008,tint(brass,k))
       seg(s*.186,-1.45,s*.186,-.59,.005,sheen)
       for(let j=0;j<3;j++)seg(s*.118,-.81+j*.048,0,-.735+j*.048,.009,tint(j==2?bright:brass,k))
     }
     seg(-.15,-1.41,.15,-1.41,.008,tint(brass,k));seg(-.15,-.63,.15,-.63,.008,tint(brass,k))
     // rising sun rays, clipped by the panel
     for(let i=-4;i<=4;i++){
       const a=i*.2,l=Math.min(i%2?.4:.58,.138/Math.abs(Math.sin(a)||1))
       seg(Math.sin(a)*.05,-1.4+Math.cos(a)*.05,Math.sin(a)*l,-1.4+Math.cos(a)*l,i%2?.006:.009,tint(i%2?brass:bright,k))
     }
     quad(F(-.055,-1.404,.01),F(.055,-1.404,.01),F(.03,-1.358,.01),F(-.03,-1.358,.01),tint(bright,k))
   }

   // ---- Post: fluted onyx stem with brass collars (asymmetric heights preserved).
   const t=sign<0?.086:1.06,b=t-.27,o=TAU/8
   lathe(8,0,[[.09,-.27],[.066,-.27+Math.min(.045,t/2),brass],[.046,-.27+Math.min(.07,t*.7),onyx],[.046,b-.035,onyx],[.075,b,bronze]])
   for(let y=-.02;y<b-.12;y+=.25)lathe(8,0,[[.046,y],[.058,y+.008,brass],[.058,y+.02,bright],[.046,y+.028,brass]])
   // cup, then ziggurat crown
   lathe(8,0,[[.075,b],[.11,b+.03,brass],[.098,b+.05,onyx],[.15,b+.1,onyx],[.162,b+.115,brass],[.124,b+.13,bronze]])
   lathe(8,0,[[.208,b+.56],[.208,b+.59,onyx],[.236,b+.59,bronze],[.236,b+.606,brass],[.17,b+.64,onyx],[.17,b+.658,bright],
     [.108,b+.7,onyx],[.108,b+.714,brass],[.05,b+.76,onyx],[.012,b+.8,bronze]])
   box(x,b+.8,z,.046,.018,.046,brass)
   box(x,b+.848,z,.02,.085,.02,onyx)
   const R=y=>.122+(y-.13)*.193
   for(let k=0;k<8;k++){
     const a=k*o,e=a+o,key=.86+.2*Math.max(0,Math.cos(a+o/2-lit))
     // opal glass in two tiers: hotter heart, paler shoulder
     quad(P(a,R(.13),b+.13),P(e,R(.13),b+.13),P(e,R(.3),b+.3),P(a,R(.3),b+.3),tint(k%2?0xffb04a:0xffd890,key))
     quad(P(a,R(.3),b+.3),P(e,R(.3),b+.3),P(e,R(.56),b+.56),P(a,R(.56),b+.56),tint(k%2?0xffc462:0xffecac,key))
     // grille drawn in the plane of each facet, a hair proud of the glass
     const g=(s,y)=>{const A=P(a,R(y)+.005,b+y),B=P(e,R(y)+.005,b+y);return [A[0]+(B[0]-A[0])*s,b+y,A[2]+(B[2]-A[2])*s]}
     const bar=(s0,y0,s1,y1,w,c)=>quad(g(s0-w,y0),g(s0+w,y0),g(s1+w,y1),g(s1-w,y1),c)
     bar(.035,.13,.035,.56,.035,onyx);bar(.965,.13,.965,.56,.035,onyx)
     bar(.085,.13,.085,.56,.012,bronze);bar(.915,.13,.915,.56,.012,bronze)
     bar(.14,.15,.5,.5,.022,bronze);bar(.86,.15,.5,.5,.022,bronze)
     bar(.32,.15,.5,.34,.016,brass);bar(.68,.15,.5,.34,.016,brass)
     bar(.5,.5,.5,.56,.014,bronze)
     quad(g(.07,.52),g(.93,.52),g(.93,.532),g(.07,.532),bronze)
     quad(g(.44,.15),g(.56,.15),g(.5,.2),g(.5,.2),bright)
     // tiara points keep the crown crisp in silhouette
     quad(P(a+o*.28,.236,b+.606),P(a+o*.72,.236,b+.606),P(a+o*.5,.244,b+.668),P(a+o*.5,.244,b+.668),k%2?brass:bright)
   }
   glow(x,b+.37,z+.236,1.36,0xff6718,.38)
   glow(x,b+.37,z+.236,.54,0xfca75a,.37)
 }
}

// ---- Hung things (r4-swing, 2026-12-16). Anything that hangs and should move with the wind is not
// drawn into the static batch: its faces go to HUNG with a pivot, and src/swing.js turns the lot
// into one wind-driven mesh (a vertex-shader pendulum about each pivot). An entry is
// {pivot:[x,y,z], mode:'pendulum'|'hinge', L, m, axis?, faces:[[a,b,c,d,colour],...], fixed?:faces}.
// L is the arm from the pivot to the body's centre (sets the period), m the heft (heavier = slower,
// leans less). `fixed` faces are the hook or bracket it hangs from: they stay put.
// swing() consumes and clears HUNG, so whoever draws first must be assembled before swing() runs.
export const HUNG=[]
export function boxFaces(faces,x,y,z,w,h,d,c){
 const X=[x-w/2,x+w/2],Y=[y-h/2,y+h/2],Z=[z-d/2,z+d/2],v=(i,j,k)=>[X[i],Y[j],Z[k]]
 faces.push([v(1,0,0),v(1,1,0),v(1,1,1),v(1,0,1),c],[v(0,0,1),v(0,1,1),v(0,1,0),v(0,0,0),c],
  [v(0,1,1),v(1,1,1),v(1,1,0),v(0,1,0),c],[v(0,0,0),v(1,0,0),v(1,0,1),v(0,0,1),c],
  [v(0,0,1),v(1,0,1),v(1,1,1),v(0,1,1),c],[v(1,0,0),v(0,0,0),v(0,1,0),v(1,1,0),c])
 return faces
}
// A thin bar between two points (a wire, a chain, a bracket arm): two crossed ribbons.
export function barFaces(faces,p,q,w,c){
 const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],L=Math.hypot(dx,dy,dz)||1
 let ax=-dz,ay=0,az=dx;if(Math.hypot(ax,az)<1e-3*L){ax=1;az=0}
 const al=Math.hypot(ax,ay,az),bx=(dy*az-dz*ay)/L,by=(dz*ax-dx*az)/L,bz=(dx*ay-dy*ax)/L,bl=Math.hypot(bx,by,bz)
 for(const [ux,uy,uz,l] of[[ax,ay,az,al],[bx,by,bz,bl]]){const k=w/2/l,o=[ux*k,uy*k,uz*k]
  faces.push([[p[0]-o[0],p[1]-o[1],p[2]-o[2]],[p[0]+o[0],p[1]+o[1],p[2]+o[2]],[q[0]+o[0],q[1]+o[1],q[2]+o[2]],[q[0]-o[0],q[1]-o[1],q[2]-o[2]],c])}
 return faces
}

// ---- Market lantern strings (Edges, 2026-12-15). strung(draw,a,b,n,sag,k) hangs n paper lanterns on
// a drawn catenary between two fixed points a and b ([x,y,z]); the caller owns the anchors, which
// must be real: a wall, a canopy or a pole. Three shapes in three colours, amber dominant: amber
// globes, the odd oxblood drum with a lit waist, and a pale paper hexagon. Each has a dark cap, a
// short dropper and a tassel, so a string reads as lanterns and not as bulbs. Same batch as the
// caller: no extra draw calls. About 30 quads a lantern.
const ORDER='AAOAPAAAOAAP'
const SHADE=(c,f)=>{let o=0;for(const s of [16,8,0])o|=Math.min(255,Math.round((c>>s&255)*f))<<s;return o}
export function strung({box,quad},a,b,n,sag,k=0){ // lanterns hang in src/swing.js (r4-swing)
 const cord=0x0b0b12,cap=0x15101a,brass=0x94763a,TAU=Math.PI*2
 const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t]
 const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,px=-dz/len*.016,pz=dx/len*.016
 // The cord: an upright ribbon and a flat one, so it draws from the street, from above and end on.
 const S=Math.max(14,Math.ceil(len/1.1))
 for(let i=0;i<S;i++){
   const p=at(i/S),q=at((i+1)/S)
   quad(p,q,[q[0],q[1]-.034,q[2]],[p[0],p[1]-.034,p[2]],cord)
   quad([p[0]+px,p[1],p[2]+pz],[q[0]+px,q[1],q[2]+pz],[q[0]-px,q[1],q[2]-pz],[p[0]-px,p[1],p[2]-pz],cord)
 }
 for(const e of [a,b]){box(e[0],e[1],e[2],.16,.16,.16,brass);box(e[0],e[1]-.02,e[2],.24,.05,.24,cap)}
 for(let i=0;i<n;i++){
   const [x,y,z]=at((i+.5)/n),kind=ORDER[(i+k*5)%ORDER.length],ph=(i*2.4+k)%TAU,drop=.1+.09*((i*7+k)%3)
   const P=(t,r,h)=>[x+Math.sin(t)*r,y-drop-h,z+Math.cos(t)*r]
   // r4-swing: each lantern hangs from its cord point and sways (src/swing.js); the cord stays drawn here.
   const F=[],q4=(a,b,c,d,col)=>F.push([a,b,c,d,col])
   // Turned paper: rows of [radius, depth below the cap, colour]. Facets alternate a little so the form turns.
   const lathe=(m,rows)=>{
     for(let j=1;j<rows.length;j++){
       const [r0,h0]=rows[j-1],[r1,h1,c]=rows[j]
       for(let f=0;f<m;f++){const t=ph+f*TAU/m,e=t+TAU/m;q4(P(t,r0,h0),P(e,r0,h0),P(e,r1,h1),P(t,r1,h1),SHADE(c,f%2?1:.9))}
     }
   }
   q4([x-px,y,z-pz],[x+px,y,z+pz],[x+px,y-drop,z+pz],[x-px,y-drop,z-pz],cord)
   q4([x-pz,y,z+px],[x+pz,y,z-px],[x+pz,y-drop,z-px],[x-pz,y-drop,z+px],cord)
   let foot
   if(kind==='A'){ // amber globe
     lathe(6,[[.03,0],[.075,.035,cap],[.17,.12,0xffb655],[.2,.24,0xffc66a],[.17,.37,0xffa63e],[.085,.46,0xd9762a],[.07,.5,cap]]);foot=.5
   }else if(kind==='O'){ // oxblood drum, lit at the waist
     lathe(6,[[.03,0],[.12,.04,cap],[.125,.07,brass],[.15,.2,0xb02a1e],[.152,.26,0xffb655],[.15,.32,0xb02a1e],[.125,.47,0x8a1f19],[.12,.5,brass],[.05,.53,cap]]);foot=.53
   }else{ // pale paper hexagon drawn to a point
     lathe(6,[[.03,0],[.09,.035,cap],[.14,.1,0xf6e3b8],[.14,.24,0xfff0cf],[.14,.4,0xf0d6a4],[.02,.56,0xd9b98a]]);foot=.56
   }
   q4(P(ph,.012,foot),P(ph+TAU/2,.012,foot),P(ph+TAU/2,.03,foot+.2),P(ph,.03,foot+.2),kind==='O'?0xffb655:0x8a1f19)
   HUNG.push({pivot:[x,y,z],mode:'pendulum',L:drop+foot*.5,m:.8+.25*((i*5+k)%3),faces:F})
 }
}

// ---- The hanging kit (r4-swing, 2026-12-16). Everything here goes to HUNG; nothing is drawn static.
const IRON=0x16161c,WIRE=0x0c0d12
// A bell's turned profile: [radius, depth below the crown] in units of the mouth radius R.
// Crown, waist, the flare of the sound bow, a thick lip; then the dark inside back up to the crown.
export const BELL_OUT=[[0,0],[.48,0],[.53,.07],[.55,.3],[.58,.7],[.65,1.02],[.78,1.27],[.93,1.45],[1,1.55],[.97,1.6]]
export const BELL_IN=[[.97,1.6],[.86,1.57],[.6,1.1],[.5,.55],[0,.38]]
export const BELL_DEPTH=1.6
// Turn the bell: crown top at (x,top,z), mouth radius R, n facets. Bronze outside, near-black within.
export function bellFaces(F,x,top,z,R,n,bronze,lip=0xa9773e){
 const ring=(rows,inside)=>{for(let j=1;j<rows.length;j++){const [r0,d0]=rows[j-1],[r1,d1]=rows[j]
  for(let f=0;f<n;f++){const a=f*Math.PI*2/n,b=a+Math.PI*2/n,c=inside?0x0d0b0c:j>=rows.length-2?lip:j===3||j===6?(bronze&0xfefefe)+0x0a0806:bronze
   F.push([[x+Math.cos(a)*r0*R,top-d0*R,z+Math.sin(a)*r0*R],[x+Math.cos(b)*r0*R,top-d0*R,z+Math.sin(b)*r0*R],
    [x+Math.cos(b)*r1*R,top-d1*R,z+Math.sin(b)*r1*R],[x+Math.cos(a)*r1*R,top-d1*R,z+Math.sin(a)*r1*R],c])}}}
 ring(BELL_OUT,false);ring(BELL_IN,true)
 return F
}
// A bracket arm out of a wall: from the wall point w (on the wall plane) along the outward normal n,
// at height y, len long, with a diagonal brace and a hook at the tip. Returns the hook point.
export function armFaces(F,w,n,y,len,brace=.42){
 const at=(t,dy)=>[w[0]+n[0]*t,y+dy,w[2]+n[2]*t]
 boxFaces(F,...at(.04,0),.12,.12,.12,IRON)                 // wall plate
 barFaces(F,at(0,0),at(len,0),.045,IRON)
 barFaces(F,at(0,-brace),at(len*.62,0),.035,IRON)
 barFaces(F,at(len-.02,0),at(len,-.07),.02,IRON)           // the hook
 return at(len,-.07)
}
// Wind chime: a little turned plate on a cord, five tubes, a striker and a sail. Pivot = hook point.
export function chime(h,seed=0){
 const [x,y,z]=h,plate=[],TAU=Math.PI*2,py=y-.16
 barFaces(plate,[x,y,z],[x,py,z],.012,WIRE)
 for(let f=0;f<6;f++){const a=f*TAU/6,b=a+TAU/6,r=.12
  plate.push([[x,py,z],[x+Math.cos(a)*r,py-.01,z+Math.sin(a)*r],[x+Math.cos(b)*r,py-.01,z+Math.sin(b)*r],[x,py,z],0x3a2a20])
  plate.push([[x+Math.cos(a)*r,py-.01,z+Math.sin(a)*r],[x+Math.cos(b)*r,py-.01,z+Math.sin(b)*r],[x+Math.cos(b)*r,py-.035,z+Math.sin(b)*r],[x+Math.cos(a)*r,py-.035,z+Math.sin(a)*r],0x2a1e18])}
 barFaces(plate,[x,py-.03,z],[x,py-.72,z],.01,WIRE)
 boxFaces(plate,x,py-.45,z,.1,.025,.1,0x6a4a2a)                         // striker
 plate.push([[x-.07,py-.72,z],[x+.07,py-.72,z],[x+.055,py-.92,z],[x-.055,py-.92,z],0xa8382a]) // sail
 HUNG.push({pivot:[x,y,z],mode:'pendulum',L:.5,m:.6,faces:plate})
 const tone=[0xd8ac5c,0xb8904a,0x6fa898,0xc89c52,0x9a8456]
 for(let i=0;i<5;i++){const a=i*TAU/5+seed,tx=x+Math.cos(a)*.088,tz=z+Math.sin(a)*.088,len=.34+.07*((i*3+Math.round(seed*7))%5),F=[]
  barFaces(F,[tx,py-.035,tz],[tx,py-.075,tz],.006,WIRE)
  barFaces(F,[tx,py-.075,tz],[tx,py-.075-len,tz],.034,tone[(i+Math.round(seed*3))%5])
  HUNG.push({pivot:[tx,py-.035,tz],mode:'pendulum',L:.04+len*.5,m:.35,faces:F})}
}
// A shop or door bell on a sprung yoke. Pivot = hook point.
export function doorBell(h,R=.13){
 const [x,y,z]=h,F=[]
 barFaces(F,[x,y,z],[x,y-.06,z],.012,WIRE)
 boxFaces(F,x,y-.07,z,.05,.03,.05,IRON)
 bellFaces(F,x,y-.085,z,R,8,0x6a4a2c,0xb08048)
 barFaces(F,[x,y-.1,z],[x,y-.085-R*1.45,z],.012,0x2a2018)
 HUNG.push({pivot:[x,y,z],mode:'pendulum',L:.1+R*.8,m:1.3,faces:F})
}
// A hanging shop sign on a wrought bracket, square to the wall. w: wall point, n: outward normal.
// The board swings on its rings about the arm (a hinge, not a free pendulum).
const BOARDS=[0x4f1a17,0x1d3a37,0x1b1d29,0x5a3e18,0x2b1f33]
const EMBLEM=[0xc89a4a,0xe0b870,0xa8784a]
export function sign(w,n,y,seed){
 const fixed=[],F=[],len=1.25,tx=-n[2],tz=n[0]
 armFaces(fixed,w,n,y,len,.5)
 barFaces(fixed,[w[0]+n[0]*len,y,w[2]+n[2]*len],[w[0]+n[0]*(len+.06),y+.05,w[2]+n[2]*(len+.06)],.03,IRON) // a curl at the end
 const at=(t,dy,s=0)=>[w[0]+n[0]*t+tx*s,y+dy,w[2]+n[2]*t+tz*s]
 for(const t of[.4,1.1])barFaces(F,at(t,-.01),at(t,-.13),.02,IRON)          // rings
 const c0=.3,c1=1.2,top=-.13,bot=-.76,k=Math.abs(Math.round(seed*997))
 const board=BOARDS[k%BOARDS.length],gilt=EMBLEM[k%3]
 // the board as a thin slab, then on both faces a gilt border and an emblem
 const s=.028
 for(const sd of[-1,1]){
  F.push([at(c0,top,sd*s),at(c1,top,sd*s),at(c1,bot,sd*s),at(c0,bot,sd*s),board])
  const e=.045,o=sd*(s+.004)
  for(const [a,b,c,d] of[[c0+e,top-e,c1-e,top-e-.025],[c0+e,bot+e+.025,c1-e,bot+e],[c0+e,top-e,c0+e+.025,bot+e],[c1-e-.025,top-e,c1-e,bot+e]])
   F.push([at(a,b,o),at(c,b,o),at(c,d,o),at(a,d,o),gilt])
  const mx=(c0+c1)/2,my=(top+bot)/2,kind=k%4,E=1.45
  if(kind===0)F.push([at(mx,my+.12*E,o),at(mx+.12*E,my,o),at(mx,my-.12*E,o),at(mx-.12*E,my,o),gilt])      // lozenge
  else if(kind===1){for(let i=0;i<8;i++){const a=i*Math.PI/4,b=a+Math.PI/4
   F.push([at(mx,my,o),at(mx+Math.cos(a)*.11*E,my+Math.sin(a)*.11*E,o),at(mx+Math.cos(b)*.11*E,my+Math.sin(b)*.11*E,o),at(mx,my,o),gilt])}} // a lamp-moon disc
  else if(kind===2){F.push([at(mx-.15*E,my+.03,o),at(mx+.06*E,my+.03,o),at(mx+.06*E,my-.03,o),at(mx-.15*E,my-.03,o),gilt]) // a key
   F.push([at(mx+.06*E,my+.07*E,o),at(mx+.16*E,my+.07*E,o),at(mx+.16*E,my-.07*E,o),at(mx+.06*E,my-.07*E,o),gilt])}
  else{F.push([at(mx-.09*E,my+.11*E,o),at(mx+.09*E,my+.11*E,o),at(mx+.04*E,my-.02*E,o),at(mx-.04*E,my-.02*E,o),gilt]) // a cup
   F.push([at(mx-.02,my-.02*E,o),at(mx+.02,my-.02*E,o),at(mx+.02,my-.1*E,o),at(mx-.02,my-.1*E,o),gilt])}
 }
 for(const [a,b] of[[top,bot]])for(const t of[c0,c1])F.push([at(t,a,-s),at(t,a,s),at(t,b,s),at(t,b,-s),board])
 F.push([at(c0,top,-s),at(c1,top,-s),at(c1,top,s),at(c0,top,s),board],[at(c0,bot,-s),at(c1,bot,-s),at(c1,bot,s),at(c0,bot,s),board])
 HUNG.push({pivot:at((c0+c1)/2,-.01),mode:'hinge',axis:[n[0],0,n[2]],L:.45,m:2.4,faces:F,fixed})
}
// An overheard box lantern rehung on a wire: the lantern, a small dark cap and foot, the wire up to pivotY.
// A chain already drawn above it can be passed as `chain` ([w, top]) and is redrawn here, swinging.
export function boxLantern(x,y,z,w,h,d,col,pivotY,chain=null){
 const F=[]
 boxFaces(F,x,y,z,w,h,d,col)
 boxFaces(F,x,y+h/2+.015,z,w*.62,.03,d*.62,0x15101a)
 boxFaces(F,x,y-h/2-.012,z,w*.7,.024,d*.7,0x15101a)
 barFaces(F,[x,y+h/2+.03,z],[x,pivotY,z],chain?Math.max(.02,chain[0]):.014,WIRE)
 HUNG.push({pivot:[x,pivotY,z],mode:'pendulum',L:pivotY-y,m:h>.4?1.4:1,faces:F})
}
