// A painted room behind each lit pane. Room placement is fixed to the building,
// so the view through the curtains shifts slightly when leaning forward.
export const glass=`
vec3 windowLight(vec3 paintColor,vec3 pane,vec3 p,vec3 N){
 vec2 q=pane.xy;
 vec2 dp=max(fwidth(q),vec2(.0005));
 float key=pane.z;
 vec3 v=normalize(p-cameraPosition);
 vec2 interior=q+vec2(dot(v,vec3(N.z,0.,-N.x)),v.y)*.26;
 float lit=fract(key*27.6);
 float shade=fract(key*31.03);
 float desk=fract(key*91.1);
 float w=abs(interior.x-.51);
 float fold=.5+.5*sin(interior.x*31.+key);
 float draw=smoothstep(.27-.18*shade,.37-.18*shade,w-.07*sin(q.y*3.14));
 float curtain=draw*(.37+.36*fold);
 float blind=step(.54,lit)*smoothstep(.9-.6*shade,.92-.6*shade,q.y);
 float sill=1.-smoothstep(.025,.065+dp.y,q.y);
 float rail=abs(q.y-.67);
 float frame=1.-smoothstep(.012,.012+dp.y,rail);
 float centre=1.-smoothstep(.016,.016+dp.x,abs(q.x-.5));
 float jamb=1.-smoothstep(.46-dp.x,.5,abs(q.x-.5));
 float lamp=exp(-5.*length((interior-vec2(.2+.53*lit,.41))*vec2(1.25,1.)));
 float floorLine=.1+.19*desk;
 float furniture=(1.-smoothstep(floorLine,floorLine+dp.y,interior.y))*step(.35,desk);
 // No two rooms keep the same hours: neighbourhoods of the facade burn together,
 // from low ember to hot cream, with the odd room in a cold lamp.
 float tier=fract(key*7.31),warmth=fract(key*3.77);
 float block=gsn(p.xz*.035+p.y*.06);
 float glow=mix(.42,1.22,smoothstep(.15,.85,.55*tier+.65*block-.1));
 vec3 windowTint=mix(vec3(1.12,.84,.6),vec3(1.,1.,1.03),warmth);
 windowTint=mix(windowTint,vec3(1.18,.56,.4),step(.86,warmth)*step(tier,.6));
 windowTint=mix(windowTint,vec3(.8,.98,1.1),step(.965,tier));
 paintColor*=windowTint*glow;
 vec3 room=paintColor*(1.43-.56*curtain-.52*blind-.6*furniture)*(.68+.42*q.y);
 // the glass itself is laid in with a dragged brush, not a flat fill
 room*=.88+.24*n(vec2(q.x*7.+key*61.,q.y*1.3+key*17.));
 room+=vec3(1.,.61,.24)*windowTint*lamp*.66*glow;
 // Someone is home: now and then a figure stands at the glass, head and shoulders against the lamp.
 vec2 fp=vec2(interior.x-(.32+.36*fract(key*13.7)),interior.y);
 float head=length((fp-vec2(0.,.5))/vec2(.115,.07));
 float torso=length(max(abs(fp-vec2(0.,.2))-vec2(.1,.17),0.)/vec2(.1,.06));
 float soft=8.*max(dp.x,dp.y);
 float figure=step(fract(key*57.31),.15)*(1.-smoothstep(.92-soft,1.08+soft,min(head,torso)))*(1.-.55*draw);
 room*=1.-.84*figure;
 room=mix(room,vec3(.032,.047,.062),max(max(frame,centre*.74),max(1.-jamb,sill))*.87);
 room+=vec3(.046,.12,.18)*(.5+.5*sin(q.x*13.+q.y*3.+key))*smoothstep(.44,.92,q.y);
 return mix(room,paintColor*1.14,smoothstep(.16,.68,max(dp.x,dp.y)));
}
`
