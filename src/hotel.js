// Floodlights tucked just above the stepped setbacks wash the fluted stone.
// Local coordinates use the same dimensions as the hotel model.
export const hotel=`
float rake(vec2 p,float spread,float radius){
 float y=max(.0,p.y);
 float width=1.4+spread*y;
 float x=abs(p.x)/width;
 return smoothstep(-.5,.65,p.y)*exp(-1.75*x*x-y/radius);
}
vec3 facadeLights(vec3 c,vec3 p,vec3 N,vec3 tint) {
 vec2 pos=vec2(abs(p.x),p.y);
 float crown=rake(pos-vec2(25.,53.),.27,14.)+
   .84*rake(pos-vec2(16.,37.),.16,14.)+
   .69*rake(pos-vec2(31.,37.),.24,9.);
 float lower=rake(pos-vec2(36.,-71.),.103,31.)+
   .66*rake(pos-vec2(14.,-71.),.14,36.);
 float reflectivity=clamp(length(tint)*4.,.15,1.);
 float w=reflectivity*(.5+.5*abs(N.z))*(.65+.48*n(p.xy*vec2(.68,.07)));
 c+=w*(crown*vec3(.86,.38,.079)+lower*vec3(.095,.42,.64));
 c+=vec3(.19,.068,.016)*exp(-.041*length(vec2(p.x,p.y-69.)))*reflectivity;
 return c;
}`
