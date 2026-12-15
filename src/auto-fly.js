// Vesper — Auto fly: a curious local flaneur. It never moves the glider itself.
// It only produces the same {turn, climb, vertical} input a player would, so the pilot's
// flight model, collision sliding, bounds and stall recovery all still apply, and takeover
// or entry mid-glide can never jump. Technical director, 2026-12-15; flaneur pass (auto), same day.
//
// How it wanders: a baked graph of open-air viewpoints (auto-survey.mjs) chosen for warm lit
// windows and lamps in sight, close facades and roofs overhead, plus a viewpoint for every
// atlas place and stop, the validated night-flight circuit, and a sky layer up to 700 m.
// Links are swept-clear legs (4 m, lift legs 4.5 m); links whose sightline ends on an unlit
// wall are marked so the planner avoids staring into blank stone. At run time every leg is
// cast again before it is flown, so edited geometry only closes links, never causes a crash.
// The flaneur picks a mood (a place, a warm street, a grand climb above the towers, a descent
// into the abyss), plans a turn-aware route, follows it by pure pursuit along the verified
// leg (so it never cuts corners into walls), slows and lingers by lit places, and uses the
// pilot's vertical lift on steep legs.
import {arrival} from './district.js'

// Baked by auto-survey.mjs from the 2026-12-15 district: [x,y,z,warmth 0-9,flags,place index].
// LINKS: per node, linked node indices; +1000 marks a link whose arrival view is a blank wall.
const NODES=[[4,-32,-28,4,8,0,20],[4,-68,-28,5,8,1,18],[-8,124,-28,3,8,2,18],[136,28,-172,3,8,3,18],[124,88,-244,4,8,4,16],[148,52,-268,4,8,5,18],[148,-44,-256,3,8,6,20],[-80,-104,-160,5,8,8,16],[-92,-140,-160,3,8,9,18],[-80,-104,-160,5,8,12,16],[-44,-44,-100,3,8,13,18],[-56,28,-136,3,8,14,16],[-56,232,-136,3,8,15,16],[196,244,-100,3,8,16,18],[196,280,-112,3,8,18,18],[-80,-104,-160,5,8,23,16],[76,-272,-160,3,8,25,16],[-58,252,-116,3,8,15,12],[304,556,-146,3,8,20,16],[0,-21,-114,1,0,-1,12],[0,-25,-161,1,0,-1,24],[-12,-29,-216,1,0,-1,16],[-6,-36,-263,1,0,-1,30],[10,-39,-312,1,0,-1,14],[-9,-30,-345,1,0,-1,24],[66,43,-428,3,8,7,22],[172,103,-379,1,0,-1,28],[173,102,-312,1,0,-1,20],[150,80,-256,5,0,-1,14],[147,51,-206,3,0,-1,10],[73,21,-152,1,0,-1,30],[-26,-38,-165,1,0,-1,14],[-53,-51,-197,1,0,-1,10],[-78,-68,-223,2,0,-1,10],[-99,-84,-201,2,0,-1,12],[-84,-94,-178,4,0,-1,6],[-34,-93,-162,3,0,-1,8],[-22,-76,-123,2,0,-1,14],[-38,-35,-55,3,0,-1,16],[-11,-21,-46,3,0,-1,24],[2,-18,-72,2,0,-1,40],[88,88,-268,5,2,-1,12],[4,4,-16,5,2,-1,12],[124,28,-280,4,6,-1,10],[-20,-104,-40,4,2,-1,10],[172,28,-268,4,2,-1,10],[4,64,-28,4,6,-1,12],[16,-116,-64,4,6,-1,12],[124,100,-280,4,2,-1,10],[172,-92,-268,4,6,-1,12],[-20,-236,-88,4,2,-1,12],[148,-20,-280,4,6,-1,10],[-80,-80,-136,4,2,-1,10],[-32,-68,-52,3,2,-1,14],[100,52,-280,3,6,-1,10],[64,-116,-172,3,2,-1,12],[136,16,-220,3,2,-1,10],[136,-188,-160,3,2,-1,14],[4,-56,-64,3,2,-1,12],[16,-164,-64,3,2,-1,12],[16,-236,-112,3,6,-1,10],[-44,-116,-76,3,6,-1,10],[172,76,-292,3,2,-1,10],[148,-68,-280,3,2,-1,10],[-20,-200,-88,3,2,-1,12],[64,-152,-172,3,2,-1,12],[148,-152,-280,3,2,-1,10],[136,-152,-160,3,2,-1,14],[64,-80,-172,3,2,-1,12],[-44,-152,-76,3,2,-1,10],[64,-188,-172,3,2,-1,12],[172,-44,-292,3,2,-1,12],[-8,-164,-172,3,2,-1,10],[124,-176,-280,3,2,-1,10],[64,-188,-340,3,2,-1,12],[112,-92,-280,3,6,-1,10],[76,100,-328,5,0,-1,10],[64,52,-340,5,0,-1,12],[196,-8,-232,5,0,-1,10],[136,-32,-160,5,0,-1,14],[16,88,-352,5,0,-1,12],[124,-92,-160,5,0,-1,14],[160,376,-472,5,0,-1,16],[4,-284,-160,5,0,-1,16],[4,-212,-172,5,0,-1,10],[-80,76,-136,5,0,-1,10],[136,-236,-160,5,0,-1,14],[-44,40,-76,5,0,-1,10],[88,-44,-280,5,0,-1,10],[172,-200,-304,5,0,-1,12],[-56,184,-112,5,0,-1,10],[64,-68,-328,5,0,-1,10],[-44,88,-52,5,0,-1,10],[64,-8,-328,5,0,-1,10],[64,-140,-328,5,0,-1,10],[4,172,-16,5,0,-1,20],[64,-32,-196,5,0,-1,10],[100,-224,-280,5,0,-1,10],[208,-164,-268,5,0,-1,12],[172,-128,-328,5,0,-1,12],[208,-56,-232,5,0,-1,12],[208,400,-436,5,0,-1,20],[196,52,-340,5,0,-1,16],[-128,-212,-148,5,0,-1,10],[-120,330,-470,0,1,-1,40],[-120,330,-395,0,1,-1,40],[-120,330,-320,0,1,-1,40],[-120,330,-245,0,1,-1,40],[-120,330,-170,0,1,-1,40],[-120,330,-95,0,1,-1,40],[-45,330,-395,0,1,-1,40],[-45,330,-320,0,1,-1,40],[-45,330,-245,0,1,-1,40],[-45,330,-170,0,1,-1,40],[-45,330,-95,0,1,-1,40],[30,330,-470,0,1,-1,40],[30,330,-395,0,1,-1,40],[30,330,-320,0,1,-1,40],[30,330,-245,0,1,-1,40],[30,330,-170,0,1,-1,40],[30,330,-95,0,1,-1,40],[105,330,-470,0,1,-1,40],[105,330,-395,0,1,-1,40],[105,330,-320,0,1,-1,40],[105,330,-245,0,1,-1,40],[105,330,-170,0,1,-1,40],[105,330,-95,0,1,-1,40],[180,330,-395,0,1,-1,40],[180,330,-320,0,1,-1,40],[180,330,-245,0,1,-1,40],[180,330,-170,0,1,-1,40],[180,330,-95,0,1,-1,36],[-120,460,-470,0,1,-1,40],[-120,460,-395,0,1,-1,40],[-120,460,-320,0,1,-1,40],[-120,460,-245,0,1,-1,40],[-120,460,-170,0,1,-1,40],[-120,460,-95,0,1,-1,40],[-45,460,-470,0,1,-1,40],[-45,460,-395,0,1,-1,40],[-45,460,-320,0,1,-1,40],[-45,460,-245,0,1,-1,40],[-45,460,-170,0,1,-1,40],[-45,460,-95,0,1,-1,40],[30,460,-470,0,1,-1,40],[30,460,-395,0,1,-1,40],[30,460,-320,0,1,-1,40],[30,460,-245,0,1,-1,40],[30,460,-170,0,1,-1,40],[30,460,-95,0,1,-1,40],[105,460,-470,0,1,-1,40],[105,460,-395,0,1,-1,40],[105,460,-320,0,1,-1,40],[105,460,-245,0,1,-1,40],[105,460,-170,0,1,-1,40],[105,460,-95,0,1,-1,40],[180,460,-395,0,1,-1,40],[180,460,-320,0,1,-1,40],[180,460,-245,0,1,-1,40],[180,460,-170,0,1,-1,40],[180,460,-95,0,1,-1,40],[-140,600,-470,0,1,-1,40],[-140,600,-395,0,1,-1,40],[-140,600,-320,0,1,-1,40],[-140,600,-245,0,1,-1,40],[-140,600,-170,0,1,-1,40],[-140,600,-95,0,1,-1,40],[-65,600,-470,0,1,-1,40],[-65,600,-395,0,1,-1,40],[-65,600,-320,0,1,-1,40],[-65,600,-245,0,1,-1,40],[-65,600,-170,0,1,-1,40],[-65,600,-95,0,1,-1,40],[10,600,-470,0,1,-1,40],[10,600,-395,0,1,-1,40],[10,600,-320,0,1,-1,40],[10,600,-245,0,1,-1,40],[10,600,-170,0,1,-1,40],[10,600,-95,0,1,-1,40],[85,600,-470,0,1,-1,40],[85,600,-395,0,1,-1,40],[85,600,-320,0,1,-1,40],[85,600,-245,0,1,-1,40],[85,600,-170,0,1,-1,40],[85,600,-95,0,1,-1,40],[160,600,-470,0,1,-1,40],[160,600,-395,0,1,-1,40],[160,600,-320,0,1,-1,40],[160,600,-245,0,1,-1,40],[160,600,-170,0,1,-1,40],[160,600,-95,0,1,-1,40],[-120,700,-470,0,1,-1,40],[-120,700,-395,0,1,-1,40],[-120,700,-320,0,1,-1,40],[-120,700,-245,0,1,-1,40],[-120,700,-170,0,1,-1,40],[-120,700,-95,0,1,-1,40],[-45,700,-470,0,1,-1,40],[-45,700,-395,0,1,-1,40],[-45,700,-320,0,1,-1,40],[-45,700,-245,0,1,-1,40],[-45,700,-170,0,1,-1,40],[-45,700,-95,0,1,-1,40],[30,700,-470,0,1,-1,40],[30,700,-395,0,1,-1,40],[30,700,-320,0,1,-1,40],[30,700,-245,0,1,-1,40],[30,700,-170,0,1,-1,40],[30,700,-95,0,1,-1,40],[105,700,-470,0,1,-1,40],[105,700,-395,0,1,-1,40],[105,700,-320,0,1,-1,40],[105,700,-245,0,1,-1,40],[105,700,-170,0,1,-1,40],[105,700,-95,0,1,-1,40],[180,700,-470,0,1,-1,40],[180,700,-395,0,1,-1,40],[180,700,-320,0,1,-1,40],[180,700,-245,0,1,-1,40],[180,700,-170,0,1,-1,40],[180,700,-95,0,1,-1,40]]
const LINKS="10 19 30 38 40 44 47 61 87 92,10 53 58 59 87 92,12 17 19 40 87 113 119 120,4 5 19 20 30 31 43 54 56 62,3 28 41 45 48 56 62 123 125 130,3 29 54 88 102,29 43 54 56 1057 1067 71 1079 89 100 102,21 103,52 103,21 103,0 1 11 38 39 46 47 58 61 92,10 30 31 33 38 42 46 47 53 58 87,2 92 108 112 113 114 119 120 136 148,114 118 123 126 128 130 154 155 159,118 119 120 124 128 129 154 155 158 159,21 103,57 67 72 83 84,2 92 106 111 113 114 119 120 124 149,130 182 183 184 187 188 189 190 219 220,0 2 3 20 21 38 39 40 42 46 47 61 87 92 96,3 19 21 22 32 1036 39 40 42 43 55 65 70 79 85 87 92 96,7 9 15 19 20 22 23 31 36 39 41 43 85 88 91,20 21 23 31 32 37 41 51 54 76 80 88 91 94,21 22 24 31 32 36 56 74 94 96,23 74 76 77 93 94,77 91,27 71 121 123,26 28 122 124 127,4 27 56 62 88 102,5 6 30 43 51 54 62 63 88,0 3 11 29 1036 38 39 40 42 46 54 81 85 87,3 11 21 22 23 32 33 55 65 70 79 81 85 87 92 96,20 22 23 1031 85,11 31 52 85,1035 52 1103,34 52 1103,20 21 23 30 37 47 55 58 67 68 70 81,22 36 46 55 58 59 65 68 70 72 79 81 84 96,0 10 11 19 30 40 44 46 47 72,10 19 20 21 30 40 61 69 87,0 2 19 20 30 38 39 42 44 46 92 96,4 21 22 48 80 117 129,11 19 20 30 40 44 47 53 58 61,3 6 20 21 29 45 56 88,0 38 40 42 47 61,4 43 54 56 102,10 11 19 30 37 38 40 53 87,0 10 11 19 36 38 42 44 84,4 41,66 73 75 89 97 98,60 69,22 29 75 1079 88,8 33 34 35,1 11 42 46 58 69,3 5 6 22 29 30 45 63,20 31 1036 37 69 81 83 84,3 4 6 23 28 43 45 62 63 66 71 78 88 102,6 16 66 70 72 84 89,1 10 11 36 1037 42 53 72 87 92,1 1037 60 72,50 59 61 69,0 10 19 39 42 44 60 64,3 4 28 29 56,29 54 56 1079,61 65 68,20 31 37 64 67 69 72 83 84,49 56 1057 1067 75 88 97 98 100,6 16 1036 65 66 72 89 99,1036 37 64 72 81 84,39 50 53 55 60 65 70,20 31 1036 37 57 69 72 83 84,6 26 56 99,16 37 38 57 58 59 65 67 68 70,49 98 100,23 24,49 51 66 1078 98,22 24 80,24 25,56 75 88,6 20 31 37 51 63,22 41 76 91 93 123,30 31 1036 37 55 68 84,115 116 117 123 128 138 146 150 151 156,16 55 65 70 86,16 37 47 55 57 65 68 70 81 86,20 21 30 31 32 33,83 84 89,0 1 2 11 19 20 30 31 39 46 58 95,5 21 22 28 29 43 51 56 66 78 96,6 49 1057 1067 1086 99,92 95 112 113 119 120,21 22 25 80,0 1 10 12 17 19 20 31 40 58 90,24 80,22 23 24,87 90 114 120,19 20 23 31 37 40 88,49 66,49 66 73 75 1100,1067 71 89,6 66 73 98,115 116 127 129 144 145 152 156 158 186,5 6 28 45 56,7 8 9 15 34 35,105 106 107 110 111 116 117 133 138 139,104 106 107 110 111 112 115 116 132 134 139,17 104 105 107 108 110 111 112 117 133 135,104 105 106 108 109 111 112 113 118 134 136,12 106 107 109 112 113 114 119 135 137,107 108 112 113 114 119 120 136 142 143,104 105 106 111 112 115 116 117 121 122 133 138,17 104 105 106 107 110 112 113 116 117 118 123,12 90 105 106 107 108 109 110 111 113 114 117 118 119 124,2 12 17 90 107 108 109 111 112 114 118 119 120 125 136 143,12 13 17 95 108 109 112 113 119 120 126 137 149,82 101 105 110 116 117 121 122 127 138 145 150,82 101 104 105 110 111 115 117 118 121 122 123 127 144,41 82 104 106 110 111 112 115 116 118 121 122 123 124 128,13 14 107 111 112 113 116 117 119 120 123 124 125 129,2 12 14 17 90 108 109 112 113 114 118 120 124 125 126 130 131 149,2 12 14 17 90 95 109 113 114 118 119 125 126 131 143 155,26 110 115 116 117 122 123 127 128 144 151,27 110 115 116 117 121 123 124 127 128 145 150 156,4 13 26 80 82 111 116 117 118 121 122 124 125 127 128 129 157,14 17 27 112 117 118 119 122 123 125 126 128 129 130 131 158,4 113 118 119 120 123 124 126 129 130 131 155 159,13 114 119 120 124 125 130 131 149 154 160,27 101 115 116 121 122 123 128 129 151 157,13 14 82 117 121 122 123 124 127 129 130 152 156 158,14 41 101 118 123 124 125 127 128 130 131 153 157 159,4 13 18 119 124 125 126 128 129 131 154 158 160,119 120 124 125 126 129 130 154 155 159,105 133 134 138 139 140 144 145 162 167,104 106 110 132 134 135 138 139 140 145 161,105 107 132 133 135 136 139 140 141 146,106 108 133 134 136 137 140 141 142 147,12 107 109 113 134 135 137 141 142 143 148 166,108 114 135 136 141 142 143 149 165 172,82 104 110 115 132 133 139 140 144 145 150,104 105 132 133 134 138 140 141 144 145 146 151,132 133 134 135 138 139 141 142 145 146 147 152,134 135 136 137 139 140 142 143 146 147 148 153,109 135 136 137 140 141 143 147 148 149 154,109 113 120 136 137 141 142 148 149 155,101 116 121 132 138 139 145 146 150 151 179,101 115 122 132 133 138 139 140 144 146 147 150 151 152 156,82 134 139 140 141 144 145 147 148 151 152 153 157,135 140 141 142 145 146 148 149 152 153 154 158,12 136 141 142 143 146 147 149 153 154 155 159 160,17 114 119 126 137 142 143 147 148 154 155 160,82 115 122 138 144 145 151 152 156 185,82 121 127 139 144 145 146 150 152 153 156 157,101 128 140 145 146 147 150 151 153 154 156 157 158,129 141 146 147 148 151 152 154 155 157 158 159 160,13 14 126 130 131 142 147 148 149 152 153 155 158 159 160,13 14 120 125 131 143 148 149 153 154 159 160 190,82 101 122 128 145 150 151 152 157 158 185,123 127 129 146 151 152 153 156 158 159,14 101 124 128 130 147 152 153 154 156 157 159 160,13 14 125 129 131 148 153 154 155 157 158 160,126 130 148 149 153 154 155 158 159 189,133 162 163 167 168 169 173 174 192 197,132 161 163 164 167 168 169 174 191 193 198,161 162 164 165 168 169 170 192 194 199,162 163 165 166 169 170 171 193 195 200,137 163 164 166 170 171 172 177 194 196 201,136 164 165 170 171 172 177 178 195 202,132 161 162 168 169 173 174 179 191 192 198 203,161 162 163 167 169 173 174 175 191 192 193 197 199,161 162 163 164 167 168 170 174 175 176 192 193 194 198 200,163 164 165 166 169 171 172 175 176 177 193 194 195 199 201,164 165 166 170 172 176 177 178 194 195 196 200 202,137 165 166 170 171 177 178 184 195 196 201 208,161 167 168 174 179 180 185 197 198 204 209,161 162 167 168 169 173 175 179 180 181 197 198 203 205,168 169 170 174 176 180 181 182 199 204 206,169 170 171 175 177 181 182 183 200 205 207,165 166 170 171 172 176 178 182 183 184 201 202 206 208,166 171 172 177 183 184 190 201 202 207 214,144 167 173 174 180 185 186 203 204 210 215,173 174 175 179 181 185 186 187 203 204 209 211 216,174 175 176 180 182 186 187 188 205 210 212 217,18 175 176 177 181 183 187 188 189 206 211 213 218,18 176 177 178 182 184 188 189 190 207 208 212 214 219,18 172 177 178 183 189 190 207 208 213 220,150 156 173 179 180 186 187 209 210 216,101 179 180 181 185 187 209 210 211 215 217,18 180 181 182 185 186 188 210 211 212 216 218,18 181 182 183 187 189 190 211 212 213 217 219,18 160 182 183 184 188 190 212 213 214 218 220,18 155 178 183 184 188 189 213 214 219,162 167 168 192 193 197 198 199 203 204,161 163 167 168 169 191 193 197 198 199,162 164 168 169 170 191 192 194 198 199 200,163 165 169 170 171 193 195 196 199 200 201,164 166 170 171 172 194 196 200 201 202,165 171 172 194 195 200 201 202 207 208,161 168 173 174 191 192 198 199 203 204 209,162 167 169 173 174 191 192 193 197 199 203 204 205,163 168 170 175 191 192 193 194 197 198 200 204 205 206,164 169 171 176 193 194 195 196 199 201 202 205 206 207,165 170 172 177 178 194 195 196 200 202 206 207 208,166 171 177 178 195 196 200 201 207 208 214,167 174 179 180 191 197 198 204 209 210 215,173 175 179 180 191 197 198 199 203 205 209 210 211 215 216,174 176 181 198 199 200 204 206 210 211 212 215 217,175 177 182 199 200 201 205 207 211 212 213 218,176 178 183 184 196 200 201 202 206 208 212 213 214 219 220,172 177 183 184 196 201 202 207 213 214 220,173 180 185 186 197 203 204 210 215 216,179 181 185 186 187 203 204 205 209 211 215 216 217,180 182 186 187 188 204 205 206 210 212 215 216 217 218,181 183 187 188 189 205 206 207 211 213 217 218 219 220,182 184 188 189 190 206 207 208 212 214 218 219 220,178 183 189 190 202 207 208 213 219 220,179 186 203 204 205 209 210 211 216 217,180 185 187 204 209 210 211 215 217 218,181 186 188 205 210 211 212 215 216 218 219,182 187 189 206 211 212 213 216 217 219 220,18 183 188 190 207 212 213 214 217 218 220,18 184 189 207 208 212 213 214 218 219"
const PLACE_IDS=["home","station","gardens","cinema","club","crescent","hollow","belfry","market","arch","ground","wick-yard","market-bridge","tallow-roof","loggia-hours","moon-belvedere","orangery","gilt-gallery","ivory-loggia","solace-ballroom","mooring-mast","washing-lane","pump-court","patience-stair","buttress-yard","glasshouse-row","belfry-loop"]


const SKY=1,FACADE=2,ROOF=4
// District centre x, z and half extents of the box the wanderer keeps to.
const HOME=[15,-255,175,225]
const SEE=3,LOOK_MIN=12,LOOK_MAX=30
const STEEP=.42           // steeper legs cost more (and were baked with more clearance)
const LIFT_SLOPE=.75      // legs steeper than this are flown on the pilot's lift; gentler ones on pitch
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const damp=(a,b,r,dt)=>a+(b-a)*(1-Math.exp(-r*dt))
function rng(seed){
 let s=seed>>>0||1
 return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
}
// Graph shared by every flight (read-only); per-flight memory lives in autoFly.
const GRAPH=NODES.map((n,i)=>({i,p:[n[0],n[1],n[2]],warm:n[3]/9,flags:n[4],place:n[5],clr:n[6],sky:!!(n[4]&SKY),links:[],blank:new Set()}))
LINKS.split(',').forEach((s,i)=>{for(const t of s.split(' ')){if(!t)continue;let j=+t;if(j>=1000){j-=1000;GRAPH[i].blank.add(j)}GRAPH[i].links.push(j)}})
// Directed legs for the planner: GRAPH[u].out[i] is the id of leg u→links[i].
const EDGE_FROM=[],EDGE_TO=[]
for(const U of GRAPH)U.out=U.links.map(v=>(EDGE_FROM.push(U.i),EDGE_TO.push(v),EDGE_FROM.length-1))
const E=EDGE_FROM.length,HEAP_CAP=1<<15
const S_BEST=new Float64Array(GRAPH.length),S_BESTSTATE=new Int32Array(GRAPH.length)
const S_COST=new Float64Array(E+GRAPH.length),S_PARENT=new Int32Array(E+GRAPH.length)
const HC=new Float64Array(HEAP_CAP),HS=new Int32Array(HEAP_CAP)
export const autoGraph={nodes:GRAPH,places:PLACE_IDS}

// world: collision world with cast(a,b,r). fresh: true when launched from the terrace,
// so the first legs follow the known approach over the express.
export function autoFly(world,{seed=Date.now(),fresh=false}={}){
 const random=rng(seed)
 const seen=new Float64Array(GRAPH.length).fill(-1e9),placeSeen=new Float64Array(PLACE_IDS.length).fill(-1e9)
 const dead=new Map()
 const a={x:0,y:0,z:0},b={x:0,y:0,z:0}
 const v3=(o,x,y,z)=>(o.x=x,o.y=y,o.z=z,o)
 let casts=0
 const cast=(p,q,r)=>{casts++;return world&&world.cast?world.cast(p,q,r):null}
 const castP=(p,q,r)=>cast(v3(a,p[0],p[1],p[2]),v3(b,q[0],q[1],q[2]),r)
 const from=[0,0,0]
 let route=fresh?arrival.slice(1).map(p=>({p,scripted:true})):[]
 if(fresh)from.splice(0,3,...arrival[0])
 let at=null                       // graph node the current leg leaves from (null: off-graph)
 let mood='place',goal=null,clock=0,legTime=0,linger=0,calm=0,pinned=0,escapes=0,decisions=0,legs=0
 let nextSky=45+random()*45,nextAbyss=110+random()*50,soar=0
 let fled=-1e9
 let turn=0,climb=0,vertical=0,pace=16,bias=0,rise=0,whisk=0,cornerOK=false,cornerAge=9
 const watch={T:null,best:0,t:0},hist={t:-1,q:[]}
 const feel=[0,0],mark={t:-1,x:0,y:0,z:0,far:0},last={x:NaN,y:NaN,z:NaN}
 const phase=random()*6.28
 const state={input:{turn:0,climb:0,vertical:0,pace:16},target:null,decisions:0,casts:0,legs:0,mood,goal:null,escapes:0}

 const linkDead=(i,j)=>(dead.get(i*4096+j)||0)>clock
 const kill=(i,j)=>{dead.set(i*4096+j,clock+240);dead.set(j*4096+i,clock+240)}

 // Turn-aware Dijkstra over directed legs from node s, entered along heading (hx,hz).
 // Returns per-node best cost and back-pointers {node:prevState}.
 function search(s,hx,hz){
  // State = a directed leg f→u (id from EDGE_ID), or "start at s" (id E+s). Typed arrays are
  // shared and reused, so a plan allocates almost nothing (no garbage-collection hitches).
  const n=GRAPH.length,best=S_BEST.fill(Infinity),bestState=S_BESTSTATE.fill(-1)
  const cost=S_COST.fill(Infinity),parent=S_PARENT
  let size=0
  const push=(c,st,pk)=>{
   if(cost[st]<=c||size>=HEAP_CAP)return
   cost[st]=c;parent[st]=pk
   let i=size++
   while(i){const p=i-1>>1;if(HC[p]<=c)break;HC[i]=HC[p];HS[i]=HS[p];i=p}
   HC[i]=c;HS[i]=st
  }
  const pop=()=>{
   const st=HS[0],lc=HC[--size],ls=HS[size]
   let i=0
   for(;;){const l=2*i+1,r=l+1;let m=-1,mc=lc;if(l<size&&HC[l]<mc){m=l;mc=HC[l]}if(r<size&&HC[r]<mc)m=r;if(m<0)break;HC[i]=HC[m];HS[i]=HS[m];i=m}
   HC[i]=lc;HS[i]=ls
   return st
  }
  push(0,E+s,-1)
  let work=0
  while(size&&work<1800){
   const c=HC[0],st=pop();work++
   if(c>cost[st])continue
   const u=st>=E?st-E:EDGE_TO[st],f=st>=E?-1:EDGE_FROM[st]
   if(c<best[u]){best[u]=c;bestState[u]=st}
   const U=GRAPH[u]
   let ix=hx,iz=hz,iy=0
   if(f>=0){const F=GRAPH[f];ix=U.p[0]-F.p[0];iz=U.p[2]-F.p[2];const l=Math.hypot(ix,iz)||1;iy=(U.p[1]-F.p[1])/l;ix/=l;iz/=l}
   const links=U.links,ids=U.out
   for(let li=0;li<links.length;li++){
    const v=links[li]
    if(v===f||linkDead(u,v)||seen[v]>clock)continue
    const V=GRAPH[v],dx=V.p[0]-U.p[0],dy=V.p[1]-U.p[1],dz=V.p[2]-U.p[2],h=Math.hypot(dx,dz),len=Math.hypot(h,dy)
    const steep=Math.abs(dy)>STEEP*h
    let k=len*(steep?(mood==='sky'||mood==='abyss'?2:12):1)
    if(V.sky&&mood!=='sky')k+=len*2
    k*=1-.4*V.warm-(V.flags&FACADE?.08:0)-(V.flags&ROOF?.08:0)
    if(clock-seen[v]<150)k+=70
    if(V.clr<16)k+=V.clr<12?220:90   // a tight pocket: pass only when there is no other way
    if(U.blank.has(v))k+=140
    // Up a lift leg and straight back down (or the reverse) is a yo-yo, not a journey.
    if(steep&&Math.abs(iy)>STEEP&&iy*dy<0)k+=400
    if(h>1){
     const cos=(dx*ix+dz*iz)/h
     // A hairpin in a narrow street cannot be flown by a glider: not an option at all.
     if(cos<-.5&&U.clr<20)continue
     k+=60*(1-cos);if(cos<0)k+=(U.clr<20?700:300)*Math.min(1,-cos*2)
    }
    push(c+k,ids[li],st)
   }
  }
  return {best,pathTo(g){
   const out=[];let st=bestState[g],guard=0
   while(st>=0&&st<E&&guard++<400){out.push(GRAPH[EDGE_TO[st]]);st=parent[st]}
   return st===E+s?out.reverse():null}}
 }


 // Choose a goal for the current mood from the reachable set, and plan to it.
 function plan(s,hx,hz,pos,force,keep){
  decisions++
  // Rejoining after a detour keeps the same errand when it is still reachable.
  if(keep&&keep.i!==s){const S=search(s,hx,hz);if(S.best[keep.i]<Infinity){const path=S.pathTo(keep.i);if(path)return path}}
  if(force)mood=force
  else if(soar>0)mood='sky'
  else if(clock>nextSky&&pos.y>-140)mood='sky'
  else if(clock>nextAbyss&&pos.y<160)mood='abyss'
  else mood=random()<.55?'place':'warm'
  const S=search(s,hx,hz)
  let best=-Infinity,g=-1
  for(const n of GRAPH){
   const c=S.best[n.i];if(n.i===s||!(c<Infinity)||(n.clr<14&&!(n.place>=0&&n.clr>=10&&n.links.length>=3)))continue
   let score
   if(mood==='sky'){if(!n.sky||n.p[1]<(soar>0?320:430))continue;score=n.p[1]/350-c/500+random()*.4;if(soar>0)score-=Math.abs(c-260)/300}
   else if(mood==='abyss'){if(n.p[1]>-215)continue;score=n.warm-c/500+random()*.6+(n.place>=0?.5:0)}
   else if(mood==='place'){if(n.place<0||clock-placeSeen[n.place]<240||n.p[1]>300)continue;score=.5*n.warm-c/380+random()*.9}
   else{if(n.sky||n.warm<.55||clock-seen[n.i]<180||c<90)continue;score=n.warm+(n.flags&FACADE?.25:0)+(n.flags&ROOF?.3:0)-Math.abs(c-260)/300+random()*.8}
   if(score>best){best=score;g=n.i}
  }
  if(g<0&&mood!=='warm'){soar=0;return plan(s,hx,hz,pos,'warm')}
  if(g<0)return []
  goal=GRAPH[g]
  if(globalThis.DBG)console.log('plan',clock.toFixed(0),mood,goal.p.join(),'cost',S.best[g].toFixed(0))
  if(mood==='sky'){if(soar>0)soar--;else{soar=random()<.4?1:0;nextSky=clock+220+random()*80}}
  if(mood==="abyss")nextAbyss=clock+170+random()*70
  return S.pathTo(g)||[]
 }

 // An errand abandoned by an escape is tried again soon, from somewhere else.
 const retry=()=>{if(mood==='abyss')nextAbyss=clock+25;if(mood==='sky'&&!soar)nextSky=clock+25}
 // Nearest graph node in clear sight, preferring ones ahead; null if none.
 function anchor(pos,yaw){
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw),list=[]
  for(const n of GRAPH){
   const dx=n.p[0]-pos.x,dy=n.p[1]-pos.y,dz=n.p[2]-pos.z,d=Math.hypot(dx,dy,dz)
   if(d>420||d<8||seen[n.i]>clock||(clock-fled<30&&n.clr<16))continue
   const h=Math.hypot(dx,dz)||1,ahead=(dx*fx+dz*fz)/h
   list.push([d+(ahead<0?70:0)-ahead*20+(n.sky?60:0)+(Math.abs(dy)>STEEP*h?40:0)+(clock-seen[n.i]<60?90:0),n])
  }
  list.sort((p,q)=>p[0]-q[0])
  for(let i=0;i<Math.min(7,list.length);i++){
   const n=list[i][1]
   if(!cast(pos,v3(b,...n.p),SEE))return n
  }
  return null
 }
 // Nothing in sight, or pinned: head for the most open of a fan of bearings for a short leg.
 function openAir(pos,yaw,count){
  let open=-1,mid=(count-1)/2;const o=[pos.x,pos.y,pos.z]
  for(let j=0;j<count;j++){
   const ang=yaw+(j-mid)*2*Math.PI/count*(count>8?1:.8),tilt=count>8&&j%2?.5:(j%3-1)*.14
   const q=[pos.x-Math.sin(ang)*60,pos.y+Math.tan(tilt)*60,pos.z-Math.cos(ang)*60]
   const hit=cast(pos,v3(b,...q),SEE),t=(hit?hit.t:1)-.02*Math.abs(j-mid)/mid
   if(t>open){open=t;o[0]=q[0];o[1]=q[1];o[2]=q[2]}
  }
  const k=Math.max(.4,open)
  at=null;from[0]=pos.x;from[1]=pos.y;from[2]=pos.z
  route=[{p:[clamp(pos.x+(o[0]-pos.x)*k,HOME[0]-HOME[2],HOME[0]+HOME[2]),clamp(pos.y+(o[1]-pos.y)*k,-255,700),
   clamp(pos.z+(o[2]-pos.z)*k,HOME[1]-HOME[3],HOME[1]+HOME[3])],scratch:true}]
 }
 // (Re)join the graph from wherever the glider is.
 function rejoin(pos,yaw){
  if(globalThis.DBG)console.log('rejoin',clock.toFixed(0),mood,new Error().stack.split('\n')[2].trim())
  const n=anchor(pos,yaw)
  if(!n)return openAir(pos,yaw,10)
  from[0]=pos.x;from[1]=pos.y;from[2]=pos.z;at=null
  const fx=n.p[0]-pos.x,fz=n.p[2]-pos.z,l=Math.hypot(fx,fz)||1
  route=[n,...plan(n.i,fx/l,fz/l,pos,null,goal&&route.length&&route[route.length-1]===goal?goal:null)]
  cornerAge=9
 }
 // Leg finished: step onto the next one, verify it, extend the plan when it runs short.
 function advance(pos,yaw){
  const done=route.shift()
  from[0]=done.p[0];from[1]=done.p[1];from[2]=done.p[2]
  legTime=0;legs++;cornerAge=9
  if(done.i!=null){
   at=done.i;seen[done.i]=clock
   if(done.place>=0){placeSeen[done.place]=clock;linger=7+random()*5}
   else if(done.warm>.7&&random()<.6)linger=4+random()*4
  }else at=null
  if(at!=null&&route.length<2){
   const prev=done.i,last=route.length?route[route.length-1]:done
   let hx=-Math.sin(yaw),hz=-Math.cos(yaw)
   if(route.length){const l=Math.hypot(last.p[0]-done.p[0],last.p[2]-done.p[2])||1;hx=(last.p[0]-done.p[0])/l;hz=(last.p[2]-done.p[2])/l}
   route.push(...plan(last.i??prev,hx,hz,pos))
  }
  if(!route.length)return rejoin(pos,yaw)
  // The next leg must still be clear in today's geometry.
  if(castP(from,route[0].p,SEE)){
   if(at!=null&&route[0].i!=null)kill(at,route[0].i)
   rejoin(pos,yaw)
  }
 }

 function steer(dt,pos,yaw,pitch,speed){
  dt=clamp(+dt||0,0,.15);clock+=dt;legTime+=dt
  if(!route.length)rejoin(pos,yaw)
  const spd=Number.isFinite(speed)?speed:Math.hypot(pos.x-last.x,pos.y-last.y,pos.z-last.z)/Math.max(dt,1e-3)
  // Pinned: barely moving for 1.5 s (sliding up or along a wall). Lift legs count vertical travel.
  const moved=Number.isFinite(last.x)?Math.hypot(pos.x-last.x,pos.y-last.y,pos.z-last.z)/Math.max(dt,1e-3):10
  last.x=pos.x;last.y=pos.y;last.z=pos.z
  // Net ground displacement over the last 1.5 s, so jitter against a wall, or sliding down
  // one, cannot pass for motion (lift legs still drift forward 7 m or more).
  if(clock-hist.t>=.25){hist.t=clock;hist.q.push([pos.x,pos.y,pos.z]);if(hist.q.length>7)hist.q.shift()}
  const q0=hist.q[0],net=hist.q.length===7?Math.hypot(pos.x-q0[0],pos.z-q0[2]):99
  pinned=dt>0&&(moved<3.5||net<5)?pinned+dt:0
  state.input.exit=false
  if(pinned>1.5&&calm<=0){
   pinned=0;hist.q.length=0;escapes++;state.input.exit=true
   if(at!=null&&route[0]&&route[0].i!=null)kill(at,route[0].i)
   retry();goal=null;fled=clock;for(const n of GRAPH)if(Math.hypot(n.p[0]-pos.x,n.p[1]-pos.y,n.p[2]-pos.z)<90)seen[n.i]=clock+90
   openAir(pos,yaw,16);calm=4
  }
  // Net-travel watchdog: strayed under 50 m in 12 s means a pocket; rest it and leave.
  if(mark.t<0){mark.t=clock;mark.x=pos.x;mark.y=pos.y;mark.z=pos.z}
  mark.far=Math.max(mark.far,Math.hypot(pos.x-mark.x,pos.y-mark.y,pos.z-mark.z))
  if(clock-mark.t>10){
   if(mark.far<45&&calm<=0){
    for(const n of GRAPH)if(Math.hypot(n.p[0]-pos.x,n.p[1]-pos.y,n.p[2]-pos.z)<90)seen[n.i]=clock+90
    escapes++;fled=clock;retry();goal=null;openAir(pos,yaw,16);calm=5
   }
   mark.t=clock;mark.x=pos.x;mark.y=pos.y;mark.z=pos.z;mark.far=0
  }
  if(calm>0){calm-=dt;if(calm<=0)rejoin(pos,yaw)}
  if(linger>0)linger-=dt

  // Pure pursuit along the verified leg: a carrot ahead of the closest point on from→target.
  // Lift legs are measured by horizontal progress, and their height is chased separately.
  let T,sx,sy,sz,L,H,t,off,remain,lift
  const measure=()=>{
   T=route[0];sx=T.p[0]-from[0];sy=T.p[1]-from[1];sz=T.p[2]-from[2]
   H=Math.hypot(sx,sz)||1;L=Math.hypot(H,sy)||1
   lift=!T.scratch&&Math.abs(sy)>LIFT_SLOPE*H&&Math.abs(sy)>25
   if(lift){
    t=clamp(((pos.x-from[0])*sx+(pos.z-from[2])*sz)/(H*H),0,1)
    off=Math.hypot(from[0]+sx*t-pos.x,from[2]+sz*t-pos.z);remain=H*(1-t)
   }else{
    t=clamp(((pos.x-from[0])*sx+(pos.y-from[1])*sy+(pos.z-from[2])*sz)/(L*L),0,1)
    off=Math.hypot(from[0]+sx*t-pos.x,from[1]+sy*t-pos.y,from[2]+sz*t-pos.z);remain=L*(1-t)
   }
  }
  measure()
  // Progress watchdog: a leg that stops closing in for 7 s is closed for a while.
  const gap=Math.hypot(T.p[0]-pos.x,T.p[1]-pos.y,T.p[2]-pos.z)
  if(T!==watch.T){watch.T=T;watch.best=gap;watch.t=0}
  if(gap<watch.best-6){watch.best=gap;watch.t=0}else watch.t+=dt
  if((remain<9||t>=1||legTime>70)&&calm<=0){
   if(legTime>70&&at!=null&&T.i!=null)kill(at,T.i)
   advance(pos,yaw);measure()
  }else if((off>(lift?18:24)||watch.t>(lift?5:7))&&calm<=0){
   // Knocked off the corridor, or no longer closing in: fly straight to the target if it is
   // in clear sight, else close the leg and rejoin the graph.
   if(watch.t<=(lift?5:7)&&!cast(pos,v3(b,...T.p),SEE)){from[0]=pos.x;from[1]=pos.y;from[2]=pos.z;at=null}
   else{if(at!=null&&T.i!=null)kill(at,T.i);if(T.i!=null)seen[T.i]=clock+45;if(watch.t>5)goal=null;watch.t=0;rejoin(pos,yaw)}
   measure()
  }
  const look=clamp((spd||16)*1.4,LOOK_MIN,LOOK_MAX)
  let cx,cy,cz
  const N=route[1]
  if(lift){
   // Height never runs backwards: while the glider swings round to find the leg, it keeps
   // rising (or sinking) toward the target instead of undoing the progress already made.
   const kv=Math.min(1,Math.max(t+look*.5/H,clamp((pos.y-from[1])/sy,0,1)+.08)),k=Math.min(1,t+look/H)
   cx=from[0]+sx*k;cz=from[2]+sz*k;cy=from[1]+sy*kv
  }else{
   const along=L*t+look
   if(along<=L||!N){const k=Math.min(along,L)/L;cx=from[0]+sx*k;cy=from[1]+sy*k;cz=from[2]+sz*k}
   else{
    // Round the corner onto the next leg only while that shortcut is itself clear.
    const nx=N.p[0]-T.p[0],ny=N.p[1]-T.p[1],nz=N.p[2]-T.p[2],nl=Math.hypot(nx,ny,nz)||1,e=Math.min(along-L,nl)*.7
    const q=[T.p[0]+nx/nl*e,T.p[1]+ny/nl*e,T.p[2]+nz/nl*e]
    if(++cornerAge>3){cornerAge=0;cornerOK=!cast(pos,v3(b,...q),SEE)}
    if(cornerOK){cx=q[0];cy=q[1];cz=q[2]}else{cx=T.p[0];cy=T.p[1];cz=T.p[2]}
   }
  }
  const dx=cx-pos.x,dy=cy-pos.y,dz=cz-pos.z,h=Math.hypot(dx,dz)

  // Feelers: one swept cast per frame in rotation (right, left, ahead). On a clear leg they
  // rarely touch anything; they ease the glider off a facade before it can skim it.
  whisk=(whisk+1)%3
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw),cp=Math.cos(pitch)
  if(whisk<2){
   const ang=yaw+(whisk?.38:-.38)
   const hit=cast(pos,v3(b,pos.x-Math.sin(ang)*22,pos.y+Math.sin(pitch)*14,pos.z-Math.cos(ang)*22),2.6)
   feel[whisk]=hit?(1-hit.t):0
  }else{
   const hit=cast(pos,v3(b,pos.x+fx*cp*34,pos.y+Math.sin(pitch)*34,pos.z+fz*cp*34),2.6)
   if(hit){
    const n=hit.normal,u=(1-hit.t)*Math.max(.2,-(n.x*fx*cp+n.y*Math.sin(pitch)+n.z*fz*cp))
    feel.ahead=(n.x*Math.cos(yaw)-n.z*Math.sin(yaw)>=0?1:-1)*u*Math.hypot(n.x,n.z)*1.1
    feel.up=u*n.y
   }else feel.ahead=feel.up=0
  }
  // On a verified leg the side feelers only whisper: the corridor is known clear, and a
  // feeler fighting the route near a facade is what made the old wanderer loop and skim.
  const trust=at!=null&&!T.scratch?clamp(1-(off-3)/5,0,1):0
  bias=damp(bias,(feel[1]-feel[0])*(.9-.6*trust)+(feel.ahead||0)*(1-.4*trust),3,dt)
  rise=damp(rise,feel.up||0,3,dt)

  // Heading: ask for a yaw rate proportional to the error, convert through the pilot's
  // speed-dependent turn gain, and slew the stick so the bank never snaps.
  // Soft district fence (a safety net; the graph itself stays inside): past the box the
  // heading blends toward the centre.
  let hx=dx/(h||1),hz=dz/(h||1)
  const out=Math.max(0,Math.abs(pos.x-HOME[0])-HOME[2])+Math.max(0,Math.abs(pos.z-HOME[1])-HOME[3]),w=Math.min(1,out/35)
  if(w>0){const ox=HOME[0]-pos.x,oz=HOME[1]-pos.z,od=Math.hypot(ox,oz)||1;hx=hx*(1-w)+ox/od*w;hz=hz*(1-w)+oz/od*w}
  const wantYaw=(h>.5&&!(lift&&h<6))||w>0?Math.atan2(-hx,-hz):yaw
  const err=wrap(yaw-wantYaw),gain=clamp(30/Math.max(spd||16,4),.55,2)
  const narrow=Math.min(T.clr??40,at!=null?GRAPH[at].clr:40)<16
  const cap=narrow?.95:linger>0?.45:lift?(Math.abs(err)>1?.6:.35):(spd||16)<12?.8:.6
  const cmd=clamp(clamp(err*1.4,-cap,cap)/gain,-.85,.85)
  // Height: pitch on ordinary legs; lift and sink on steep ones (slow, grand climbs).
  let wantClimb,wantVert=0
  if(lift&&calm<=0){
   wantVert=clamp(dy/9,-1,1)
   if(Math.abs(wantVert)<.1)wantVert=Math.sign(sy)*.1
   wantClimb=Math.sign(sy)*.1
  }else{
   const wp=clamp(Math.atan2(dy,Math.max(h,12)),-.5,.55)
   wantClimb=wp>0?wp/.6:wp/.9
  }
  // Floor guard, whatever the route says: near the abyss floor only a node that truly lives
  // there may hold the glider low; otherwise ease the nose up and stop sinking.
  if(pos.y<-262&&!(T.p[1]<-255&&!T.scratch)){wantClimb=Math.max(wantClimb,.35);wantVert=Math.max(wantVert,0)}
  climb=damp(climb,wantClimb,2,dt)
  vertical=damp(vertical,wantVert,2.2,dt)
  if(!lift&&Math.abs(vertical)<.03)vertical=0
  // Pace: an unhurried, breathing cruise; slower by warm places, into corners and while lingering.
  let want=15.5+3*Math.sin(clock*.045+phase)+1.5*Math.sin(clock*.13+phase*2)
  if(mood==='sky'&&T.sky)want=20
  if(T.warm>.55&&remain<45)want-=4*T.warm
  if(N&&remain<40){
   const ax=sx/L,az=sz/L,nx=N.p[0]-T.p[0],nz=N.p[2]-T.p[2],nl=Math.hypot(nx,nz)||1
   want=Math.min(want,10+8*Math.max(0,(ax*nx+az*nz)/nl))
  }
  // Ease off before a lift leg (the pilot's brake: a quick, smooth slowdown) so the slow
  // vertical glide starts on the line instead of overshooting it and spiralling back.
  const preLift=N&&!N.scratch&&remain<45&&Math.abs(N.p[1]-T.p[1])>LIFT_SLOPE*Math.hypot(N.p[0]-T.p[0],N.p[2]-T.p[2])
  if(preLift)want=9
  // A big change of heading is taken slowly, so the turning circle stays small.
  const swing=Math.abs(wrap(yaw-Math.atan2(-dx,-dz)))
  if(h>3&&swing>.5)want=Math.min(want,7+9*Math.max(0,1-(swing-.5)/1.2))
  state.input.brake=(lift&&(spd||0)>6.5)||(preLift&&(spd||0)>9)||(h>3&&swing>.9&&(spd||0)>want+4)
  if(linger>0)want=Math.min(want,11)
  // Narrow streets: slow enough that the turning circle fits between the walls.
  const tight=Math.min(T.clr??40,at!=null?GRAPH[at].clr:40)
  want=Math.min(want,4.5+.6*tight)
  if(calm>0)want=12
  pace=damp(pace,clamp(want,7,21),.8,dt)

  // Avoidance is a yaw-rate request too, so it does not grow fierce at low speed. The whole
  // stick slews (faster only when a wall is close ahead), so the bank never snaps.
  const urgent=clamp(Math.abs(feel.ahead||0)*2,0,1)
  const want2=clamp(cmd+bias*1.6/gain,-.95,.95)
  turn+=clamp(want2-turn,-(1.3+3*urgent)*dt,(1.3+3*urgent)*dt)
  const Tn=turn,C=clamp(climb+Math.max(-.3,rise),-.6,.8)
  // Keep both axes off exactly zero so the pilot's launch approach hands over at once.
  state.input.turn=Math.abs(Tn)<1e-4?1e-4:Tn
  state.input.climb=Math.abs(C)<1e-4?1e-4:C
  state.input.vertical=vertical
  state.input.pace=pace
  state.target=T.p;state.decisions=decisions;state.casts=casts;state.legs=legs
  state.mood=mood;state.goal=goal&&goal.p;state.escapes=escapes;state.off=off;state.lift=lift
  return state.input
 }
 return {steer,state}
}
