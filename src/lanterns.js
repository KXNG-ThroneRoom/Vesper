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
