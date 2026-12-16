// One wind for the whole district. Everything that moves in the air (banners,
// bells, trees, steam, rain, cloud, litter) reads the same direction, strength
// and gust fronts, so the city moves together.
//
// The air comes off the sea from the west-south-west and blows toward the
// east-north-east. Over about four minutes it veers ±22° and back. Gust fronts
// roll downwind at 14 m/s as broad bands, so a banner on one tower lifts a
// moment before the one downwind of it. Air is stronger with height: calm in
// the depths, brisk on the roofs, hard above the cloud deck.
//
// Uniform: u.wind.value = Vector3(dirX, dirZ, strength) where (dirX, dirZ) is
// the unit direction the air moves TOWARD and strength is 0..1 (typ. .45–.8).
// Time: use the shared `clock` uniform (seconds; stops under reduced motion).

export const WIND_FRONT_SPEED=14

// GLSL. Declares only `uniform vec3 wind;`. Pass the clock in yourself.
//   float windGust(vec3 p,float t)  0..1, the gust front passing p
//   vec3  windAt(vec3 p,float t)    world-space air velocity, roughly 0..1.6
//   float windSway(vec3 p,float t,float seed)  -1..1 flutter for small things
export const windGLSL=`
 uniform vec3 wind;
 float windGust(vec3 p,float t){
  float a=dot(p.xz,wind.xy)-${WIND_FRONT_SPEED.toFixed(1)}*t;
  float b=dot(p.xz,vec2(-wind.y,wind.x));
  float g=.5+.5*sin(a*.019+1.7*sin(b*.011))*sin(a*.0071+1.3+b*.0043);
  return clamp(g,0.,1.);
 }
 float windHeight(float y){return clamp(.3+(y+120.)/420.,.3,1.45);}
 vec3 windAt(vec3 p,float t){
  return vec3(wind.x,0.,wind.y)*wind.z*windHeight(p.y)*(.45+.75*windGust(p,t));
 }
 float windSway(vec3 p,float t,float seed){
  float g=windGust(p,t);
  return sin(t*(1.7+g*2.3)+seed*6.283)*(.35+.65*g)+.3*sin(t*5.3+seed*17.);
 }
`

const BASE=Math.atan2(.38,.92) // toward ENE (x east, z south → negative z is north)
export function windDirection(t){
 const veer=.38*Math.sin(t*2*Math.PI/240)+.08*Math.sin(t*.071)
 const a=BASE+veer
 return [Math.cos(a),-Math.sin(a)]
}
export function windStrength(t){return .6+.12*Math.sin(t*.043)+.08*Math.sin(t*.13+1)}

export function windGust(x,z,t){
 const [dx,dz]=windDirection(t)
 const a=x*dx+z*dz-WIND_FRONT_SPEED*t,b=-x*dz+z*dx
 const g=.5+.5*Math.sin(a*.019+1.7*Math.sin(b*.011))*Math.sin(a*.0071+1.3+b*.0043)
 return Math.min(1,Math.max(0,g))
}
export function windHeight(y){return Math.min(1.45,Math.max(.3,.3+(y+120)/420))}
// CPU mirror of the GLSL windAt: [vx, vy, vz].
export function windAt(x,y,z,t){
 const [dx,dz]=windDirection(t),s=windStrength(t)*windHeight(y)*(.45+.75*windGust(x,z,t))
 return [dx*s,0,dz*s]
}
export function updateWind(u,t){
 const [dx,dz]=windDirection(t)
 u.wind.value.set(dx,dz,windStrength(t))
}
