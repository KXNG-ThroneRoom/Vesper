// Vesper — fly-to stops supplied by World to Atlas (contract, 2026-12-15).
// Each point is collision-clear open air beside a new place on the Wick spine
// (y 0 = terrace, ground -325). Verified by node test/district.mjs.
export const stops=[
  {id:'wick-yard',name:'Wick Yard',point:[-78,-308,-141],look:[-80,-323,-155],
    note:'Night stalls on a stone yard raised over the terrace roofs at the foot of the Wick. The stair door is the lit pointed arch under the great gold chevron; the west stair runs down to the street. Follow the chevrons up to the lower market.'},
  {id:'market-bridge',name:'Lamplighters’ Bridge',point:[-80,-112,-130],
    note:'Lantern-strung footbridge from the Wick to the lower market lane. Turn at the turret door under the chevron lamp; the market is at the bridge’s far, brass-capped end.'},
  {id:'tallow-roof',name:'Tallow Roof',point:[-63,-67,-114],
    note:'Tables under festoons on the roof east of the Wick, reached by the covered bridge. The brass lift on the south face climbs from here to the Loggia.'},
  {id:'loggia-hours',name:'Loggia of Hours',point:[-55,43,-113],
    note:'Ivory-pillared ring around the Wick at terrace height, under the first great setback; its ivory clock faces the terrace. The west footbridge leads to a lit hall door; the terrace lies south-east.'},
  {id:'moon-belvedere',name:'Moon Belvedere',point:[-58,252,-116],
    note:'The highest public perch, far above the old ceiling. Follow the chevron lamps up the turret. The telescope points east, toward the Crescent and the Oriole.'},
  // The Upper Reach (sky, 2026-12-15): high society on the Halcyon, Corvin and Solace needles east of the terrace.
  {id:'orangery',name:'The Orangery',point:[196,219,-110],
    note:'Glass-vaulted winter garden on Halcyon’s west setback, just above the thin vapour deck east of the Crescent. Turn where the green-gold glass glows on its stepped ivory corbels.'},
  {id:'gilt-gallery',name:'The Gilt Gallery',point:[280,262,-126],
    note:'Glazed sky-bridge from Halcyon east to Corvin, above the Orangery. Turn at the ivory portal on Halcyon’s east face, where the moon lamps run along the glass roof.'},
  {id:'ivory-loggia',name:'The Ivory Loggia',point:[206,313,-110],
    note:'Penthouse colonnade on Halcyon’s upper setback, above the Gilt Gallery. Turn where the ivory columns stand in a row before the lit salon windows.'},
  {id:'solace-ballroom',name:'The Solace Ballroom',point:[310,355,-95],
    note:'Lit ballroom on a cantilevered prow at Solace, reached by the Long Walk from Corvin. Turn at the champagne windows under the stepped gilt crest; the terrace is far below to the south-west.'},
  {id:'mooring-mast',name:'The Mooring Mast',point:[304,556,-146],
    note:'Brass mast on Corvin’s crown, above the cloud sea, with a night liner moored nose-on. Turn at the red beacon over the mast cup; the Pinnacle’s lit penthouse is east.'},
  // The Depths (src/depths.js): the Old Quarter beside the Wick and three floor pockets on the lamp line.
  {id:'washing-lane',name:'Washing Lane',point:[-101,-316,-143],look:[-100,-321,-158],
    note:'Above the roofs of the Old Quarter lane west of Wick Yard. Sink past the lantern mast and its string of lamps into the lane under the washing. The gallery kitchen is on the east wall; Patience Stair climbs the tower wall at the south end, the cargo hoist stands at the north.'},
  {id:'pump-court',name:'Pump Court',point:[-74,-306,-154],look:[-86,-325,-154],
    note:'Sink between the roofs to the lantern tree and the pump. Cinder Row runs west under the railway deck; the Cut leads south to Wick Yard, Lift Court north to the Fluted Lift.'},
  {id:'patience-stair',name:'Patience Stair',point:[-84,-112,-143],
    note:'Head of the twenty-eight flights from Washing Lane. The stayed footbridge joins the Lamplighters’ Bridge; follow its lanterns north to the lower market.'},
  {id:'buttress-yard',name:'Buttress Yard',point:[-159,-308,-197],look:[-166,-325,-201],
    note:'Porters round a brazier at the foot of the west viaduct footing. Follow the lamp standards east along the cross street to reach Washing Lane.'},
  {id:'glasshouse-row',name:'Glasshouse Row',point:[66,-310,-184],look:[60,-317,-209],
    note:'Sink toward the amber glass roof: an arcade of stalls between the east house rows, marked by a lantern mast at its north gate. The lamp line west along the cross street leads to the tram avenue.'},
  {id:'belfry-loop',name:'Belfry Loop',point:[30,-316,-338],look:[30,-323,-353],
    note:'Where the avenue tram turns under the Belfry. A lit tram waits on the loop; the avenue lamps lead south to the Old Quarter street.'},
  // r6-civic: Accord Square, the civic tier at y 72 (src/civic.js, src/skyways.js).
  {id:'accord-square',name:'Accord Square',point:[258,112,-489],look:[292,86,-545],
    note:'Above the west side of a paved square a hundred metres up, on a podium deck slung between the Ostrander and the Exchange. The Sterling Reserve’s portico and dome close the north side; the Ministry of Accord’s colonnade runs down the east; the Collegium’s clock gate stands at the south-east corner. The Lookout bridge comes in from the Crown at the south-west.'},
  {id:'vigil-observatory',name:'The Vigil',point:[203,114,-414],look:[233,112,-421],
    note:'The observatory at Accord Square’s south-west corner, seen from the west: its great dome turns slowly with the slit open and the telescope out on the red sky. The Lookout bridge lands at its foot; the square is behind it to the east.'}
]
