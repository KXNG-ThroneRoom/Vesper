# Vesper — city vision

## The vertical class city (Chongqing)
Chongqing is the main architectural model. The city is dense and joined up: streets, bridges, plazas and stations start on upper floors, so "ground level" feels high in the air. The upper class lives a whole life up there and never comes down. Every new district should add connections at height (sky bridges, upper-floor plazas, lift stations, galleries running along tower faces), not just more towers.

## Three bands
- **Floor (the Undercity, about y −325 to −150).** Two references mixed together: 1920s industrial Birmingham (back-to-back brick terraces, chimney stacks, smelters and foundries, cobbles, gas lamps, horse wagons and handcarts) and a favela or barrio pobre (makeshift shanties stacked on the old terraces and up the tower bases, tarps, corrugated sheet, crowded and messy). It also has markets, washing strung across lanes, refinery flare stacks, a train station, people sleeping or passed out on the ground, the ring of hammers on iron, and worker lifts that carry labour up to the upper class.
- **Upper-mid (civic).** A grand square, big white banks and government buildings, an observatory, a university. Order, marble and surveillance.
- **Upper.** The existing champagne towers, gardens, gondolas and ballrooms.

## The watching city
The clock tower carries a mechanical eye. Its searchlight sweeps the city and sometimes locks onto the player. Billboards carry ominous official slogans (original text only).

## Transport (the city must move)
- **Floor:** horse wagons, handcarts, rickshaws, motorcycles with sidecars, coal barges on a sewer canal, paternosters and funiculars up the shanty slopes, freight cranes, goods hoists and conveyors at the works.
- **Mid:** a connected road network with real tunnels through towers (big enough to glide through) and an elevated train looping the whole district.
- **Mid-upper:** a suspended monorail snaking between towers.
- **Top:** gondolas, airships and luxury flying limousines in a classic 1930s coachbuilt style (original designs, no real marques).

## Standing rules
- Art must be original. Use references for mood, never copy a specific film, show or book (characters, logos, text, shots).
- For now, only add. Existing buildings are not moved or resized; a pipeline for that comes later.
- Light re-bakes are deferred.
- Effects must earn their cost. Phones already spend 7–12 s in boot, so prefer GPU-side, instanced and stateless solutions, and keep CPU build time low.

## Premise: the courier
The player is a courier. That is why they glide around the city, and it is the one job that opens every part of it: the poor floor, the middle civic band and the elite upper towers. The courier is the vehicle for the city's stories. Deliveries go indoors as well as outdoors. Every delivery is different and has a clear objective.

Deliveries need a feedback loop that is fun in itself and pays off: the more you deliver, the better things get for you. The bar is a loop that people repeat because the activity is enjoyable and every step feeds the next one (take the job, do it, get away, cash in, spend, take bigger jobs). Exploring the city and telling its stories is the main draw. The loop is the incentive that keeps people following it.

## Story: the Eye
The main story, sitting above everything else, is the Eye. The city lives under mass surveillance, and its people are exploited and manipulated into serving it. Every thread leads back to the Eye in the end. Nobody knows who is behind it; there are rumours and theories, but nothing certain, and anyone who gets too close disappears. Every class helps build its power, each in its own way: the floor with its labour, the civic band with its order and records, the elites with their money and their compliance.

Pacing: day-to-day deliveries and the human stories come first, especially in the beginning and middle. Early on the Eye appears only in passing (glances, never discussed). Around the middle it becomes the story.

## Tone
Sad, melancholic and dark at its base, but with real warmth and humanity running through it, slight traces of ridiculousness and humour, and a few extremely dark, disturbing moments. The range matters: warmth and humour make the dark moments land, and the dark makes the warmth feel earned. Most deliveries are quiet and human: secret love, struggle, small kindnesses, the occasional absurd client or situation. A few, placed very sparingly, are grim, disturbing and violent. Violence is never chaotic action. It is something the courier walks into and witnesses: an open door, a blood trail that thickens towards a room, someone crying, a pair of legs past the doorway. Small cruelties count too, like an addict on the floor stealing a child's bike.

The classes invert what you would expect. The elites live among opulence and beauty but are not happy; their laughter is surface, a code of public behaviour they follow. The floor is poor, sick and struggling, but people there are genuinely happy and find beauty in simple things.

Mood rules (for everyone writing deliveries):
- **Humour comes from people, not jokes.** Pompous, stubborn, odd characters and absurd situations; never a wink at the player.
- **Darkness is not signposted.** Grim moments arrive through an ordinary-looking slip, often right after something warm.
- **The flight is the breather.** After a heavy delivery, the open sky gives the player room to absorb it. The relaxing flight is part of the mood.
- **Warmth lives on the floor, emptiness at the top.** The warmest and funniest people are poor; the most beautiful places feel the loneliest.
- **The ledger sets the courier's voice.** Dry, tender, sometimes accidentally funny, so even a dark day ends on a human note.

## Deliveries
Every delivery follows the same core structure:
1. **Dispatch.** The job arrives as a physical slip (sender, recipient, pay, one line of instruction). The slip is the hook.
2. **Pickup.** A short meeting with the sender: a line or two, a look. The package itself tells something through its weight, sound, smell, label or wrapping.
3. **Flight.** No pressure, just the views. Story reaches the player passively: radios, voices from balconies, the Eye's searchlight passing over. The player may open the package or deliver it sealed.
4. **Arrival.** The courier lands and goes in on foot. Most of the storytelling happens here, through the space: the state of the room, objects, sounds, who is waiting.
5. **Handover.** The recipient reacts. Sometimes they give a reply to carry back, which is how threads continue across deliveries.
6. **Ledger.** After payment the courier writes one handwritten line in their ledger. This is the silent courier's only voice: their thoughts in their own hand, never spoken.

## How the world communicates
Layered, not full voice acting and not a plain text box:
- **Objects as text.** Slips, letters, labels, posters and the ledger are physical things on screen, with handwriting and wear.
- **Few voiced lines.** AI-voiced, about 2–5 short lines per client per delivery. No long conversations.
- **Wordless sound.** Crying, laughing, sighs, coughs, doors. Cheap to make and carries a lot of emotion.
- **Overheard voices.** Radio broadcasts, gramophones, arguments through walls, the Eye's public announcements. This is how the main story leaks in early without being discussed.
- **Staged rooms.** Environmental storytelling carries most of the weight, so dialogue stays short.

## The ledger
The courier keeps a real, handwritten ledger. Each entry has a date, the client, the pay and one line. It is also the menu, the journal and the progress record; there is no separate quest log. Ledger lines are fixed and authored. The player never chooses them, because the tone of the game is linear and not under the player's control.

- **Money tells a story.** The pay column shows rent, a debt shrinking, a regular sum sent down to someone on the floor that is never explained.
- **Keepsakes.** Things collect between the pages: a pressed flower, a ticket stub, a child's drawing, a coffee ring.
- **Voice.** Understatement: big events get small lines ("Nobody signed for it." after a death; "Bell works." after a kindness). Running jokes, like a dog that keeps stealing gloves, make the dark entries land harder.
- **Arc with the Eye.** Early entries are open and chatty, with full names and margin doodles. Around the middle, small eye shapes creep into the doodles without comment. Later, names shrink to initials, lines are crossed out and pages torn out as the courier starts censoring themselves. The turn: an entry in someone else's handwriting. The Eye has been reading the ledger all along.
