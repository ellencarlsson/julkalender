/**
 * Piano for a quiz: keys A-L (or tapping the keys) play notes, shown by their note or chord name. Once
 * the whole melody is played it replays the player's own presses on repeat until Paus or Starta om.
 */
import { accompanimentTimeline, chordTones, isChord, melodyNotes, melodyTimeline, nameForToken, noteFrequency, pianoKeys, pressNote, replayTimeline, stepRows, tokenForKey } from "./lib/piano.js";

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
const ACCOMPANIMENT_VOLUME = 0.1;
// A quieter sine an octave up gives the plain tone a little of a piano's brightness.
const OVERTONE = { ratio: 2, volume: 0.3 };

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

let audio = null;
// Browsers only allow sound after a tap or key press, so the context is made on the first note.
const audioContext = () => (audio ??= new AudioContext());

function oscillator(context, type, frequency, gain) {
  const source = Object.assign(context.createOscillator(), { type });
  source.frequency.value = frequency;
  source.connect(gain);
  return source;
}

/** A struck tone: a quick attack, then it dies away like a piano string instead of holding flat. */
function playTone(note, start = 0, length = 0.5, volume = MELODY_VOLUME) {
  const context = audioContext();
  const at = context.currentTime + start;
  const end = at + Math.max(length, MIN_TONE_S) * 1.5;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  gain.connect(context.destination);
  const overtoneGain = context.createGain();
  overtoneGain.gain.value = OVERTONE.volume;
  overtoneGain.connect(gain);
  const sources = [oscillator(context, "triangle", noteFrequency(note), gain), oscillator(context, "sine", noteFrequency(note) * OVERTONE.ratio, overtoneGain)];
  sources.forEach((source) => (source.start(at), source.stop(end + 0.05)));
}

/** Plays the whole piece: the melody and, under it, the chords. */
export function playMelody(piano) {
  for (const { note, start, length } of melodyTimeline(piano)) playTone(note, start + PLAYBACK_DELAY_S, length);
  for (const { note, start, length } of accompanimentTimeline(piano)) playTone(note, start + PLAYBACK_DELAY_S, length, ACCOMPANIMENT_VOLUME);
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

/** One round of the player's own presses, then the next round, until stopped or the piano is gone. */
function replayRound(ctx) {
  if (!ctx.root.isConnected) return stopReplay(ctx);
  const { notes, length } = replayTimeline(ctx.presses);
  ctx.timers = notes.map(({ note, start }) => setTimeout(() => sound(note), start * 1000));
  ctx.timers.push(setTimeout(() => replayRound(ctx), (length + LOOP_GAP_S) * 1000));
  ctx.pause.textContent = "Paus";
}

function togglePause(ctx) {
  if (ctx.timers.length) stopReplay(ctx);
  else replayRound(ctx);
}

function restart(ctx) {
  stopReplay(ctx);
  Object.assign(ctx, { index: 0, done: false, presses: [] });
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
  if (!result.wrong) ctx.presses.push({ note, at: performance.now() });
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
  const ctx = { piano, layout: pianoKeys(piano), notes: melodyNotes(piano), index: 0, done: false, keys: new Map(), presses: [], timers: [] };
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
 *   piano: { tempo, notes: [{ note, beats } | { chord, beats } | { rest }], chords? } with at most nine different white notes D4-A5.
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
