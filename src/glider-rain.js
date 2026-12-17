// r6-glider — rain coming off the glider: one instanced draw of short streaks.
//
// Stateless, like the world rain: every streak is a drop on its own little cycle. Its kind, the
// point it leaves from and its path all come from its seed and the cycle number, so nothing is
// simulated on the CPU. Three kinds:
//   - drips off the hem: they leave the trailing edge and are caught by the airflow;
//   - spray off the leading edge: flung up and out as the wing cuts through the rain;
//   - flecks off the helmet.
// The spawn point is the cape's own shape function (cape() from glider.js, same uniforms), so a
// drip leaves the hem wherever the hem is (tucked, flared, flexing). Once free, a drop's speed
// relative to the glider relaxes to the airspeed with a short time constant (small drops are
// slowed by the air within ~0.1 s), plus gravity: at cruise it streams a few metres back in a
// fraction of a second, slow on the brake it falls. Additive, lit by the same lamps as the body,
// so the spray is only seen where there is light to catch it, which is how rain looks.
import * as T from 'three'
import {busGLSL} from './bus.js'
import {lightGLSL, LAMPS} from './glider-light.js'

export const SPRAY = 260;

export function createSpray(capeGLSL, uniforms) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  let s = 0x51a7;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 13), 0x5bd1e995) + 0x3c6ef372 | 0) >>> 0) / 4294967296;
  const seeds = new Float32Array(SPRAY * 4);
  for (let i = 0; i < SPRAY; i++) {
    seeds[i * 4] = i / SPRAY;              // kind: hem < .5 < leading edge < .82 < helmet
    seeds[i * 4 + 1] = rnd(); seeds[i * 4 + 2] = rnd(); seeds[i * 4 + 3] = rnd();
  }
  g.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = SPRAY;
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 2.5), 7);

  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform vec3 uGrav;
      varying vec2 vQ;
      varying vec3 vC, vW;
      varying float vA;
      ${capeGLSL}
      ${lightGLSL}
      float h1(float x){ return fract(sin(x * 12.9898) * 43758.5453); }
      // where the drop is (rig frame) at an age, from its start p0 and fling v0
      vec3 path(vec3 p0, vec3 v0, float age, float tau){
        float e = tau * (1. - exp(-age / tau));
        float air = max(uAir, 0.) * (age - e);
        return p0 + v0 * e + vec3(0., 0., air) + uGrav * 4.9 * age * age;
      }
      void main(){
        float kind = aSeed.x;
        float period = mix(.32, .7, aSeed.y);
        float k = uRainT / period + aSeed.z * 7.13;
        float cyc = floor(k), age = fract(k) * period;
        float r1 = h1(cyc + aSeed.w * 91.7), r2 = h1(r1 * 53.1 + 7.7), r3 = h1(r2 * 31.3 + 1.9), r4 = h1(r3 * 17.9 + .3);
        float ch, fo, live;
        vec3 p0, v0;
        float tau = .05 + .07 * r2, life = .16 + .14 * r4;
        if (kind < .5){            // off the hem
          p0 = cape(vec2((r1 * 2. - 1.) * UMAX * .97, 1.), ch, fo);
          v0 = vec3((r2 - .5) * .4, -.4 - .5 * r3, .4);
          live = uWet * .8;
          life *= 1.3;
        } else if (kind < .82){    // off the leading edge
          p0 = cape(vec2((r1 * 2. - 1.) * UMAX * .95, .015), ch, fo);
          v0 = vec3(sign(r1 - .5) * (.3 + 1.2 * r2), .8 + 2.2 * r3, -1.5 * r4);
          live = uRain * .75;
        } else {                   // off the helmet
          p0 = vec3(0., .07, -.8) + (vec3(r1, r2, r3) - .5) * vec3(.14, .06, .1);
          v0 = vec3((r2 - .5) * 2.4, .5 + 1.6 * r3, -.4);
          live = uRain * .7;
        }
        float on = step(r4 * .999, live) * step(age, life);
        float fade = on * (1. - smoothstep(life * .45, life, age)) * smoothstep(0., .02, age);
        // a short motion streak: from where it was a frame and a half ago to where it is
        vec3 head = path(p0, v0, age, tau), tail = path(p0, v0, max(age - .025, 0.), tau);
        vec4 wh = modelMatrix * vec4(head, 1.), wt = modelMatrix * vec4(tail, 1.);
        vec4 vh = viewMatrix * wh, vt = viewMatrix * wt;
        vec3 v = mix(vh.xyz, vt.xyz, position.y);
        vec2 dir = vt.xy * vh.z - vh.xy * vt.z;
        vec2 perp = normalize(vec2(-dir.y, dir.x) + 1e-5);
        float width = .0035 + .0011 * max(1., -v.z);
        v.xy += perp * position.x * width;
        gl_Position = projectionMatrix * vec4(v, 1.);
        vW = wh.xyz;
        vQ = vec2(position.x * 2., position.y);
        // lit by the lamps and the volume around him; a drop throws back the light behind it too
        vec3 c = ambCube(normalize(cameraPosition - wh.xyz)) * .7 + ambCube(vec3(0., 1., 0.)) * .25;
        for (int i = 0; i < ${LAMPS}; i++){ vec3 L; c += lampAt(i, wh.xyz, L) * 1.4; }
        vC = c + vec3(.035, .045, .06);
        vA = fade * (.55 + .45 * r3);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ;
      varying vec3 vC, vW;
      varying float vA;
      ${busGLSL}
      void main(){
        if (vA <= 0.) discard;
        float f = (1. - smoothstep(.15, 1., abs(vQ.x))) * mix(1., .25, vQ.y);
        vec3 c = busLamp(vC) * vA * f * (1. - busAir(vW, distance(vW, cameraPosition)).a);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.renderOrder = 9;
  mesh.name = 'glider-spray';
  return mesh;
}
