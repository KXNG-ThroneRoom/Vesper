// District atlas (Atlas team, 2026-12-15). Ink night map: plan (north up) plus a height
// rail so stacked places read clearly. Selecting a place sets a course. Flight stays
// manual. World supplies collision-clear stops (src/stops.js); the catalog below marks
// existing landmarks, which are approximate sights rather than guaranteed fly-to points.
import {district,circuit,rail} from './district.js'

const CATALOG=[
 {id:'home',name:'The Terrace',tag:'home',point:[0,0,-10],note:'Where every glide begins. R brings you home.'},
 {id:'station',name:'Meridian Station',tag:'station',point:[-10,-36,-34],note:'Beneath the terrace, where the express pulls in.'},
 {id:'gardens',name:'Hanging Gardens',tag:'gardens',point:[17,140,-26],note:'Terraced green high above the terrace.'},
 {id:'cinema',name:'The Lyric',tag:'cinema',point:district.lyric,note:'The picture palace east of the terrace.'},
 {id:'club',name:'The Oriole',tag:'club',point:district.club,note:'Jazz in the lit rooms above the Crescent.'},
 {id:'crescent',name:'The Crescent',tag:'avenue',point:[174,11,-262],note:'Elevated avenue ringing a round plaza.'},
 {id:'hollow',name:'The Hollow',tag:'tiers',point:[174,-46,-262],note:'Dwellings grown into the pier under the Crescent.'},
 {id:'belfry',name:'The Belfry',tag:'belfry',point:[31,40,-386],note:'The bell tower at the north edge.'},
 {id:'market',name:'Switchback Market',tag:'market',point:district.market,note:'Stalls on the stair streets below the rail.'},
 {id:'arch',name:'The Great Arch',tag:'arch',point:[-93,-147,-184],note:'The deep span west of the market.'},
 {id:'ground',name:'Old Quarter',tag:'ground',point:[4,-310,-49],look:[0,-323,-82],note:'Street level. The wet cobbles at the very bottom.'}
]
export function mergePlaces(stops=[]){
 const out=CATALOG.map(p=>({...p,kind:'landmark',reach:38}))
 for(const s of stops){
  if(!s||!Array.isArray(s.point)||s.point.length<3||!s.point.every(Number.isFinite))continue
  const place={id:String(s.id??s.name),name:String(s.name||s.id||'Stop'),tag:'stop',point:s.point.slice(0,3),look:s.look,note:s.note?String(s.note):'',kind:'stop',reach:22}
  const i=out.findIndex(p=>p.id===place.id)
  if(i>=0)out[i]={...out[i],...place,tag:out[i].tag}
  else out.push(place)
 }
 return out
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const INK='#0a0d13',IVORY='#efe6d2',AMBER='#e8a54b',BRASS='#a88a5a',DIM='rgba(239,230,210,.16)'
const shade=y=>y>60?IVORY:y>-60?AMBER:BRASS
export function short(name,n=22){return name.length>n?name.slice(0,n-1)+'…':name}

// Guidance text, pure for tests: bearing relative to heading (+ = left), vertical and words.
export function guidance(place,pose){
 const [x,y,z]=place.point,dx=x-pose.x,dy=y-pose.y,dz=z-pose.z
 const flat=Math.hypot(dx,dz),dist=Math.hypot(flat,dy)
 const rel=wrap(Math.atan2(-dx,-dz)-pose.yaw)
 const a=Math.abs(rel)
 const turn=flat<18?'overhead':a<.3?'ahead':a>2.5?'behind you':(rel>0?'bear left':'bear right')
 const steep=Math.abs(dy)>Math.max(14,flat*.18)
 const vertical=!steep?'level':dy>0?'above':'below'
 const hint=!steep?'':dy>0?'climb · hold E':'sink · hold Q'
 return {rel,dist,dy,flat,turn,vertical,hint,arrived:dist<place.reach}
}

// Altitude bands (fixatlas, 2026-12-15): the list, plan labels and height rail all group
// places by these. Ordered high to low; lo is inclusive.
export const BANDS=[
 {id:'clouds',name:'Above the Clouds',lo:400,range:'400 m +'},
 {id:'upper',name:'The Upper Reach',lo:150,range:'150 – 400 m'},
 {id:'city',name:'The City',lo:-60,range:'−60 – 150 m'},
 {id:'market',name:'The Market',lo:-200,range:'−200 – −60 m'},
 {id:'depths',name:'The Depths',lo:-Infinity,range:'below −200 m'}
]
export const bandOf=y=>BANDS.find(b=>y>=b.lo)
// Band order, then highest first within a band (stable for equal heights).
export function byBand(places){return places.map((p,i)=>[p,i]).sort((a,b)=>b[0].point[1]-a[0].point[1]||a[1]-b[1]).map(a=>a[0])}
const alt=y=>(y>=0?'+':'−')+Math.abs(Math.round(y))+' m'

export function createAtlas({blocks=[],path=()=>[],root,places,pose,onOpen,onClose,onSelect}){
 let open=false,target=null,hover=null,focus=0,timer=0
 const order=byBand(places)
 root.innerHTML=`<div class="atlas-card" role="dialog" aria-modal="true" aria-labelledby="atlas-title">
 <header><h2 id="atlas-title">Vesper <span>District Atlas</span></h2><button class="atlas-x" aria-label="Close atlas (Escape)">Close</button></header>
 <div class="atlas-body"><figure class="atlas-plan"><canvas aria-hidden="true"></canvas><figcaption>North up · Dots trace Night flight. Choose a stop, then steer or tap Auto fly.</figcaption></figure>
 <figure class="atlas-rail"><canvas aria-hidden="true"></canvas><figcaption>Height</figcaption></figure>
 <ol class="atlas-list" aria-label="Choose a destination"></ol></div>
 <footer><span>↑ ↓ choose · ← → band · Enter set course · X clear · Tab, L or Esc close</span><button class="atlas-clear">Clear course</button></footer></div>`
 const card=root.querySelector('.atlas-card'),[plan,height]=root.querySelectorAll('canvas'),list=root.querySelector('.atlas-list')
 root.querySelector('.atlas-x').onclick=()=>close()
 root.querySelector('.atlas-clear').onclick=()=>{clear();draw()}
 root.onpointerdown=e=>{if(e.target===root)close()}
 let buttons=[]
 // The band being read: what is hovered or focused, else the course, else your height.
 const active=()=>bandOf((hover||target)?.point[1]??pose().y)
 function rows(){
  list.innerHTML='';buttons=[]
  const me=pose(),here=bandOf(me.y)
  for(const band of BANDS){
   const members=order.filter(p=>bandOf(p.point[1])===band)
   if(!members.length&&band!==here)continue
   const li=document.createElement('li'),h=document.createElement('h3'),ol=document.createElement('ol')
   li.className='band';li.dataset.band=band.id
   if(band===here)li.dataset.here=''
   h.id='band-'+band.id
   h.innerHTML=`<em aria-hidden="true"></em><span></span><s aria-hidden="true"></s><small></small>`
   h.querySelector('span').textContent=band.name
   h.querySelector('small').textContent=band===here?'you '+alt(me.y):band.range
   ol.setAttribute('aria-labelledby',h.id)
   for(const p of members){
    const row=document.createElement('li'),b=document.createElement('button'),y=Math.round(p.point[1])
    b.innerHTML=`<i style="background:${shade(y)}"></i><b></b><small>${alt(y)}</small>`
    b.querySelector('b').textContent=short(p.name,28)
    b.title=p.name+(p.note?' — '+p.note:'')
    b.dataset.id=p.id
    if(target===p)b.setAttribute('aria-current','true')
    const i=buttons.length
    b.onclick=()=>select(p)
    b.onfocus=()=>{focus=i;hover=p;mark();draw()}
    b.onpointerenter=()=>{hover=p;mark();draw()}
    row.append(b);ol.append(row);buttons.push(b)
   }
   li.append(h,ol);list.append(li)
  }
 }
 function mark(){const a=active().id;for(const el of list.children)el.classList.toggle('on',el.dataset.band===a)}
 function go(i,block='nearest'){
  focus=(i+buttons.length)%buttons.length
  const b=buttons[focus];b.focus({preventScroll:true});b.scrollIntoView({block})
 }
 // Plan projection fitted to every place plus the player, north (-z) up.
 function frame(w,h,pts){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const [x,,z] of pts){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
  const pad=Math.max(28,Math.min(w,h)*.1),s=Math.min((w-2*pad)/Math.max(60,x1-x0),(h-2*pad)/Math.max(60,z1-z0))
  const ox=(w-(x1-x0)*s)/2-x0*s,oz=(h-(z1-z0)*s)/2-z0*s
  return (x,z)=>[ox+x*s,oz+z*s]
 }
 function size(c){
  const r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1)
  const w=Math.max(10,Math.round(r.width)),h=Math.max(10,Math.round(r.height))
  if(c.width!==w*d||c.height!==h*d){c.width=w*d;c.height=h*d}
  const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.letterSpacing='0px';return [g,w,h]
 }
 const font=(px,w=400)=>`${w} ${px}px "Optima","Avenir Next Condensed","Gill Sans",system-ui,sans-serif`
 let project=null,me=null
 function drawPlan(){
  const [g,w,h]=size(plan);me=pose()
  const pts=places.map(p=>p.point).concat([[me.x,0,me.z]])
  const P=project=frame(w,h,pts),band=active(),small=w<320
  g.fillStyle=INK;g.fillRect(0,0,w,h)
  // Deco frame: double hairline with stepped corners.
  g.strokeStyle=BRASS;g.lineWidth=.8;g.strokeRect(6.5,6.5,w-13,h-13);g.globalAlpha=.45;g.strokeRect(10.5,10.5,w-21,h-21);g.globalAlpha=1
  g.save();g.beginPath();g.rect(11,11,w-22,h-22);g.clip()
  // High contrast marks towers at the selected height. Other roofs recede.
  const level=(target||hover)?.point[1]??me.y
  g.lineWidth=.75
  for(const solid of [false,true]){
   for(const [x,y,z,ux,,uz,,,,vx,,vz,sx,sy,sz] of blocks){
    if((Math.abs(level-y)<sy)!==solid)continue
    g.fillStyle=solid?'#29353e':'#15212b'
    g.strokeStyle=solid?'#596064':'#323c43'
    g.beginPath()
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     g.lineTo(...P(x+i*ux*sx+j*vx*sz,z+i*uz*sx+j*vz*sz))
    }
    g.closePath();g.fill();g.stroke()
   }
  }
  // 50 m grid.
  g.strokeStyle='rgba(168,138,90,.10)';g.lineWidth=1
  for(let v=-600;v<=600;v+=50){let [a]=P(v,0);g.beginPath();g.moveTo(a,12);g.lineTo(a,h-12);g.stroke();[,a]=P(0,v);g.beginPath();g.moveTo(12,a);g.lineTo(w-12,a);g.stroke()}
  // Areas: the Crescent ring and the Old Quarter footprint, ivory wash.
  const [cx,cz]=P(174,-262),[ex]=P(174+34,0),r=Math.abs(ex-cx)
  g.fillStyle='rgba(239,230,210,.05)';g.strokeStyle='rgba(239,230,210,.35)';g.beginPath();g.arc(cx,cz,r,0,7);g.fill();g.stroke()
  g.beginPath();g.arc(cx,cz,r*.55,0,7);g.setLineDash([2,3]);g.stroke();g.setLineDash([])
  // The viaduct: a brass double line through the rail origin.
  const t=rail.turn,dx=Math.cos(t),dz=-Math.sin(t),[ox,,oz]=rail.origin
  g.strokeStyle=BRASS;g.lineWidth=1
  for(const o of [-2.5,2.5]){const a=P(ox-dx*300-dz*o,oz-dz*300+dx*o),b=P(ox+dx*300-dz*o,oz+dz*300+dx*o);g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}
  g.fillStyle=BRASS;g.font=font(9,500);const vl=P(ox+dx*150,oz+dz*150);if(!small&&vl[0]+79<w)g.fillText('V I A D U C T',vl[0]+4,vl[1]-5)
  // Lamp lane: the authored circuit through known open air.
  g.strokeStyle='rgba(232,165,75,.42)';g.setLineDash([1,4]);g.lineWidth=1.4;g.beginPath()
  circuit.forEach(([x,,z],i)=>{const [a,b]=P(x,z);i?g.lineTo(a,b):g.moveTo(a,b)});g.closePath();g.stroke();g.setLineDash([])
  // Course: the same turn points that guide the glider.
  if(target){
   const [a,b]=P(me.x,me.z),[c,d]=P(target.point[0],target.point[2])
   g.strokeStyle='rgba(239,230,210,.5)';g.setLineDash([6,5]);g.lineWidth=.8;g.beginPath();g.moveTo(a,b)
   const legs=path()
   if(legs.length){g.strokeStyle=AMBER;g.lineWidth=1.6;for(const [x,,z] of legs)g.lineTo(...P(x,z))}
   else g.lineTo(c,d)
   g.stroke();g.setLineDash([])
   g.strokeStyle=AMBER;g.lineWidth=1.2;g.beginPath();g.arc(c,d,10,0,7);g.stroke();g.beginPath();g.arc(c,d,14,0,7);g.globalAlpha=.4;g.stroke();g.globalAlpha=1
  }
  g.restore()
  // Declutter: only the band being read is named; every other place is a quiet dot.
  const named=places.filter(p=>p===target||p===hover||bandOf(p.point[1])===band)
  // Named places stacked in plan (within 12 px) share one label led by the highest; the
  // rest are named underneath with their depth, so "above / below" reads in plan too.
  const under=new Map(),led=new Set()
  for(const p of named){
   const [a,b]=P(p.point[0],p.point[2])
   const top=named.filter(q=>{const [c,d]=P(q.point[0],q.point[2]);return (a-c)**2+(b-d)**2<144}).sort((q,r)=>r.point[1]-q.point[1])
   if(top[0]!==p){led.add(p);continue}
   if(top.length>1)under.set(p,top.slice(1))
  }
  // Quiet dots first, so named marks sit on top.
  for(const p of places){
   if(named.includes(p))continue
   const [a,b]=P(p.point[0],p.point[2])
   g.fillStyle=shade(p.point[1]);g.globalAlpha=.42;g.beginPath();g.arc(a,b,2,0,7);g.fill()
  }
  g.globalAlpha=1
  // Player: reserve the space of the YOU mark first, and the band legend.
  const [pa,pb]=P(me.x,me.z),boxes=[[pa-10,pb-12,44,26],[12,12,small?130:190,28]]
  const hot=p=>p===target||p===hover
  const pick=[...named].sort((p,q)=>hot(q)-hot(p)||(q.kind==='stop')-(p.kind==='stop'))
  for(const p of pick){
   const [x,y,z]=p.point,[a,b]=P(x,z),col=shade(y),on=hot(p)
   const stalk=Math.max(-14,Math.min(14,y/22))
   g.strokeStyle=col;g.globalAlpha=.55;g.beginPath();g.moveTo(a,b);g.lineTo(a,b-stalk);g.stroke();g.globalAlpha=1
   g.fillStyle=col;g.beginPath()
   if(p.kind==='stop'){g.moveTo(a,b-stalk-4);g.lineTo(a+4,b-stalk);g.lineTo(a,b-stalk+4);g.lineTo(a-4,b-stalk)}else g.arc(a,b-stalk,on?4:3,0,7)
   g.fill()
   if(on){g.strokeStyle=AMBER;g.lineWidth=1;g.beginPath();g.arc(a,b-stalk,7,0,7);g.stroke()}
   if(led.has(p)&&!on)continue
   const fs=small?(on?11:10):(on?12:11)
   const below=under.get(p)||[]
   const label=short(p.name,on?30:small?16:20).toUpperCase(),sub=alt(y)+(small?'':below.map(q=>'  ▾ '+short(q.name,16)+' '+Math.round(q.point[1])).join(''))
   g.font=font(9);const aw=g.measureText(sub).width;g.font=font(fs,on?600:400)
   const tw=Math.max(g.measureText(label).width,aw,26)
   for(const [qx,qy] of [[8,-2],[-8-tw,-2],[-tw/2,-12],[-tw/2,18],[8,12],[-8-tw,12]]){
    const bx=a+qx,by=b-stalk+qy-10,box=[bx-2,by-1,tw+4,24]
    if(bx<14||bx+tw>w-14||by<14||by+22>h-14)continue
    if(boxes.some(o=>box[0]<o[0]+o[2]&&o[0]<box[0]+box[2]&&box[1]<o[1]+o[3]&&o[1]<box[1]+box[3]))continue
    boxes.push(box)
    g.font=font(fs,on?600:400);g.fillStyle=on?IVORY:'rgba(239,230,210,.84)';g.fillText(label,bx,by+10)
    g.font=font(9);g.fillStyle=col;g.fillText(sub,bx,by+21);break
   }
  }
  // Player: ivory chevron with heading.
  const a=pa,b=pb
  g.save();g.translate(a,b);g.rotate(-me.yaw)
  g.fillStyle=IVORY;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(0,-9);g.lineTo(6,6);g.lineTo(0,3);g.lineTo(-6,6);g.closePath();g.stroke();g.fill();g.restore()
  g.fillStyle=IVORY;g.font=font(9,600);g.fillText('YOU',a+9,b+12)
  // Band legend: which height the names belong to.
  g.fillStyle='rgba(10,13,19,.78)';g.fillRect(12,12,small?130:190,28)
  g.fillStyle=AMBER;g.beginPath();g.moveTo(22,21);g.lineTo(25,24);g.lineTo(22,27);g.lineTo(19,24);g.fill()
  g.letterSpacing='1.6px';g.font=font(9,600);g.fillStyle=IVORY;g.fillText(band.name.toUpperCase(),31,27.5)
  g.letterSpacing='0px';g.font=font(8.5);g.fillStyle=BRASS;g.fillText(band.range+(small?'':' · names shown'),31,37.5)
  // Compass.
  g.fillStyle=BRASS;g.font=font(10,600);g.textAlign='center';g.fillText('N',w-26,30);g.beginPath();g.moveTo(w-26,34);g.lineTo(w-22,46);g.lineTo(w-30,46);g.fill();g.textAlign='left'
 }
 function drawRail(){
  const [g,w,h]=size(height),band=active()
  const top=Math.max(460,...places.map(p=>p.point[1]+60),me.y+60),bot=-340
  const Y=y=>14+(top-y)/(top-bot)*(h-28),ax=Math.min(30,w*.2)
  g.fillStyle=INK;g.fillRect(0,0,w,h)
  g.strokeStyle=BRASS;g.lineWidth=.8;g.strokeRect(6.5,6.5,w-13,h-13)
  // Bands: faint washes, the one being read lit in amber, brass seams between them.
  BANDS.forEach((b,i)=>{
   const y0=Y(Math.min(top,BANDS[i-1]?.lo??top)),y1=Y(Math.max(bot,b.lo))
   g.fillStyle=b===band?'rgba(232,165,75,.10)':i%2?'rgba(239,230,210,.025)':'rgba(239,230,210,.0)'
   g.fillRect(8,y0,w-16,y1-y0)
   if(b===band){g.fillStyle=AMBER;g.fillRect(8,y0,1.5,y1-y0)}
   if(i){g.strokeStyle='rgba(168,138,90,.55)';g.setLineDash([3,2]);g.beginPath();g.moveTo(8,y0+.5);g.lineTo(w-8,y0+.5);g.stroke();g.setLineDash([])
    g.font=font(8.5);g.fillStyle=BRASS;g.fillText(String(BANDS[i-1].lo).replace('-','−'),10,y0-3)}
   // Band name, set vertically along the right edge.
   const mid=(y0+y1)/2,name=b.name.replace(/^The /,'').toUpperCase()
   g.save();g.translate(w-12,mid);g.rotate(-Math.PI/2);g.letterSpacing='1.5px';g.font=font(7.5,b===band?600:400);g.textAlign='center'
   const fits=g.measureText(name).width<y1-y0-6
   if(fits){g.fillStyle=b===band?AMBER:'rgba(168,138,90,.75)';g.fillText(name,0,0)}
   g.restore();g.letterSpacing='0px';g.textAlign='left'
  })
  g.strokeStyle=BRASS;g.beginPath();g.moveTo(ax,Y(top));g.lineTo(ax,Y(bot));g.stroke()
  // Ground hatch and terrace datum.
  g.strokeStyle='rgba(168,138,90,.5)'
  for(let x=10;x<w-8;x+=6){g.beginPath();g.moveTo(x,Y(-325));g.lineTo(x-5,Y(-325)+6);g.stroke()}
  g.strokeStyle='rgba(239,230,210,.22)';g.setLineDash([2,3]);g.beginPath();g.moveTo(ax,Y(0));g.lineTo(w-20,Y(0));g.stroke();g.setLineDash([])
  g.font=font(8.5);g.fillStyle=BRASS;g.fillText('0',10,Y(0)+3)
  // Every place is a tick; only the band being read (and the course) is named.
  const items=places.filter(p=>p===target||p===hover||bandOf(p.point[1])===band).map(p=>({p,y:Y(p.point[1])})).sort((a,b)=>a.y-b.y)
  for(const p of places){const y=Y(p.point[1]),on=items.some(i=>i.p===p);g.fillStyle=shade(p.point[1]);g.globalAlpha=on?1:.5;g.fillRect(ax-(on?2:1),y-.5,on?6:4,on?2:1)}
  g.globalAlpha=1
  const lh=w<140?11:12.5
  let prev=-Infinity;for(const it of items){it.ly=Math.max(it.y,prev+lh);prev=it.ly}
  // Too low for the floor: walk back up from the bottom so labels stack upward instead.
  let next=h-12;for(let i=items.length-1;i>=0;i--){items[i].ly=Math.min(items[i].ly,next);next=items[i].ly-lh}
  for(const it of items){
   const p=it.p,on=p===target||p===hover,col=shade(p.point[1])
   g.strokeStyle=col;g.globalAlpha=on?1:.55;g.beginPath();g.moveTo(ax+4,it.y);g.lineTo(ax+9,it.y);g.lineTo(ax+14,it.ly);g.stroke();g.globalAlpha=1
   g.font=font(w<140?9:10,on?600:400);g.fillStyle=on?IVORY:'rgba(239,230,210,.78)'
   g.fillText(short(p.name,Math.max(6,Math.floor((w-ax-38)/5.6))),ax+17,it.ly+3)
  }
  // You: a chevron on the axis and a faint amber line at your height.
  const py=Y(Math.max(bot,Math.min(top,me.y)))
  g.strokeStyle='rgba(232,165,75,.45)';g.setLineDash([1,3]);g.beginPath();g.moveTo(ax,py);g.lineTo(w-20,py);g.stroke();g.setLineDash([])
  g.fillStyle=IVORY;g.beginPath();g.moveTo(ax-2,py);g.lineTo(ax-10,py-5);g.lineTo(ax-10,py+5);g.fill()
 }
 function draw(){if(!open)return;drawPlan();drawRail()}
 plan.onpointermove=e=>{
  if(!project)return
  const r=plan.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top
  let best=null,bd=22*22
  for(const p of places){const [a,b]=project(p.point[0],p.point[2]),d=(a-mx)**2+(b-my)**2;if(d<bd){bd=d;best=p}}
  if(best!==hover){hover=best;plan.style.cursor=best?'pointer':'default';mark();draw()}
 }
 plan.onclick=e=>{plan.onpointermove(e);if(hover)select(hover)}
 function select(p){target=p;onSelect?.(p);close()}
 function clear(){target=null;onSelect?.(null);rows();mark()}
 function show(){
  if(open)return
  open=true;root.hidden=false;rows()
  // Start on the course, else on the place nearest your own height.
  const y=pose().y
  focus=target?order.indexOf(target):order.reduce((k,p,i)=>Math.abs(p.point[1]-y)<Math.abs(order[k].point[1]-y)?i:k,0)
  hover=order[focus];mark()
  requestAnimationFrame(()=>{draw();if(open&&buttons[focus])go(focus,'center')})
  timer=setInterval(draw,400);onOpen?.()
 }
 function close(){
  if(!open)return
  open=false;root.hidden=true;clearInterval(timer);hover=null
  document.activeElement?.blur?.();onClose?.()
 }
 addEventListener('resize',()=>draw())
 // Keyboard while open. Returns true when handled.
 function key(e){
  const k=e.key.toLowerCase()
  if(k==='escape'||k==='tab'||k==='l'){e.preventDefault();close();return true}
  if(k==='x'){e.preventDefault();clear();draw();return true}
  if(k==='arrowdown'||k==='arrowup'){e.preventDefault();go(focus+(k==='arrowdown'?1:-1));return true}
  if(k==='home'||k==='end'){e.preventDefault();go(k==='home'?0:buttons.length-1);return true}
  // ← → and Page keys jump a whole band.
  if(k==='arrowright'||k==='arrowleft'||k==='pagedown'||k==='pageup'){
   e.preventDefault()
   const down=k==='arrowright'||k==='pagedown',cur=bandOf(order[focus].point[1]),bi=BANDS.indexOf(cur)
   const step=d=>{for(let j=bi+d;j>=0&&j<BANDS.length;j+=d){const i=order.findIndex(p=>bandOf(p.point[1])===BANDS[j]);if(i>=0)return i}return d>0?buttons.length-1:0}
   go(down?step(1):(order.findIndex(p=>bandOf(p.point[1])===cur)<focus?order.findIndex(p=>bandOf(p.point[1])===cur):step(-1)))
   return true
  }
  if(k==='enter'||k===' '){e.preventDefault();if(!e.repeat)select(order[focus]);return true}
  e.preventDefault();return true
 }
 return {show,close,toggle:()=>open?close():show(),key,clear,isOpen:()=>open,target:()=>target,places}
}
