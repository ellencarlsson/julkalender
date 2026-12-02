/** Piano quiz logic: which key plays which note, checking a played melody and its playback timing. */

const NOTE_STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Swedish note names: B is called H.
const SWEDISH_NAMES = { B: "H" };

/** The white keys from A to L on the keyboard, G4 to A5. */
export const PIANO_KEYS = ["G4", "A4", "B4", "C5", "D5", "E5", "F5", "G5", "A5"].map((note, index) => ({
  key: "asdfghjkl"[index],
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
export const melodyNotes = (piano) => piano.notes.filter((entry) => entry.note).map((entry) => entry.note);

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
    const length = (entry.note ? entry.beats : entry.rest) * secondsPerBeat;
    if (entry.note) timeline.push({ note: entry.note, start, length });
    start += length;
  }
  return timeline;
}
