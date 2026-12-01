/** The optional alert chime (Web Audio, no sound file). Silent where audio is not available or not yet allowed. */
type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const w = globalThis as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  const C = w.AudioContext ?? w.webkitAudioContext;
  if (!C) return null;
  try {
    ctx = new C();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Call on a tap so later chimes may play (browsers block sound until the page was touched; OBS does not). */
export function unlockAudio(): void {
  const c = context();
  if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
}

/** Three bright rising notes, about 0.6 s. */
export function chime(volume = 0.22): void {
  const c = context();
  if (!c) return;
  try {
    if (c.state === 'suspended') void c.resume().catch(() => undefined);
    const t0 = c.currentTime + 0.02;
    for (const [i, f] of [[0, 784], [1, 1046.5], [2, 1568]] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      const tv = t0 + i * 0.12;
      g.gain.setValueAtTime(0.0001, tv);
      g.gain.exponentialRampToValueAtTime(volume, tv + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, tv + 0.4);
      o.connect(g).connect(c.destination);
      o.start(tv);
      o.stop(tv + 0.42);
    }
  } catch {
    /* no audio */
  }
}
