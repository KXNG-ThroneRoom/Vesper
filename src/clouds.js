import * as T from 'three'
import {randomSequence} from './batch.js'

// A wraparound study in charcoal, painted once. The two sides of each drag
// leave different marks: a heavy heel, then parallel, broken bristle tips.
export function cloudStudy(){
 const rand=randomSequence(927)
 const width=3072,height=768
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const ink=canvas.getContext('2d',{alpha:false})
 ink.fillStyle='#808080'
 ink.fillRect(0,0,width,height)

 function drag(x,y,span,thick,slope,bow,light,strength){
   const tail=rand()>.5?1:-1
   function tuft(start,end,offset,pressure,alpha){
     const path=new Path2D()
     for(let side=-1;side<=1;side+=2){
       for(let i=0;i<=12;i++){
         const t=start+(end-start)*(side<0?i:12-i)/12
         const s=t*2-1
         const v=slope*span*s*.5+bow*(s*s-1.)
         const r=Math.pow(Math.max(0,1-s*s),.46)
         const edge=r*(1-.48*s*tail)*(offset+pressure*side*(.71+rand()*.47))
         path.lineTo(span*s*.5,v+thick*edge)
       }
     }
     path.closePath()
     ink.globalAlpha=alpha*strength
     ink.fill(path)
     if(x<span/2||x>width-span/2){
       const shift=x<width/2?width:-width
       ink.translate(shift,0);ink.fill(path);ink.translate(-shift,0)
     }
   }
   ink.fillStyle=light?'#ffffff':'#000000'
   // Repeat only marks which cross the seam at the back of the sky.
   ink.save()
   ink.translate(x,y)
   tuft(0,1,0,.41,.39)
   for(let i=0;i<12;i++){
     const narrow=i>4
     tuft(rand()*.23,1-rand()*.26,(rand()-.5)*1.1,narrow?.018:.13,rand()*.47+.11)
   }
   ink.restore()
 }
 for(let layer=0;layer<3;layer++){
   const count=[190,520,1150][layer]
   for(let i=0;i<count;i++){
     const x=rand()*width, y=80+rand()*590
     const reach=(.24+rand()*.76)*[410,186,86][layer]
     const angle=x*Math.PI*2/width
     const slope=.23*Math.sin(angle*3+y*.004)-.16*Math.cos(angle*2)+.14*(rand()-.5)
     const thick=reach*(.09+.19*rand())
     const arc=(rand()-.5)*reach*.21
     const light=rand()<.44
     drag(x,y,reach,thick,slope,arc,light,[.57,.4,.28][layer])
   }
 }
 const tex=new T.CanvasTexture(canvas)
 tex.flipY=false
 tex.wrapS=T.RepeatWrapping
 return tex
}
