/** Short metronome tones for paced sets (mirror therapy). Silent when audio is blocked; never throws. */
let ctx: AudioContext | null = null;

export function beep(freq = 660, ms = 120, volume = 0.15) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + ms / 1000 + 0.02);
  } catch { /* no audio: the visual pacer still works */ }
}
