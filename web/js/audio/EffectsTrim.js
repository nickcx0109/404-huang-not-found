/**
 * The fixed gain between the effects slider and the master bus: 0.53, about -5.5 dB.
 *
 * Every recorded sound effect (gunshots, zombies, hurt) is normalised to a peak near 0 dBFS, while the
 * music files sit at about -20 LUFS with peaks near -3 dBFS and can never be turned up (a track's
 * `volume` is 0 to 1). Next to the music the effects were 14 to 20 dB too hot, and each gunshot also
 * hit the limiter hard enough to duck the music for its release time. Turning all effects down by the
 * same amount keeps their balance with one another, puts gunshot peaks under the limiter's knee, and
 * puts the music 12 to 14 dB under a gunshot's peak. The sliders still run 0 to 1.
 *
 * To re-balance: raise the value to make effects louder against the music, lower it to make them quieter;
 * `test/MixBalance.test.js` says when the ratio leaves its target.
 */
export const EFFECTS_TRIM = 0.53;
