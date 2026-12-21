// The plinths of the hotel's two forward sentinels. The figures on them, a pair of gilt civic
// eagles, are cast statuary now (src/ornament.js hotelEagles, built from src/statuary.js); their
// old faceted quads read as flat cut-outs from the Terrace. The plinth stays here, in the hotel's
// own batch, so it remains part of the building's collision.
import {GILT} from './gold.js'
export const SENTINELS=[-1,1].map(side=>({side,x:side*41,y:54.33,z:34}))
export function sentinels({box}){
 const ink=0x101426,ochre=GILT // the band under the eagles
 for(const {x,z} of SENTINELS){
   box(x,51,z,6.5,6,6.5,ink)
   box(x,54,z,7.5,.66,7.5,ochre)
 }
}
