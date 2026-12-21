// Which audit boxes lie in a road bore (collision.js voids, filled by roads.js)? Prints the bores and,
// for each box given as x0,y0,z0,x1,y1,z1, the share of a 1 m sample lattice inside any bore.
import * as T from 'three'
const {architecture}=await import('../../src/architecture.js')
architecture(new T.Scene(),{clock:{value:0}})
const {voids}=await import('../../src/collision.js')
const inVoid=(x,y,z)=>voids.some(v=>{const dx=x-v.c[0],dz=z-v.c[2],s=dx*v.dir[0]+dz*v.dir[1],l=dz*v.dir[0]-dx*v.dir[1];if(Math.abs(s)>v.hl+1||Math.abs(l)>v.hw+1)return false;const y0=v.c[1]+v.slope*s;return y>y0+v.lo-1&&y<y0+v.hi+1})
console.log('bores',voids.length,voids.map(v=>v.c.map(Math.round).join(',')).join(' | '))
for(const a of process.argv.slice(2)){const [x0,y0,z0,x1,y1,z1]=a.split(',').map(Number);let n=0,k=0
 for(let x=x0;x<=x1;x+=1)for(let y=y0;y<=y1;y+=1)for(let z=z0;z<=z1;z+=1){n++;if(inVoid(x,y,z))k++}
 console.log(a,'in a bore:',(100*k/n).toFixed(0)+'%')}
