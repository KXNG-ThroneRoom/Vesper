// Vesper's first district. Positions are metres, +Y up, -Z north.
// The same railway transform drives its model, headlight and sound. (r8: the train is solid car by
// car while it moves, src/movers.js; the old clearance envelope over this straight is gone.)
export const rail = {
  origin:[0,-44,-127], turn:-.37, speed:32, run:800
}
export const district = {
  ground:-325, lyric:[144,0,-145.6], hotel:[-85,0,-280], belfry:[31,0,-386],
  club:[117,77,-270], market:[-48,-118,-181],
  launch:[0,0,-10]
}

// An approach over the express followed by a circuit through open air.
// The last two approaches share a tangent, so the loop needs no cut.
export const arrival=[district.launch,[0,-10,-59],[0,-21,-114]]
export const circuit=[
  [0,-21,-114], [0,-25,-161],[-12,-29,-216],[-6,-36,-263],
  [10,-39,-312],[-9,-30,-345],[-24,-7,-395],[-5,12,-428],
  [66,43,-428],[139,81,-417],[172,103,-379],[173,102,-312],
  [150,80,-256],[147,51,-206],[128,32,-164],[73,21,-152],
  [15,-15,-157],[-26,-38,-165],[-53,-51,-197],[-78,-68,-223],
  [-99,-84,-201],[-84,-94,-178],[-34,-93,-162],[-22,-76,-123],
  [-40,-49,-86],[-38,-35,-55],[-11,-21,-46],[2,-18,-72]
]
