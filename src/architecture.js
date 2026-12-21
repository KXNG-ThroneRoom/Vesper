import * as T from 'three'
import {crescent} from './east.js'
import {hollow,liftCage,liftAt,liftRide} from './hollow.js'
import {lyric} from './lyric.js'
import {causeways} from './ways.js'
import {belfry} from './belfry.js'
import {heights} from './heights.js'
import {arcade} from "./arcade.js"
import {crown} from "./crown.js"
import {outskirts,bridgeTram,tramAt,tramRide} from "./outskirts.js" // EDGES 2026-12-15: bridge tram
import {station} from "./station.js"
import {spine} from "./spine.js"
import {sky,rig} from "./sky.js"
import {depths,lamplighter,lamplighterAt,kitchenPuff,kitchenPuffAt} from "./depths.js"
import {life,traffic,ink} from './life.js'
import {blimp} from './blimp.js'
import {createWorld,layered} from './collision.js'
import {movers} from './movers.js' // r8: the express is solid car by car while it moves
import {lining} from './avenue.js' // the tram avenue's vaulted tower bases: one arch for paint, collision and lining
import {dropHidden} from './hidden.js' // r8: boxes sealed inside other boxes are not drawn
import {separateCoplanar} from './zfight.js'
import {levels} from './levels.js'
import {strata} from './strata.js'
import {skyline,gallery} from './city.js'
import {landmark} from './landmark.js'
import {district,rail} from './district.js'
import {viaduct} from './viaduct.js'
import {terrace} from './terrace.js'
import {assemble} from './batch.js'
import {links} from './links.js' // r3-reach: Exchange Descent connectors
import {drift} from './drift.js' // r4-air: wind-borne litter and pigeon flocks
import {greenery} from './greenery.js' // r4-green: balcony and terrace planting
import {banners} from './banners.js' // r4-cloth: cloth in the wind
import {swing,overhear} from './swing.js' // R4-SWING: hung and pivoting things
import {details} from './details.js' // r4-facades: building identity and micro-detail
import {ornament} from './ornament.js' // feat/ornament: cast statuary and carved ornament on the towers
import {gatherLamps,reachLamps,splatLamps,lampFilter,volumes} from './spill.js' // r6-light: gather + splat after the Undercity
import {lightOccluders} from './light-bake.js' // r6-light: shadow-ray solids for the progressive bake
import {stations as gondolaStations,gondolas} from './gondolas.js' // r5-gondola: luxury sky gondolas
import {smoke} from './smoke.js' // r5-smoke: chimney smoke and roof steam that part around the glider
import {roads,roadTraffic,carveTowers,LAMPS as ROAD_LAMPS} from './roads.js' // r5-roads: elevated motor roads and their traffic; r7-roads: tunnels carved through the towers
import {civic,civicRig,civicVeil,civicLife} from './civic.js' // r6-civic: Accord Square, the civic tier and its skyways
import {eye} from './eye.js' // r6-eye: the Belfry's watching eye, its searchlight and the Board of Hours billboards
import {undercity} from './undercity.js' // r6-under: the floor of the city
import {skyrail,skyTransit} from './monorail.js' // r7-sky: the Overhead (suspended monorail) and the sky limousines
import {railway} from './railway.js' // r7-train: the District Loop
import {labour} from './labour.js' // r7-labour: paternosters, inclines, cranes, conveyors, floor traffic and the canal

// r6-light: the grids splatted before frame 0. The rest start dark and the worker fills them
// before the player can reach them (they lie 100-336 m below the terrace).
const INSTANT=['cityLight']

// Use the same solids for the playable district and the automated flight check.
// Capture shadows before distant scenery and the approach behind the terrace.
// opts.defer: leave the r8 refinement pass (refine(), below) for the caller to run after the first
// frame; otherwise (tests, tools) it runs before returning.
export function architecture(scene,u,captureShadows=()=>{},{defer=false}={}){
  function add(draw,x=0,y=0,z=0,angle=0,strips=false){
   const g=assemble(draw,u,draw===terrace?"TERRACE":draw===viaduct?"RAIL":"BUILDING",strips) // strips: thin gilt lines kept a steady pixel wide (batch.js)
   g.position.set(x,y,z);g.rotation.y=angle;scene.add(g)
   return g
  }
  add(skyline,0,0,0,0,true).traverse(o=>{if(o.material?.defines?.BUILDING)o.material.defines.AVENUE=1})
  add(levels)
  add(strata)
  add(gallery,0,79,-26)
  const hotel=add(landmark,...district.hotel)
  hotel.traverse(o=>{if(o.material?.defines?.BUILDING)o.material.defines.HOTEL=1})
  const track=add(viaduct,...rail.origin,rail.turn)
  track.updateMatrixWorld()
  railway(scene,u,track) // r7-train: the District Loop closes the straight into a ring round the district; before the bake and collision, so it is lit and solid
  add(terrace)
  add(heights,0,0,0,0,true)
  add(causeways)
  add(crescent)
  add(overhear(hollow)) // R4-SWING: its hung lamps swing; chimneys get cowls
  add(lyric,...district.lyric,Math.PI)
  add(belfry,...district.belfry)
  add(crown)
  add(arcade)
  // The Wick: public stair-tower from the abyss floor to the Moon Belvedere (src/spine.js).
  add(spine)
  ink(add(life)) // life
  rig(add(sky),u)
  add(gondolaStations) // r5-gondola: Deco landing stages and the Tower 266 hanger, solid
  add(overhear(depths)) // the Old Quarter and floor pockets (src/depths.js); R4-SWING: lamps, signs, chimes, cowls, vanes
  add(links) // r3-reach: connective architecture (src/links.js)
  const deck=add(roads);deck.name='roads-deck' // r5-roads: decks, parapets and portals; before collision, so they are solid
  deck.userData.lining=true;deck.traverse(o=>{o.userData.roads=true;if(o.material?.defines)o.material.defines.ROADS=1}) // r7-roads: tunnel lining stays solid inside towers; asphalt/tile paint
  civicRig(add(civic),u) // r6-civic: Accord Square and its links (stone + ivory); before the bake and collision, so solid and lit
  add(skyrail).name='sky-rail' // r7-sky: monorail girder, supports, halts and limousine stages; before the bake and collision (solid, lit)
  // r5-gpu: road lamps are drawn by roadTraffic's own instanced light pass, so batch.js never
  // files them as centerRadius/radiance. Give the light bake a lamp-only descriptor (never drawn)
  // so frame 0, the file:// fallback and the offline export all see the same static road lamps.
  {
   const centers=[],tints=[],minStep=Math.min(...volumes.map(v=>v.step)) // the bake refilters per grid
   for(const [x,y,z,r,col,power] of ROAD_LAMPS){
    if(!lampFilter(r,power,minStep))continue
    centers.push(x,y,z,r)
    tints.push(((col>>16)&255)/255,((col>>8)&255)/255,(col&255)/255,power)
   }
   if(centers.length){
    const g=new T.BufferGeometry()
    g.setAttribute('centerRadius',new T.InstancedBufferAttribute(new Float32Array(centers),4))
    g.setAttribute('radiance',new T.InstancedBufferAttribute(new Float32Array(tints),4))
    const lamps=new T.Mesh(g,new T.MeshBasicMaterial());lamps.name='road-lamps-bake';lamps.visible=false
    scene.add(lamps)
   }
  }
  // r6-light: the instant light splat moved to the end, so it sees every lamp (the Undercity's too).
  captureShadows()
  // Gather static collision surfaces before adding the moving train and weather.
  const south=add(draw=>skyline(draw,true),0,0,0,Math.PI,true)
  south.traverse(o=>{if(o.material?.defines?.BUILDING)Object.assign(o.material.defines,{AVENUE:1,SOUTH:1})})
  const hall=assemble(station,u)
  hall.rotation.y=Math.PI;south.add(hall)
  // The tram avenue's vaulted tower bases (src/avenue.js): line the arch cut out of every AVENUE
  // tower, before collision, as solid lining. The south district's share hides with it.
  for(const [root,skip] of [[scene,south],[south,null]]){
    const vault=assemble(lining(root,T,skip),u,"BUILDING");vault.name='avenue-vault';vault.userData.lining=true
    if(root===south)south.attach(vault);else scene.add(vault)
  }
  south.visible=false
  // r8: the south skyline is its own collision layer, solid only while it is drawn. Until the caller
  // binds it (main.js: southSolid.follow=south) it stays solid, so everything surveyed here and every
  // test sees it as the flight does.
  const southSolid={on:true,follow:null}
  const world=layered(createWorld(scene,{skip:new Set([south])}),createWorld(south),
   ()=>southSolid.follow?southSolid.follow.visible:southSolid.on)
  world.southSolid=southSolid
  civicVeil(scene) // r6-civic: keep the civic quarter out of the facade and roof surveys below
  // r4-facades: dress the bare walls and roofs the survey finds (src/details.js). Added after
  // collision is gathered, so it can never block a route; one batch, at most three draw calls.
  const dressed=details(scene)
  add(dressed).traverse(o=>{if(o.isInstancedMesh&&o.material?.defines?.BUILDING)Object.assign(o.material.defines,{AVENUE:1,FACADE:1})})
  ornament(scene,u,world,dressed.survey) // feat/ornament: statuary and ornament (src/ornament.js); after collision, its large pieces bring their own proxies
  traffic(scene,u) // life: moving cabs
  roadTraffic(scene,u) // r5-roads: cars and lamps on the roads (2 draw calls, GPU-driven, not solid)
  drift(scene,u) // r4-air: newspaper, leaves, ash and pigeon flocks on the shared wind (2 draw calls)
  greenery(scene,u) // r4-green: plants on balconies, terraces and roofs, swaying in the wind; no collision
  banners(scene,u,world) // r4-cloth: banners, flags, bunting, laundry, awnings (src/banners.js); after collision, so cloth never blocks flight
  swing(scene,u) // R4-SWING: one wind- and clock-driven mesh, added after collision so none of it is solid
  smoke(scene,u,world) // r5-smoke: stacks, vents and plumes on surveyed roofs (3 draw calls); after collision, never solid
  // The marquee blimp (src/blimp.js) circles 250-340 m up on the scene clock; it wraps world.cast so its hull is solid.
  blimp(scene,u,world)
  gondolas(scene,u) // r5-gondola: ropes, cabins, passengers and their lights; after collision, not solid
  civicLife(scene,u) // r6-civic: lift cages, observatory dome, flags, fountain, promenade and cabs; after collision, not solid
  eye(scene,u,world,{track}) // r6-eye: 2 draw calls, after collision, never solid
  skyTransit(scene,u) // r7-sky: monorail cars, limousines and their lamps (2 draw calls, GPU-driven); after collision, not solid
  // The lamp-lift cage moves on the scene clock; it rides inside its rails, outside collision.
  const cage=add(liftCage,...liftAt)
  cage.children.forEach(m=>{m.frustumCulled=false;m.onBeforeRender=()=>{
    m.position.y=liftRide(u.clock?.value??0)-liftAt[1];m.updateMatrixWorld(true)}})
  // Depths (src/depths.js): the lamplighter's round and two puffs of kitchen steam ride the scene clock, outside collision.
  for(const [draw,at] of[[lamplighter,lamplighterAt],[kitchenPuff(1.3),t=>kitchenPuffAt(t,0)],[kitchenPuff(1.7),t=>kitchenPuffAt(t,.5)]]){
    const g=add(draw);g.children.forEach(m=>{m.frustumCulled=false;m.onBeforeRender=()=>{
      const v=at(u.clock?.value??0);m.position.fromArray(v);if(v.length>3)m.rotation.y=v[3];m.updateMatrixWorld(true)}})}
  // Beyond the flight bounds, distant silhouettes need no collision geometry.
  add(outskirts)
  // EDGES 2026-12-15: a lit tram crosses the Long Bridge on the east horizon (one draw call, no collision).
  const tram=add(bridgeTram,...tramAt)
  tram.children.forEach(m=>{m.frustumCulled=false;m.onBeforeRender=()=>{
    m.position.z=tramRide(u.clock?.value??0);m.updateMatrixWorld(true)}})
  const under=undercity(scene,u,world) // r6-under: terraces, shanties, market, halt, lifts, ironworks, refinery; own collision proxies wrapped into world.cast
  if(!globalThis.VESPER_NO_LABOUR)labour(scene,u,world) // r7-labour: 5 draw calls, after the Undercity and before the lamps are gathered; own collision proxies wrapped into world.cast
  movers(world,u) // r8: the express, solid while it moves (src/movers.js); last, so no survey above sees a train
  carveTowers(scene,u) // r7-roads: cut the road tunnels out of the towers' paint (collision voids are already in world)
  // r6-light: every static lamp, now that all are in. Frame 0 gets the instant unoccluded splat;
  // main.js hands the same lamps and the solids to the progressive occluded bake (src/light-bake.js).
  const halos=gatherLamps(scene),reach=reachLamps(under?.lamps)
  const lamps=new Float32Array(halos.length+reach.length);lamps.set(halos);lamps.set(reach,halos.length)
  if(u.clock)splatLamps(lamps,u,INSTANT)
  // r8: last of all, drop the drawn boxes sealed inside other boxes (src/hidden.js) and stand coplanar
  // paint and trims just proud of what they lie on (src/zfight.js). Collision, the lamps and every
  // survey above have already seen the full set, and neither changes what can be seen, so main.js
  // runs it after the first frame.
  const refine=()=>{const s=dropHidden(scene,{hides:[south]});s.coplanar=separateCoplanar(scene);return s}
  const hidden=defer?null:refine()
  return {world,south,track,hidden,refine:defer?refine:null,light:{lamps,occluders:()=>lightOccluders(world,under?.solids)}}
}
