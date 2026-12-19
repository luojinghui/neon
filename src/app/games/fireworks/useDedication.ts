import { useEffect, useMemo } from 'react';
import { dedication, score, type Show } from './show';
import type { Sound } from './sound';

// Never speak the author's text. The fixed line is also captioned if voices
// aren't installed, the user has muted playback, or Web Speech is blocked.
export function useDedication(show: Show, time: number | null, audio: Sound, audible: boolean) {
  const at = useMemo(() => show.voice ? score(show).find((s) => s.formation === 'text')?.at : undefined, [show]);
  const visible = at !== undefined && time !== null && time >= at - 2.5 && time < at - 0.1;
  const speak = visible && audible;
  useEffect(() => {
    if (!speak || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const speech = window.speechSynthesis;
    if (speech.speaking || speech.pending) return;
    const line = new SpeechSynthesisUtterance(dedication);
    line.lang = 'zh-CN';
    line.volume = 0.68;
    line.rate = 1.05;
    line.onstart = () => audio.duck(true);
    line.onend = line.onerror = () => audio.duck(false);
    try {
      speech.speak(line);
    } catch {
      return;
    }
    return () => {
      line.onstart = line.onend = line.onerror = null;
      if (speech.speaking || speech.pending) speech.cancel();
      audio.duck(false);
    };
  }, [speak, audio]);
  return visible ? dedication : '';
}
