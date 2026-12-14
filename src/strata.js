// Height is class. Workers’ terraces on the true ground, a rarefied garden world above the sky gallery.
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
 box(0,G-1,-90,1500,2,1300,0x0a0b12)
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
 const iron=0x0a0911,bronze=0x58332a,trim=0xae683a,gold=0xe2a650,lite=0xffdb8b,Z=-26
 const leaf=[0x12261d,0x1b3627,0x274832]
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
 // Hanging gardens stepped off the east tower: brass rails, clipped cypress, vines let down over the edge.
 function garden(y,xo,z0,z1){
   const xc=(28+xo)/2,w=28-xo,zc=(z0+z1)/2,d=z1-z0,n=Math.max(1,Math.round((d-4)/4.5))
   box(xc,y-.4,zc,w,.8,d,iron);box(xc,y+.06,zc,w+.3,.12,d+.3,gold)
   box(xo-1.2,y-.4,zc,2.4,.8,d*.5,iron);box(xo-1.2,y+.06,zc,2.7,.12,d*.5+.3,gold)
   corbels(28,y-.8,-1,3)
   for(let x=xo+2;x<27;x+=3.4)for(let zz=z0+2;zz<z1-1;zz+=3.4)box(x,y-.84,zz,2.4,.1,2.4,R()>.45?0x7e3f27:0xf49945)
   for(const zz of [z0+.2,z1-.2]){box(xc,y+1.1,zz,w,.12,.12,gold);for(let x=xo+.3;x<28;x+=1.7)box(x,y+.6,zz,.1,1,.1,trim)}
   box(xo+.2,y+1.1,zc,.12,.12,d,gold);for(let zz=z0+.3;zz<z1;zz+=1.7)box(xo+.2,y+.6,zz,.1,1,.1,trim)
   for(let i=0;i<=n;i++){
     const x=xo+1.6,zz=z0+2+(d-4)*i/n,h=5.5+R()*3
     box(x,y+.6,zz,1.3,1.2,1.3,bronze);box(x,y+1.24,zz,1.5,.1,1.5,gold)
     ring(x,zz,y+1.2,y+1.2+h*.3,.45,1,6,leaf[0],leaf[1]);ring(x,zz,y+1.2+h*.3,y+1.2+h,1,0,6,leaf[0],leaf[1])
     glow(x,y+1.6,zz+.9,3,0xffc875,.3)
   }
   for(const zz of [z0-.1,z1+.1])for(let x=xo+.5;x<27.5;x+=.7+R()*1.1){const l=1.5+R()*R()*9;box(x,y-.3-l/2,zz,.35+R()*.3,l,.2,pick(leaf))}
   for(let zz=z0+.5;zz<z1;zz+=.9+R()*1.4){const l=1+R()*R()*6;box(xo-(Math.abs(zz-zc)<d*.25?2.5:.1),y-.3-l/2,zz,.2,l,.35+R()*.3,pick(leaf))}
   for(const zz of [z0+3,z1-3]){box(23.4,y+2.2,zz,.2,4.4,.2,trim);box(25.7,y+4.4,zz,4.6,.2,.3,gold)}
   box(23.4,y+4.55,zc,.3,.14,d-4,gold)
   glow(xc,y+2,z1,12,0xffb361,.16);glow(xc,y-1.5,zc,10,0xff9a3c,.16)
 }
 garden(128,15,-36,-16);garden(152,19,-33,-19)
}
