import {crescent} from './east.js'
import {hollow,liftCage,liftAt,liftRide} from './hollow.js'
import {lyric} from './lyric.js'
import {causeways} from './ways.js'
import {belfry} from './belfry.js'
import {heights} from './heights.js'
import {arcade} from "./arcade.js"
import {crown} from "./crown.js"
import {outskirts} from "./outskirts.js"
import {station} from "./station.js"
import {spine} from "./spine.js"
import {createWorld} from './collision.js'
import {levels} from './levels.js'
import {strata} from './strata.js'
import {skyline,gallery} from './city.js'
import {landmark} from './landmark.js'
import {district,rail} from './district.js'
import {viaduct} from './viaduct.js'
import {terrace} from './terrace.js'
import {assemble} from './batch.js'

// Use the same solids for the playable district and the automated flight check.
// Capture shadows before distant scenery and the approach behind the terrace.
export function architecture(scene,u,captureShadows=()=>{}){
  function add(draw,x=0,y=0,z=0,angle=0){
   const g=assemble(draw,u,draw===terrace?"TERRACE":draw===viaduct?"RAIL":"BUILDING")
   g.position.set(x,y,z);g.rotation.y=angle;scene.add(g)
   return g
  }
  add(skyline).traverse(o=>{if(o.material?.defines?.BUILDING)o.material.defines.AVENUE=1})
  add(levels)
  add(strata)
  add(gallery,0,79,-26)
  const hotel=add(landmark,...district.hotel)
  hotel.traverse(o=>{if(o.material?.defines?.BUILDING)o.material.defines.HOTEL=1})
  const track=add(viaduct,...rail.origin,rail.turn)
  track.updateMatrixWorld()
  add(terrace)
  add(heights)
  add(causeways)
  add(crescent)
  add(hollow)
  add(lyric,...district.lyric,Math.PI)
  add(belfry,...district.belfry)
  add(crown)
  add(arcade)
  // The Wick: public stair-tower from the abyss floor to the Moon Belvedere (src/spine.js).
  add(spine)
  captureShadows()
  // Gather static collision surfaces before adding the moving train and weather.
  const south=add(draw=>skyline(draw,true),0,0,0,Math.PI)
  south.traverse(o=>{if(o.material?.defines?.BUILDING)Object.assign(o.material.defines,{AVENUE:1,SOUTH:1})})
  const hall=assemble(station,u)
  hall.rotation.y=Math.PI;south.add(hall)
  south.visible=false
  const world=createWorld(scene)
  // The lamp-lift cage moves on the scene clock; it rides inside its rails, outside collision.
  const cage=add(liftCage,...liftAt)
  cage.children.forEach(m=>{m.frustumCulled=false;m.onBeforeRender=()=>{
    m.position.y=liftRide(u.clock?.value??0)-liftAt[1];m.updateMatrixWorld(true)}})
  // Beyond the flight bounds, distant silhouettes need no collision geometry.
  add(outskirts)
  return {world,south,track}
}
