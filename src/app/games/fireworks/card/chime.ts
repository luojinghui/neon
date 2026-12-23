/** 拆封声：一段纸声加四个铃音，全部现场合成，不额外下载音频。 */
export function chime(c: AudioContext) {
  const now = c.currentTime;
  const length = Math.floor(c.sampleRate * 0.5);
  const noise = c.createBuffer(1, length, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * Math.random() ** 6) * Math.sin((i / length) * Math.PI) ** 2;
  const paper = c.createBufferSource();
  const band = c.createBiquadFilter();
  const level = c.createGain();
  paper.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = 3400;
  band.Q.value = 0.6;
  level.gain.value = 0.16;
  paper.connect(band).connect(level).connect(c.destination);
  paper.start(now + 0.05);
  for (const [pitch, at] of [
    [74, 0.75],
    [78, 0.9],
    [81, 1.05],
    [86, 1.25]
  ]) {
    const tone = c.createOscillator();
    const gain = c.createGain();
    tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    gain.gain.setValueAtTime(0, now + at);
    gain.gain.linearRampToValueAtTime(0.05, now + at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 2.2);
    tone.connect(gain).connect(c.destination);
    tone.start(now + at);
    tone.stop(now + at + 2.3);
  }
}
