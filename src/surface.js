// Static building palettes are RGB24. Carry the finish in the spare byte
// through the drawing helpers, then split it out before uploading the RGB.
// Zero keeps the original treatment for unmarked paint and custom meshes.
export const finish={masonry:1,iron:2,bronze:3,timber:4,brick:5,glass:6,gold:7} // gold: the one city gold, lit by angle (src/gold.js)
export const surface=(rgb,id)=>(rgb&0xffffff)|(id<<24)
