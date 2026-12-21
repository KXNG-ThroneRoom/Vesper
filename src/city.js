import {surface,finish} from './surface.js'
import {GILT} from './gold.js' // the one city gold, lit by angle
import {randomSequence} from './batch.js'
import {wakeAt,blazes} from './wake.js'

const ROOMS=[0xf5ae65,0xbb6e45,0x835042,0xffda90,0x695047,0xffc875,0xc77e4a],BRIGHT=[0xffda90,0xffc875,0xf5ae65]

// Recesses and cornices have depth. Each pane of glass only needs two triangles.
export function skyline(draw,south=false){
 const {glow}=draw
 // r8: the Crown's lower deck (y 62-80, src/crown.js) is moored inside the jewel tower's base tier.
 // While that tier is drawn, everything of it south of z -334 stops at y 62, so the deck is the
 // storey between the base tier and the next one instead of a lit room sealed inside the stone.
 let clip=null
 const box=(x,y,z,w,h,d,c)=>{
  // corner piers and pinnacles rising past the tier's top stay whole
  if(!clip||y+h/2<=clip.y||y+h/2>clip.top+.3)return draw.box(x,y,z,w,h,d,c)
  const z0=z-d/2,z1=z+d/2
  if(z1<=clip.z)return draw.box(x,y,z,w,h,d,c)
  if(z0<clip.z)draw.box(x,y,(z0+clip.z)/2,w,h,clip.z-z0,c)
  const b=y-h/2,zs=Math.max(z0,clip.z)
  if(b<clip.y)draw.box(x,(b+clip.y)/2,(zs+z1)/2,w,clip.y-b,z1-zs,c)
 }
 const quad=(...p)=>{
  if(clip&&p.slice(0,4).some(v=>v[1]>clip.y)&&p.slice(0,4).every(v=>v[1]<=clip.top+.3)&&p.slice(0,4).some(v=>v[2]>clip.z))return
  draw.quad(...p)
 }
 const rand=randomSequence(south?837:4083),pick=a=>a[Math.floor(rand()*a.length)]
 // Ornament draws from its own stream so the massing below never shifts.
 const orn=randomSequence(9157),any=a=>a[Math.floor(orn()*a.length)]
 const lamps=[0xffc875,0xf5ae65,0xffda90,0xc77e4a],dark=0x080913
 const recipes=['pobS','ptS','ocS','pfn','tbS','pcbS','ofS','ptn','bcS','poS','tfS','obn','tcn','pbtS','ocbS','fS']
 const weight={p:1,o:.9,b:.8,f:.8,t:1.7,c:.9,S:2.5,n:1.8}
 const prism=(x,y,z,s,h,c)=>box(x,y+h/2,z,s,h,s,c)
 const corners=fn=>{for(const a of [-1,1])for(const b of [-1,1])fn(a,b)}
 // Swept n-sided shaft of quads. flute>0 gives a star section, sz squashes depth.
 function shaft(x,z,y0,y1,r0,r1,n,c,c2=c,{flute=0,sweep=1,seg=1,sz=1}={}){
   const m=flute?n*2:n
   const P=(k,t)=>{
     const a=Math.PI/n+k/m*Math.PI*2,r=(r1+(r0-r1)*(1-t)**sweep)*(flute&&k%2?1-flute:1)
     return [x+Math.cos(a)*r,y0+(y1-y0)*t,z+Math.sin(a)*r*sz]
   }
   for(let s=0;s<seg;s++)for(let k=0;k<m;k++){
     quad(P(k+1,s/seg),P(k,s/seg),P(k,(s+1)/seg),P(k+1,(s+1)/seg),k%2?c2:c)
   }
 }
 // Lit pane on wall f (0:+z 1:+x 2:-z 3:-x) with an optional pointed head.
 function pane(x,z,f,dist,y0,y1,hw,c,peak=0){
   const dx=[0,1,0,-1][f],dz=[1,0,-1,0][f]
   const p=(a,yy)=>[x+dx*dist+dz*a,yy,z+dz*dist-dx*a]
   quad(p(-hw,y0),p(hw,y0),p(hw,y1),p(-hw,y1),c)
   if(peak)quad(p(-hw,y1),p(hw,y1),p(0,y1+peak),p(0,y1+peak),c)
 }
 // Tiered crown read from a recipe, one letter per stage, each narrower than the last.
 function crown(x,z,y,r,H,recipe,[stone,edge,trim],lod,heights){
   const faces=lod>1?[0,1,2,3]:[0,x>0?3:1],lit=any(lamps)
   let total=0
   for(const ch of recipe)total+=weight[ch]
   const beacon=yy=>{prism(x,yy,z,.8,.8,0xff3919);glow(x,yy,z+1,6,0xff2c08,.76)}
   ;[...recipe].forEach((ch,idx)=>{
     const h=heights?heights[idx]:H*weight[ch]/total,s=r*2,e=s*.03+.1
     if(ch==='p'){ // setback block: pinnacled corner piers, ribs, lit slots, overhanging cornice
       prism(x,y,z,s,h,stone)
       corners((a,b)=>{
         prism(x+a*r*.9,y,z+b*r*.9,s*.18,h*1.22,edge)
         if(lod)shaft(x+a*r*.9,z+b*r*.9,y+h*1.22,y+h*1.22+s*.3,s*.13,0,4,trim,edge)
       })
       box(x,y+h-e,z,s+e*4,e*2,s+e*4,dark)
       box(x,y+h+e*.2,z,s+e*5,e*.5,s+e*5,trim)
       for(const k of lod?[-.5,0,.5]:[0]){
         box(x+k*r,y+h*(k?.5:.57),z,s*.07,h*(k?1:1.14),s+e*2,edge)
         box(x,y+h*(k?.5:.57),z+k*r,s+e*2,h*(k?1:1.14),s*.07,edge)
       }
       for(const k of [-.25,.25]){
         box(x+k*r,y+h*.45,z,s*.1,h*.6,s+e,lit)
         if(lod)box(x,y+h*.45,z+k*r,s+e,h*.6,s*.1,lit)
       }
       r*=.72
     }else if(ch==='o'){ // chamfered drum with lancets under a square abacus
       shaft(x,z,y,y+h,r*1.06,r*1.06,8,edge,stone)
       box(x,y+h-e,z,s,e*2,s,dark)
       prism(x,y+h,z,s*.84,e*.6,trim)
       for(const f of faces)pane(x,z,f,r*.98+.04,y+h*.2,y+h*.62,s*.09,lit,lod?h*.16:0)
       r*=.8
     }else if(ch==='b'){ // open belfry: lit chamber behind piers, pinnacled lintel
       const ph=h*.7
       prism(x,y,z,s*.52,ph,lit)
       corners((a,b)=>{
         prism(x+a*r*.82,y,z+b*r*.82,s*.18,ph,stone)
         if(lod){
           prism(x+a*r*.9,y+h,z+b*r*.9,s*.1,h*.4,edge)
           shaft(x+a*r*.9,z+b*r*.9,y+h*1.4,y+h*1.4+s*.28,s*.071,0,4,trim,edge)
         }
       })
       if(lod){box(x,y+ph/2,z,s*.05,ph,s*.94,edge);box(x,y+ph/2,z,s*.94,ph,s*.05,edge)}
       prism(x,y+ph,z,s*1.04,h*.3,stone)
       box(x,y+h,z,s*1.04+e*4,e*1.6,s*1.04+e*4,trim)
       if(lod)glow(x,y+ph/2,z+r,s*1.3,lit,.3)
       r*=.76
     }else if(ch==='f'){ // sunburst of stepped crossing fins
       prism(x,y,z,s*.56,h,stone)
       for(const k of lod?[-.3,0,.3]:[0])for(let j=0;j<3;j++){
         const fw=s*(1.12-.26*j)*(k?.8:1),fh=h*(.46+.27*j)*(k?.8:1),t=s*(.05+.02*j)
         box(x+k*s,y+fh/2,z,t,fh,fw,j%2?stone:edge)
         box(x,y+fh/2,z+k*s,fw,fh,t,j%2?stone:edge)
       }
       prism(x,y+h,z,s*.6,e,trim)
       r*=.5
     }else if(ch==='t'){ // chamfered tapering shaft with stepped buttresses
       shaft(x,z,y,y+h,r*1.08,r*.78,8,edge,stone)
       if(lod)for(const [q,g,t] of [[.42,1.14,.15],[.72,.98,.1]]){
         box(x,y+h*q/2,z,s*t,h*q,s*g,edge)
         box(x,y+h*q/2,z,s*g,h*q,s*t,edge)
       }
       box(x,y+h-e,z,s*.76,e*2,s*.76,dark)
       prism(x,y+h,z,s*.8,e*.7,trim)
       r*=.7
     }else if(ch==='c'){ // swept concave roof with lancet dormers
       const n=lod?8:4,k=lod?1.08:1.414
       shaft(x,z,y,y+h,r*k,r*k*.55,n,edge,stone,{sweep:2.3,seg:lod?4:3})
       if(lod){
         box(x,y+h*.13,z,s*.16,h*.26,s*.96,stone)
         box(x,y+h*.13,z,s*.96,h*.26,s*.16,stone)
         for(const f of faces)pane(x,z,f,r*.96+.04,y+h*.04,y+h*.16,s*.045,lit,h*.07)
       }
       box(x,y+h-e,z,s*.6,e*2,s*.6,dark)
       r*=.55
     }else if(ch==='S'){ // fluted swept spire, knop and needle
       const hs=h*.78
       prism(x,y,z,s*1.1,e*1.4,trim)
       shaft(x,z,y,y+hs,r*1.12,e*.4,[4,6,8][lod],edge,stone,{flute:.3,sweep:1.6,seg:[1,3,4][lod]})
       prism(x,y+hs*.7,z,e,h-hs*.7,stone)
       prism(x,y+hs*.86,z,e*2.6,e*2.6,trim)
       if(lod)corners((a,b)=>prism(x+a*r,y,z+b*r,s*.09,h*.16,edge))
       if(heights||orn()<.45)beacon(y+h)
       r*=.1
     }else{ // telescoping mast with knops
       prism(x,y,z,s*.6,h*.14,stone)
       prism(x,y+h*.14,z,s*.34,h*.2,edge)
       prism(x,y+h*.14,z,s*.66,e,trim)
       box(x,y+h*.2,z,s*.06,h*.4,s*.8,edge)
       box(x,y+h*.2,z,s*.8,h*.4,s*.06,edge)
       prism(x,y+h*.34,z,e*1.6,h*.66,stone)
       for(const k of [.46,.6,.74])prism(x,y+h*k,z,s*(.5-.5*k),e*1.2,k===.6?trim:edge)
       beacon(y+h)
       r*=.1
     }
     y+=h
   })
 }
 function tower(x,z,w,top,style=0){
   const near=z>-350,mid=z>-680,base=-530
   const jewel=x===117&&z===-323,form=jewel?1:Math.floor(orn()*4)
   let above=0
   const stone=surface(pick([0x10101c,0x171421,0x110f19,0x0a0b14,0x151925,0x201821]),finish.masonry)
   const edge=pick([0x473035,0x2c2838,0x262638,0x2e2b3c,0x553733])
   const halo=pick([0xe69145,0xd25429,0xffb361,0x9eafcf,0x935944])
   const trim=halo===0xd25429||halo===0x9eafcf?halo:GILT // vermilion and steel stay painted; the rest are gold
   const tiers=style===2?2:3+Math.floor(rand()*3)
   const profiles=[.38,.21,.21,.12,.08]
   let y=top,d=w*(.71+rand()*.22)
   // Some shafts are floodlit from the mist: pale slate mostly, now and then amber.
   const lot=Math.abs(Math.sin(x*12.9898+z*78.233)*43758.5453)%1
   const flood=mid&&(jewel||lot<.4),beam=lot*7%1<.24?0xdc9a5c:0xa6bbdc
   for(let i=tiers-1;i>=0;i--){
     clip=jewel&&!south&&i===0?{y:62,z:-334,top:y}:null
     const seg=i===0?y-base:Math.min(30,w*profiles[i]*(1+rand()))
     const width=w*(1-.69*i/tiers),depth=d*(1-.64*i/tiers)
     const fy=y-seg/2,fz=z+depth/2
     box(x,fy,z,width,seg,depth,stone)
     const dir=x>0?-1:1
     // Sculpted setbacks: swept shoulders, pinnacled piers, buttress fins or crested overhangs.
     if(i<tiers-1&&(mid||i===tiers-2)){
       const wn=w*(1-.69*(i+1)/tiers),rise=Math.min(above*.75,(width-wn)*.8,30)
       const pw=Math.max(1.2,width*.1),drop=Math.min(seg*.5,24),cy=y+(rise-drop)/2
       if(form===0)shaft(x,z,y,y+rise,width*.7,wn*.7,4,stone,edge,{sweep:2.2,seg:mid?3:2,sz:depth/width})
       else if(form===1)corners((a,b)=>{
         const px=x+a*(width/2-pw*.4),pz=z+b*(depth/2-pw*.4)
         box(px,cy,pz,pw,drop+rise,pw,edge)
         prism(px,y+rise,pz,pw*.6,rise*.35,stone)
         if(near)shaft(px,pz,y+rise*1.35,y+rise*1.35+pw*1.2,pw*.42,0,4,trim,edge)
       })
       else if(form===2){
         box(x,cy,z,width*.26,drop+rise,depth+pw*.5,edge)
         box(x,cy,z,width+pw*.5,drop+rise,depth*.26,edge)
         box(x,cy+rise*.125,z,width*.12,drop+rise*1.25,depth*.9,stone)
         box(x,cy+rise*.125,z,width*.9,drop+rise*1.25,depth*.12,stone)
       }else{
         box(x,y-2.1,z,width+pw*.6,1.2,depth+pw*.6,edge)
         box(x,y+.4,z,width+pw*1.4,.8,depth+pw*1.4,stone)
         for(let k=-2;k<=2;k++){
           const fh=rise*(1-Math.abs(k)*.3)
           box(x+k*width*.2,y+.8+fh/2,fz-pw*.3,width*.07,fh,pw*.6,k%2?stone:edge)
           if(mid)box(x+dir*(width/2-pw*.3),y+.8+fh/2,z+k*depth*.2,pw*.6,fh,depth*.07,k%2?stone:edge)
         }
       }
     }
     above=seg
     if(mid||i===0){
       box(x,y-.66,z,width+.77,1.5,depth+.77,0x080913,true) // 9 cm over the cap, flush-ish on the tier: lifted (batch.js)
       box(x,y-.12,z,width+.98,.24,depth+.98,i===tiers-1?trim:edge)
       if(style===2||style===3){
         for(const j of [2,3.1,4.2])box(x,y-j,z,width+.9,.32,depth+.9,j===3.1?trim:edge)
       }
     }
     const count=Math.max(3,Math.round(width/(mid?6:12)))
     const step=width/count
     const floors=Math.floor(Math.min(seg-3,y+290)/4.65)
     const intensity=.066+rand()*.188
     for(let side=0;side<(mid?2:1);side++){
       const span=side?depth:width, pitch=span/count
       function slab(u,v,offset,a,b,t,c,lit=false){
         if(t<=.16){
           const p=(du,dv)=>side?[x+dir*(width*.5+offset+t/2),v+dv,z+u+du]:[x+u+du,v+dv,fz+offset+t/2]
           quad(p(-a/2,-b/2),p(a/2,-b/2),p(a/2,b/2),p(-a/2,b/2),c,lit)
           return
         }
         if(side)box(x+dir*(width*.5+offset),v,z+u,t,b,a,c)
         else box(x+u,v,fz+offset,a,b,t,c)
       }
       for(let k=0;k<count;k++){
         const u=(k+.5)*pitch-span/2
         const major=k===0||k===count-1||k%4===1
         if(mid){
           slab(u,fy,flood?0:.15,pitch*.75,seg-.35,.34,0x070811)
           const lo=i?y-seg+.3:Math.max(y-140,-78),hi=y-.5
           if(flood&&hi-lo>9&&(i||y>8)){
             const a=pitch*.375,edgeFall=1-.55*(2*(k+.5)/count-1)**2
             const p=(du,v)=>side?[x+dir*(width*.5+.31),v,z+u+du]:[x+u+du,v,fz+.31]
             quad(p(-a,lo),p(a,lo),p(a,hi),p(-a,hi),beam,-1-.98*edgeFall*(side?.5:1)*(i?.6:1))
           }
           slab(u-pitch*.46,fy,.34,major?.99:.38,seg+.14,major?1.55:.5,major?edge:stone)
           if(major&&near)slab(u-pitch*.46+.35,fy,1.17,.14,seg,.1,0x6a4843)
         }
         if(i>0&&!mid)continue
         // Light hierarchy: the awake field decides which rooms are up, so the city reads as pools
         // of light in a dark mass. The pick below still runs exactly where it always did, keeping
         // this stream (and every building after it) unchanged.
         const wx=side?x+dir*(width*.5+.36):x+u,wz=side?z+u:fz+.36
         const blaze=blazes(x,z)
         for(let j=0;j<floors;j++){
           const chance=rand()
           const yy=y-5.75-j*4.65
           const authored=chance<=intensity
           const warm=authored?pick(ROOMS):0
           const wk=blaze?1:wakeAt(wx,yy,wz)
           const share=Number.isNaN(wk)?intensity:intensity*.15+(.78-intensity*.15)*wk
           const lit=chance<=share
           if(!lit&&(!near||chance>.61))continue
           const tint=!lit?surface(0x201e2a,finish.glass):authored?warm:wk>.5?BRIGHT[Math.floor(chance*997)%BRIGHT.length]:ROOMS[Math.floor(chance*997)%ROOMS.length]
           const height=style===1?3.12:2.22
           const ww=Math.min(pitch*.48,2.8)
           if(near){
             for(const m of [-1,1])slab(u+m*ww*.26,yy,.36,ww*.43,height,.1,tint,lit)
             if(style!==3)slab(u,yy+.51,.46,ww,.135,.13,0x100e18)
             // A few rooms spill a warm pool onto the sill and the wet stone around it.
             if(lit&&chance<Math.min(share,.3)*.3)side?glow(x+dir*(width*.5+1),yy-.8,z+u,5,tint,.2):glow(x+u,yy-.8,fz+1,5,tint,.2)
           }else slab(u,yy,.37,ww,height,.16,tint,true)
         }
       }
     }
     y-=seg
   }
   if(clip){
     // a cornice under the deck where the tier now stops
     const width=w,depth=d,zs=clip.z,z1=z+depth/2
     clip=null
     box(x,62-.66,(zs+z1)/2,width+.77,1.5,z1-zs+.77,0x080913)
     box(x,62-.12,(zs+z1)/2,width+.98,.24,z1-zs+.98,edge)
   }
   const cap=w*(.31+.69/tiers),capD=d*(1-.64*(tiers-1)/tiers),lod=near?2:mid?1:0,tones=[stone,edge,trim]
   // Crowns stay low across the central sky and around the hero; the flanks soar.
   const quiet=z<-450?Math.abs(x/z)<.52:Math.abs(x+85)<80&&z>-300&&z<-150
   let foot=top,r=Math.min(cap,capD)*(.26+orn()*.14)
   if(jewel){
     // Jewel crown: tiara, corner turrets, lantern at y~131-136 for the searchlights, needle to 164.
     const gold=[0x241a22,0x6a4038,GILT],q=Math.min(cap,capD)
     corners((a,b)=>crown(x+a*cap*.41,z+b*capD*.41,top,q*.07,15,'tS',gold,1))
     for(let k=-3;k<=3;k++)for(const s of [-1,1]){
       const fh=6.6-Math.abs(k)*1.5,c=k%2?0x6a4038:GILT
       box(x+k*cap*.09,top+fh/2,z+s*capD*.47,cap*.04,fh,capD*.05,c)
       box(x+s*cap*.47,top+fh/2,z+k*capD*.09,cap*.05,fh,capD*.04,c)
     }
     crown(x,z,top,q*.25,38,'pbcS',gold,2,[5,5.5,8,19.5])
     for(const [dy,s] of [[10.6,q*.4],[18.6,q*.2],[24,3.4],[29,2.2],[34.5,1.1]])prism(x,top+dy,z,s,.35,GILT)
     glow(x,top+6,z,14,0xffc875,.5)
   }else{
     if(style===1||style===3){
       for(let k=0;k<8;k++){
         box(x,top+k*1.55+.7,z,cap*(1-k*.1),1.56,cap*(1-k*.1),k%3===0?edge:stone)
         if(style===3)box(x,top+k*1.55+.25,z,cap*(1.02-k*.1),.24,cap*(1.02-k*.1),trim)
       }
       for(let k=-3;k<=3;k++)box(x+k*cap*.14,top,z+cap*.51,.6,5.4-Math.abs(k)*1.4,.54,trim)
       foot=top+12.3
       r=cap*.15
     }else{
       box(x-cap*.1,top+2,z,cap*.6,4,cap*.59,stone)
       for(let j=0;j<3;j++)box(x+cap*(rand()-.5),top+1,z+rand()*3,.59,rand()*12,.59,stone)
       if(lod&&cap>12&&orn()<.4){
         const th=cap*(.5+orn()*.4)*(quiet?.6:1)
         corners((a,b)=>crown(x+a*cap*.41,z+b*capD*.41,top,cap*.07,th,'tS',tones,lod-1))
       }
     }
     crown(x,z,foot,r,Math.min(r*(4.4+orn()*6),lod?96:72)*(quiet?.45:1),any(recipes),tones,lod)
   }
   if(mid)glow(x,top-4,z+d*.5,cap*1.5,halo,.18)
 }
 // Looking back across the departure terrace. This district is rotated by half a turn.
 if(south){
   for(const [x,z,w,top] of [[0,-37,39,102],[-78,-68,58,179],[93,-77,65,87],
     [-32,-142,63,142],[50,-175,67,42],[213,-62,92,175],[-215,-155,80,106]]){
     tower(x,z,w,top,Math.floor(rand()*4))
   }
   for(let row=0;row<5;row++){
     for(let x=-1140;x<1200;x+=115+rand()*45){
       tower(x,-280-row*207-rand()*78,64+rand()*40,rand()**1.4*320-86,Math.floor(rand()*4))
     }
   }
   // Terrace foundations, continuous street bed, and the ends of the cross streets.
   box(0,-166,-4.44,36,328.72,16,0x100f1b)
   box(0,-329,340,3000,7,2600,0x12131c)
   for(const side of [-1,1])for(let i=0;i<6;i++){
     tower(side*(545+rand()*85),45+i*124,70+rand()*35,rand()*245,2)
   }
   return
 }
 for(let row=0;row<6;row++){
   for(let x=-1350;x<1350;){
     const w=42+rand()*88
     const z=-470-row*178-rand()*43
     const h=rand()**1.55*305-123+row*18
     tower(x,z,w,Math.abs(x/z+.285)<.2?Math.min(h,44):h,Math.floor(rand()*4))
     x+=w+10+rand()*45
   }
 }
 for(const spec of [
   [-356,-346,81,192,1],[-251,-357,68,41,3],[-185,-333,42,-22,1],
   [-132,-391,55,16,1],[117,-323,79,126,3],[222,-311,71,37,1],[344,-343,116,237,0],
   [-209,-261,58,76,0],[-135,-220,43,-14,3],[-48,-208,42,-74,3],
   [24,-210,53,-32,0],[104,-198,52,28,1],[193,-190,69,139,1],
   [-125,-111,65,161,2],[144,-118,68,188,2],
   [-81,-64,48,148,0],[75,-49,58,176,1],
   [-49,-28,24,243,2],[42,-22,28,221,3],
   [-27,1,21,181,0],[26,3,19,156,2],
   [11,-31,17,-177,0],[-22,-24,18,-216,1],[34,-16,17,-166,3],[-8,-8,11,-268,0],[9,-11,8,-292,3],[3,-83,17,-259,0],[-6,-131,21,-238,3],[26,-138,18,-206,1],[-31,-164,29,-168,1],[-15,-62,26,-116,2],[42,-89,33,-82,1],[-49,-108,31,-81,3]
 ])tower(...spec)
 // The Vesper Bridge: a lit promenade carried on one great arch between the hotel and the jewel tower.
 {
   const z0=-312,x0=-43,x1=78,cx=(x0+x1)/2,len=x1-x0,half=len/2-8,spring=-66,rise=42,lo=-18,hi=-6,hd=4.5,F=z0+hd
   const st=0x15141f,ed=0x2c2838,br=0x6a4038,tr=0xae683a,ink=0x080913,N=30
   const r=randomSequence(771)
   const P=(k,off,zz)=>{
     const th=Math.PI*(1-k/N),c=Math.cos(th),s=Math.sin(th),nx=c/half,ny=s/rise,l=Math.hypot(nx,ny)
     return [cx+half*c+off*nx/l,spring+rise*s+off*ny/l,zz]
   }
   box(cx,(lo+hi)/2,z0,len,hi-lo,hd*2,st)
   for(const s of [-1,1]){
     const ax=cx+s*(half+4)
     box(ax,(lo-300)/2,z0,8,lo+300,hd*2,st)
     // end pavilions: stepped pylons with a bronze cap and a slit of light
     box(ax,hi+4.5,z0,9,9,hd*2+1.6,st)
     box(ax,hi+9.2,z0,9.6,.4,hd*2+2.2,br)
     box(ax,hi+11,z0,5.6,3.2,hd*2-1,st)
     box(ax,hi+12.8,z0,6,.3,hd*2-.6,tr)
     box(ax,hi+15.5,z0,.5,5.4,.5,ed)
     for(const f of [-3.4,3.4])box(ax+f,hi+4.5,F+.9,1,9,.7,ed)
     quad([ax-.7,hi+1.4,F+1],[ax+.7,hi+1.4,F+1],[ax+.7,hi+7.2,F+1],[ax-.7,hi+7.2,F+1],0xf5ae65,true)
     glow(ax,hi+4,F+2,8,0xffb361,.22)
   }
   for(let i=0;i<N;i++){
     const a=P(i,0,F),b=P(i+1,0,F)
     for(const zz of [F,z0-hd])quad([a[0],a[1],zz],[b[0],b[1],zz],[b[0],lo,zz],[a[0],lo,zz],st)
     quad(P(i,0,z0-hd),P(i+1,0,z0-hd),b,a,0x0b0b13)
     quad(P(i,.1,F+.2),P(i+1,.1,F+.2),P(i+1,1.7,F+.2),P(i,1.7,F+.2),i%2?ed:0x242231)
     quad(P(i,2,F+.2),P(i+1,2,F+.2),P(i+1,2.3,F+.2),P(i,2.3,F+.2),tr)
     // spandrel fins step down the haunches
     if(i%2===0&&i>0){
       const top=a[1]+3
       if(lo-top>3)box(a[0],(top+lo)/2,F+.3,1.1,lo-top,.6,ed)
     }
   }
   // sill, cornice and the glazed arcade
   box(cx,lo+.5,z0,len+.6,1,hd*2+1.2,ink)
   box(cx,lo+1.12,z0,len+.8,.22,hd*2+1.4,br)
   box(cx,hi-.4,z0,len+.8,.8,hd*2+1.4,ink)
   box(cx,hi+.1,z0,len+1,.2,hd*2+1.6,tr)
   for(let xx=x0+10.5;xx<x1-9;xx+=3.3){
     box(xx+1.65,(lo+hi)/2+.3,F+.3,.7,hi-lo-2.4,.6,ed)
     if(Math.abs(xx-cx)<11)continue
     const v=r(),c=v<.72?[0xf5ae65,0xffc875,0xc77e4a,0xffda90,0xbb6e45][Math.floor(r()*5)]:0x201e2a
     quad([xx-1.05,lo+2.6,F+.2],[xx+1.05,lo+2.6,F+.2],[xx+1.05,lo+6.4,F+.2],[xx-1.05,lo+6.4,F+.2],c,v<.72)
     if(v<.72)for(const m of [-.55,.55])quad([xx+m-.42,lo+7.2,F+.2],[xx+m+.42,lo+7.2,F+.2],[xx+m+.42,lo+8.5,F+.2],[xx+m-.42,lo+8.5,F+.2],0x9a5c32)
   }
   // central pavilion: three lancets under a stepped head
   box(cx,(lo+hi+11)/2,z0,19,hi+11-lo,hd*2+2,st)
   box(cx,hi+11.2,z0,19.6,.4,hd*2+2.6,tr)
   box(cx,hi+13,z0,12,3.2,hd*2,st)
   box(cx,hi+14.8,z0,12.5,.3,hd*2+.5,br)
   box(cx,hi+16.4,z0,6,3,hd*2-3,st)
   box(cx,hi+21.5,z0,.55,7.4,.55,ed)
   box(cx,hi+19,z0,1.5,.5,1.5,tr)
   for(const f of [-8.6,-2.6,2.6,8.6])box(cx+f,(lo+hi+11)/2,F+1.4,1.1,hi+11-lo,.9,ed)
   for(const f of [-5.6,0,5.6]){
     const w=f?1.2:1.5,y0=lo+2.4,y1=hi+(f?6.5:8.4)
     quad([cx+f-w,y0,F+1.2],[cx+f+w,y0,F+1.2],[cx+f+w,y1,F+1.2],[cx+f-w,y1,F+1.2],f?0xf5ae65:0xffc875)
     quad([cx+f-w,y1,F+1.2],[cx+f+w,y1,F+1.2],[cx+f,y1+2.2,F+1.2],[cx+f,y1+2.2,F+1.2],f?0xf5ae65:0xffc875)
     for(let yy=y0+2.6;yy<y1;yy+=2.6)box(cx+f,yy,F+1.3,w*2,.16,.12,ink)
     box(cx+f,(y0+y1)/2,F+1.3,.14,y1-y0,.12,ink)
   }
   glow(cx,hi+1,F+3,15,0xffc875,.3)
   glow(cx,(lo+hi)/2,F+2,34,0xffa544,.1)
   // one lantern hangs under the crown of the arch, over the drop
   box(cx,spring+rise-2.6,z0,.18,5.2,.18,ink)
   box(cx,spring+rise-6,z0,1.1,1.7,1.1,0xffdb8b)
   box(cx,spring+rise-5,z0,1.5,.25,1.5,br)
   glow(cx,spring+rise-6,z0+1,10,0xff842e,.5)
 }
}

// Enclosed gallery above the terrace. The glass floor is visible from below.
export function gallery({box,quad,glow}){
 const iron=surface(0x0a0911,finish.iron), bronze=surface(0x58332a,finish.bronze), trim=0xae683a
 const rand=randomSequence(191)
 for(const z of [-4,4]){
   for(const [y,h,c] of [[-.8,1.6,iron],[.14,.28,bronze],[.3,.07,trim],[6,.75,iron],[6.5,.2,bronze],[6.64,.07,trim]]){
     box(0,y,z,88,h,.75,c)
   }
   for(let k=-14;k<=14;k++){
     const x=3*k
     box(x,2.96,z,2.88,5.31,.15,rand()>.5?0xcd7535:0x642722)
     for(const i of [-1,0,1])box(x+i,2.96,z+.18,.11,5.3,.18,iron)
     box(x,4.53,z+.2,3,.23,.17,iron)
     box(x+1.5,2.65,z,.44,7.69,1.15,iron)
     box(x+1.5,2.65,z+.59,.08,7.5,.03,bronze)
   }
   for(const s of [-1,1]){
     for(let i=0;i<26;i++){
       const y=k=>-1.56-27*(1-Math.sqrt(Math.max(0,1-(k/26)**2)))
       const p=(k,d)=>[s*1.5*k,y(k)+d,z]
       quad(p(i,0),p(i+1,0),[s*1.5*(i+1),-.7,z],[s*1.5*i,-.7,z],iron)
       for(const j of [0,1,2]){
         const b=(k,d)=>[s*1.5*k,y(k)+d,z+.08]
         quad(b(i,j),b(i+1,j),b(i+1,j+.17),b(i,j+.17),j===0?trim:bronze)
       }
     }
   }
 }
 for(let k=-14;k<=14;k++){
   const x=3*k
   box(x,0,0,3,.3,7.7,iron)
   for(const z of [-1,1]){
     box(x,-.18,z,2.65,.25,1.68,rand()>.42?0xf49945:0x7e3f27)
     box(x,-.36,z,.1,.12,1.72,iron)
   }
   box(x+1.5,-.6,0,.46,1.24,8,iron)
   if(k%3===0){
     box(x,-1.51,0,.68,2.2,.68,bronze)
     box(x,-2.61,0,.6,1.36,.6,0xffdb8b)
     box(x,-3.3,0,.74,.12,.74,iron)
     glow(x,-3.48,0,8,0xff842e,.65)
   }
 }
}
