/**
 * Piano for a quiz: keys A-L (or tapping the keys) play notes, shown by their note or chord name. Once
 * the whole melody is played the real song plays with its accompaniment on repeat until Paus or Starta om.
 */
import { accompanimentTimeline, chordTones, isChord, melodyNotes, melodyTimeline, nameForToken, noteFrequency, pianoKeys, pieceLength, pressNote, stepRows, tokenForKey } from "./lib/piano.js";

const MESSAGES = {
  start: "Tryck på tangenterna i den här ordningen:",
  wrong: "Fel ton, försök igen!",
  done: "Snyggt spelat! Lyssna nu, vilken låt är det?",
};
// Silence between two rounds of the replay.
const LOOP_GAP_S = 1.5;
const PLAYBACK_DELAY_S = 0.4;
const MIN_TONE_S = 0.4;
const MELODY_VOLUME = 0.3;
// Loud enough to carry the song, which makes it easier to recognise.
const ACCOMPANIMENT_VOLUME = 0.18;
// Overtone strengths of a struck string: the fundamental, then ever weaker harmonics.
const HARMONICS = [0, 1, 0.55, 0.32, 0.22, 0.14, 0.09, 0.06, 0.04];
// Two strings per note, a few cents apart, give the slow shimmer of a real piano.
const STRING_DETUNE_CENTS = 3;

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

let audio = null;
let stringWave = null;
// Browsers only allow sound after a tap or key press, so the context is made on the first note.
const audioContext = () => (audio ??= new AudioContext());
const pianoWave = (context) => (stringWave ??= context.createPeriodicWave(new Float32Array(HARMONICS.length), Float32Array.from(HARMONICS)));

/** A sharp strike that quickly falls back, then a long fade; low notes ring longer than high ones. */
function strikeEnvelope(gain, at, volume, frequency) {
  const ring = 1.1 * (440 / frequency) ** 0.4;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.004);
  gain.gain.setTargetAtTime(volume * 0.4, at + 0.004, 0.07);
  gain.gain.setTargetAtTime(0.0001, at + 0.15, ring);
  return ring;
}

/** The tone gets darker as it rings, like a piano string losing its bright overtones. */
function ringingFilter(context, at, frequency) {
  const filter = Object.assign(context.createBiquadFilter(), { type: "lowpass" });
  filter.frequency.setValueAtTime(Math.min(frequency * 9, 12000), at);
  filter.frequency.setTargetAtTime(frequency * 2.5, at, 0.3);
  return filter;
}

/** A short, soft knock of noise at the start: the hammer hitting the string. */
function hammer(context, at, volume, destination) {
  const length = Math.round(context.sampleRate * 0.03);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.getChannelData(0).forEach((_, index, data) => (data[index] = (Math.random() * 2 - 1) * (1 - index / length)));
  const knock = Object.assign(context.createBufferSource(), { buffer });
  const gain = context.createGain();
  gain.gain.value = volume * 0.12;
  knock.connect(gain).connect(destination);
  knock.start(at);
}

function pianoString(context, frequency, detune, at, end) {
  const string = context.createOscillator();
  string.frequency.value = frequency;
  string.detune.value = detune;
  string.setPeriodicWave(pianoWave(context));
  string.start(at);
  string.stop(end);
  return string;
}

/** A struck piano tone: two slightly detuned strings, a darkening filter and a hammer knock. */
function playTone(note, start = 0, length = 0.5, volume = MELODY_VOLUME) {
  const context = audioContext();
  const at = context.currentTime + start;
  const frequency = noteFrequency(note);
  const gain = context.createGain();
  // Halved because the two strings add up.
  const ring = strikeEnvelope(gain, at, volume / 2, frequency);
  const filter = ringingFilter(context, at, frequency);
  filter.connect(gain).connect(context.destination);
  const end = at + Math.max(length, MIN_TONE_S) + ring * 4;
  for (const detune of [-STRING_DETUNE_CENTS, STRING_DETUNE_CENTS]) pianoString(context, frequency, detune, at, end).connect(filter);
  hammer(context, at, volume, gain);
}

// Timers rather than one scheduled piece, so the song can be stopped halfway.
const scheduleTones = (timeline, volume, delay = 0) =>
  timeline.map(({ note, start, length }) => setTimeout(() => playTone(note, 0, length, volume), (start + delay) * 1000));

const schedulePiece = (piano, delay = 0) => [...scheduleTones(melodyTimeline(piano), MELODY_VOLUME, delay), ...scheduleTones(accompanimentTimeline(piano), ACCOMPANIMENT_VOLUME, delay)];

/** Plays the whole piece, the melody and under it the chords, and returns a function that stops it. */
export function playMelody(piano) {
  // Made now, during the click: a context first made in a timer would stay silent.
  audioContext();
  const timers = schedulePiece(piano, PLAYBACK_DELAY_S);
  return () => timers.forEach(clearTimeout);
}

function showProgress(ctx) {
  ctx.steps.forEach((step, index) => step.classList.toggle("piano-step--done", ctx.done || index < ctx.index));
}

/** A note sounds as one tone, a chord as its low root and triad together. */
const sound = (note) => (isChord(note) ? chordTones(note) : [note]).forEach((tone) => playTone(tone));

function stopReplay(ctx) {
  ctx.timers.forEach(clearTimeout);
  ctx.timers = [];
  ctx.pause.textContent = "Spela";
}

/** One round of the real song with its accompaniment, then the next, until stopped or the piano is gone. */
function replayRound(ctx) {
  if (!ctx.root.isConnected) return stopReplay(ctx);
  ctx.timers = schedulePiece(ctx.piano);
  ctx.timers.push(setTimeout(() => replayRound(ctx), (pieceLength(ctx.piano) + LOOP_GAP_S) * 1000));
  ctx.pause.textContent = "Paus";
}

function togglePause(ctx) {
  if (ctx.timers.length) stopReplay(ctx);
  else replayRound(ctx);
}

function restart(ctx) {
  stopReplay(ctx);
  Object.assign(ctx, { index: 0, done: false });
  ctx.pause.hidden = true;
  ctx.status.textContent = "";
  showProgress(ctx);
}

function finish(ctx) {
  ctx.done = true;
  ctx.status.textContent = MESSAGES.done;
  ctx.pause.hidden = false;
  replayRound(ctx);
}

function onNote(ctx, note) {
  sound(note);
  const result = ctx.done ? null : pressNote(ctx.notes, ctx.index, note);
  ctx.keys.get(note)?.animate([{ background: "#e8c33a" }, { background: "" }], { duration: 250 });
  if (!result) return;
  ctx.index = result.index;
  ctx.status.textContent = result.wrong ? MESSAGES.wrong : "";
  showProgress(ctx);
  if (result.done) finish(ctx);
}

function keyButton(ctx, { key, note, name }) {
  const button = element("button", "piano-key");
  button.type = "button";
  // Only the note or chord name shows, matching the steps; the keyboard letter still plays it.
  button.append(element("span", "piano-key-name", name));
  button.setAttribute("aria-label", `Tangent ${key.toUpperCase()}, ${isChord(note) ? "ackordet" : "tonen"} ${name}`);
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    onNote(ctx, note);
  });
  ctx.keys.set(note, button);
  return button;
}

/** Plays notes from the keyboard while the piano is shown, but never while typing in a text field. */
function listenToKeyboard(ctx) {
  const onKey = (event) => {
    if (!ctx.root.isConnected) return document.removeEventListener("keydown", onKey);
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea")) return;
    const note = tokenForKey(ctx.layout, event.key);
    if (!note) return;
    event.preventDefault();
    onNote(ctx, note);
  };
  document.addEventListener("keydown", onKey);
}

function createContext(piano) {
  const ctx = { piano, layout: pianoKeys(piano), notes: melodyNotes(piano), index: 0, done: false, keys: new Map(), timers: [] };
  ctx.root = element("div", "piano");
  // A rest starts a new line of keys, one line per phrase of the song.
  ctx.stepRows = stepRows(piano).map((token) =>
    token ? element("li", "piano-step", nameForToken(ctx.layout, token)) : element("li", "piano-break"));
  ctx.steps = ctx.stepRows.filter((item) => item.classList.contains("piano-step"));
  ctx.status = element("p", "piano-status");
  ctx.status.setAttribute("role", "status");
  ctx.pause = Object.assign(element("button", "small piano-replay", "Paus"), { type: "button", hidden: true });
  ctx.pause.addEventListener("click", () => togglePause(ctx));
  ctx.restart = Object.assign(element("button", "small piano-restart", "Starta om"), { type: "button" });
  ctx.restart.addEventListener("click", () => restart(ctx));
  return ctx;
}

/**
 * Builds the piano of a quiz.
 *
 * Args:
 *   piano: { tempo, notes: [{ note, beats } | { chord, beats } | { rest }], chords? } with at most nine different white notes D4-C6.
 * Returns:
 *   The piano element: the keys to press, the playable keys, a status line and the Paus and Starta om
 *   buttons; its stopReplay() stops the replay.
 */
export function createPiano(piano) {
  const ctx = createContext(piano);
  const steps = element("ol", "piano-steps");
  steps.append(...ctx.stepRows);
  const keys = element("div", "piano-keys");
  keys.append(...ctx.layout.map((pianoKey) => keyButton(ctx, pianoKey)));
  const controls = element("div", "piano-controls");
  controls.append(ctx.restart, ctx.pause);
  ctx.root.append(element("p", "piano-intro", MESSAGES.start), steps, keys, ctx.status, controls);
  listenToKeyboard(ctx);
  ctx.root.stopReplay = () => stopReplay(ctx);
  return ctx.root;
}
