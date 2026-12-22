// The ascent of a shell, rendered to samples once per variant. Everything is
// driven by the same decelerating flight as the spark on screen: exhaust noise
// and pitch follow the airspeed, and distance takes the highs away.
export const LIFT_SECONDS = 1.14;
export const LIFT_VARIANTS = 6;
const flight = 0.9;
const peak = 0.4;
// How much of the shell's whistle is audible. Most only hiss.
const whistles = [0.9, 0.18, 0.55, 0, 0.72, 0.32];
const pitches = [1840, 1500, 2160, 1650, 1420, 1980];

export function synthesizeLift(rate: number, variant: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.ceil(rate * LIFT_SECONDS));
  let state = (variant + 1) * 7919;
  const noise = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2147483648) - 1;
  const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const whistle = whistles[variant % whistles.length], pitch = pitches[variant % pitches.length];
  const slow = pole(5), rough = pole(24), grain = pole(85), puffTone = pole(340);
  let wander = 0, gust = 0, sputter = 0, puff = 0, boom = 0, tone = 0;
  // State-variable filters: broad exhaust and a narrow, breathy whistle.
  let hissLow = 0, hissBand = 0, breathLow = 0, breathBand = 0, air = 0, air2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    // Matches the renderer's height curve: 0.28u + 0.92u², u = time to break.
    const speed = (0.28 + 1.84 * Math.max(0, flight - t)) / 1.94;
    const white = noise();
    wander += slow * (noise() - wander);
    gust += rough * (noise() - gust);
    sputter += grain * (noise() - sputter);

    // Mortar: a falling body resonance under a short, dull puff of gas.
    boom += (2 * Math.PI * (47 + 88 * Math.exp(-t / 0.03))) / rate;
    puff += puffTone * (white - puff);
    const mortar = (1 - Math.exp(-t / 0.0025)) * (0.4 * Math.sin(boom) * Math.exp(-t / 0.07) + 1.5 * puff * Math.exp(-t / 0.04));

    // Turbulence makes the exhaust flutter instead of sounding like static.
    const flutter = Math.max(0.15, 1 + 7 * gust + 2.6 * sputter);
    const hissHz = 620 + 2100 * speed ** 1.3 * (1 + 2 * wander);
    const f = 2 * Math.sin((Math.PI * hissHz) / rate);
    hissLow += f * hissBand;
    hissBand += f * (white - hissLow - 1.15 * hissBand);
    const hiss = 0.42 * hissBand * speed ** 1.35 * flutter * (1 - Math.exp(-t / 0.045));

    // The whistle catches just after launch, then glides down with the shell.
    const hz = pitch * (0.66 + 0.46 * speed) * (1 - 0.24 * Math.exp(-t / 0.05)) * (1 + 0.5 * wander + 0.1 * gust);
    tone += (2 * Math.PI * hz) / rate;
    const g = 2 * Math.sin((Math.PI * hz) / rate);
    breathLow += g * breathBand;
    breathBand += g * (white - breathLow - 0.07 * breathBand);
    const rise = Math.min(1, t / 0.2);
    const call = whistle * rise * rise * (3 - 2 * rise) * speed ** 0.9 * (1 + 3 * gust);
    const voice = call * (0.088 * Math.sin(tone) + 0.014 * Math.sin(2 * tone) + 0.034 * breathBand);

    // Two gentle poles for the air between the shell and the listener.
    const absorb = pole(1500 + 6200 * speed);
    air += absorb * (hiss + voice - air);
    air2 += absorb * (air - air2);
    // Overlap the break, so the ascent dissolves into it without a cut.
    const out = Math.max(0, Math.min(1, (LIFT_SECONDS - t) / (LIFT_SECONDS - flight + 0.12)));
    samples[i] = (mortar + air2) * out * out * (3 - 2 * out);
  }
  // A soft slap back from the water, darker than the direct sound.
  const delay = Math.round(rate * 0.093);
  const damp = pole(1300);
  const dry = samples.slice();
  let echo = 0, high = 0;
  for (let i = delay; i < samples.length; i++) {
    echo += damp * (dry[i - delay] - echo);
    samples[i] += 0.2 * echo * Math.min(1, (samples.length - i) / (rate * 0.1));
  }
  for (const v of samples) high = Math.max(high, Math.abs(v));
  for (let i = 0; i < samples.length; i++) samples[i] *= peak / high;
  return samples;
}
