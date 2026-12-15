// Vesper — east bank. The Crescent: a 1930s elevated night avenue at y=+11 that winds
// tower to tower, swells into a lamplit rondel, and pauses before the Garnet, a jewel cinema.
// Deterministic, no imports, no IO. World coordinates throughout.
export function crescent({box,quad,glow}){
  const Y=11,PI=Math.PI
  const C={ink:0x0b0d13,stone:0x1a1e27,stone2:0x242a35,dark:0x12151c,road:0x0e1218,walk:0x1c1f27,
    warm:0x4a3524,warm2:0x2a2119,gold:0xc8963f,brass:0x7a5a2c,brassDk:0x4a3820,garnet:0x641322,
    garnet2:0x93203a,lamp:0xffd492,cream:0xeedcb4,glass:0x34424f,soffit:0xf6d39a}
  const B=(x,y,z,w,h,d,c)=>box(x,y,z,Math.max(w,.02),Math.max(h,.02),Math.max(d,.02),c)
  // Quad with guaranteed outward normal n; mirrors left/right so window panes stay upright.
  function Q(a,b,c,d,col,n,win=false){
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
    const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
    if(Math.hypot(x,y,z)<1e-5)return
    if(x*n[0]+y*n[1]+z*n[2]<0)quad(b,a,d,c,col,win);else quad(a,b,c,d,col,win)
  }
  function rr(cx,cz,hx,hz,r,k){const P=[]
    for(let q=0;q<4;q++){const sx=q==0||q==3?1:-1,sz=q<2?1:-1
      for(let j=0;j<=k;j++){const a=(q+j/k)*PI/2;P.push([cx+sx*(hx-r)+r*Math.cos(a),cz+sz*(hz-r)+r*Math.sin(a)])}}
    return P}
  function prism(P,y0,y1,side,top,bot){
    const n=P.length;let cx=0,cz=0;for(const p of P){cx+=p[0]/n;cz+=p[1]/n}
    for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];let nx=b[1]-a[1],nz=a[0]-b[0]
      if(nx*((a[0]+b[0])/2-cx)+nz*((a[1]+b[1])/2-cz)<0){nx=-nx;nz=-nz}
      Q([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],side,[nx,0,nz])}
    for(let i=0;i<n;i+=2){const a=P[i],b=P[(i+1)%n],c=P[(i+2)%n]
      if(top!=null)Q([cx,y1,cz],[a[0],y1,a[1]],[b[0],y1,b[1]],[c[0],y1,c[1]],top,[0,1,0])
      if(bot!=null)Q([cx,y0,cz],[a[0],y0,a[1]],[b[0],y0,b[1]],[c[0],y0,c[1]],bot,[0,-1,0])}
  }
  const atT=(p,o,t,y)=>[p.x+p.nx*o+p.tx*t,y,p.z+p.nz*o+p.tz*t]
  const at=(p,o,y)=>atT(p,o,0,y)

  function lamp(x,y,z){
    B(x,y+.45,z,.7,.9,.7,C.stone2);B(x,y+.95,z,.5,.1,.5,C.brass)
    B(x,y+3.2,z,.16,4.4,.16,0x1b1d22);B(x,y+5,z,.34,.2,.34,C.gold)
    B(x,y+5.55,z,.56,.9,.56,C.lamp);B(x,y+6.07,z,.8,.14,.8,C.brass)
    B(x,y+6.3,z,.42,.32,.42,C.brass);B(x,y+6.6,z,.1,.3,.1,C.gold)
    glow(x,y+5.55,z,2.6,0xffc98a,1)
  }
  function fig(x,y,z,coat,umb,hat){
    // Drawn silhouette: long coat flaring to the hem, narrow waist, sloped shoulders, small head.
    B(x-.07,y+.2,z,.08,.4,.09,0x0f1115);B(x+.07,y+.2,z,.08,.4,.09,0x0f1115)
    B(x,y+.62,z,.4,.44,.26,coat);B(x,y+1.0,z,.32,.34,.22,coat);B(x,y+1.3,z,.38,.26,.22,coat)
    B(x,y+1.46,z,.26,.08,.18,coat);B(x,y+1.53,z,.08,.08,.08,0x3b2b22);B(x,y+1.66,z,.17,.2,.17,0x3b2b22)
    if(umb!=null){B(x+.1,y+1.95,z,.025,.7,.025,C.ink)
      B(x+.1,y+2.2,z,1.15,.04,1.15,umb);B(x+.1,y+2.25,z,.86,.05,.86,umb);B(x+.1,y+2.31,z,.52,.06,.52,umb);B(x+.1,y+2.37,z,.2,.06,.2,umb)}
    else if(hat){B(x,y+1.77,z,.36,.03,.36,C.ink);B(x,y+1.84,z,.2,.12,.2,C.ink)}
  }
  function cab(x,y,z,ax,dir,body,trim){
    const cb=(a,h0,b,la,h,lb,c)=>ax==='x'?B(x+a*dir,y+h0,z+b,la,h,lb,c):B(x+b,y+h0,z+a*dir,lb,h,la,c)
    // Streamline body: stepped so the hood, cabin and tail read as one drawn curve.
    cb(0,.6,0,4.1,.42,1.5,body);cb(1.25,.92,0,1.75,.26,1.05,body);cb(1.85,.88,0,.7,.16,.8,body)
    cb(-1.75,.88,0,.9,.22,1.3,body);cb(-2.1,.8,0,.4,.16,1.1,body);cb(2.2,.74,0,.14,.48,.66,C.brass)
    cb(-.45,1.13,0,1.9,.4,1.42,C.glass);cb(-.45,1.38,0,2.1,.1,1.46,trim);cb(-.5,1.46,0,1.6,.08,1.3,trim)
    cb(-.45,1.55,0,.42,.14,.2,0xf0b45a)
    for(const s of[-1,1]){
      for(const a of[1.5,-1.45]){cb(a,.62,s*.86,1.2,.36,.3,trim);cb(a,.84,s*.84,.9,.14,.28,trim);cb(a,.94,s*.8,.5,.08,.24,trim)}
      cb(.05,.36,s*.88,1.6,.05,.22,trim)
      cb(2.05,.98,s*.55,.18,.22,.22,C.cream);cb(-2.22,.82,s*.6,.08,.14,.16,0xc0303a)
      // wheels: crossed boxes give an octagonal profile, a brass hub reads as a drawn circle
      for(const a of[1.5,-1.45]){cb(a,.3,s*.8,.62,.36,.22,C.ink);cb(a,.3,s*.8,.36,.62,.22,C.ink);cb(a,.3,s*.92,.16,.16,.04,C.brass)}}
  }
  function kiosk(x,y,z){
    prism(rr(x,z,1.1,1.1,.55,1),y,y+1.05,0x3e1620,null,null)
    prism(rr(x,z,1.05,1.05,.5,1),y+1.05,y+1.9,0xf0b874,null,null)
    prism(rr(x,z,1.75,1.75,.9,1),y+1.9,y+2.2,C.gold,0x2a2420,0xe6b678)
    B(x,y+2.45,z,.22,.5,.22,C.lamp);glow(x,y+1.5,z,2.8,0xffc07a,.7)
  }

  // ── The avenue: Hermite-swept deck, arched haunches over open glide-through spans ──
  function deck(p0,m0,p1,m1,n,hw,plazaEnd){
    const P=[]
    for(let i=0;i<=n;i++){const t=i/n,t2=t*t,t3=t2*t
      const h=[2*t3-3*t2+1,t3-2*t2+t,-2*t3+3*t2,t3-t2],d=[6*t2-6*t,3*t2-4*t+1,6*t-6*t2,3*t2-2*t]
      const f=(k,w)=>w[0]*p0[k]+w[1]*m0[k]+w[2]*p1[k]+w[3]*m1[k]
      let tx=f(0,d),tz=f(1,d);const l=Math.hypot(tx,tz);tx/=l;tz/=l
      P.push({x:f(0,h),z:f(1,h),tx,tz,nx:-tz,nz:tx,s:0})}
    for(let i=1;i<=n;i++)P[i].s=P[i-1].s+Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z)
    const L=P[n].s
    for(const p of P){const d=Math.min(p.s,L-p.s);p.yu=Y-1.5-4.5*Math.max(0,1-d/9)**2}
    const sw=hw>5?2.8:2.2,side=[],pool=[]
    for(let i=2,j=0;i<n-1;i+=3,j++)side[i]=j%2?1:-1
    for(let i=0;i<n;i++)pool[i]=side[i]||side[i+1]||0
    for(let i=0;i<n;i++){
      const a=P[i],b=P[i+1],N=[(a.nx+b.nx)/2,0,(a.nz+b.nz)/2]
      const H=(o0,o1,y,col)=>Q(at(a,o0,y),at(b,o0,y),at(b,o1,y),at(a,o1,y),col,[0,1,0])
      const V=(o,y0a,y0b,y1,col,s)=>Q(at(a,o,y0a),at(b,o,y0b),at(b,o,y1),at(a,o,y1),col,[N[0]*s,0,N[2]*s])
      H(-.25,.25,Y,C.brassDk)
      Q(at(a,-hw,a.yu),at(b,-hw,b.yu),at(b,hw,b.yu),at(a,hw,a.yu),C.dark,[0,-1,0])
      for(const s of[-1,1]){const lit=pool[i]===s
        H(s*.25,s*(hw-sw),Y,lit?C.warm2:C.road)
        H(s*(hw-sw),s*(hw-.35),Y+.15,lit?C.warm:C.walk)
        V(s*(hw-sw),Y,Y,Y+.15,C.stone2,-s)
        V(s*(hw-.35),Y+.15,Y+.15,Y+1.2,C.stone2,-s)
        H(s*(hw-.35),s*hw,Y+1.2,C.brass)
        V(s*hw,a.yu,b.yu,Y-.8,C.stone,s)
        V(s*hw,Y-.8,Y-.8,Y-.5,C.garnet,s)
        V(s*hw,Y-.5,Y-.5,Y-.25,C.gold,s)
        V(s*hw,Y-.25,Y-.25,Y+1.2,C.stone2,s)}
    }
    for(let i=0;i<=n;i++)if(side[i]){const p=at(P[i],side[i]*(hw-.9),0);lamp(p[0],Y+.15,p[2])}
    if(plazaEnd){const p=plazaEnd==1?P[0]:P[n],back=plazaEnd==1?1.5:-1.5
      for(const s of[-1,1]){const q=atT(p,s*(hw-.2),back,0)
        B(q[0],Y+1,q[2],.9,1.7,.9,C.stone2);B(q[0],Y+1.95,q[2],.6,.2,.6,C.gold);B(q[0],Y+2.2,q[2],.3,.3,.3,C.lamp)}}
    return {P,hw}
  }

  // ── Portals: deck enters each tower beneath a streamline canopy, on a gothic-deco corbel ──
  function portal(ax,face,s,along,hw){
    const W=(u,y,v)=>ax==='x'?[face+s*v,y,along+u]:[along+u,y,face+s*v]
    const lb=(u,y,v,wu,h,wv,c)=>{const p=W(u,y,v);ax==='x'?B(p[0],y,p[2],wv,h,wu,c):B(p[0],y,p[2],wu,h,wv,c)}
    const out=ax==='x'?[s,0,0]:[0,0,s]
    for(const su of[-1,1]){const u=su*(hw+.6),f=su*(hw-.7)
      lb(u,12.5,1.1,1.6,17,2.2,C.stone2);lb(u,14,2.24,.6,12,.08,C.garnet);lb(u,14,2.3,.16,12,.06,C.gold)
      lb(u,21.4,1,1.2,.8,1.8,C.stone2);lb(u,22.2,.9,.8,.8,1.3,C.brass);lb(u,23,.9,.45,.8,.45,C.lamp)
      lb(u,23.5,.9,.62,.2,.62,C.brass);lb(u,23.75,.9,.1,.3,.1,C.gold)
      for(let j=0;j<4;j++){const pr=3.2-.7*j;lb(f,2-7*j,pr/2,.7,7,pr,C.stone2)}
      lb(f,-23.5,.35,.4,2,.7,C.stone2);lb(f,-24.8,.3,.12,.6,.12,C.gold)}
    lb(0,20.2,.7,2*hw+2.8,1.6,1.4,C.stone2);lb(0,19.6,1.43,2*hw+2.6,.16,.06,C.gold)
    lb(0,20.3,1.44,1.6,1.1,.08,C.garnet2);lb(0,21.1,.7,2.6,.2,1.2,C.gold)
    for(let k=0;k<5;k++){const top=7-2.4*k,pr=2.8-.45*k,wu=2*hw-1.2-.9*k
      lb(0,top-1.2,pr/2,wu,2.4,pr,C.stone);if(k%2==0)lb(0,top-.35,pr+.03,wu*.5,.1,.06,C.gold)}
    lb(0,-6,.4,1.2,2,.8,C.stone2);lb(0,-7.6,.3,.14,.8,.14,C.gold)
    prism(rr(0,2.4,hw-.7,2.4,1.4,2).map(([u,v])=>{const p=W(u,0,v);return[p[0],p[2]]}),15.4,15.9,C.gold,C.brass,C.soffit)
    const w3=(2*hw-1.2)/3
    for(let k=0;k<3;k++){const u0=-(hw-.6)+k*w3+.08,u1=u0+w3-.16
      Q(W(u0,Y+.15,.06),W(u1,Y+.15,.06),W(u1,15.3,.06),W(u0,15.3,.06),0xd9b07a,out,true)}
    Q(W(-(hw-.2),16,.04),W(hw-.2,16,.04),W(hw-.2,19.3,.04),W(-(hw-.2),19.3,.04),C.stone2,out,-.8)
    Q(W(-(hw+1.6),21.2,.04),W(hw+1.6,21.2,.04),W(hw+1.6,28,.04),W(-(hw+1.6),28,.04),C.stone2,out,-.5)
    const g=W(0,15,3.4);glow(g[0],g[1],g[2],3.6,0xffc88a,.75)
  }

  // ── Route ──
  const S1=deck([121.5,-196],[40,0],[160,-201],[40,0],12,6,0)
  const S2a=deck([188,-215],[0,-38],[172.9,-249.55],[3.3,-37.85],12,6,2)
  const S2b=deck([161.93,-265.24],[-40.6,-10.9],[140,-294],[0,-42],14,6,1)
  const S3=deck([180.25,-272.83],[17,-29.4],[212,-289.5],[0,-34],12,4.5,1)
  portal('x',123,1,-196,6);portal('x',158.5,-1,-201,6);portal('z',-217,-1,188,6)
  portal('z',-292,1,140,6);portal('z',-287.5,1,212,4.5)

  // ── North arrival (reverse view): the avenue ends at a lit porte-cochère, not a blank wall.
  // Glass is a solid lit plane (no interior); a cab waits with its tail lamps toward the rondel.
  for(let k=0;k<6;k++){const x=183.6+k*1.76
    B(x,13.1,-217.08,1.6,3.5,.08,k==2||k==3?0xf6d39a:0xe2b878)
    B(x+.88,13.1,-217.14,.1,3.6,.1,C.brass)}
  B(188,14.95,-217.16,10.8,.16,.14,C.gold);B(188,11.3,-217.2,11,.2,.3,C.brass)
  for(const x of[184,192]){B(x,11.6,-218.6,.14,.9,.14,C.brass);B(x,12.1,-218.6,.3,.12,.3,C.gold)}
  glow(188,13,-218.2,5.5,0xffcf8e,.6)
  cab(186.4,Y,-221.8,'z',1,0x3b1a1c,0xd8c9a0)
  for(const x of[185.8,187])glow(x,Y+.82,-224.1,.9,0xff3a2a,.9)
  fig(190.9,Y+.15,-219.2,0x1b1d24,null,true)
  // painted kerb chevrons: amber arrows guiding the turn-in, painted onto the deck surface
  for(let j=0;j<3;j++){const z=-226-j*3.2
    Q([184.2,Y+.02,z],[188,Y+.02,z+1.2],[188,Y+.02,z+1.6],[184.2,Y+.02,z+.4],0x8a6a34,[0,1,0])
    Q([188,Y+.02,z+1.2],[191.8,Y+.02,z],[191.8,Y+.02,z+.4],[188,Y+.02,z+1.6],0x8a6a34,[0,1,0])}

  // ── The rondel: a raised terrazzo sunburst on a chalice pier ──
  const cx=174,cz=-262,PY=11.3,NS=36
  const pp=(r,i,y)=>{const a=i*2*PI/NS;return[cx+r*Math.cos(a),y,cz+r*Math.sin(a)]}
  const gaps=[[95,25.4],[195,25.4],[300,18.8],[0,40]]
  const lampsA=[58,145,255]
  const near=(d,g)=>Math.abs(((d-g+540)%360)-180)
  for(let i=0;i<NS;i++){const lo=i*10,mid=lo+5,rad=[Math.cos(mid*PI/180),0,Math.sin(mid*PI/180)]
    const ring=(r0,r1,col)=>Q(pp(r0,i,PY),pp(r0,i+1,PY),pp(r1,i+1,PY),pp(r1,i,PY),col,[0,1,0])
    const pool=lampsA.some(g=>near(mid,g)<12)
    ring(2.5,3.2,C.ink);ring(3.2,3.6,C.gold);ring(3.6,8.8,i%2?0x1d2029:0x181b23)
    ring(8.8,9.1,C.gold);ring(9.1,14,pool?C.warm:i%2?0x1a1d25:0x15181f)
    const gap=gaps.some(([g,w])=>{const d=near(mid,g);return d<w+1})
    const V=(r,y0,y1,col,n)=>Q(pp(r,i,y0),pp(r,i+1,y0),pp(r,i+1,y1),pp(r,i,y1),col,n)
    V(14,8.5,10.2,C.stone,rad);V(14,10.2,10.5,C.garnet,rad);V(14,10.5,10.75,C.gold,rad)
    V(14,10.75,gap?PY:12.35,C.stone2,rad)
    if(!gap){V(13.65,PY,12.35,C.stone2,[-rad[0],0,-rad[2]])
      Q(pp(13.65,i,12.35),pp(13.65,i+1,12.35),pp(14,i+1,12.35),pp(14,i,12.35),C.brass,[0,1,0])}
    if(i%2==0){Q([cx,PY,cz],pp(2.5,i,PY),pp(2.5,i+1,PY),pp(2.5,i+2,PY),(i/2)%2?C.garnet2:C.gold,[0,1,0])
      Q([cx,8.5,cz],pp(14,i,8.5),pp(14,i+1,8.5),pp(14,i+2,8.5),C.dark,[0,-1,0])}
  }
  for(const d of lampsA){const p=pp(12.9,d/10,0);lamp(p[0],PY,p[2])}
  glow(cx,12.2,cz,7,0xffb878,.18)
  // pier: stepped chalice fins on the axes, vault ribs between
  B(cx,-34.75,cz,6,86.5,6,C.stone);B(cx,-76,cz,10,4,10,C.stone2);B(cx,-73,cz,8,2,8,C.stone2)
  for(const [dx,dz] of[[1,0],[-1,0],[0,1],[0,-1]])for(let k=0;k<7;k++){
    const Lk=4+1.6*k,yc=k<6?-16+3.6*k:6.15,h=k<6?3.6:4.7
    B(cx+dx*Lk/2,yc,cz+dz*Lk/2,dx?Lk:1.1,h,dz?Lk:1.1,C.stone2)}
  for(const y of[-62,-48,-34,-20])B(170.94,y,cz,.14,1.3,.32,0xd99a52)
  glow(170.7,-41,cz,3,0xffb060,.3)
  const prof=[[3,-8],[8.3,4.3],[13.6,8.1]]
  for(let k=0;k<8;k++){const a=(22.5+45*k)*PI/180,c=Math.cos(a),s=Math.sin(a)
    const rp=(r,y,o)=>[cx+r*c-o*s,y,cz+r*s+o*c]
    for(let j=0;j<2;j++){const [r0,y0]=prof[j],[r1,y1]=prof[j+1]
      for(const o of[-.18,.18])Q(rp(r0,y0,o),rp(r1,y1,o),rp(r1,8.5,o),rp(r0,8.5,o),C.stone,[-s*o,0,c*o])
      Q(rp(r0,y0,-.18),rp(r1,y1,-.18),rp(r1,y1,.18),rp(r0,y0,.18),C.stone2,[0,-1,0])}}

  // ── The Garnet: jewel cinema, facade to the west, its spine of light falling into the abyss ──
  const z0=-261
  B(196,15.5,z0,18,35,18,0x1b1f2b);B(197.5,34.75,z0,15,3.5,14,C.stone2);B(199,38,z0,12,3,9,C.stone2)
  B(201,40.25,z0,8,1.5,5,C.brass);B(189.95,36.45,z0,.14,.14,14.1,C.gold);B(192.95,39.45,z0,.14,.14,9.1,C.gold)
  B(196,-3,z0,15,2,15,C.stone);B(196,-5,z0,11,2,12,C.stone);B(196,-42,z0,7,72,8,C.stone)
  B(192.4,-42,z0,.3,70,.7,C.garnet);B(192.47,-42,-264.95,.1,72,.1,C.gold);B(192.47,-42,-257.05,.1,72,.1,C.gold)
  for(let y=-74;y<=-8;y+=4)B(192.15,y,z0,.2,.24,.24,0xffb45c)
  glow(191.8,-40,z0,6,0xff6a50,.35)
  B(183.75,10.025,z0,6.5,3.05,17,C.stone2);B(180.47,11.5,z0,.1,.1,17,C.gold)
  for(const zc of[-269.2,-252.8]){
    prism(rr(187.6,zc,1.7,1.7,1.65,3),0,35,C.stone2,null,C.stone)
    for(const y of[21,26,31])prism(rr(187.6,zc,1.78,1.78,1.73,3),y,y+.22,C.gold,null,null)
    prism(rr(187.6,zc,1.2,1.2,1.15,3),35,36,C.brass,C.gold,null);B(187.6,36.4,zc,.14,.8,.14,C.gold)}
  for(const z of[-265.3,-256.7]){
    B(186.55,24,z,.9,18,1.1,C.garnet);B(186.06,24,z-.5,.12,18,.12,C.gold);B(186.06,24,z+.5,.12,18,.12,C.gold)
    B(186.55,34.4,z,.6,2.8,.7,C.brass);B(186.55,36.2,z,.3,.8,.35,C.gold)}
  const W=[-1,0,0],wx=(x,zc,w,y0,y1,c,v=true)=>Q([x,y0,zc+w/2],[x,y0,zc-w/2],[x,y1,zc-w/2],[x,y1,zc+w/2],c,W,v)
  wx(186.9,-266.7,1.1,19,31,0xd8a86a);wx(186.9,-255.3,1.1,19,31,0xd8a86a)
  wx(186.9,-263.4,1.5,23,31.5,0xd8a86a);wx(186.9,-258.6,1.5,23,31.5,0xd8a86a)
  wx(186.97,z0,7.5,21.2,32.6,C.stone2,-.85)
  for(const [za,zb] of[[-265.5,-262.5],[-262.3,-259.7],[-259.5,-256.5]])wx(186.9,(za+zb)/2,zb-za,11.55,14.8,0xe7b77a)
  for(const z of[-266.7,-255.3]){B(186.86,13.4,z,.1,2.6,1.2,C.gold);B(186.8,13.4,z,.14,2.4,1,0xf0c890)}
  for(let j=0;j<14;j++){const a0=PI*j/14,a1=PI*(j+1)/14,p=(r,a)=>[186.95,17.2+r*Math.sin(a),z0+r*Math.cos(a)]
    Q(p(1,a0),p(1,a1),p(3.6,a1),p(3.6,a0),j%2?C.garnet2:C.gold,W)}
  B(186.88,17.4,z0,.16,.6,2,C.lamp)
  prism(rr(184.6,z0,2.75,6.95,1.9,3),15,15.4,C.gold,null,C.soffit)
  prism(rr(184.6,z0,2.6,6.8,1.8,3),15.4,16.6,C.garnet,null,null)
  prism(rr(184.6,z0,2.75,6.95,1.9,3),16.6,16.9,C.gold,C.brass,null)
  for(let z=-266.4;z<=-255.5;z+=.9)B(181.94,16,z,.12,.2,.2,C.cream)
  B(186.3,30.95,z0,7.4,28.1,1,C.garnet);B(182.55,30.95,z0,.14,28.1,1.14,C.gold)
  for(let y=19;y<44;y+=3)B(184.6,y,z0,3.6,.14,1.08,C.gold)
  for(let y=17.6;y<44.6;y+=1.15)B(182.42,y,z0,.12,.22,.34,C.lamp)
  B(185.2,45.5,z0,3,1,.9,C.gold);B(185.2,46.3,z0,1.2,.6,.5,C.lamp)
  prism(rr(184.4,z0,.9,1.1,.45,2),11.55,12.45,C.garnet,null,null)
  prism(rr(184.4,z0,.85,1.05,.42,2),12.45,13.3,0xf2c27c,null,null)
  prism(rr(184.4,z0,1.05,1.25,.5,2),13.3,13.55,C.gold,C.brass,C.gold)
  glow(184.8,46.4,z0,4,0xff5a4a,.9);glow(182.2,31,z0,6,0xffa868,.45);glow(184.4,12.9,z0,2.2,0xffc47a,.7)
  glow(186,13,z0,5,0xffc27e,.45);for(const z of[-266,-261,-256])glow(181.6,15.5,z,3.2,0xffd08a,.85)
  for(const x of[192,197,202]){B(x,22,-251.6,1,22,.8,C.garnet);B(x,22,-251.17,.16,22,.08,C.gold)}
  for(const x of[194.5,199.5])Q([x-.7,19,-251.93],[x+.7,19,-251.93],[x+.7,31,-251.93],[x-.7,31,-251.93],0xd8a86a,[0,0,1],true)
  Q([189.5,11.4,-251.96],[204.5,11.4,-251.96],[204.5,17.5,-251.96],[189.5,17.5,-251.96],C.stone2,[0,0,1],-.6)
  for(const x of[194,200]){B(x,22,-270.4,1,22,.8,C.garnet);B(x,22,-270.83,.16,22,.08,C.gold)}
  Q([196.3,19,-270.07],[197.7,19,-270.07],[197.7,31,-270.07],[196.3,31,-270.07],0xd8a86a,[0,0,-1],true)

  // ── Small lives ──
  let p=S1.P[7],q=atT(p,-4.5,0,0);kiosk(q[0],Y+.15,q[2])
  q=atT(p,-4.4,1.7,0);fig(q[0],Y+.15,q[2],0x2b2a30,null,true)
  q=atT(p,-4.6,-1.6,0);fig(q[0],Y+.15,q[2],0x4a1c24,null,false)
  q=atT(S1.P[5],4.4,.6,0);fig(q[0],Y+.15,q[2],0x22252c,0x1d2a3a)
  q=at(S1.P[2],2.1,0);cab(q[0],Y,q[2],'x',1,0x5a1a22,0xd9c9a2);glow(q[0]+2.3,Y+.98,q[2],1.6,0xfff0c8,.6)
  q=at(S2a.P[1],4.2,0);fig(q[0],Y+.15,q[2],0x2a2228,0x1d2a3a)
  p=S2b.P[7];for(const t of[.3,-.3]){q=atT(p,-5.25,t,0);fig(q[0],Y+.15,q[2],t>0?0x2b2230:0x4a1c24,null,t>0)}
  q=atT(p,-5.25,0,0);B(q[0],Y+2.1,q[2],.04,.7,.04,C.ink);B(q[0],Y+2.45,q[2],1.3,.08,1.3,C.garnet2);B(q[0],Y+2.53,q[2],.65,.08,.65,C.garnet2)
  q=at(S3.P[9],3.2,0);fig(q[0],Y+.15,q[2],0x26242a,0xcfc3a0)
  kiosk(166.2,PY,-257.5);kiosk(170.4,PY,-269.7)
  fig(167.6,PY,-258.9,0x2b2a30,null,true);fig(164.9,PY,-256,0x3a2a24,null,false);fig(172.2,PY,-270.5,0x22252c,null,true)
  fig(183.2,11.55,-263.6,0x4a1c24,null,false);fig(183.7,11.55,-262.9,0x2b2230,null,true);fig(182.9,11.55,-258.2,0x26242a,null,true)
  cab(179.3,PY,-257,'z',-1,0x16362e,0x0c0e10);cab(179.3,PY,-265.8,'z',-1,0x1b2540,0xd8c9a0)
  fig(177.4,PY,-260.8,0x2a2228,0xcfc3a0)
}
