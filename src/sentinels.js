// Paired bronze rain spouts on the hotel's forward pylons. Facets share the
// same profile on both sides, with thin gold planes along the leading edges.
export function sentinels({box,quad,glow}){
 const patina=0x324453,ink=0x101426,bronze=0x936145,ochre=0xe5a24d,gilt=0xffd583
 for(const side of [-1,1]){
   const at=(u,y,t)=>[side*(41+u),y,34+t]
   function facet(points,tone){
     quad(...points.map(p=>at(...p)),tone)
   }
   // Each section is a vertical slice perpendicular to the falcon's gaze.
   // The upper ridge catches the light, the underside falls to black.
   function carve(slices,colors){
     for(let i=1;i<slices.length;i++){
       const ring=([u,lo,hi,r,t])=>[[u,hi,t-r*.45],[u,hi,t+r*.45],
         [u,hi-(hi-lo)*.37,t+r],[u,lo,t+r*.35],[u,lo,t-r*.35],[u,hi-(hi-lo)*.37,t-r]]
       const a=ring(slices[i-1]),b=ring(slices[i])
       for(let j=0;j<6;j++){
         const k=(j+1)%6
         facet([a[j],b[j],b[k],a[k]],colors[j])
       }
       for(const end of [i===1?a:null,i===slices.length-1?b:null])if(end){
         facet([end[0],end[1],end[2],end[3]],colors[1])
         facet([end[3],end[4],end[5],end[0]],colors[2])
       }
     }
   }
   box(...at(0,51,0),6.5,6,6.5,ink)
   box(...at(0,54,0),7.5,.66,7.5,ochre)
   carve([[-3,53,55,2,0],[1,50,61,3.6,0],[6,53,62,2.9,.6],[9,57,66,2.7,1],
          [12,60,65,2.3,1.35],[14,61,63.6,1.3,1.5]],[bronze,patina,ink,bronze,ink,patina])
   carve([[12,61,63.7,1.9,1.35],[16,60.8,63.4,1.16,1.6],[17,58.7,62,.33,1.7]],
     [gilt,ochre,bronze,ink,bronze,ochre])
   for(const face of [-1,1]){
     // Slanted brow and amber eye set deep under it.
     const eye=at(11.6,63,1.3+face*2.5)
     box(...eye,1.58,.64,.53,gilt)
     glow(...eye,3.2,0xff9832,.54)
     facet([[8,66,1+face*1.9],[14.6,64,1.6+face*2.2],
       [14.6,63.2,1.6+face*2.2],[8,64.6,1+face*2.8]],ochre)
     // Swept pinions double as the ribs of a pointed buttress.
     for(let k=0;k<5;k++){
       const t=face*(3.5-k*.38),u=6.4-k*1.32,y=56-k*.35
       const tip=-3.1-k*.94,h=73-2.9*k
       const p=[u,y,t],q=[u+1.6,y+2,t],r=[tip+1,h,t*.58],s=[tip-.55,h-3,t*.58]
       facet([p,q,r,s],k%2?patina:ink)
       facet([q,r,[tip+1,h,t*.58-face*1.35],[u+1.6,y+2,t-face*1.6]],bronze)
       facet([q,r,[tip+.5,h-.8,t*.58+face*.06],[u+.97,y+1.48,t+face*.06]],k===0?gilt:ochre)
     }
   }
 }
}
