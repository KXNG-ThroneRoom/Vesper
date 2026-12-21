// feat/eye-hunt: slow motion instead of a pause. src/main.js multiplies each frame's time by
// slowmo.step(realDt); anything can ask for a slower world with slowmo.set(scale) and give it back
// with slowmo.set(1). The scale eases in quickly (~0.3 s) and back out gently (~1 s), so a moment
// lands without a hard stop and play picks up again without a jolt.
let target = 1, scale = 1
export const slowmo = {
  set(v) { target = Math.min(1, Math.max(.05, v)) },
  get scale() { return scale },
  get target() { return target },
  step(real) {
    const k = 1 - Math.exp(-real * (target < scale ? 9 : 3))
    scale += (target - scale) * k
    if (Math.abs(target - scale) < .003) scale = target
    return scale
  },
}
if (typeof globalThis !== 'undefined') globalThis.vesperSlow = () => scale // inspection tools
