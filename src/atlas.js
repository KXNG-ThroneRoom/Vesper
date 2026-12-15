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
 {id:'ground',name:'Old Quarter',tag:'ground',point:[-1,-318,-33],note:'Street level. The wet cobbles at the very bottom.'}
]
export function mergePlaces(stops=[]){
 const out=CATALOG.map(p=>({...p,kind:'landmark',reach:38}))
 for(const s of stops){
  if(!s||!Array.isArray(s.point)||s.point.length<3||!s.point.every(Number.isFinite))continue
  const place={id:String(s.id??s.name),name:String(s.name||s.id||'Stop'),tag:'stop',point:s.point.slice(0,3),note:s.note?String(s.note):'',kind:'stop',reach:22}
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

export function createAtlas({blocks=[],path=()=>[],root,places,pose,onOpen,onClose,onSelect}){
 let open=false,target=null,hover=null,focus=0,timer=0
 root.innerHTML=`<div class="atlas-card" role="dialog" aria-modal="true" aria-labelledby="atlas-title">
 <header><h2 id="atlas-title">Vesper <span>District Atlas</span></h2><button class="atlas-x" aria-label="Close atlas (Escape)">Close</button></header>
 <div class="atlas-body"><figure class="atlas-plan"><canvas aria-hidden="true"></canvas><figcaption>North up · Dots trace Night flight. Choose a stop, then steer or tap Auto fly.</figcaption></figure>
 <figure class="atlas-rail"><canvas aria-hidden="true"></canvas><figcaption>Height</figcaption></figure>
 <ol class="atlas-list" aria-label="Choose a destination"></ol></div>
 <footer><span>↑ ↓ choose · Enter set course · X clear · Tab, L or Esc close</span><button class="atlas-clear">Clear course</button></footer></div>`
 const card=root.querySelector('.atlas-card'),[plan,height]=root.querySelectorAll('canvas'),list=root.querySelector('.atlas-list')
 root.querySelector('.atlas-x').onclick=()=>close()
 root.querySelector('.atlas-clear').onclick=()=>{clear();draw()}
 root.onpointerdown=e=>{if(e.target===root)close()}
 function rows(){
  list.innerHTML=''
  places.forEach((p,i)=>{
   const li=document.createElement('li'),b=document.createElement('button')
   const y=Math.round(p.point[1])
   b.innerHTML=`<i style="background:${shade(y)}"></i><b></b><small>${y>=0?'+':'−'}${Math.abs(y)} m</small>`
   b.querySelector('b').textContent=short(p.name,28)
   b.title=p.name+(p.note?' — '+p.note:'')
   b.dataset.id=p.id
   if(target===p)b.setAttribute('aria-current','true')
   b.onclick=()=>select(p)
   b.onfocus=()=>{focus=i;hover=p;draw()}
   b.onpointerenter=()=>{hover=p;draw()}
   li.append(b);list.append(li)
  })
 }
 // Plan projection fitted to every place plus the player, north (-z) up.
 function frame(w,h,pts){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const [x,,z] of pts){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
  const pad=Math.max(36,Math.min(w,h)*.1),s=Math.min((w-2*pad)/Math.max(60,x1-x0),(h-2*pad)/Math.max(60,z1-z0))
  const ox=(w-(x1-x0)*s)/2-x0*s,oz=(h-(z1-z0)*s)/2-z0*s
  return (x,z)=>[ox+x*s,oz+z*s]
 }
 function size(c){
  const r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1)
  const w=Math.max(10,Math.round(r.width)),h=Math.max(10,Math.round(r.height))
  if(c.width!==w*d||c.height!==h*d){c.width=w*d;c.height=h*d}
  const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);return [g,w,h]
 }
 const font=(px,w=400)=>`${w} ${px}px "Optima","Avenir Next Condensed","Gill Sans",system-ui,sans-serif`
 let project=null,me=null
 function drawPlan(){
  const [g,w,h]=size(plan);me=pose()
  const pts=places.map(p=>p.point).concat([[me.x,0,me.z]])
  const P=project=frame(w,h,pts)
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
  g.fillStyle=BRASS;g.font=font(9,500);const vl=P(ox+dx*150,oz+dz*150);if(vl[0]+79<w)g.fillText('V I A D U C T',vl[0]+4,vl[1]-5)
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
  // Places stacked in plan (within 12 px) share one label led by the highest; the rest
  // are named underneath with their depth, so "above / below" reads in plan as well.
  const under=new Map(),led=new Set()
  for(const p of places){
   const [a,b]=P(p.point[0],p.point[2])
   const top=places.filter(q=>{const [c,d]=P(q.point[0],q.point[2]);return (a-c)**2+(b-d)**2<144}).sort((q,r)=>r.point[1]-q.point[1])
   if(top[0]!==p){led.add(p);continue}
   if(top.length>1)under.set(p,top.slice(1))
  }
  // Player: reserve the space of the YOU mark first.
  const [pa,pb]=P(me.x,me.z),boxes=[[pa-10,pb-12,44,26]]
  const order=places.map((p,i)=>i).sort((i,j)=>(places[j]===target||places[j]===hover)-(places[i]===target||places[i]===hover)||(places[j].kind==='stop')-(places[i].kind==='stop'))
  for(const i of order){
   const p=places[i],[x,y,z]=p.point,[a,b]=P(x,z),col=shade(y),hot=p===target||p===hover
   const stalk=Math.max(-14,Math.min(14,y/22))
   g.strokeStyle=col;g.globalAlpha=.55;g.beginPath();g.moveTo(a,b);g.lineTo(a,b-stalk);g.stroke();g.globalAlpha=1
   g.fillStyle=col;g.beginPath()
   if(p.kind==='stop'){g.moveTo(a,b-stalk-4);g.lineTo(a+4,b-stalk);g.lineTo(a,b-stalk+4);g.lineTo(a-4,b-stalk)}else g.arc(a,b-stalk,hot?4:3,0,7)
   g.fill()
   if(led.has(p)&&!hot)continue
   g.font=font(hot?12:11,hot?600:400)
   const below=under.get(p)||[]
   const label=short(p.name,hot?30:20).toUpperCase(),alt=(y>=0?'+':'−')+Math.abs(Math.round(y))+' m'+below.map(q=>'  ▾ '+short(q.name,16)+' '+Math.round(q.point[1])).join('')
   g.font=font(9);const aw=g.measureText(alt).width;g.font=font(hot?12:11,hot?600:400)
   const tw=Math.max(g.measureText(label).width,aw,26)
   for(const [qx,qy] of [[8,-2],[-8-tw,-2],[-tw/2,-12],[-tw/2,18],[8,12],[-8-tw,12]]){
    const bx=a+qx,by=b-stalk+qy-10,box=[bx-2,by-1,tw+4,24]
    if(bx<14||bx+tw>w-14||by<14||by+22>h-14)continue
    if(boxes.some(o=>box[0]<o[0]+o[2]&&o[0]<box[0]+box[2]&&box[1]<o[1]+o[3]&&o[1]<box[1]+box[3]))continue
    boxes.push(box)
    g.fillStyle=hot?IVORY:'rgba(239,230,210,.82)';g.fillText(label,bx,by+10)
    g.font=font(9);g.fillStyle=col;g.fillText(alt,bx,by+21);break
   }
  }
  // Player: ivory chevron with heading.
  const a=pa,b=pb
  g.save();g.translate(a,b);g.rotate(-me.yaw)
  g.fillStyle=IVORY;g.strokeStyle=INK;g.lineWidth=2;g.beginPath();g.moveTo(0,-9);g.lineTo(6,6);g.lineTo(0,3);g.lineTo(-6,6);g.closePath();g.stroke();g.fill();g.restore()
  g.fillStyle=IVORY;g.font=font(9,600);g.fillText('YOU',a+9,b+12)
  // Compass.
  g.fillStyle=BRASS;g.font=font(10,600);g.textAlign='center';g.fillText('N',w-26,30);g.beginPath();g.moveTo(w-26,34);g.lineTo(w-22,46);g.lineTo(w-30,46);g.fill();g.textAlign='left'
 }
 function drawRail(){
  const [g,w,h]=size(height)
  const top=Math.max(420,...places.map(p=>p.point[1]+120),me.y+60),bot=-340
  const Y=y=>16+(top-y)/(top-bot)*(h-32),ax=Math.min(26,w*.18)
  g.fillStyle=INK;g.fillRect(0,0,w,h)
  g.strokeStyle=BRASS;g.lineWidth=.8;g.strokeRect(6.5,6.5,w-13,h-13)
  g.beginPath();g.moveTo(ax,Y(top));g.lineTo(ax,Y(bot));g.stroke()
  // Ground hatch and terrace datum.
  g.strokeStyle='rgba(168,138,90,.5)'
  for(let x=10;x<w-8;x+=6){g.beginPath();g.moveTo(x,Y(-325));g.lineTo(x-5,Y(-325)+6);g.stroke()}
  g.strokeStyle='rgba(239,230,210,.25)';g.setLineDash([2,3]);g.beginPath();g.moveTo(10,Y(0));g.lineTo(w-10,Y(0));g.stroke();g.setLineDash([])
  g.font=font(9);g.fillStyle=BRASS;g.fillText('0',ax-12,Y(0)+3);g.fillText('−325',8,Y(-325)-4)
  for(let v=100;v<top;v+=100){g.fillRect(ax-4,Y(v),4,1);g.fillText(String(v),8,Y(v)+3)}
  // Labels pushed apart along the rail with leader lines.
  const items=places.map(p=>({p,y:Y(p.point[1])})).sort((a,b)=>a.y-b.y)
  let prev=-Infinity;for(const it of items){it.ly=Math.max(it.y,prev+13);prev=it.ly}
  const over=prev-(h-12);if(over>0)for(const it of items)it.ly-=over*(it.ly-items[0].ly)/Math.max(1,prev-items[0].ly)
  for(const it of items){
   const p=it.p,hot=p===target||p===hover,col=shade(p.point[1])
   g.strokeStyle=col;g.globalAlpha=hot?1:.5;g.beginPath();g.moveTo(ax,it.y);g.lineTo(ax+10,it.y);g.lineTo(ax+16,it.ly);g.stroke();g.globalAlpha=1
   g.fillStyle=col;g.fillRect(ax-2,it.y-1,5,2)
   g.font=font(10,hot?600:400);g.fillStyle=hot?IVORY:'rgba(239,230,210,.75)'
   g.fillText(short(p.name,Math.max(6,Math.floor((w-ax-24)/6))),ax+19,it.ly+3)
  }
  g.fillStyle=IVORY;g.beginPath();const py=Y(Math.max(bot,Math.min(top,me.y)));g.moveTo(ax-3,py);g.lineTo(ax-11,py-5);g.lineTo(ax-11,py+5);g.fill()
 }
 function draw(){if(!open)return;drawPlan();drawRail()}
 plan.onpointermove=e=>{
  if(!project)return
  const r=plan.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top
  let best=null,bd=22*22
  for(const p of places){const [a,b]=project(p.point[0],p.point[2]),d=(a-mx)**2+(b-my)**2;if(d<bd){bd=d;best=p}}
  if(best!==hover){hover=best;plan.style.cursor=best?'pointer':'default';draw()}
 }
 plan.onclick=e=>{plan.onpointermove(e);if(hover)select(hover)}
 function select(p){target=p;onSelect?.(p);close()}
 function clear(){target=null;onSelect?.(null);rows()}
 function show(){
  if(open)return
  open=true;root.hidden=false;rows();hover=target
  focus=Math.max(0,places.indexOf(target))
  requestAnimationFrame(()=>{draw();list.querySelectorAll('button')[focus]?.focus({preventScroll:false})})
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
  const b=list.querySelectorAll('button')
  if(k==='arrowdown'||k==='arrowup'||k==='arrowright'||k==='arrowleft'){
   e.preventDefault();focus=(focus+(k==='arrowdown'||k==='arrowright'?1:-1)+b.length)%b.length;b[focus].focus();return true
  }
  if(k==='enter'||k===' '){e.preventDefault();if(!e.repeat)select(places[focus]);return true}
  e.preventDefault();return true
 }
 return {show,close,toggle:()=>open?close():show(),key,clear,isOpen:()=>open,target:()=>target,places}
}
