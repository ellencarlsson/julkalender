/** Sounds for the night bike mission: a quiet, tense loop while sneaking and an air hiss for each puncture. */

const STEP_SECONDS = 0.24;
const LOOKAHEAD_SECONDS = 0.3;
const SCHEDULE_EVERY_MS = 100;
const MUSIC_VOLUME = 0.14;
// A low creeping bass line; the half step up and down is what makes it sound like someone is sneaking.
const BASS_NOTES = [55, 0, 55, 58.27, 55, 0, 51.91, 0];

let audio = null;
let noise = null;
// Browsers only allow sound after a tap or key press, so the context is made on the first one.
const audioContext = () => (audio ??= new AudioContext());

function noiseBuffer(context) {
  if (noise) return noise;
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

function envelope(context, at, volume, seconds, output) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(output);
  return gain;
}

function bass(context, frequency, at, output) {
  const tone = context.createOscillator();
  tone.type = "triangle";
  tone.frequency.value = frequency;
  tone.connect(envelope(context, at, 0.9, STEP_SECONDS * 1.6, output));
  tone.start(at);
  tone.stop(at + STEP_SECONDS * 1.7);
}

function tick(context, at, volume, output) {
  const source = Object.assign(context.createBufferSource(), { buffer: noiseBuffer(context) });
  const filter = Object.assign(context.createBiquadFilter(), { type: "highpass" });
  filter.frequency.value = 7000;
  source.connect(filter).connect(envelope(context, at, volume, 0.05, output));
  source.start(at, Math.random() * 0.5, 0.06);
}

function playStep(music, step, at) {
  const note = BASS_NOTES[step % BASS_NOTES.length];
  if (note) bass(music.context, note, at, music.output);
  tick(music.context, at, step % 2 ? 0.15 : 0.35, music.output);
}

function schedule(music) {
  if (!music.isPlaying()) return stopMusic(music);
  while (music.nextAt < music.context.currentTime + LOOKAHEAD_SECONDS) {
    playStep(music, music.step++, music.nextAt);
    music.nextAt += STEP_SECONDS;
  }
}

function stopMusic(music) {
  clearInterval(music.timer);
  music.timer = null;
  music.output.gain.setTargetAtTime(0, music.context.currentTime, 0.1);
}

/** Air rushing out of a tyre: filtered noise that falls in pitch and fades over about a second. */
function hiss(context) {
  const at = context.currentTime;
  const source = Object.assign(context.createBufferSource(), { buffer: noiseBuffer(context) });
  const filter = Object.assign(context.createBiquadFilter(), { type: "bandpass" });
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(6500, at);
  filter.frequency.exponentialRampToValueAtTime(2500, at + 1.1);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.8, at + 0.03);
  gain.gain.setValueAtTime(0.8, at + 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.2);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
  source.stop(at + 1.25);
}

/**
 * isPlaying(): whether the loop should still run, checked every tenth of a second (false once the map is gone).
 * Returns: { start() after a tap or key press, stop(), hiss(), muted, toggleMute() }.
 */
export function createSneakSound(isPlaying) {
  const sound = { muted: false, music: null };
  const start = () => {
    if (sound.muted || sound.music?.timer || !isPlaying()) return;
    const context = audioContext();
    context.resume();
    const output = context.createGain();
    output.gain.value = MUSIC_VOLUME;
    output.connect(context.destination);
    sound.music = { context, output, isPlaying, step: 0, nextAt: context.currentTime + 0.05 };
    sound.music.timer = setInterval(() => schedule(sound.music), SCHEDULE_EVERY_MS);
  };
  const stop = () => sound.music?.timer && stopMusic(sound.music);
  return Object.assign(sound, {
    start,
    stop,
    hiss: () => !sound.muted && hiss(audioContext()),
    toggleMute: () => ((sound.muted = !sound.muted) ? stop() : start(), sound.muted),
  });
}
