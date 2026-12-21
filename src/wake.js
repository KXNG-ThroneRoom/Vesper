// Who is still up. One slow field fixed in the world, shared by the city layout (which windows
// get a lit room) and the facade shader (procedural walls). Districts are mostly asleep; inside
// the awake ones, bands of about six floors across a face burn together, and a few towers
// blaze whole. The integer hash is identical in JS and GLSL, so both sides agree.

// Left as authored: the Lyric, the hotel and the Belfry carry their own light, and the opening
// view keeps its lived-in welcome.
export const WAKE_KEEP=[[144,-145.6,45],[-85,-280,55],[31,-386,40],[0,-40,70]]
export const WAKE_EDGE=[.54,.6]

function hash(i,j){
  let h=Math.imul(i|0,0x27d4eb2d)^Math.imul(j|0,0x165667b1)
  h=Math.imul(h^(h>>>15),0x2c1b3c6d); h^=h>>>12
  h=Math.imul(h,0x297a2d39); h^=h>>>15
  return (h>>>0)/4294967296
}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j
  const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy)
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1)
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v
}
const smooth=(a,b,x)=>{const t=Math.min(Math.max((x-a)/(b-a),0),1);return t*t*(3-2*t)}
// 0 asleep .. 1 awake. NaN inside a kept set piece: leave its windows as authored.
export function wakeAt(x,y,z){
  for(const [kx,kz,r] of WAKE_KEEP)if(Math.hypot(x-kx,z-kz)<r)return NaN
  const yb=Math.floor(y/28)*28+14
  const d=noise(x*.0047+3.7,z*.0047+8.1)
  const f=noise((x*.8+z*.6)*.012+17,yb*.03+5)
  return smooth(WAKE_EDGE[0],WAKE_EDGE[1],.65*d+.35*f)
}
// A few towers burn top to bottom regardless of their district.
export const blazes=(x,z)=>hash(Math.floor(x*3.1),Math.floor(z*3.1))>.955

export const wakeGLSL=`
uint wakeHash(int i,int j){
 uint h=uint(i)*0x27d4eb2du^uint(j)*0x165667b1u;
 h=(h^(h>>15))*0x2c1b3c6du; h^=h>>12;
 h*=0x297a2d39u; h^=h>>15;
 return h;
}
float wakeNoise(vec2 p){
 vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f);
 int x=int(i.x),y=int(i.y);
 float a=float(wakeHash(x,y))/4294967296.,b=float(wakeHash(x+1,y))/4294967296.;
 float c=float(wakeHash(x,y+1))/4294967296.,d=float(wakeHash(x+1,y+1))/4294967296.;
 return a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y;
}
float wake(vec3 p){
 float yb=floor(p.y/28.)*28.+14.;
 float d=wakeNoise(p.xz*.0047+vec2(3.7,8.1));
 float f=wakeNoise(vec2((p.x*.8+p.z*.6)*.012+17.,yb*.03+5.));
 return smoothstep(${WAKE_EDGE[0]},${WAKE_EDGE[1]},.65*d+.35*f);
}
`
