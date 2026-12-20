/** Small sounds for the repair lesson: a puff for each pump stroke, a pop when the tube bursts, a ding per step. */

let audio = null;
let noise = null;
// Browsers only allow sound after a tap, and every sound here follows one, so the context is made then.
const audioContext = () => (audio ??= new AudioContext());

function noiseBuffer(context) {
  if (noise) return noise;
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

function fade(context, volume, seconds) {
  const gain = context.createGain();
  const at = context.currentTime;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(context.destination);
  return gain;
}

function burstOfNoise(frequency, volume, seconds) {
  const context = audioContext();
  const source = Object.assign(context.createBufferSource(), { buffer: noiseBuffer(context) });
  const filter = Object.assign(context.createBiquadFilter(), { type: "lowpass" });
  filter.frequency.value = frequency;
  source.connect(filter).connect(fade(context, volume, seconds));
  source.start(context.currentTime, Math.random() * 0.5, seconds);
}

function tone(frequency, delay, seconds, type = "sine", volume = 0.25) {
  const context = audioContext();
  const oscillator = Object.assign(context.createOscillator(), { type });
  oscillator.frequency.value = frequency;
  const gain = context.createGain();
  const at = context.currentTime + delay;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + seconds + 0.05);
}

const safely = (play) => () => {
  try {
    play();
  } catch {
    // Without sound the lesson works just the same.
  }
};

export const puff = safely(() => burstOfNoise(1200, 0.35, 0.12));
export const pop = safely(() => burstOfNoise(3000, 1, 0.35));
export const ding = safely(() => (tone(880, 0, 0.25), tone(1320, 0.1, 0.35)));
export const buzz = safely(() => tone(140, 0, 0.18, "square", 0.12));
