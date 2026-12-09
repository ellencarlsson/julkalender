/** Piano quiz logic: which key plays which note, checking a played melody and its playback timing. */

const NOTE_STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Swedish note names: B is called H.
const SWEDISH_NAMES = { B: "H" };

const KEY_LETTERS = "asdfghjkl";

/** The white keys from A to L on the keyboard, G4 to A5. */
export const PIANO_KEYS = ["G4", "A4", "B4", "C5", "D5", "E5", "F5", "G5", "A5"].map((note, index) => ({
  key: KEY_LETTERS[index],
  note,
  name: SWEDISH_NAMES[note[0]] ?? note[0],
}));

export const noteForKey = (key) => PIANO_KEYS.find((piano) => piano.key === String(key).toLowerCase())?.note ?? null;
export const keyForNote = (note) => PIANO_KEYS.find((piano) => piano.note === note)?.key ?? null;
export const isPianoNote = (note) => keyForNote(note) !== null;

/** Hz for a note like "F5", tuned to A4 = 440 Hz. */
export function noteFrequency(note) {
  const semitonesFromA4 = NOTE_STEPS[note[0]] + 12 * (Number(note.slice(1)) - 4) - NOTE_STEPS.A;
  return 440 * 2 ** (semitonesFromA4 / 12);
}

/** The notes to press in order; rests are only pauses in the playback. */
export const melodyNotes = (piano) => piano.notes.filter((entry) => entry.note || entry.chord).map((entry) => entry.note ?? entry.chord);

/** The keys to press as shown: each note or chord in order, and null for a rest, which starts a new line. */
export const stepRows = (piano) => piano.notes.map((entry) => entry.note ?? entry.chord ?? null);

/** Only the white keys a song of notes uses, low to high; a name used twice shows its octave. */
function noteKeys(piano) {
  const used = PIANO_KEYS.filter((pianoKey) => piano.notes.some((entry) => entry.note === pianoKey.note));
  const repeated = (name) => used.filter((pianoKey) => pianoKey.name === name).length > 1;
  return used.map((pianoKey, index) => ({ key: KEY_LETTERS[index], note: pianoKey.note, name: repeated(pianoKey.name) ? pianoKey.note : pianoKey.name }));
}

/** The playable keys: the white notes a song uses, or for a song made of chords one key per chord it uses. */
export function pianoKeys(piano) {
  const used = new Set(piano.notes.filter((entry) => entry.chord).map((entry) => entry.chord));
  if (used.size === 0) return noteKeys(piano);
  return Object.keys(CHORDS).filter((chord) => used.has(chord)).map((chord, index) => ({ key: KEY_LETTERS[index], note: chord, name: chord }));
}

export const tokenForKey = (keys, key) => keys.find((piano) => piano.key === String(key).toLowerCase())?.note ?? null;
export const nameForToken = (keys, token) => keys.find((piano) => piano.note === token)?.name ?? null;

/**
 * Checks one played note against the melody.
 *
 * Args:
 *   notes: the melody's notes in order.
 *   index: how many notes have been played right so far.
 *   note: the note just played.
 * Returns:
 *   { index, wrong, done } with the new count (unchanged after a wrong note) and whether the melody is complete.
 */
export function pressNote(notes, index, note) {
  if (notes[index] !== note) return { index, wrong: true, done: false };
  return { index: index + 1, wrong: false, done: index + 1 === notes.length };
}

/** Start and length in seconds of each note, from beats at the melody's tempo (beats per minute); rests only add time. */
export function melodyTimeline({ tempo, notes }) {
  const secondsPerBeat = 60 / tempo;
  let start = 0;
  const timeline = [];
  for (const entry of notes) {
    const length = (entry.rest ?? entry.beats) * secondsPerBeat;
    const tones = entry.chord ? chordTones(entry.chord) : entry.note ? [entry.note] : [];
    tones.forEach((note) => timeline.push({ note, start, length }));
    start += length;
  }
  return timeline;
}

/** Close triads around middle C and a low root, so the accompaniment stays under the melody. */
const CHORDS = {
  C: { bass: "C3", triad: ["C4", "E4", "G4"] },
  Dm: { bass: "D3", triad: ["D4", "F4", "A4"] },
  Em: { bass: "E3", triad: ["E4", "G4", "B4"] },
  F: { bass: "F2", triad: ["C4", "F4", "A4"] },
  G: { bass: "G2", triad: ["D4", "G4", "B4"] },
  Am: { bass: "A2", triad: ["C4", "E4", "A4"] },
};
// Top, middle, bottom, middle: one note per beat, like the broken chords in the song's own accompaniment.
const ARPEGGIO = [2, 1, 0, 1];

export const isChord = (name) => Object.hasOwn(CHORDS, name);
export const chordTones = (chord) => [CHORDS[chord].bass, ...CHORDS[chord].triad];

/** Start and length in seconds of the accompaniment notes: each chord's root held, its triad broken per beat. */
export function accompanimentTimeline({ tempo, chords = [] }) {
  const secondsPerBeat = 60 / tempo;
  const timeline = [];
  let beat = 0;
  for (const { chord, beats } of chords) {
    const { bass, triad } = CHORDS[chord];
    timeline.push({ note: bass, start: beat * secondsPerBeat, length: beats * secondsPerBeat });
    for (let step = 0; step < beats; step++) {
      timeline.push({ note: triad[ARPEGGIO[step % ARPEGGIO.length]], start: (beat + step) * secondsPerBeat, length: secondsPerBeat });
    }
    beat += beats;
  }
  return timeline;
}

// A pause longer than this while playing is shortened in the replay, so it never goes silent for long.
const MAX_REPLAY_GAP_S = 2;

/**
 * The player's own presses as a replay: { notes: [{ note, start }], length } in seconds from the
 * first press, keeping the player's timing.
 *
 * Args:
 *   presses: list of { note, at } with at in milliseconds, in the order played.
 */
export function replayTimeline(presses) {
  let start = 0;
  const notes = presses.map((press, index) => {
    if (index > 0) start += Math.min((press.at - presses[index - 1].at) / 1000, MAX_REPLAY_GAP_S);
    return { note: press.note, start: Math.round(start * 1000) / 1000 };
  });
  return { notes, length: notes.at(-1)?.start ?? 0 };
}
