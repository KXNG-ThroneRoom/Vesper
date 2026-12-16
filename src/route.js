import {thread} from './links.js' // r3-reach hook (lead-applied)
// Collision-aware 3D routes for the atlas (Routes team, 2026-12-15).
// planRoute(world,start,goal) -> [[x,y,z],...] waypoints after start, ending at the reachable
// endpoint, or null. Lazy Theta* on a lattice anchored at the start: every accepted leg is a
// verified world.cast sweep of a 3 m sphere, legs are any-angle, then a greedy string-pull keeps
// turns sparse. Work is bounded by expansion and cast budgets, so it never stalls and is
// deterministic (no clock, no randomness). No three.js import: cast accepts plain {x,y,z}.

const R=3            // swept clearance radius, metres
const STEP=7         // lattice spacing
const LIM={x0:-450,x1:450,y0:-314,y1:800,z0:-850,z1:70}
const MAX_EXPAND=3000,MAX_CAST=9000
const W=1.8          // heuristic weight: greedy, far less work; the string-pull restores tidiness
const VY=1.15        // vertical legs cost a little more, so level glides win ties
const NEAR=22,FAR=34 // viewing point radii for goals inside geometry

const A={x:0,y:0,z:0},B={x:0,y:0,z:0}
function makeCaster(world){
  const c={n:0}
  c.hit=(p,q,r=R)=>{
    if(c.n>=MAX_CAST)return true // budget spent: treat as blocked, never stall
    c.n++
    A.x=p[0];A.y=p[1];A.z=p[2];B.x=q[0];B.y=q[1];B.z=q[2]
    return !!world.cast(A,B,r)
  }
  return c
}
const cost=(a,b)=>Math.hypot(a[0]-b[0],(a[1]-b[1])*VY,a[2]-b[2])
const inside=p=>p[0]>=LIM.x0&&p[0]<=LIM.x1&&p[1]>=LIM.y0&&p[1]<=LIM.y1&&p[2]>=LIM.z0&&p[2]<=LIM.z1

// A point is open when short probes along all six axes start clear of every solid.
// A probe only hits at once if the sphere already overlaps something it moves toward.
const AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
function open(c,p,r=R){
  if(!inside(p))return false
  for(const d of AX)if(c.hit(p,[p[0]+d[0],p[1]+d[1],p[2]+d[2]],r))return false
  return true
}

// Viewing points around a goal buried in geometry: shells of 26 bearings, nearest first,
// level and raised bearings before low ones (a view from above reads best in this city).
const DIRS=[]
for(const dy of [0,1,-1])for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
  if(!dx&&!dy&&!dz)continue
  const l=Math.hypot(dx,dy,dz);DIRS.push([dx/l,dy/l,dz/l])
}
function viewpoints(c,g,max=4){
  const out=[]
  for(const r of [6,10,14,18,22,28,34]){
    for(const d of DIRS){
      const p=[g[0]+d[0]*r,g[1]+d[1]*r,g[2]+d[2]*r]
      if(open(c,p))out.push(p)
      if(out.length>=max)return out
    }
    if(out.length&&r>=NEAR)return out
  }
  return out
}

// Binary min-heap of [f,key].
function heap(){
  const f=[],k=[]
  return{
    size:()=>f.length,
    push(fv,kv){let i=f.length;f.push(fv);k.push(kv)
      while(i){const p=(i-1)>>1;if(f[p]<=fv)break;f[i]=f[p];k[i]=k[p];i=p}
      f[i]=fv;k[i]=kv},
    pop(){const top=k[0],lf=f.pop(),lk=k.pop(),n=f.length
      if(n){let i=0
        for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&f[c+1]<f[c])c++;if(f[c]>=lf)break;f[i]=f[c];k[i]=k[c];i=c}
        f[i]=lf;k[i]=lk}
      return top}
  }
}

const OFF=1024,SPAN=2048
const keyOf=(i,j,k)=>((i+OFF)*SPAN+(j+OFF))*SPAN+(k+OFF)
const N26=[]
for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)if(i||j||k)N26.push([i,j,k])

// Lazy Theta* from s toward several targets at once: the goal itself (if open) and its viewing
// points, each with a small penalty so the true goal wins when it is reachable. centre is the
// requested goal; the heuristic aims at it. Returns the point chain (start..target) or null.
function search(c,s,centre,targets,limit){
  const nodes=new Map(),open=heap()
  const node=(i,j,k)=>{
    const key=keyOf(i,j,k);let n=nodes.get(key)
    if(!n){n={i,j,k,p:[s[0]+i*STEP,s[1]+j*STEP,s[2]+k*STEP],g:Infinity,parent:null,closed:false};nodes.set(key,n)}
    return n
  }
  const spread=Math.max(0,...targets.map(t=>cost(t.p,centre)))
  const h=p=>W*Math.max(0,cost(p,centre)-spread)
  const root=node(0,0,0);root.g=0;root.parent=root
  const goals=targets.map(t=>({p:t.p,pen:t.pen,g:Infinity,parent:null,goal:true,failed:new Set()}))
  open.push(h(s),root)
  let expanded=0
  while(open.size()&&expanded<limit&&c.n<MAX_CAST){
    const n=open.pop()
    if(n.closed)continue
    if(n.goal){
      // Verify the optimistic leg into the target; on failure keep searching.
      if(!n.parent)continue
      if(!c.hit(n.parent.p,n.p))return chain(n)
      n.failed.add(n.parent);n.g=Infinity;n.parent=null;continue
    }
    n.closed=true;expanded++
    // Lazy check: is the leg from the assumed parent really clear?
    if(n!==root&&c.hit(n.parent.p,n.p)){
      let best=null,bg=Infinity
      const cands=[]
      for(const [a,b,d] of N26){
        const m=nodes.get(keyOf(n.i+a,n.j+b,n.k+d))
        if(m&&m.closed&&m.g<Infinity)cands.push([m.g+cost(m.p,n.p),m])
      }
      cands.sort((x,y)=>x[0]-y[0])
      for(let t=0;t<cands.length&&t<4;t++)if(!c.hit(cands[t][1].p,n.p)){bg=cands[t][0];best=cands[t][1];break}
      if(!best){n.g=Infinity;continue}
      n.g=bg;n.parent=best
    }
    if(!inside(n.p)){continue}
    // Close enough to try the goal directly (any-angle, from this node's parent first).
    if(cost(n.p,centre)<STEP*6+spread)for(const goal of goals){
      const dg=cost(n.p,goal.p)
      if(dg>=STEP*6)continue
      const via=n.parent,gv=via.g+cost(via.p,goal.p)+goal.pen
      if(gv<goal.g&&!goal.failed.has(via)){goal.g=gv;goal.parent=via;open.push(gv,goal)}
      const gn=n.g+dg+goal.pen
      if(gn<goal.g&&!goal.failed.has(n)){goal.g=gn;goal.parent=n;open.push(gn,goal)}
    }
    for(const [a,b,d] of N26){
      const m=node(n.i+a,n.j+b,n.k+d)
      if(m.closed)continue
      // Theta* path 2: inherit n's parent optimistically.
      const par=n.parent,gm=par.g+cost(par.p,m.p)
      if(gm<m.g){m.g=gm;m.parent=par;open.push(gm+h(m.p),m)}
    }
  }
  return null
}
function chain(n){
  const out=[]
  for(let m=n;;m=m.parent){out.push(m.p);if(m.parent===m||!m.parent)break}
  return out.reverse()
}

// Greedy string-pull: from each kept point jump to the farthest later point still in sight.
function pull(c,pts){
  const out=[pts[0]]
  let i=0
  while(i<pts.length-1){
    let j=pts.length-1
    for(;j>i+1;j--)if(!c.hit(pts[i],pts[j]))break
    out.push(pts[j]);i=j
  }
  return out
}

function planDirect(world,start,goal){
  if(!world||!Array.isArray(start)||!Array.isArray(goal))return null
  const s=start.slice(0,3).map(Number),g=goal.slice(0,3).map(Number)
  if(!s.every(Number.isFinite)||!g.every(Number.isFinite))return null
  const c=makeCaster(world)
  const gin=[Math.min(LIM.x1,Math.max(LIM.x0,g[0])),Math.min(LIM.y1,Math.max(LIM.y0,g[1])),Math.min(LIM.z1,Math.max(LIM.z0,g[2]))]
  const gopen=open(c,gin)
  // Direct line of sight: one leg.
  if(gopen&&!c.hit(s,gin))return [gin]
  // Targets: the goal when open, plus open viewing points (a goal may be open yet sealed in a
  // room or court). Viewing points carry a penalty so the true goal wins when reachable.
  const targets=gopen?[{p:gin,pen:0}]:[]
  for(const v of viewpoints(c,g,gopen?3:5)){
    const d=Math.hypot(v[0]-g[0],v[1]-g[1],v[2]-g[2])
    if(d>FAR)continue
    if(!gopen&&!c.hit(s,v))return [v]
    targets.push({p:v,pen:12+d})
  }
  if(!targets.length)return null
  const path=search(c,s,g,targets,MAX_EXPAND)
  if(!path)return null
  return pull(c,path).slice(1).map(p=>p.map(v=>Math.round(v*100)/100))
}

// Exposed for tests: how much work the last kind of call does is measured by the caller.
export const routeLimits={radius:R,step:STEP,maxExpand:MAX_EXPAND,maxCast:MAX_CAST,near:NEAR,far:FAR,bounds:LIM}

// r3-reach hook (lead-applied): long winding routes that run out of search budget go via a landing.
export function planRoute(world,start,goal){
  const r=planDirect(world,start,goal)
  if(r||!world||!Array.isArray(start)||!Array.isArray(goal))return r
  const s=start.slice(0,3).map(Number),g=goal.slice(0,3).map(Number)
  if(!s.every(Number.isFinite)||!g.every(Number.isFinite)||!open(makeCaster(world),s))return null
  return thread((a,b)=>planDirect(world,a,b),s,g,cost)
}
