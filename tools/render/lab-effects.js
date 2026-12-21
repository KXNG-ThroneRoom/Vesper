// Lab post passes for the game's frame (prototypes to cost and to look at; not shipped).
// Each effect: render() runs its passes after the game's frame; most composite onto the canvas so
// they can be seen. Costs are measured by tools/render/lab.mjs --wall (difference with and without).
//   bloom    physically shaped bloom: 6-level 13-tap downsample + tent upsample chain (CoD/Jimenez)
//   gtao     half-res ground-truth-style AO from depth only (2 slices x 2 sides x 8 steps) + 4x4 blur
//   ssr      half-res screen-space reflection march, 24 steps + 4 refine, on every pixel (worst case)
//   contact  full-res contact shadows toward the moon, 12 steps
//   taa      full-res temporal resolve: depth reprojection + 3x3 YCoCg neighbourhood clip, ping-pong history
//   volume   quarter-res ray-marched light in the air: lamp volumes, moon with the shadow map, the
//            searchlight cone; rain adds forward-scattering droplets (rainAir). 24 jittered steps,
//            depth-aware upsample, composited over the frame.
import * as T from 'three'
import {spillGLSL} from '../../src/spill.js'
import {busGLSL,busSpotUniforms} from '../../src/bus.js'
import {rainU,rainGLSL} from '../../src/rain.js'

const VS='varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}'
const plane=new T.PlaneGeometry(2,2)
const cam=new T.Camera()
function quad(frag,uniforms,extra={}){
 return new T.Mesh(plane,new T.ShaderMaterial({uniforms,vertexShader:VS,fragmentShader:'varying vec2 st;\n'+frag,depthTest:false,depthWrite:false,...extra}))
}
function rt(w,h,label,type=T.HalfFloatType){const r=new T.WebGLRenderTarget(w,h,{type,depthBuffer:false});r.__lab=label;return r}

export function labEffects(renderer,film,u,camera,scene){
 const F=film.frame
 const W=()=>F.width,H=()=>F.height
 const common={depthMap:{value:F.depthTexture},frameMap:{value:F.texture},clipRange:{value:new T.Vector2()},
  proj:{value:new T.Matrix4()},projInv:{value:new T.Matrix4()},viewInv:{value:new T.Matrix4()},view:{value:new T.Matrix4()},
  prevViewProj:{value:new T.Matrix4()},texelSize:{value:new T.Vector2()},frameNo:{value:0}}
 const depthGLSL=`
  uniform highp sampler2D depthMap;uniform sampler2D frameMap;uniform vec2 clipRange,texelSize;uniform mat4 proj,projInv,viewInv,view,prevViewProj;uniform float frameNo;
  float viewZ(vec2 p){float z=texture2D(depthMap,p).r;return clipRange.x/mix(1.,clipRange.x/clipRange.y,z);}
  vec3 viewPos(vec2 p){vec4 r=projInv*vec4(p*2.-1.,1.,1.);vec3 d=r.xyz/r.w;return d*(viewZ(p)/-d.z);}
  vec3 viewNormal(vec2 p,vec3 P){vec3 a=viewPos(p+vec2(texelSize.x,0.))-P,b=viewPos(p+vec2(0.,texelSize.y))-P;vec3 c=P-viewPos(p-vec2(texelSize.x,0.)),d=P-viewPos(p-vec2(0.,texelSize.y));
   vec3 x=abs(a.z)<abs(c.z)?a:c,y=abs(b.z)<abs(d.z)?b:d;return normalize(cross(x,y));}
  float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 `
 const show=(tex,blend,mode)=>quad(`uniform sampler2D src;void main(){vec4 s=texture2D(src,st);gl_FragColor=${mode};}`,{src:{value:tex}},{transparent:true,blending:T.CustomBlending,...blend})
 // composites onto the canvas must not clear it first
 const draw=(mesh,target)=>{renderer.setRenderTarget(target);const ac=renderer.autoClear;if(!target)renderer.autoClear=false;renderer.render(mesh,cam);renderer.autoClear=ac}
 const fx={}
 function sync(){
  common.clipRange.value.set(camera.near,camera.far)
  common.proj.value.copy(camera.projectionMatrix);common.projInv.value.copy(camera.projectionMatrixInverse)
  common.viewInv.value.copy(camera.matrixWorld);common.view.value.copy(camera.matrixWorldInverse)
  common.texelSize.value.set(1/W(),1/H());common.frameNo.value++
 }
 // ── bloom ──
 {
  const levels=[];let made=0
  const down=quad(`uniform sampler2D src;uniform vec2 px;void main(){
   vec3 a=texture2D(src,st+px*vec2(-2,2)).rgb,b=texture2D(src,st+px*vec2(0,2)).rgb,c=texture2D(src,st+px*vec2(2,2)).rgb,
   d=texture2D(src,st+px*vec2(-2,0)).rgb,e=texture2D(src,st).rgb,f=texture2D(src,st+px*vec2(2,0)).rgb,
   g=texture2D(src,st+px*vec2(-2,-2)).rgb,h=texture2D(src,st+px*vec2(0,-2)).rgb,i=texture2D(src,st+px*vec2(2,-2)).rgb,
   j=texture2D(src,st+px*vec2(-1,1)).rgb,k=texture2D(src,st+px*vec2(1,1)).rgb,l=texture2D(src,st+px*vec2(-1,-1)).rgb,m=texture2D(src,st+px*vec2(1,-1)).rgb;
   gl_FragColor=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}`,{src:{value:null},px:{value:new T.Vector2()}})
  const up=quad(`uniform sampler2D src;uniform vec2 px;void main(){
   vec3 s=texture2D(src,st).rgb*4.+(texture2D(src,st+px*vec2(1,0)).rgb+texture2D(src,st-px*vec2(1,0)).rgb+texture2D(src,st+px*vec2(0,1)).rgb+texture2D(src,st-px*vec2(0,1)).rgb)*2.
    +texture2D(src,st+px).rgb+texture2D(src,st-px).rgb+texture2D(src,st+px*vec2(1,-1)).rgb+texture2D(src,st+px*vec2(-1,1)).rgb;
   gl_FragColor=vec4(s/16.,.7);}`,{src:{value:null},px:{value:new T.Vector2()}},{transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor})
  const out=show(null,{blendSrc:T.OneFactor,blendDst:T.OneFactor},'vec4(s.rgb*.04,1.)')
  fx.bloom={render(){
   if(made!==W()){levels.forEach(l=>l.dispose());levels.length=0;let w=W(),h=H();for(let i=0;i<6;i++){w=Math.max(1,w>>1);h=Math.max(1,h>>1);levels.push(rt(w,h,'bloom'))}made=W()}
   let src=F.texture,sw=W(),sh=H()
   for(const l of levels){down.material.uniforms.src.value=src;down.material.uniforms.px.value.set(1/sw,1/sh);draw(down,l);src=l.texture;sw=l.width;sh=l.height}
   for(let i=levels.length-1;i>0;i--){up.material.uniforms.src.value=levels[i].texture;up.material.uniforms.px.value.set(1/levels[i].width,1/levels[i].height);draw(up,levels[i-1])}
   out.material.uniforms.src.value=levels[0].texture;draw(out,null)
  }}
 }
 // ── gtao (half res, depth only) ──
 {
  let ao=null,blur=null
  const pass=quad(depthGLSL+`void main(){
   vec3 P=viewPos(st);float z=-P.z;if(z>400.){gl_FragColor=vec4(1.);return;}
   vec3 N=viewNormal(st,P),V=normalize(-P);
   float R=2.5,rs=R*proj[1][1]*.5/z;          // radius in uv
   if(rs<texelSize.y*2.){gl_FragColor=vec4(1.);return;}
   float j=hash(gl_FragCoord.xy+frameNo*7.1),vis=0.;
   for(int s=0;s<2;s++){
    float a=(float(s)+j)*1.5708;vec2 dir=vec2(cos(a),sin(a));
    vec3 axis=normalize(cross(vec3(dir,0.),V)),pn=N-axis*dot(N,axis);float pl=length(pn);
    float n=atan(dot(pn,cross(V,axis))/max(pl,1e-4),dot(pn,V)/max(pl,1e-4));
    n=-sign(dot(cross(V,axis),pn))*acos(clamp(dot(pn,V)/max(pl,1e-4),-1.,1.));
    float h0=-1.,h1=-1.;
    for(int k=1;k<=8;k++){
     float t=(float(k)-.5+.5*hash(gl_FragCoord.yx+float(k)))/8.;t*=t;
     vec2 o=dir*rs*t*vec2(texelSize.y/texelSize.x,1.);
     vec3 A=viewPos(st+o)-P,B=viewPos(st-o)-P;
     float la=length(A),lb=length(B),fa=1.-smoothstep(R*.6,R,la),fb=1.-smoothstep(R*.6,R,lb);
     h0=max(h0,mix(-1.,dot(A/la,V),fa));h1=max(h1,mix(-1.,dot(B/lb,V),fb));
    }
    float c0=-acos(clamp(h1,-1.,1.)),c1=acos(clamp(h0,-1.,1.));
    c0=n+max(c0-n,-1.5708);c1=n+min(c1-n,1.5708);
    vis+=pl*.25*(-cos(2.*c0-n)+cos(n)+2.*c0*sin(n)-cos(2.*c1-n)+cos(n)+2.*c1*sin(n));
   }
   gl_FragColor=vec4(vec3(clamp(vis*.5,0.,1.)),1.);}`,common)
  const bl=quad(`uniform sampler2D src;uniform vec2 px;void main(){float s=0.;for(int i=-2;i<2;i++)for(int j=-2;j<2;j++)s+=texture2D(src,st+(vec2(i,j)+.5)*px).r;gl_FragColor=vec4(vec3(s/16.),1.);}`,{src:{value:null},px:{value:new T.Vector2()}})
  const out=show(null,{blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor},'vec4(vec3(mix(1.,s.r,.85)),1.)')
  fx.gtao={render(){
   if(!ao||ao.width!==Math.ceil(W()/2)){ao?.dispose();blur?.dispose();ao=rt(Math.ceil(W()/2),Math.ceil(H()/2),'gtao',T.UnsignedByteType);blur=rt(ao.width,ao.height,'gtao',T.UnsignedByteType)}
   sync();draw(pass,ao);bl.material.uniforms.src.value=ao.texture;bl.material.uniforms.px.value.set(1/ao.width,1/ao.height);draw(bl,blur)
   out.material.uniforms.src.value=blur.texture;draw(out,null)
  }}
 }
 // ── ssr (half res, every pixel: worst case) ──
 {
  let t=null
  const pass=quad(depthGLSL+`void main(){
   vec3 P=viewPos(st);if(-P.z>300.){gl_FragColor=vec4(0.);return;}
   vec3 N=viewNormal(st,P),R=reflect(normalize(P),N);
   float j=hash(gl_FragCoord.xy+frameNo),stepL=.6+.1*(-P.z);vec3 Q=P;vec2 uv=st;float hit=0.;
   for(int i=0;i<24;i++){Q+=R*stepL*(1.+float(i)*.15)*(.5+j);vec4 c=proj*vec4(Q,1.);uv=c.xy/c.w*.5+.5;
    if(c.w<=0.||uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)break;
    float d=-Q.z-viewZ(uv);if(d>0.&&d<3.){hit=1.;break;}}
   gl_FragColor=vec4(texture2D(frameMap,uv).rgb*hit,hit);}`,common)
  const out=show(null,{blendSrc:T.OneFactor,blendDst:T.OneFactor},'vec4(s.rgb*.0,0.)')
  fx.ssr={render(){if(!t||t.width!==Math.ceil(W()/2)){t?.dispose();t=rt(Math.ceil(W()/2),Math.ceil(H()/2),'ssr')}sync();draw(pass,t);out.material.uniforms.src.value=t.texture;draw(out,null)}}
 }
 // ── contact shadows toward the moon (full res) ──
 {
  let t=null
  const pass=quad(depthGLSL+`uniform vec3 moonDir;void main(){
   vec3 P=viewPos(st);if(-P.z>200.){gl_FragColor=vec4(1.);return;}
   vec3 L=normalize(mat3(view)*moonDir);float j=hash(gl_FragCoord.xy+frameNo),sh=1.;
   for(int i=1;i<=12;i++){vec3 Q=P+L*(float(i)+j)*.12*(1.+-P.z*.01);vec4 c=proj*vec4(Q,1.);vec2 uv=c.xy/c.w*.5+.5;
    float d=-Q.z-viewZ(uv);if(d>.02&&d<.6){sh=0.;break;}}
   gl_FragColor=vec4(vec3(sh),1.);}`,{...common,moonDir:u.moon})
  const out=show(null,{blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor},'vec4(vec3(mix(1.,s.r,.0)),1.)')
  fx.contact={render(){if(!t||t.width!==W()){t?.dispose();t=rt(W(),H(),'contact',T.UnsignedByteType)}sync();draw(pass,t);out.material.uniforms.src.value=t.texture;draw(out,null)}}
 }
 // ── taa resolve (full res) ──
 {
  let hist=[null,null],i=0
  const prev=new T.Matrix4()
  const pass=quad(depthGLSL+`uniform sampler2D history;
   vec3 ycc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
   vec3 rgb(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
   void main(){
    vec3 W=(viewInv*vec4(viewPos(st),1.)).xyz;vec4 pc=prevViewProj*vec4(W,1.);vec2 pv=pc.xy/pc.w*.5+.5;
    vec3 c=ycc(texture2D(frameMap,st).rgb),mn=c,mx=c;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 s=ycc(texture2D(frameMap,st+vec2(x,y)*texelSize).rgb);mn=min(mn,s);mx=max(mx,s);}
    vec3 h=clamp(ycc(texture2D(history,pv).rgb),mn,mx);
    float a=(pv.x<0.||pv.y<0.||pv.x>1.||pv.y>1.)?1.:.1;
    gl_FragColor=vec4(rgb(mix(h,c,a)),1.);}`,{...common,history:{value:null}})
  const out=show(null,{blendSrc:T.ZeroFactor,blendDst:T.OneFactor},'s') // touches the canvas so a read-back waits for the resolve
  fx.taa={render(){
   if(!hist[0]||hist[0].width!==W()){hist.forEach(h=>h?.dispose());hist=[rt(W(),H(),'taa'),rt(W(),H(),'taa')]}
   sync();common.prevViewProj.value.copy(prev);pass.material.uniforms.history.value=hist[i].texture;draw(pass,hist[1-i]);out.material.uniforms.src.value=hist[1-i].texture;draw(out,null);i=1-i
   prev.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  }}
 }
 // ── volumetric light in the air (quarter res) ──
 {
  let t=null
  const U={...common,...busSpotUniforms,...rainU,cityLight:u.cityLight,laneLight:u.laneLight,roadLight:u.roadLight,underLight:u.underLight,
   shadowMatrix:u.shadowMatrix,shadowMapStatic:u.shadowMapStatic,moon:u.moon,clock:u.clock,
   volGain:{value:globalThis.labVolGain??1},rainBoost:{value:globalThis.labRainBoost??1}}
  const pass=quad(depthGLSL+spillGLSL+busGLSL.replace(/#ifndef VESPER_BUS[\s\S]*?uniform vec4 busSpotP,busSpotD,busSpotC;/,'uniform vec4 busSpotP,busSpotD,busSpotC;').replace(/vec3 busSpot\(vec3 c[\s\S]*$/,'')+rainGLSL+`
   uniform mat4 shadowMatrix;uniform sampler2D shadowMapStatic;uniform vec3 moon;uniform float volGain,rainBoost,clock;
   float moonVis(vec3 p){vec3 q=(shadowMatrix*vec4(p,1.)).xyz*.5+.5;if(max(abs(q.x-.5),abs(q.y-.5))>.5)return .5;return step(q.z-.0002,texture2D(shadowMapStatic,q.xy).x);}
   vec3 lampAir(vec3 p){vec3 l=cityLightAt(p);if(p.y<-272.)l+=(laneLightAt(p)+underLightAt(p)*(1.-laneXZ(p)))*1.28;if(p.y>-252.&&p.y<-104.)l+=roadLightAt(p)*1.12;return l;}
   float hg(float c,float g){return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5));}
   void main(){
    vec3 P=viewPos(st);float far=min(-P.z,220.);
    vec3 E=viewInv[3].xyz,D=normalize(mat3(viewInv)*P);float L=far/max(-normalize(P).z,1e-3);L=min(L,length(P));L=min(L,260.);
    float j=hash(gl_FragCoord.xy+fract(frameNo*.618)*97.);
    float rain=rainAir*(1.-rainSnow);
    vec3 S=vec3(0.);float Tr=1.;
    const int N=24;
    for(int i=0;i<N;i++){
     float t0=L*pow((float(i)+j)/float(N),1.6),t1=L*pow((float(i)+1.+j)/float(N),1.6),dt=t1-t0;
     vec3 p=E+D*t0;
     float open=rain>0.?rainReach(p,rainLean.xy,0.):0.;
     float sig=.0035+.012*rain*open*rainBoost;                 // haze + rain droplets (per metre)
     float g=mix(.35,.75,rain*open);                            // drops scatter strongly forward
     vec3 lamp=lampAir(p);
     vec3 Ls=lamp*(.25+.75*hg(.6,g))*3.;                       // lamps: mostly around the eye, forward-lit
     Ls+=vec3(.55,.6,.78)*.06*moonVis(p)*hg(dot(D,moon),g);    // moonlight shafts between the towers
     float sp=busSpotAt(p);if(sp>0.)Ls+=busSpotC.rgb*sp*hg(dot(D,-busSpotD.xyz),g)*1.5;
     float a=exp(-sig*dt);
     S+=Tr*Ls*sig*dt*volGain;Tr*=a;
    }
    gl_FragColor=vec4(S,Tr);}`,U)
  const up=quad(depthGLSL+`uniform sampler2D vol;void main(){vec4 v=texture2D(vol,st);gl_FragColor=vec4(v.rgb,mix(1.,v.a,.35));}`,{...common,vol:{value:null}},{transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.SrcAlphaFactor})
  fx.volume={get target(){return t},render(){
   if(!t||t.width!==Math.ceil(W()/4)){t?.dispose();t=rt(Math.ceil(W()/4),Math.ceil(H()/4),'volume')}
   U.volGain.value=globalThis.labVolGain??1;U.rainBoost.value=globalThis.labRainBoost??1
   sync();draw(pass,t);up.material.uniforms.vol.value=t.texture;draw(up,null)
  }}
 }
 return fx
}
