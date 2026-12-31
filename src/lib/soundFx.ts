// Zero-dependency Web Audio API broadcast SFX synthesizer (100% offline-ready)

export type BroadcastSfxKind = 'four' | 'six' | 'wicket' | 'cheer' | 'whistle';

let sharedCtx: AudioContext | null = null;
let sharedDest: MediaStreamAudioDestinationNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/** Optional live stream destination node so SFX also go out on RTMP/recording when active */
export function getSfxStreamTrack(): MediaStreamTrack | null {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (!sharedDest) {
    sharedDest = ctx.createMediaStreamDestination();
  }
  return sharedDest.stream.getAudioTracks()[0] ?? null;
}

function connectOutput(ctx: AudioContext, node: AudioNode, masterGain: number) {
  const out = ctx.createGain();
  out.gain.value = Math.max(0, Math.min(1.5, masterGain));
  node.connect(out);
  out.connect(ctx.destination);
  if (sharedDest) {
    out.connect(sharedDest);
  }
}

export function playBroadcastSfx(kind: BroadcastSfxKind, volume = 0.65): void {
  const ctx = getAudioContext();
  if (!ctx || volume <= 0.01) return;
  const now = ctx.currentTime;

  if (kind === 'four') {
    // Bright rising 3-note broadcast chime
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.32, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.42);
      osc.connect(gain);
      connectOutput(ctx, gain, volume);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.45);
    });
    return;
  }

  if (kind === 'six') {
    // Energetic stadium fanfare chord + shimmer
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.055 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.85);
      osc.connect(filter);
      filter.connect(gain);
      connectOutput(ctx, gain, volume);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.9);
    });
    return;
  }

  if (kind === 'wicket') {
    // Dramatic low brass stinger drop
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(196, now);
    osc1.frequency.exponentialRampToValueAtTime(98, now + 0.55);
    osc2.frequency.setValueAtTime(146.83, now);
    osc2.frequency.exponentialRampToValueAtTime(73.42, now + 0.55);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.65);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.38, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    connectOutput(ctx, gain, volume);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.76);
    osc2.stop(now + 0.76);
    return;
  }

  if (kind === 'cheer') {
    // Crowd roar noise swell through sweeping bandpass filter
    const bufferSize = Math.floor(ctx.sampleRate * 1.9);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.7;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.6);
    filter.frequency.exponentialRampToValueAtTime(700, now + 1.8);
    filter.Q.value = 0.85;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.25);
    gain.gain.linearRampToValueAtTime(0.32, now + 1.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
    noise.connect(filter);
    filter.connect(gain);
    connectOutput(ctx, gain, volume);
    noise.start(now);
    noise.stop(now + 1.9);
    return;
  }

  if (kind === 'whistle') {
    // Referee pea-whistle trill
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(120, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
    gain.gain.setValueAtTime(0.28, now + 0.42);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    osc.connect(gain);
    connectOutput(ctx, gain, volume);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.6);
    lfo.stop(now + 0.6);
  }
}
