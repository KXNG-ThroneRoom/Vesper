// r6-eye — billboards of the Board of Hours (Claude, 2026-12-17).
//
// Official notices on the walls the guided circuit, the arrival and the stops look at squarely,
// found by tools/eye-sites.mjs (each wall carries the whole board on one plane, and every board is
// ≥ 10 m from the circuit, the auto-fly legs, the stops, the gondola ropes and the roads). Four kinds:
//   gilt     the upper city: black lacquer, a gold double rule, gold letters; lamps steady.
//   civic    the middle city: a printed bill on a framed board under gooseneck lamps; one lamp in
//            a while dips.
//   shabby   the lower city: torn and pasted over, grimed by the rain; its lamps buzz and drop out.
//   painted  the floor: letters painted straight onto the brick, flaking; no frame, no lamp.
// The slogans and the issuing body ("the Board of Hours") are invented for Vesper. The emblem is an
// original device: an almond eye inside a twelve-mark clock ring, matching the Belfry's eye.
//
// All the lettering is drawn once at boot into one 2048 x 1024 canvas atlas (the Belfry dial takes
// one square of it). Boards, frames and lamps go into src/eye.js's two meshes: no extra draw calls.
// In node (the tests) there is no canvas: the geometry is still built, the atlas is null.
import {CanvasTexture} from 'three'
import {MAT,PART,rgb,v3} from './eye-kit.js'

// p: centre of the board on the wall face; n: outward wall normal (x, z); W: width (m).
export const SITES=[
 {p:[30.64,-28.9,-374.99],n:[0,1],W:13,kind:'civic',text:['THE CITY','KEEPS YOUR HOURS']},
 {p:[45.99,14.59,-51.86],n:[-1,0],W:13,kind:'civic',text:['THE EYE IS','FOR YOUR COMFORT']},
 {p:[-92.49,-68.39,-97.98],n:[1,0],W:13,kind:'civic',text:['STAY IN','THE LIGHT']},
 {p:[-45.96,-35.79,-148.7],n:[.361,-.932],W:13,kind:'civic',text:['EVERY WINDOW','A WITNESS']},
 {p:[141.78,75.45,-354.05],n:[0,-1],W:13,kind:'civic',text:['A CLEAN LIGHT','FEARS NOTHING']},
 {p:[-55.87,-11.56,-449.23],n:[0,1],W:9,kind:'civic',text:['NO ONE','IS FORGOTTEN']}, // 13 m no longer fits the wall
 {p:[77.49,-39.38,-297.8],n:[-1,0],W:13,kind:'shabby',text:['WORK','IS WARMTH']},
 {p:[-121.86,-99.64,-135.48],n:[0,-1],W:13,kind:'shabby',text:['REPORT','IDLE HANDS']},
 {p:[-60.28,-89.61,-154.13],n:[-.932,-.362],W:13,kind:'shabby',text:['WHAT IS HIDDEN','IS OWED']},
 {p:[1.15,-69.48,-223.05],n:[-1,0],W:13,kind:'shabby',text:['YOUR NEIGHBOUR','LISTENS FOR YOU']},
 {p:[185.8,108.72,-449.49],n:[0,1],W:13,kind:'gilt',text:['REST IS A PRIVILEGE','OF ALTITUDE']},
 {p:[202.48,118.34,-205.54],n:[0,-1],W:18,kind:'gilt',text:['GRATITUDE','IS COUNTED']},
 {p:[285.99,137.94,-318.36],n:[-1,0],W:18,kind:'gilt',text:['THE LIFTS RISE','FOR THE DESERVING']},
 {p:[138.34,119.52,-329.58],n:[1,0],W:9,kind:'gilt',text:['KNOW','YOUR LEVEL']},
 {p:[16.67,-317.4,-184],n:[1,0],W:9,kind:'painted',text:['SLEEP WHERE','YOU ARE PERMITTED']},
 {p:[77.49,-301.75,-338],n:[-1,0],W:9,kind:'painted',text:['DARKNESS IS','A CONFESSION']},
 {p:[-206.66,-308,-197],n:[.932,.362],W:9,kind:'painted',text:['REPORT','IDLE HANDS']},
 {p:[-107.99,-299,-141],n:[1,0],W:9,kind:'shabby',text:['WORK','IS WARMTH']},
 // r6-eye follow-up (tools/eye-sites2.mjs): three great boards the circuit flies straight at, two of
 // them on the Belfry's patrol (PATROL 'board-expected' and 'board-unrecorded' in src/eye.js), and
 // two official notices for Accord Square, on the tower face behind the Sterling Reserve.
 {p:[0,40,22.22],n:[0,-1],W:30,kind:'civic',text:['YOU WERE','EXPECTED']},
 {p:[131.02,97.15,-144.44],n:[0,-1],W:30,kind:'gilt',text:['NOTHING YOU DO','GOES UNRECORDED']},
 {p:[60.6,60,-74.41],n:[0,-1],W:26,kind:'civic',text:['LOOK UP','AND BE SEEN']},
 {p:[269.37,141.47,-553.49],n:[0,1],W:18,kind:'gilt',text:['ACCORD IS','ITS OWN REWARD']},
 {p:[234.53,112,-553.49],n:[0,1],W:14,kind:'gilt',text:['YOUR DEBTS ARE','HELD IN TRUST']},
]
const KIND={gilt:0,civic:1,shabby:2,painted:3}
const ASPECT=403/164 // the atlas slot; every board is drawn at this shape

// One flicker for a board's face, its bulbs and its halos (seed: integer, style: KIND).
export const FLICKER_GLSL=`
 #ifndef VESPER_FLICKER
 #define VESPER_FLICKER 1
 float vesperFlicker(float seed,float style,float t){
  float h=fract(sin(seed*12.9898+3.1)*43758.5453);
  if(style<.5)return .92+.08*sin(t*.7+h*6.);
  if(style<1.5){float s=floor(t*1.3+h*40.);float d=fract(sin(s*78.233+seed)*43758.5453);
   return d>.96?.35+.3*sin(t*60.):1.;}
  // shabby: long dead spells, a stutter coming back, mains buzz
  float s=floor(t*.45+h*17.),d=fract(sin(s*41.7+seed*3.3)*43758.5453);
  float on=d>.28?1.:0.;
  float st=fract(t*.45+h*17.);
  float stutter=st<.06?step(.5,fract(sin(floor(t*24.)*9.1+seed)*4375.85)):1.;
  if(h>.82)on*=step(.55,fract(sin(floor(t*3.)*19.7+seed)*4375.85)); // one or two are failing outright
  return on*stutter*(.82+.18*sin(t*314.+h*9.));
 }
 #endif
`

// ── the atlas ────────────────────────────────────────────────────────────────────────────────
const AW=2048,AH=1024,COLS=5,ROWS=6,PX=AW/COLS,PY=AH/ROWS,SW=403,SH=164
function slotXY(i){ // board i; col 0 rows 0-1 belong to the dial
 const k=i+2,c=k%COLS===0?0:k%COLS,r=Math.floor(k/COLS)
 // fill row-major but skip (0,0) and (0,1)
 let idx=-1
 for(let rr=0;rr<ROWS;rr++)for(let cc=0;cc<COLS;cc++){if(cc===0&&rr<2)continue;if(++idx===i)return [Math.round(cc*PX)+3,Math.round(rr*PY)+3]}
 return [0,0]
}
const uvRect=(x,y,w,h)=>[x/AW,1-(y+h)/AH,(x+w)/AW,1-y/AH]

export function makeAtlas(){
 const dial=[3,3,Math.round(2*PY)-6,Math.round(2*PY)-6]
 const rect=k=>k==='dial'?uvRect(...dial):uvRect(...slotXY(k),SW,SH)
 const out={texture:null,slot:[SW/AW,SH/AH],rect}
 if(typeof document==='undefined')return out
 const t0=performance.now()
 const cv=document.createElement('canvas');cv.width=AW;cv.height=AH
 const g=cv.getContext('2d')
 g.fillStyle='#000';g.fillRect(0,0,AW,AH)
 drawDial(g,...dial)
 SITES.forEach((s,i)=>{const [x,y]=slotXY(i);g.save();g.beginPath();g.rect(x,y,SW,SH);g.clip();drawBoard(g,x,y,SW,SH,s,i);g.restore()})
 out.texture=new CanvasTexture(cv);out.texture.anisotropy=4
 makeAtlas.ms=performance.now()-t0
 return out
}

const SANS="'Futura','Avenir Next Condensed','Gill Sans','Arial Narrow','Helvetica Neue',sans-serif"
const SERIF="'Didot','Bodoni 72','Bodoni MT','Playfair Display','Georgia',serif"
function rng(seed){let s=seed*2654435761>>>0||1;return()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5>>>0)/4294967296)}
// Fit lines into a box: the largest size at which every line fits the width and all fit the height.
function fit(g,lines,font,w,h,lead=1.02,track=0){
 let size=h/lines.length/lead
 for(let k=0;k<30;k++){g.font=font(size);const wide=Math.max(...lines.map(l=>g.measureText(l).width+track*size*l.length));if(wide<=w)break;size*=.95}
 return size
}
function spaced(g,text,x,y,track){ // centred, with letter spacing
 const ws=[...text].map(ch=>g.measureText(ch).width),tw=ws.reduce((a,b)=>a+b,0)+track*(text.length-1)
 let cx=x-tw/2
 ;[...text].forEach((ch,i)=>{g.fillText(ch,cx+ws[i]/2,y);cx+=ws[i]+track})
}
// The device: an almond eye in a ring of twelve marks.
function emblem(g,x,y,r,ink,glow){
 g.save();g.translate(x,y);g.strokeStyle=ink;g.fillStyle=ink;g.lineWidth=r*.07
 g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke()
 for(let k=0;k<12;k++){const a=k/12*Math.PI*2,l=k%3===0?.2:.11;g.beginPath();g.moveTo(Math.cos(a)*r*(1-l),Math.sin(a)*r*(1-l));g.lineTo(Math.cos(a)*r*.98,Math.sin(a)*r*.98);g.stroke()}
 const w=r*.66,hh=r*.36
 g.beginPath();g.moveTo(-w,0);g.quadraticCurveTo(0,-hh*1.9,w,0);g.quadraticCurveTo(0,hh*1.9,-w,0);g.closePath();g.lineWidth=r*.06;g.stroke()
 g.beginPath();g.arc(0,0,hh*.78,0,Math.PI*2);g.fill()
 g.fillStyle=glow;g.beginPath();g.arc(0,0,hh*.28,0,Math.PI*2);g.fill()
 for(let k=0;k<5;k++){const a=-Math.PI/2+(k-2)*.32;g.beginPath();g.moveTo(Math.cos(a)*hh*1.15,Math.sin(a)*hh*1.15);g.lineTo(Math.cos(a)*hh*1.6,Math.sin(a)*hh*1.6);g.lineWidth=r*.045;g.stroke()}
 g.restore()
}
function grain(g,x,y,w,h,rnd,n,col,size){g.fillStyle=col;for(let i=0;i<n;i++)g.fillRect(x+rnd()*w,y+rnd()*h,size*rnd()+.5,size*rnd()+.5)}
function streaks(g,x,y,w,h,rnd,n,alpha){
 for(let i=0;i<n;i++){const sx=x+rnd()*w,len=h*(.25+.75*rnd()),sw=1+rnd()*5
  const gr=g.createLinearGradient(0,y,0,y+len);gr.addColorStop(0,`rgba(20,14,8,${alpha*rnd()})`);gr.addColorStop(1,'rgba(20,14,8,0)')
  g.fillStyle=gr;g.fillRect(sx,y,sw,len)}
}

function drawBoard(g,x,y,w,h,s,i){
 const rnd=rng(i*31+7),[l1,l2]=s.text
 g.textAlign='center';g.textBaseline='middle'
 if(s.kind==='gilt'){
  const bg=g.createLinearGradient(0,y,0,y+h);bg.addColorStop(0,'#2a1116');bg.addColorStop(1,'#12080b')
  g.fillStyle=bg;g.fillRect(x,y,w,h)
  const gold=g.createLinearGradient(0,y,0,y+h);gold.addColorStop(0,'#f3d58a');gold.addColorStop(.5,'#c08f3c');gold.addColorStop(1,'#e8c070')
  g.strokeStyle=gold;g.lineWidth=4;g.strokeRect(x+7,y+7,w-14,h-14);g.lineWidth=1.5;g.strokeRect(x+14,y+14,w-28,h-28)
  for(const [cx,cy,sx,sy] of[[x+14,y+14,1,1],[x+w-14,y+14,-1,1],[x+14,y+h-14,1,-1],[x+w-14,y+h-14,-1,-1]]){g.fillStyle=gold;g.fillRect(cx,cy,sx*12,sy*3);g.fillRect(cx,cy,sx*3,sy*12)}
  emblem(g,x+h*.42,y+h*.5,h*.26,'#d8ad58','#fff3c8')
  const tx=x+h*.78+(w-h*.78-20)/2,tw=w-h*.78-30
  g.fillStyle=gold
  const sz=fit(g,[l1,l2],z=>`600 ${z}px ${SERIF}`,tw,h*.66,1.05,.03)
  g.font=`600 ${sz}px ${SERIF}`
  spaced(g,l1,tx,y+h*.34,sz*.03);spaced(g,l2,tx,y+h*.34+sz*1.05,sz*.03)
  g.font=`500 ${h*.065}px ${SERIF}`;spaced(g,'THE BOARD OF HOURS',tx,y+h*.86,h*.02)
  return
 }
 if(s.kind==='civic'||s.kind==='shabby'){
  const shab=s.kind==='shabby'
  // the bill
  g.fillStyle=shab?'#b5a582':'#dcd0b2';g.fillRect(x,y,w,h)
  grain(g,x,y,w,h,rnd,900,shab?'rgba(60,45,25,.18)':'rgba(90,70,40,.08)',2)
  g.fillStyle=shab?'#6a1a14':'#8a1f17';g.fillRect(x,y,w,h*.2)
  g.fillStyle=shab?'#c8b898':'#efe6cc';g.font=`700 ${h*.12}px ${SANS}`;spaced(g,shab?'BY ORDER':'PUBLIC NOTICE',x+w/2,y+h*.105,h*.04)
  emblem(g,x+w-h*.33,y+h*.6,h*.24,'#1a1210','#a8261c')
  const tw=w-h*.75,tx=x+12+tw/2
  const sz=fit(g,[l1,l2],z=>`800 ${z}px ${SANS}`,tw,h*.6,1.0,.02)
  g.font=`800 ${sz}px ${SANS}`;g.fillStyle='#16100c'
  spaced(g,l1,tx,y+h*.24+sz*.55,sz*.02);g.fillStyle=shab?'#16100c':'#7a1a12';spaced(g,l2,tx,y+h*.24+sz*1.55,sz*.02)
  g.fillStyle='#3a2a1c';g.font=`600 ${h*.055}px ${SANS}`;spaced(g,'ISSUED BY THE BOARD OF HOURS  ·  DEFACEMENT IS NOTED',x+w*.45,y+h*.93,h*.006)
  if(shab){
   // torn away to an older bill and to the bare board; a newer scrap pasted over a corner
   for(let k=0;k<7;k++){
    const cx=x+rnd()*w,cy=rnd()<.5?y+rnd()*h*.3:y+h*(.7+rnd()*.3),R=h*(.08+.16*rnd())
    g.fillStyle=rnd()<.5?'#2b231c':'#6f7a6a'
    g.beginPath();for(let j=0;j<9;j++){const a=j/9*Math.PI*2,rr=R*(.5+.7*rnd());g.lineTo(cx+Math.cos(a)*rr*1.6,cy+Math.sin(a)*rr)}g.closePath();g.fill()
    g.strokeStyle='rgba(240,230,205,.5)';g.lineWidth=1;g.stroke()
   }
   g.save();g.translate(x+w*.12,y+h*.82);g.rotate(-.12);g.fillStyle='#cdbf9c';g.fillRect(-w*.12,-h*.14,w*.26,h*.26)
   g.fillStyle='#2a1a12';g.font=`700 ${h*.07}px ${SANS}`;g.fillText('LIFTS: PASS',0,-h*.04);g.fillText('REQUIRED',0,h*.05);g.restore()
   streaks(g,x,y,w,h,rnd,26,.55)
   const vg=g.createRadialGradient(x+w/2,y+h/2,h*.3,x+w/2,y+h/2,w*.7);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(25,15,5,.55)')
   g.fillStyle=vg;g.fillRect(x,y,w,h)
  }else{
   streaks(g,x,y,w,h,rnd,8,.18)
  }
  return
 }
 // painted on the brick: transparent ground, letters and a band in flaking paint
 g.clearRect(x,y,w,h)
 g.fillStyle='rgba(120,40,28,.95)';g.fillRect(x+6,y+h*.08,w-12,h*.84)
 g.fillStyle='rgba(214,200,168,1)'
 const sz=fit(g,[l1,l2],z=>`800 ${z}px ${SANS}`,w-40,h*.66,1.04,.03)
 g.font=`800 ${sz}px ${SANS}`
 spaced(g,l1,x+w/2,y+h*.5-sz*.52,sz*.03);spaced(g,l2,x+w/2,y+h*.5+sz*.52,sz*.03)
 g.strokeStyle='rgba(214,200,168,1)';g.lineWidth=3;g.strokeRect(x+14,y+h*.13,w-28,h*.74)
 // flaking: knock holes out of the paint
 g.globalCompositeOperation='destination-out'
 for(let k=0;k<420;k++){const r=1+rnd()*rnd()*9;g.beginPath();g.ellipse(x+rnd()*w,y+rnd()*h,r*1.6,r,rnd()*3,0,Math.PI*2);g.fill()}
 streaks(g,x,y,w,h,rnd,30,.9)
 g.globalCompositeOperation='source-over'
}

function drawDial(g,x,y,w,h){
 const cx=x+w/2,cy=y+h/2,r=w/2
 const bg=g.createRadialGradient(cx,cy,r*.1,cx,cy,r);bg.addColorStop(0,'#fff6dc');bg.addColorStop(.7,'#efe0b8');bg.addColorStop(1,'#d8c18c')
 g.fillStyle=bg;g.fillRect(x,y,w,h)
 // radial striation, like an iris
 for(let k=0;k<180;k++){const a=k/180*Math.PI*2;g.strokeStyle=`rgba(150,110,50,${.05+.06*((k*7)%5)/5})`;g.lineWidth=1
  g.beginPath();g.moveTo(cx+Math.cos(a)*r*.36,cy+Math.sin(a)*r*.36);g.lineTo(cx+Math.cos(a)*r*.72,cy+Math.sin(a)*r*.72);g.stroke()}
 g.strokeStyle='#3a2a18';g.lineWidth=r*.012
 for(const rr of[.73,.95,.985])g.beginPath(),g.arc(cx,cy,r*rr,0,Math.PI*2),g.stroke()
 // minute track and Roman hours
 for(let k=0;k<60;k++){const a=k/60*Math.PI*2-Math.PI/2,l=k%5?.03:.06;g.lineWidth=k%5?r*.008:r*.016
  g.beginPath();g.moveTo(cx+Math.cos(a)*r*(.95-l),cy+Math.sin(a)*r*(.95-l));g.lineTo(cx+Math.cos(a)*r*.95,cy+Math.sin(a)*r*.95);g.stroke()}
 const RN=['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI']
 g.fillStyle='#24180e';g.textAlign='center';g.textBaseline='middle';g.font=`600 ${r*.13}px ${SERIF}`
 RN.forEach((n,k)=>{const a=k/12*Math.PI*2-Math.PI/2;g.save();g.translate(cx+Math.cos(a)*r*.83,cy+Math.sin(a)*r*.83);g.rotate(a+Math.PI/2);g.fillText(n,0,0);g.restore()})
 // the inscription ring inside the hours
 const text='EVERY HOUR IS SEEN  ·  EVERY HOUR IS KEPT  ·  '
 g.font=`600 ${r*.05}px ${SERIF}`;g.fillStyle='#4a3420'
 ;[...text].forEach((ch,k)=>{const a=k/text.length*Math.PI*2-Math.PI/2;g.save();g.translate(cx+Math.cos(a)*r*.665,cy+Math.sin(a)*r*.665);g.rotate(a+Math.PI/2);g.fillText(ch,0,0);g.restore()})
}

// ── geometry ─────────────────────────────────────────────────────────────────────────────────
export function billboards(W,S,atlas){
 const FRAME={gilt:rgb(0x9c7434),civic:rgb(0x1e1c1e),shabby:rgb(0x2b2119)}
 SITES.forEach((s,i)=>{
  const k=KIND[s.kind],n=[s.n[0],0,s.n[1]],t=[s.n[1],0,-s.n[0]],up=[0,1,0] // t: the viewer's right
  const H=s.W/ASPECT,off=s.kind==='painted'?.12:1.5,sc=Math.max(1,s.W/16) // sc: great boards get heavier frames and lamps
  const c=v3.add(s.p,v3.mul(n,off))
  const P=(u,v,o=0)=>v3.add(v3.add(v3.add(c,v3.mul(t,u)),v3.mul(up,v)),v3.mul(n,o))
  const [u0,v0,u1,v1]=atlas.rect(i)
  // the face; its local corner of the atlas rides in pivot so the shader knows where it is on the board
  W.with({part:PART.still,mat:MAT.board,tint:[1,1,1],seed:i,flag:k,pivot:[u0,v0,0]},()=>{
   const a=P(-s.W/2,-H/2),b=P(s.W/2,-H/2),cc=P(s.W/2,H/2),d=P(-s.W/2,H/2)
   W.quad(a,b,cc,d,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]])
  })
  if(s.kind==='painted')return
  // frame, backing rails and brackets to the wall
  W.with({part:PART.still,mat:s.kind==='gilt'?MAT.brass:MAT.frame,tint:FRAME[s.kind],seed:i},()=>{
   const fw=(s.kind==='gilt'?.42:.3)*sc
   W.box(P(0,H/2+fw/2,0),[s.W/2+fw,fw/2,.16],t,up,n)
   W.box(P(0,-H/2-fw/2,0),[s.W/2+fw,fw/2,.16],t,up,n)
   for(const sx of[-1,1])W.box(P(sx*(s.W/2+fw/2),0,0),[fw/2,H/2,.16],t,up,n)
   W.box(P(0,0,-.45),[s.W/2,H/2,.12],t,up,n)                  // the backing panel
   // stood 1.5 m off the wall, clear of the piers' metal fins (0.9 m, src/details.js); rails back to the wall
   for(const u of[-s.W*.36,0,s.W*.36])W.box(P(u,0,-(off+.45)/2),[.14*sc,H/2+.2,(off-.45)/2],t,up,n)
   if(s.kind==='gilt'){ // a stepped Deco crest
    W.box(P(0,H/2+fw+.35*sc,0),[s.W*.18,.35*sc,.12*sc],t,up,n)
    W.box(P(0,H/2+fw+.9*sc,0),[s.W*.08,.25*sc,.1*sc],t,up,n)
   }
  })
  // gooseneck lamps over the top edge, aimed back at the face
  const lamps=Math.max(2,Math.round(s.W/4.5)),lampCol=s.kind==='gilt'?[1,.86,.62]:s.kind==='civic'?[1,.8,.56]:[1,.7,.42]
  for(let j=0;j<lamps;j++){
   const u=(j+.5)/lamps*s.W-s.W/2,root=P(u,H/2+.15*sc,0),head=P(u,H/2+.65*sc,1.5*sc)
   W.with({part:PART.still,mat:MAT.cowl,tint:FRAME[s.kind],seed:i},()=>{W.bar(root,P(u,H/2+.75*sc,.4*sc),.09*sc);W.bar(P(u,H/2+.75*sc,.4*sc),head,.09*sc);W.box(head,[.28*sc,.14*sc,.22*sc],t,up,n)})
   W.with({part:PART.still,mat:MAT.bulb,tint:lampCol,seed:i,flag:1+k},()=>W.box(v3.add(head,[0,-.15*sc,0]),[.18*sc,.04*sc,.13*sc],t,up,n))
   S.halo(v3.add(head,v3.add([0,-.35*sc,0],v3.mul(n,-.2*sc))),1.4+s.W*.04,lampCol,3,i,k)
  }
 })
 return SITES.length
}
