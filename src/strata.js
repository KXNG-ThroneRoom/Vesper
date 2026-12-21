// Height is class. Workers’ terraces on the true ground, a rarefied garden world above the sky gallery.
import {GILT} from './gold.js' // the one city gold
export function strata({box,quad,glow}){
 let seed=20317
 const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const pick=a=>a[Math.floor(R()*a.length)]
 const G=-325,lamps=[0xffc875,0xf5ae65,0xffda90,0xc77e4a]
 const walls=[0x1e1619,0x231b1c,0x16151d,0x1b1b25,0x261d1a]
 const roofs=[[0x27303f,0x13151e],[0x30211f,0x180f12],[0x202c31,0x0f1519],[0x34302e,0x191718]]
 const awn=[0x6e2a22,0x8a6a32,0x2c4c52,0x5a3a2a,0x7a7260],linen=[0xa59e8e,0x7f8998,0x9e6c5a,0xb2aa92,0x62788a]
 const flat=(x0,z0,x1,z1,y,c)=>quad([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],c)
 const gable=(x0,x1,zc,dp,y,rh,[a,b])=>{
   quad([x0,y,zc-dp/2],[x1,y,zc-dp/2],[x1,y+rh,zc],[x0,y+rh,zc],a)
   quad([x0,y,zc+dp/2],[x1,y,zc+dp/2],[x1,y+rh,zc],[x0,y+rh,zc],b)
 }
 // Washing strung on a line, blown slantwise so it reads from straight above.
 function line(x,za,zb,y){
   box(x,y,(za+zb)/2,.1,.1,Math.abs(zb-za),0x2a2b34)
   for(let q=Math.min(za,zb)+.8;q<Math.max(za,zb)-1.6;q+=1.5+R()*1.2){
     if(R()<.3)continue
     const l=1+R()*.9
     quad([x,y,q],[x,y,q+l],[x+1.1,y-1.5,q+l],[x+1.1,y-1.5,q],pick(linen))
   }
 }
 function car(x,z,ax,s,tram){
   const fx=ax?s:0,fz=ax?0:s,p=(f,l)=>[x+fx*f+fz*l,G+.24,z+fz*f-fx*l],n=tram?5.6:2.2
   if(tram){
     for(const edge of [-1,1]){
       box(x+edge*.53,G+2.4,z+s*5.52,.96,.89,.08,0xffbc62)
       box(x+edge*.83,G+1.05,z+s*5.58,.23,.23,.16,0xffeac7)
       glow(x+edge*.83,G+1.05,z+s*5.8,2.7,0xffbd61,.85)
       for(let k=-4;k<=4;k++)box(x+edge*1.3,G+2.4,z+k,.1,1,.09,0x391b18)
     }
     box(x,G+1.7,z,2.58,.12,11.18,0xa3723e)
     box(x,G+.59,z,2.58,.14,11.27,0x634b31)
     box(x,G+3.14,z+s*5.57,1.27,.28,.11,0xfbbc71)
     box(x,G+1.9,z,2.5,3,11,0x2b1714);box(x,G+2.4,z,2.58,.9,9.6,0xf5ae65)
     box(x,G+3.5,z,2.2,.3,10.4,0x30323c);box(x,G+3.72,z,.8,.2,8,0xffc875)
     box(x,G+4.8,z-s*2,.12,2.2,.12,0x30323c);glow(x,G+3,z,9,0xffb361,.35)
   }else{
     box(x,G+.75,z,ax?4.2:1.9,1.1,ax?1.9:4.2,0x14141c)
     box(x-fx*.3,G+1.5,z-fz*.3,ax?2:1.6,.6,ax?1.6:2,0x23232d)
     box(x-fx*2.1,G+.8,z-fz*2.1,ax?.1:1.5,.25,ax?1.5:.1,0xff3919)
   }
   quad(p(n,-.6),p(n,.6),p(n+6.5,1.9),p(n+6.5,-1.9),0x6a5334)
   glow(x+fx*(n+1.4),G+.7,z+fz*(n+1.4),tram?4.4:3.4,0xffe6ac,.55)
 }
 // I. True ground: wet stone, the avenue with its tram lines, one cross street.
 // The floor is drawn as far north as the solid ground runs (collision.js: district.ground is a
 // plane everywhere), under the last tower rows, so nothing stands on air and no tower sinks past it.
 box(0,G-1,-470,1500,2,2060,0x0a0b12)
 box(0,G+.04,-90,13,.08,700,0x181a24)
 box(0,G+.03,-45,400,.06,12,0x161820)
 for(const s of [-1,1]){
   for(const o of [-.72,.72])box(s*2.7+o,G+.16,-90,.22,.12,700,0x5a6478)
   box(s*6,G+.1,-90,1.6,.2,700,0x20222c)
   for(let z=60;z>-262;z-=17){
     // Tapered cast iron, a skirt of amber glass, then the little flared rain cap.
     const x=s*4.95
     const lathe=(lo,hi,foot,head,c,d=c)=>ring(x,z,G+lo,G+hi,foot,head,8,c,d)
     lathe(.16,.47,.34,.29,0x171723)
     lathe(.47,1.08,.24,.19,0x0a0c13)
     lathe(1.08,1.14,.23,.23,0xaa6533)
     lathe(1.14,5.27,.122,.077,0x100d19,0x272031)
     lathe(5.27,5.57,.095,.36,0x171726)
     lathe(5.57,5.63,.39,.39,0xcd773d)
     lathe(5.63,6.49,.27,.42,0xffd785,0xec9036)
     lathe(6.49,6.62,.5,.51,0x15131e)
     lathe(6.62,6.94,.52,.1,0x3a2c2b,0x181524)
     lathe(6.94,7.25,.1,.018,0x6b5140)
     for(let j=0;j<8;j++){
       const a=(j+.5)*Math.PI/4
       const post=(r,y,t)=>[x+r*Math.cos(a)-t*Math.sin(a),G+y,z+r*Math.sin(a)+t*Math.cos(a)]
       quad(post(.29,5.6,-.026),post(.29,5.6,.026),post(.44,6.5,.03),post(.44,6.5,-.03),0x120d18)
     }
     glow(x,G+6.1,z,7,0xff8933,.43)
   }
   // Shopfronts line the avenue: lit glass under a striped canopy, light thrown across the paving.
   for(let z=60;z>-262;){
     const d=5.5+R()*3.5,h=8+R()*9,w=8+R()*3,zc=z-d/2,xc=s*(7+w/2),f=s*6.95
     z-=d+(R()<.1?3:.2)
     if(zc+d/2>-38.5&&zc-d/2<-51.5)continue
     box(xc,G+h/2,zc,w,h,d,pick(walls));box(xc,G+h+.25,zc,w+.3,.5,d+.3,0x111219)
     box(xc+s*w*.25,G+h+1.6,zc,.9,2.6,.9,0x2b1c1b)
     if(R()<.22)box(xc-s*w*.1,G+h+.75,zc,w*.3,.6,d*.4,pick(lamps))
     if(R()<.4)quad([f,G+5,zc-.8],[f,G+5,zc+.8],[f,G+7,zc+.8],[f,G+7,zc-.8],pick(lamps))
     if(R()<.78){
       for(let j=-3;j<=3;j++)box(f-s*.045,G+1.85,zc+j*d*.128,.11,2.62,.095,0x1c1212)
       box(f-s*.045,G+2.62,zc,.1,.1,d*.82,0x180f11)
       box(f-s*.14,G+.45,zc,.48,.24,d*.87,0x27232c)
       for(let j=1;j<=3;j++)box(f-s*.23,G+3.7+j*1.13,zc,.9,.13,d*.93,0x211619)
       for(let j=-1;j<=1;j++)box(f-s*.05,G+5.59,zc+j*d*.24,.14,1.24,.61,j===1?0x996143:0x38313a)
       quad([f,G+.6,zc-d*.4],[f,G+.6,zc+d*.4],[f,G+3.1,zc+d*.4],[f,G+3.1,zc-d*.4],pick([0x53311d,0x7a441e,0x9a5927,0x884a1f]),true)
       const dye=pick(awn),shade=Math.sin(zc*71)*2.3,lip=G+2.92+.12*shade
       const flap=(t,y,c)=>[s*(5.38+1.62*t),y,zc+d*.45*c]
       for(let j=0;j<9;j++){
         const a=j/4.5-1,b=(j+1)/4.5-1
         const c=j%2&&shade>.1?0x906c52:dye
         quad(flap(1,G+3.7,a),flap(1,G+3.7,b),flap(0,lip,b),flap(0,lip,a),c)
         quad(flap(0,lip,a),flap(0,lip,b),flap(0,lip-.13,b),flap(0,lip-.13,a),c)
         quad(flap(0,lip-.13,a),flap(0,lip-.13,b),flap(0,lip-.225,b-.07),flap(0,lip-.225,a+.07),c)
       }
       for(const side of [-1,1]){
         const end=zc+side*d*.446
         box(s*6.85,G+1.76,end,.19,3.42,.22,0x14141e)
         box(s*6.74,G+2.96,end,.14,.19,.30,0xc2813e)
       }
       if(shade<-.6)glow(s*6.66,G+1.68,zc,4.2,0xf67122,.18)
     }
   }
 }
 // The overhead wire loops in a loose ink curve between the lamp standards.
 for(let z=60;z>-168;z-=17){
   for(const s of [-1,1]){
     const p=(i,dy)=>[s*2.7,G+5.2-.22*Math.sin(i*Math.PI/8)+dy,z-17*i/8]
     for(let j=0;j<8;j++)quad(p(j,0),p(j+1,0),p(j+1,.028),p(j,.028),0x090b16)
     box(s*2.7,G+5.23,z,.21,.13,.17,0x101321)
   }
   box(0,G+5.26,z,9.92,.032,.043,0x181320)
 }
 // Umbrellas in the lamplight. Offset the ribs and hem on the windy side.
 for(const [x,z,color] of [[-4.81,-41.2,0x892127],[5.6,-45.4,0x192133],[-5.22,-56,0x282337],[4.5,-70,0x521e27]]){
   const dark=0x090c18
   for(const sign of [-1,1])box(x+.095*sign,G+.56,z+sign*.083,.11,.72,.125,dark)
   ring(x,z,G+.58,G+1.38,.35,.22,9,dark,0x14101d)
   ring(x,z,G+1.38,G+1.6,.24,.26,9,dark)
   ring(x,z,G+1.6,G+1.74,.26,.111,9,dark)
   ring(x,z,G+1.74,G+1.98,.11,.122,8,dark)
   box(x+.19,G+1.77,z,.024,.97,.024,dark)
   const rib=(i,r,h)=>[x+.19+r*Math.cos(i*Math.PI/8),G+h+.19*r*Math.cos(i*Math.PI/8),z+r*Math.sin(i*Math.PI/8)]
   for(let i=0;i<16;i++){
     const paint=i%2?color:((color&0xfefefe)>>1)
     quad(rib(i,.023,2.31),rib(i+1,.023,2.31),rib(i+1,.47,2.17),rib(i,.47,2.17),paint)
     quad(rib(i,.47,2.17),rib(i+1,.47,2.17),rib(i+1,.79,1.95+i%2*.055),rib(i,.79,2.005-i%2*.055),paint)
   }
 }
 // Terraces: street, a row of narrow houses, back yards, another row, street again. Nothing lines up.
 let z=24,k=0,gap=6.5
 while(z>-178){
   const dp=8+R()*4,s=k%2?-1:1,next=k%2?6+R()*2.5:4.5+R()*2.5,zc=z-dp/2
   if(z>-37&&z-dp<-53){z=-53;gap=0;k=0;continue}
   if(!(k%2)&&gap){
     const zs=z+gap/2
     box(0,G+.03,zs,400,.06,gap,0x14161e)
     for(let x=-88+R()*10;x<90;x+=18+R()*12){
       if(Math.abs(x)<19)continue
       box(x,G+5.4,zs,.08,.08,gap,0x23242e);box(x,G+5,zs,.55,.7,.55,0xffdb8b)
       glow(x,G+4.6,zs,7.5,pick([0xffb361,0xff9a48]),.45)
       quad([x-3.5,G+.12,zs],[x,G+.12,zs-gap/2],[x+3.5,G+.12,zs],[x,G+.12,zs+gap/2],0x4c301f)
       if(R()<.6)line(x+6+R()*5,zs-gap/2,zs+gap/2,G+6.4)
     }
   }
   for(let x=-93,zj=0,ph=9;x<93;){
     if(R()<.07){x+=3+R()*3;continue}
     if(R()<.25)zj=(R()-.5)*1.8
     const tall=R()<.07,w=(4.3+R()*3)*(tall?1.9:1),h=tall?17+R()*8:(ph=ph*.55+(6+R()*8)*.45)
     const cx=x+w/2,c=zc+zj,zf=c+s*dp/2,zb=c-s*dp/2,top=G+h
     x+=w
     if(Math.abs(cx)<18.5+w/2||(cx>18&&cx<47&&c<-52&&c>-69))continue
     box(cx,G+h/2,c,w-.12,h,dp,pick(walls))
     if(tall){ // tenement: flat roof, water tank, stair hut, washing on the roof
       box(cx,top+.3,c,w+.2,.6,dp+.2,0x111219);box(cx+w*.2,top+1.6,c-1.5,1.8,2,1.8,0x2a2422)
       box(cx-w*.25,top+1.7,c+1.5,2.2,2.2,2.2,0x1a1a22);flat(cx-w*.25-.7,c-1.6,cx-w*.25+.7,c+.2,top+.65,pick(lamps))
       line(cx+w*.05,c-dp*.42,c+dp*.42,top+2.6)
     }else{
       const rh=1.4+R()*1.6,pal=pick(roofs),E=c+s*(dp+.5)/2,P=(u,t)=>[cx+u,top+rh*t+.1,E+(c-E)*t]
       gable(cx-w/2,cx+w/2,c,dp+.5,top,rh,pal)
       box(cx+w*.32,top+rh+.5,c+(R()-.5)*dp*.3,.9,2.4,.9,0x2b1c1b)
       if(R()<.14)glow(cx+w*.32,top+rh+2,c,2.2,0xff7a30,.3)
       if(R()<.2)quad(P(-w*.42,.08),P(-w*.1,.08),P(-w*.1,.5),P(-w*.42,.5),pick(roofs)[0])
       if(R()<.24){
         quad(P(-.8,.3),P(.8,.3),P(.8,.62),P(-.8,.62),pick(lamps))
         if(R()<.4)glow(cx,top+rh*.5+.5,E+(c-E)*.46,3.2,0xffb361,.22)
       }
     }
     if(R()<.5){ // a lit room, and sometimes the door stands open onto the street
       const wy=G+1+Math.floor(R()*2)*3,q=zf+s*.07
       quad([cx-.9,wy,q],[cx+.9,wy,q],[cx+.9,wy+2,q],[cx-.9,wy+2,q],pick(lamps))
       if(R()<.55)quad([cx-.9,G+.14,zf],[cx+.9,G+.14,zf],[cx+1.7,G+.14,zf+s*3],[cx-1.7,G+.14,zf+s*3],0x55351f)
     }
     if(R()<.4)box(cx+(R()-.5)*w*.3,G+1.3,zb-s*1.5,w*.5,2.6,3,0x1b1c24)
     if(!(k%2)&&R()<.3)line(cx,zb,zb-next,G+3.4)
   }
   z-=dp+next;gap=next;k++
 }
 // Market square where the cross street meets the avenue.
 flat(19,-68,45,-52.5,G+.1,0x1d1e28)
 for(let i=0;i<3;i++)for(let j=0;j<2;j++){
   const x=24+i*7.5+(R()-.5),zz=-64+j*6.5+(R()-.5)
   quad([x-2.4,G+2.4,zz-1.6],[x+2.4,G+2.4,zz-1.6],[x+2.4,G+3.4,zz],[x-2.4,G+3.4,zz],pick(awn))
   quad([x-2.4,G+2.4,zz+1.6],[x+2.4,G+2.4,zz+1.6],[x+2.4,G+3.4,zz],[x-2.4,G+3.4,zz],pick(awn))
   flat(x-2,zz+1.8,x+2,zz+3.4,G+.16,0x5e3a22);glow(x,G+1.8,zz+2.6,4.5,0xffb361,.45)
 }
 box(42,G+4,-56,.4,8,.4,0x23242e);box(42,G+8.4,-56,1.1,1,1.1,0xffdb8b);glow(42,G+8.4,-56,13,0xffb361,.5)
 for(const v of [[-2.7,-108,0,-1,1],[2.7,-60,0,1,1],[2.7,14,0,1,1],[-2.7,-152,0,-1],[2.7,-114,0,1],[-2.7,6,0,-1],[2.7,-164,0,1],
   [-30,-43,1,1],[-52,-47,1,-1],[22,-47,1,-1],[38,-43,1,1],[-74,-43,1,1]])car(...v)
 // The city runs on past the detail: coarse terraces and scattered lamps to the fog.
 for(let gx=-330;gx<=330;gx+=21)for(let gz=-330;gz<=120;gz+=17){
   if((Math.abs(gx)<100&&gz>-185&&gz<32)||Math.abs(gx)<20||Math.abs(gz+45)<12)continue
   const w=15+R()*5,d=8+R()*4,h=7+R()*11,rh=2+R()*2,x=gx+R()*3,zz=gz+R()*3
   box(x,G+h/2,zz,w,h,d,pick(walls));gable(x-w/2,x+w/2,zz,d+.5,G+h,rh,pick(roofs))
   if(R()<.3)glow(x+w/2+2,G+4.5,zz+d/2+2.5,8,0xffb361,.4)
   if(R()<.2)box(x-w*.2,G+h+rh*.62+.2,zz-d*.2,1.6,.3,1.2,pick(lamps))
 }

 // II. Above the gallery: private lifts, a glass rotunda, hanging gardens. Only undersides are owed to the street.
 const iron=0x0a0911,bronze=0x58332a,trim=0xae683a,gold=GILT,lite=0xffdb8b,Z=-26
 function ring(x,z,y0,y1,r0,r1,n,c,c2=c){
   for(let i=0;i<n;i++){
     const a=(i+.5)/n*Math.PI*2,b=(i+1.5)/n*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
     quad([x+ca*r0,y0,z+sa*r0],[x+cb*r0,y0,z+sb*r0],[x+cb*r1,y1,z+sb*r1],[x+ca*r1,y1,z+sa*r1],i%2?c2:c)
   }
 }
 // Stepped brackets springing from a tower face at x, reaching s-ward: everything up here is carried, not floating.
 function corbels(x,y,s,n){
   for(let i=0;i<n;i++)for(const zz of [Z-6,Z+6]){
     const len=2.5+i*2.6,yy=y-(n-i)*1.5
     box(x+s*len/2,yy+.75,zz,len,1.5,1.6-i*.15,iron);box(x+s*len/2,yy+.06,zz,len+.2,.12,1.8,trim)
   }
 }
 // Private express lift: iron shaft, brass corner fins, slits of amber glass, one lit car, a stepped gold head.
 function lift(x,y0,y1,s,yc){
   const H=y1-y0,m=(y0+y1)/2,f=1.84
   box(x,m,Z,3.6,H,3.6,iron);box(x,y0+.5,Z,5.2,1,5.2,iron);box(x,y0+1.06,Z,5.4,.12,5.4,gold)
   for(const a of [-1,1])for(const b of [-1,1])box(x+a*1.86,m,Z+b*1.86,.28,H,.28,trim)
   for(let y=y0+2,j=0;y<y1-5;y+=6,j++){
     quad([x-.6,y,Z+f],[x+.6,y,Z+f],[x+.6,y+4.7,Z+f],[x-.6,y+4.7,Z+f],0x8a4a2a)
     quad([x+s*f,y,Z-.6],[x+s*f,y,Z+.6],[x+s*f,y+4.7,Z+.6],[x+s*f,y+4.7,Z-.6],0x8a4a2a)
     box(x,y+5.35,Z,4.1,.2,4.1,j%2?gold:bronze)
   }
   box(x,yc,Z,3.72,3,3.72,lite);for(const o of [-1.6,1.6])box(x,yc+o,Z,3.9,.2,3.9,gold)
   glow(x+s*1.5,yc,Z+2.5,7,0xffb361,.5)
   box(x,y1+.2,Z,4.6,.4,4.6,gold);box(x,y1+1.2,Z,3,1.6,3,iron);box(x,y1+2.1,Z,3.2,.14,3.2,trim)
   box(x,y1+2.8,Z,1.6,1.3,1.6,lite);box(x,y1+5.5,Z,.22,4.2,.22,gold)
 }
 lift(-34.6,85.6,149,1,118);lift(25.6,85.6,157,-1,104)
 // Conservatory: an amber rotunda bracketed off the west tower. Its glass floor is a sunburst seen from below.
 {
   const x=-28,y=150,n=16
   corbels(-37,y-.9,1,4)
   ring(x,Z,y,y,8.8,0,n,0xf49945,0x8a4526);ring(x,Z,y-.08,y-.08,2.2,0,8,iron)
   ring(x,Z,y-.9,y+.5,9.2,9.2,n,iron);ring(x,Z,y+.5,y+.75,9.35,9.35,n,gold)
   ring(x,Z,y+.75,y+7.5,8.8,8.8,n,0xcd7535,0xf5ae65)
   for(let i=0;i<n;i++){
     const a=(i+.5)/n*Math.PI*2,c=Math.cos(a),s=Math.sin(a)
     box(x+c*8.85,y+4.1,Z+s*8.85,.3,6.8,.3,iron)
     if(i%2&&c>-.3){ // pendant lanterns under the rim, over the drop
       box(x+c*8,y-2.4,Z+s*8,.08,3,.08,trim);box(x+c*8,y-4.2,Z+s*8,.6,.9,.6,lite);glow(x+c*8,y-4.4,Z+s*8,4,0xff9a3c,.5)
     }
   }
   ring(x,Z,y+5.1,y+5.35,8.9,8.9,n,iron);ring(x,Z,y+7.5,y+8.3,9.3,9.3,n,iron);ring(x,Z,y+8.3,y+8.5,9.45,9.45,n,gold)
   // stepped glass dome, lantern and needle
   for(const [a,b,r0,r1] of [[8.5,11,8.5,7.2],[11.3,13.6,6.6,5],[13.9,15.9,4.2,2.4]]){
     ring(x,Z,y+a,y+b,r0,r1,n,0x9a5c32,0xc77e4a);ring(x,Z,y+b,y+b+.3,r1+.5,r1+.5,n,gold);ring(x,Z,y+b+.3,y+b+.3,r1+.5,0,n,iron)
   }
   box(x,y+17,Z,1.6,1.6,1.6,lite);box(x,y+18,Z,2,.2,2,gold);box(x,y+21,Z,.24,6,.24,gold)
   glow(x,y+4,Z+9,16,0xffb361,.28);glow(x,y-1.5,Z,13,0xff9a3c,.22)
 }
 // Hanging Gardens stepped off the east tower (replanted by Edges, 2026-12-15): the private paradise
 // of the people who never touch the ground. Two bracketed decks, each a composed garden: clipped
 // hedges and topiary, umbrella pines, a jade pool, a lit glasshouse, a pergola walk and a little
 // temple on the upper prow. Vines are let down over every balustrade into the drop.
 // Second pass (2026-12-15): foliage is drawn as soft dark silhouettes. Every plant is one tone per
 // course on ten or twelve sides, never two tones alternating round a form, and the glasshouse and
 // lamps carry the colour. Lawns and water are laid as shallow 38° ridges because the building
 // shader blackens anything that faces straight up; ridged, they keep their colour from the air.
 const dark=[0x07130e,0x0b1c13,0x10271a],pave=0x191a22,bark=0x140f0e,jade=0x2f9aa0,bloom=0x8d7fa6
 const disc=(x,z,y,r,n,c,c2=c)=>ring(x,z,y,y,r,0,n,c,c2)
 // Turned form: rows of [height, radius] as fractions; the upper courses take the lighter tone.
 function turned(x,z,y,h,r,rows,n=10){
   for(let i=1;i<rows.length;i++){
     const c=dark[rows[i][0]>.8?1:0]
     ring(x,z,y+rows[i-1][0]*h,y+rows[i][0]*h,rows[i-1][1]*r,rows[i][1]*r,n,c)
   }
 }
 const BALL=[[0,0],[.07,.5],[.22,.85],[.42,1],[.62,.93],[.8,.7],[.93,.4],[1,0]]
 const FLAME=[[0,.3],[.06,.68],[.16,.92],[.3,1],[.48,.86],[.66,.6],[.84,.3],[1,0]]
 const CROWN=[[0,.2],[.1,.7],[.26,.95],[.45,1],[.66,.86],[.85,.55],[1,0]]
 const MOUND=[[0,.55],[.3,1],[.62,.92],[.86,.55],[1,0]]
 const ball=(x,y,z,r)=>turned(x,z,y-r,2*r,r,BALL)
 const cypress=(x,z,y,h,r=.95)=>turned(x,z,y,h,r,FLAME,9)
 function pine(x,z,y,h,r){ // umbrella pine: bare forked trunk, a low wide canopy of rounded lobes
   box(x,y+h/2,z,.3,h,.3,bark);box(x+.45,y+h*.82,z-.3,.15,h*.36,.15,bark);box(x-.4,y+h*.86,z+.35,.13,h*.28,.13,bark)
   for(const [dx,dz,k,dy] of [[0,0,1,0],[r*.62,-r*.4,.66,.35],[-r*.55,r*.5,.6,-.2],[r*.1,r*.7,.5,.15],[-r*.5,-r*.55,.48,.3]])
     turned(x+dx,z+dz,y+h+dy-.7,r*k*.95,r*k,CROWN,12)
 }
 function hedge(x0,z0,x1,z1,y,h){
   const w=Math.abs(x1-x0),d=Math.abs(z1-z0),cx=(x0+x1)/2,cz=(z0+z1)/2
   box(cx,y+h/2,cz,w,h,d,dark[0]);box(cx,y+h+.05,cz,Math.max(.2,w-.22),.1,Math.max(.2,d-.22),dark[1])
 }
 // Ridged ground: strips 0.2 m wide rising 0.16, alternately facing each way.
 function ridged(x0,z0,x1,z1,y,c,c2=c){
   const n=Math.max(2,Math.round((x1-x0)/.2)),w=(x1-x0)/n
   for(let i=0;i<n;i++){const a=x0+i*w,b=a+w,u=i%2;quad([a,y+(u?.16:0),z0],[b,y+(u?0:.16),z0],[b,y+(u?0:.16),z1],[a,y+(u?.16:0),z1],u?c2:c)}
 }
 const lawn=(x0,z0,x1,z1,y)=>ridged(x0,z0,x1,z1,y+.2,0x12301c,0x0e2616)
 function planter(x,z,y,s=1.3){box(x,y+.6,z,s,1,s,bronze);box(x,y+1.14,z,s+.2,.1,s+.2,gold)}
 function bollard(x,z,y){box(x,y+.45,z,.14,.7,.14,iron);box(x,y+.9,z,.24,.22,.24,lite);glow(x,y+.8,z,2.4,0xffc875,.3)}
 // Vines over an edge: rounded clumps sitting on the rail, and fine strands of small paired leaves
 // let down into the drop. ax 1: the edge runs along x at z=fixed.
 function vines(ax,fixed,from,to,y,out,reach,rail=.55){
   for(let u=from;u<to;u+=.22+R()*.4){
     const high=R()<rail,top=high?1.16:.1,l=.5+R()*R()*reach,o=fixed+out*(.1+R()*.2),sway=(R()-.5)*.36,c=pick(dark)
     const P=(du,dy)=>ax?[u+du,y+dy,o]:[o,y+dy,u+du]
     if(R()<.75){const r=.36+R()*.3,q=o+out*.22,cx=ax?u:q,cz=ax?q:u;turned(cx,cz,y+top-r*1.25,r*1.55,r,MOUND,7)}
     quad(P(-.025,top),P(.025,top),P(sway+.02,top-l),P(sway-.02,top-l),dark[0])
     for(let t=.2+R()*.2;t<l;t+=.17+R()*.14){
       const cc=sway*t/l,a=.13+R()*.12,yy=top-t
       for(const s of [-1,1])quad(P(cc,yy),P(cc+s*a,yy+.05),P(cc+s*a*1.15,yy-.1),P(cc+s*a*.3,yy-.17),c)
     }
     if(R()<.05)quad(P(sway-.1,top-l),P(sway+.1,top-l),P(sway+.04,top-l-.6),P(sway-.04,top-l-.6),bloom)
   }
 }
 // An old creeper let go for years: a soft tapering beard of leaf in three crossed planes, scalloped
 // down its edges, so it shows from the street below, from the air beside it and from above.
 function cascade(x,z,y,len,w){
   turned(x,z,y-.2,w*.9,w*.62,BALL,9)
   for(const [ax,az,k] of [[1,0,0],[0,1,1],[.7,-.7,0]]){
     const n=9,W=[],J=[]
     for(let i=0;i<=n;i++){const t=i/n;W.push(w*(1-t)**.7*(.85+R()*.3));J.push(i?J[i-1]+(R()-.5)*w*.14:0)}
     const P=(u,dy)=>[x+ax*u,y+dy,z+az*u]
     for(let i=0;i<n;i++){
       const y0=-len*(i/n)**1.15,y1=-len*((i+1)/n)**1.15,bulge=W[i]*.12
       quad(P(J[i]-W[i]/2-bulge,y0-.15),P(J[i]+W[i]/2+bulge,y0-.15),P(J[i+1]+W[i+1]/2,y1),P(J[i+1]-W[i+1]/2,y1),dark[k])
       quad(P(J[i]-W[i]/2,y0),P(J[i]+W[i]/2,y0),P(J[i]+W[i]/2+bulge,y0-.15),P(J[i]-W[i]/2-bulge,y0-.15),dark[k])
     }
   }
 }
 // The bracketed deck every garden stands on: coffered and lit beneath, brass rail, paved top.
 function deck(y,xo,z0,z1,reach){
   const xc=(28+xo)/2,w=28-xo,zc=(z0+z1)/2,d=z1-z0
   box(xc,y-.4,zc,w,.8,d,iron);box(xc,y+.06,zc,w+.3,.12,d+.3,gold);box(xc,y+.14,zc,w-.2,.1,d-.2,pave)
   box(xo-1.2,y-.4,zc,2.4,.8,d*.5,iron);box(xo-1.2,y+.06,zc,2.7,.12,d*.5+.3,gold);box(xo-1.2,y+.14,zc,2.3,.1,d*.5-.2,pave)
   corbels(28,y-.8,-1,3)
   for(let x=xo+2;x<27;x+=3.4)for(let zz=z0+2;zz<z1-1;zz+=3.4)box(x,y-.84,zz,2.4,.1,2.4,R()>.45?0x7e3f27:0xf49945)
   for(const zz of [z0+.2,z1-.2]){box(xc,y+1.1,zz,w,.12,.12,gold);for(let x=xo+.3;x<28;x+=1.7)box(x,y+.6,zz,.1,1,.1,trim)}
   // the rail returns round the prow, so nobody steps off the edge
   const pa=zc-d*.25,pb=zc+d*.25,px=xo-2.3
   for(const [a,b] of [[z0,pa],[pb,z1]]){box(xo+.2,y+1.1,(a+b)/2,.12,.12,b-a,gold);for(let zz=a+.3;zz<b;zz+=1.7)box(xo+.2,y+.6,zz,.1,1,.1,trim)}
   box(px,y+1.1,zc,.12,.12,pb-pa,gold);for(let zz=pa+.2;zz<pb;zz+=1.4)box(px,y+.6,zz,.1,1,.1,trim)
   for(const zz of [pa+.1,pb-.1]){box(xo-1.1,y+1.1,zz,2.5,.12,.12,gold);for(let x=px;x<xo+.3;x+=1.2)box(x,y+.6,zz,.1,1,.1,trim)}
   vines(1,z0,xo+.4,27.6,y,-1,reach);vines(1,z1,xo+.4,27.6,y,1,reach)
   vines(0,xo,z0+.3,pa,y,-1,reach*.8);vines(0,xo,pb,z1-.3,y,-1,reach*.8);vines(0,px-.1,pa,pb,y,-1,reach*1.25)
   // long trailers at the corners, where a gardener has let them go for years
   for(const zz of [z0,z1])for(let k=0;k<5;k++){const l=6+R()*reach*1.1;box(xo+.3+R()*1.6,y-l/2,zz+(zz===z0?-.12:.12),.16+R()*.2,l,.12,pick(dark))}
   cascade(xo+.5,z0-.2,y+.7,reach*1.1+R()*5,1.7);cascade(xo+.6,z1+.2,y+.7,reach*.8+R()*5,1.5);cascade(px-.15,pa+.8,y+.7,reach*.9+R()*4,1.3)
   cascade(24.5,z1+.2,y+.7,reach*.6+R()*4,1.4);cascade(22,z0-.2,y+.7,reach*.7+R()*4,1.2)
   glow(xc,y-1.5,zc,10,0xff9a3c,.16)
   return {xc,zc,pa,pb,px}
 }
 // Lean-to glasshouse against the tower wall: iron bars, lit panes, palms pressed to the glass.
 function glasshouse(x0,x1,z0,z1,y){
   const eave=3.3,ridge=7.5,glass=[0xf5ae65,0xcd7535,0xd9b25c],n=Math.round((z1-z0)/1.05),dz=(z1-z0)/n
   box((x0+x1)/2,y+.45,(z0+z1)/2,x1-x0,.6,z1-z0,bronze);box((x0+x1)/2,y+.78,(z0+z1)/2,x1-x0+.16,.08,z1-z0+.16,gold)
   for(let i=0;i<n;i++){
     const a=z0+i*dz,b=a+dz,door=i===Math.floor(n/2)
     quad([x0,y+.8,a],[x0,y+.8,b],[x0,y+eave,b],[x0,y+eave,a],door?0xffdb8b:glass[i%2])
     for(let k=0;k<3;k++){ // roof panes climbing to the wall, cooler toward the ridge
       const u0=k/3,u1=(k+1)/3,X=u=>x0+(x1-x0)*u,Y=u=>y+eave+(ridge-eave)*u
       quad([X(u0),Y(u0),a],[X(u0),Y(u0),b],[X(u1),Y(u1),b],[X(u1),Y(u1),a],glass[(i+k)%3])
     }
     quad([x0-.03,y+eave,a-.05],[x0-.03,y+eave,a+.05],[x1,y+ridge+.03,a+.05],[x1,y+ridge+.03,a-.05],iron)   // rafter
     box(x0,y+2.15,a,.12,2.7,.12,iron)
   }
   box(x0,y+2.15,z1,.12,2.7,.12,iron);box(x0,y+eave,(z0+z1)/2,.2,.16,z1-z0+.2,gold);box(x0,y+2.3,(z0+z1)/2,.1,.08,z1-z0,iron)
   box(x1-.1,y+ridge+.2,(z0+z1)/2,.3,.3,z1-z0+.3,gold)
   for(const zz of [z0,z1]){ // glazed gable ends
     const m=Math.round((x1-x0)/1.1)
     for(let i=0;i<m;i++){
       const a=x0+(x1-x0)*i/m,b=x0+(x1-x0)*(i+1)/m,Y=x=>y+eave+(ridge-eave)*(x-x0)/(x1-x0)
       quad([a,y+.8,zz],[b,y+.8,zz],[b,Y(b),zz],[a,Y(a),zz],glass[i%2]);box(a,y+2.15,zz,.12,2.7,.12,iron)
     }
   }
   // palms and ferns inside, drawn against the lit glass
   for(let zz=z0+.7;zz<z1-.5;zz+=1.3+R()*1.2){
     const h=1.4+R()*1.5,f=x0-.05
     quad([f,y+.8,zz-.06],[f,y+.8,zz+.06],[f,y+.8+h,zz+.06],[f,y+.8+h,zz-.06],dark[0])
     for(const s of [-1,1])for(let k=0;k<3;k++){const l=.6+R()*.7,r=.25+k*.3
       quad([f,y+.8+h,zz],[f,y+.8+h+.1,zz],[f,y+.8+h-r*l*.6+.25,zz+s*l],[f,y+.8+h-r*l-.05,zz+s*l*.95],dark[k%2])}
   }
   glow(x0-1.2,y+2.2,(z0+z1)/2,9,0xffb361,.34);glow((x0+x1)/2,y+6,(z0+z1)/2,8,0xffc875,.22)
 }
 // A little round temple: eight slim columns, stepped copper roof, one lamp under the ceiling.
 function temple(x,z,y,r){
   disc(x,z,y+.34,r+.5,8,pave,0x20212b);ring(x,z,y+.1,y+.34,r+.5,r+.5,8,iron);disc(x,z,y+.36,r*.62,8,0x7a441e,0x9a5927)
   for(let i=0;i<8;i++){const a=(i+.5)/8*Math.PI*2,cx=x+Math.cos(a)*r,cz=z+Math.sin(a)*r
     box(cx,y+1.95,cz,.2,3.2,.2,iron);box(cx,y+.5,cz,.34,.3,.34,trim);box(cx,y+3.5,cz,.34,.14,.34,gold)}
   disc(x,z,y+3.58,r+.25,8,0xf5ae65,0xcd7535)                                     // lit ceiling, owed to the street below
   ring(x,z,y+3.6,y+4.05,r+.3,r+.3,8,iron);ring(x,z,y+4.05,y+4.2,r+.5,r+.5,8,gold)
   ring(x,z,y+4.2,y+5.1,r+.45,r*.62,8,0x1f3f3a,0x16302d);ring(x,z,y+5.1,y+5.25,r*.66,r*.66,8,gold)
   ring(x,z,y+5.25,y+6.5,r*.6,0,8,0x16302d,0x1f3f3a);box(x,y+7,z,.14,1.2,.14,gold)
   box(x,y+3.1,z,.06,.9,.06,trim);box(x,y+2.5,z,.5,.6,.5,lite);glow(x,y+2.4,z,6.5,0xffb361,.5)
 }
 { // Lower garden, y 128: glasshouse to the north, pool and pine to the south, a pergola walk to the prow.
   const y=128,xo=15,z0=-36,z1=-16,{zc,pa,pb,px}=deck(y,xo,z0,z1,10)
   glasshouse(22.4,27.7,z0+.7,-29.8,y)
   lawn(16.2,z0+1,21.6,-29.4,y);ball(18,y+1.25,-33.4,1);ball(20.3,y+1,-31.2,.75);ball(19.6,y+.85,-34.3,.6);cypress(17,-30.3,y+.2,4.6,.8)
   hedge(16,z0+.55,22,z0+1.1,y+.2,.9)
   // jade pool with a brass kerb and one thin jet
   ridged(17.2,-23,22.4,-18.2,y+.22,jade,0x278a90);for(const [a,b,c,dd] of [[19.8,-23.1,5.5,.2],[19.8,-18.1,5.5,.2],[17.1,-20.6,.2,5],[22.5,-20.6,.2,5]])box(a,y+.3,b,c,.24,dd,trim)
   box(19.8,y+.95,-20.6,.07,1.3,.07,0xbfe6e2);box(19.8,y+.36,-20.6,.5,.12,.5,gold);glow(19.8,y+.6,-20.6,6,0x4fb7b3,.36)
   lawn(22.9,-23.4,27.6,-17.6,y);pine(25.4,-19.6,y+.2,6.4,3.1);ball(23.6,y+.95,-22.3,.72)
   hedge(16,z1-1.1,27.6,z1-.55,y+.2,.9);hedge(22.9,-23.9,27.6,-23.5,y+.2,.6)
   // planters either side of the prow opening
   for(const zz of [z0+2.2,pa-.9,pb+.9,z1-2.2]){planter(xo+1.5,zz,y+.1);cypress(xo+1.5,zz,y+1.2,5+R()*2.6);glow(xo+1.5,y+1.6,zz+.9,3,0xffc875,.28)}
   // pergola from the lift door to the prow: vine roof, three hanging lamps
   for(const zz of [zc-1.6,zc+1.6]){
     for(const x of [16.2,19.4,22.6])box(x,y+1.8,zz,.16,3.2,.16,trim)
     box(19.4,y+3.45,zz,7.4,.14,.2,gold)
   }
   for(let x=15.9;x<23;x+=.8){box(x,y+3.58,zc,.1,.08,3.9,trim);if(R()<.85)turned(x,zc+(R()-.5)*2.4,y+3.55,.5+R()*.3,.6+R()*.5,BALL,8)}
   vines(1,zc-1.75,16,23,y+3.5,-1,2.2,0);vines(1,zc+1.75,16,23,y+3.5,1,2.2,0)
   for(const x of [17.8,21]){box(x,y+3.1,zc,.05,.7,.05,trim);box(x,y+2.62,zc,.34,.42,.34,lite);glow(x,y+2.5,zc,4.5,0xffb361,.42)}
   // on the prow: a lamp standard and two clipped balls, the last thing before the drop
   box(px+.9,y+1.5,zc,.14,2.7,.14,iron);box(px+.9,y+3,zc,.46,.5,.46,lite);box(px+.9,y+3.32,zc,.66,.1,.66,gold);glow(px+.9,y+2.9,zc,7,0xffb361,.45)
   for(const zz of [pa+.9,pb-.9]){planter(px+1,zz,y+.1,1);ball(px+1,y+1.9,zz,.7)}
   bollard(22.7,-24.6,y+.2);bollard(22.7,-17.4,y+.2);bollard(21.9,-29.2,y+.2)
   glow((28+xo)/2,y+2,z1,12,0xffb361,.16)
 }
 { // Upper garden, y 152: the temple on the prow between two parterres.
   const y=152,xo=19,z0=-33,z1=-19,{zc,pa,pb,px}=deck(y,xo,z0,z1,13)
   temple(xo-.1,zc,y+.1,2.15)
   for(const s of [-1,1]){
     const a=s<0?z0+.6:z1-3.9,b=a+3.3
     for(const [x0,x1,za,zb] of [[20.2,27.4,a,a+.4],[20.2,27.4,b-.4,b],[20.2,20.6,a,b],[27,27.4,a,b]])hedge(x0,za,x1,zb,y+.2,.55)
     lawn(20.6,a+.4,27,b-.4,y)
     // a chevron of darker box in the lawn, and three balls stepping down in size
     for(let k=0;k<3;k++)ball(21.9+k*1.7,y+.62,(a+b)/2+(k-1)*.5*s,.42)
     ball(26.2,y+1.15,(a+b)/2,.95);cypress(20.9,s<0?a+.9:b-.9,y+.2,4.4,.7)
     bollard(21.9,s<0?b+.5:a-.5,y+.2)
   }
   pine(24.2,z1-2.2,y+.2,5.4,2.6)
   glow((28+xo)/2,y+2,z1,10,0xffb361,.16)
 }
}
