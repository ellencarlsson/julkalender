/** Shared pieces for the synthesised game sounds: one audio context, a noise buffer and a short volume envelope. */

let audio = null;
let noise = null;

// Browsers only allow sound after a tap or key press, so the context is made on the first one.
export const audioContext = () => (audio ??= new AudioContext());

export function noiseBuffer(context) {
  if (noise) return noise;
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

/** A gain that swells to volume at once and fades out over the given seconds, connected to output. */
export function envelope(context, at, volume, seconds, output) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(output);
  return gain;
}
