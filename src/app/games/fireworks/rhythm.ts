import { showLengths } from './show';

// Keep the whole beat map so changing the duration never reanalyses the song.
const duration = Math.max(...showLengths);

// Analyse 10 ms slices once. Sum channel powers, not samples: a stereo track
// with a hard-panned kick or opposite polarities must keep its transients.
export function analyse(buffer: AudioBuffer): number[] {
  const { sampleRate, numberOfChannels } = buffer;
  const length = Math.min(buffer.length, sampleRate * duration);
  const hop = Math.max(1, Math.round(sampleRate * 0.01));
  const energy = new Float32Array(Math.ceil(length / hop));
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < energy.length; i++) {
      const end = Math.min((i + 1) * hop, length);
      let sum = 0;
      for (let j = i * hop; j < end; j++) sum += data[j] * data[j];
      energy[i] += sum / (hop * numberOfChannels);
    }
  }

  // Gate against the local energy floor. The short average rejects individual
  // cycles of sustained bass notes, while the attack locates the leading edge.
  const attack = new Float32Array(energy.length);
  let floor = 0;
  for (let i = 0; i < energy.length; i++) {
    const power = (energy[i] + (energy[i + 1] ?? 0) + (energy[i + 2] ?? 0)) / 3;
    if (power > Math.max(0.00004, floor * 1.6)) attack[i] = Math.max(0, energy[i] - (energy[i - 1] ?? 0));
    floor += (power - floor) * 0.07;
  }

  const peaks: number[] = [];
  for (let i = 0; i < attack.length; i++) {
    if (attack[i] <= (attack[i - 1] ?? 0) || attack[i] < (attack[i + 1] ?? 0)) continue;
    const last = peaks.at(-1);
    if (last === undefined || (i - last) * hop >= sampleRate * 0.22) peaks.push(i);
    else if (attack[i] > attack[last]) peaks[peaks.length - 1] = i;
  }
  if (peaks.length < 4) return [];

  // Match the player's loop length, including a possibly fractional last beat.
  // Suppress close pairs at the seam so shared timings pass the same spacing rule.
  const beats: number[] = [];
  for (let start = 0; start < duration; start += buffer.duration) {
    for (const peak of peaks) {
      const at = start + (peak * hop) / sampleRate;
      if (at >= duration) break;
      if (at - (beats.at(-1) ?? -1) >= 0.2) beats.push(at);
    }
  }
  return beats;
}
