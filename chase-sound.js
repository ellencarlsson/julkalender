/** Music for the police chase: a fast, driving loop with a pumping bass, drums and a siren-like lead. */
import { audioContext, envelope, noiseBuffer } from "./sound-kit.js";

// Sixteenth notes at about 150 beats a minute.
const STEP_SECONDS = 0.1;
const LOOKAHEAD_SECONDS = 0.3;
const SCHEDULE_EVERY_MS = 100;
const MUSIC_VOLUME = 0.16;
// Two bars in A minor: the bass pumps on eighths and climbs at each bar's end, which keeps it pushing forward.
const BASS_NOTES = [55, 55, 55, 55, 55, 55, 65.41, 73.42, 55, 55, 55, 55, 49, 49, 51.91, 51.91];
// The lead answers in the second bar, jumping between a fifth and an octave like a siren.
const LEAD_NOTES = { 16: 440, 19: 659.25, 22: 587.33, 24: 523.25, 26: 659.25, 28: 880, 30: 830.61 };
const LOOP_STEPS = 32;

function bass(context, frequency, at, output) {
  const tone = Object.assign(context.createOscillator(), { type: "sawtooth" });
  tone.frequency.value = frequency;
  const filter = Object.assign(context.createBiquadFilter(), { type: "lowpass" });
  filter.frequency.value = 600;
  tone.connect(filter).connect(envelope(context, at, 0.7, STEP_SECONDS * 1.8, output));
  tone.start(at);
  tone.stop(at + STEP_SECONDS * 2);
}

function kick(context, at, output) {
  const tone = context.createOscillator();
  tone.frequency.setValueAtTime(130, at);
  tone.frequency.exponentialRampToValueAtTime(40, at + 0.12);
  tone.connect(envelope(context, at, 1, 0.18, output));
  tone.start(at);
  tone.stop(at + 0.2);
}

function noiseHit(context, at, { type, frequency, volume, seconds }, output) {
  const source = Object.assign(context.createBufferSource(), { buffer: noiseBuffer(context) });
  const filter = Object.assign(context.createBiquadFilter(), { type });
  filter.frequency.value = frequency;
  source.connect(filter).connect(envelope(context, at, volume, seconds, output));
  source.start(at, Math.random() * 0.5, seconds + 0.02);
}

function lead(context, frequency, at, output) {
  const tone = Object.assign(context.createOscillator(), { type: "square" });
  tone.frequency.value = frequency;
  tone.connect(envelope(context, at, 0.22, STEP_SECONDS * 1.9, output));
  tone.start(at);
  tone.stop(at + STEP_SECONDS * 2);
}

const SNARE = { type: "bandpass", frequency: 1800, volume: 0.6, seconds: 0.14 };
const HAT = { type: "highpass", frequency: 8000, volume: 0.18, seconds: 0.04 };

function playStep(music, step, at) {
  const { context, output } = music;
  const inLoop = step % LOOP_STEPS;
  if (inLoop % 2 === 0) bass(context, BASS_NOTES[(inLoop / 2) % BASS_NOTES.length], at, output);
  if (inLoop % 4 === 0) kick(context, at, output);
  if (inLoop % 8 === 4) noiseHit(context, at, SNARE, output);
  noiseHit(context, at, { ...HAT, volume: inLoop % 2 ? HAT.volume : HAT.volume / 2 }, output);
  if (LEAD_NOTES[inLoop]) lead(context, LEAD_NOTES[inLoop], at, output);
}

function stopMusic(music) {
  clearInterval(music.timer);
  music.timer = null;
  music.output.gain.setTargetAtTime(0, music.context.currentTime, 0.1);
}

function schedule(music) {
  if (!music.isPlaying()) return stopMusic(music);
  while (music.nextAt < music.context.currentTime + LOOKAHEAD_SECONDS) {
    playStep(music, music.step++, music.nextAt);
    music.nextAt += STEP_SECONDS;
  }
}

/**
 * isPlaying(): whether the chase is still on, checked every tenth of a second (false once he is home or the map is gone).
 * Returns: { start(), muted, toggleMute() }; start() is safe to call often, and also wakes sound up after a tap or key.
 */
export function createChaseSound(isPlaying) {
  const sound = { muted: false, music: null };
  const start = () => {
    const context = audioContext();
    context.resume();
    if (sound.muted || sound.music?.timer || !isPlaying()) return;
    const output = context.createGain();
    output.gain.value = MUSIC_VOLUME;
    output.connect(context.destination);
    sound.music = { context, output, isPlaying, step: 0, nextAt: context.currentTime + 0.05 };
    sound.music.timer = setInterval(() => schedule(sound.music), SCHEDULE_EVERY_MS);
  };
  const stop = () => sound.music?.timer && stopMusic(sound.music);
  return Object.assign(sound, { start, toggleMute: () => ((sound.muted = !sound.muted) ? stop() : start(), sound.muted) });
}
