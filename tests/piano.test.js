/** Tests for the piano quiz logic. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PIANO_NOTES, stepRows, accompanimentTimeline, chordTones, isChord, isPianoNote, pianoKeys, melodyNotes, noteFrequency, pressNote, melodyTimeline, nameForToken, replayTimeline } from "../lib/piano.js";

test("the piano has the white notes D4 to C6 (#361, #363)", () => {
  assert.deepEqual(PIANO_NOTES.map((key) => key.note).join(" "), "D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5 C6");
  assert.equal(isPianoNote("C6"), true);
  assert.equal(isPianoNote("D6"), false);
  assert.equal(isPianoNote("D4"), true);
  assert.equal(isPianoNote("C4"), false);
  assert.equal(isPianoNote("C#5"), false);
});

test("Rudolf med röda mulen gets one letter per note it uses, low to high", () => {
  const notes = ["G4", "A4", "E4", "C5", "F4", "D4", "B4"].map((note) => ({ note, beats: 1 }));
  assert.deepEqual(pianoKeys({ tempo: 120, notes }).map((key) => `${key.key}=${key.name}`), ["a=D", "s=E", "d=F", "f=G", "g=A", "h=H", "j=C"]);
});

test("note frequencies follow A4 = 440 Hz", () => {
  assert.equal(noteFrequency("A4"), 440);
  assert.equal(Math.round(noteFrequency("C5")), 523);
});

test("playing the melody moves on with the right note and stays put on a wrong one", () => {
  const notes = ["F5", "F5", "E5"];
  assert.deepEqual(pressNote(notes, 0, "F5"), { index: 1, wrong: false, done: false });
  assert.deepEqual(pressNote(notes, 2, "E5"), { index: 3, wrong: false, done: true });
  assert.deepEqual(pressNote(notes, 2, "D5"), { index: 2, wrong: true, done: false });
});

test("rests are pauses: left out of the keys to press, kept in the playback", () => {
  const piano = { tempo: 60, notes: [{ note: "F5", beats: 1 }, { rest: 2 }, { note: "E5", beats: 1 }] };
  assert.deepEqual(melodyNotes(piano), ["F5", "E5"]);
  assert.deepEqual(melodyTimeline(piano), [{ note: "F5", start: 0, length: 1 }, { note: "E5", start: 3, length: 1 }]);
});

test("the playback timeline turns beats into seconds at the tempo", () => {
  const timeline = melodyTimeline({ tempo: 120, notes: [{ note: "F5", beats: 1 }, { note: "E5", beats: 0.5 }] });
  assert.deepEqual(timeline, [{ note: "F5", start: 0, length: 0.5 }, { note: "E5", start: 0.5, length: 0.25 }]);
});

test("chords play a low root and one broken-chord note per beat under the melody", () => {
  const timeline = accompanimentTimeline({ tempo: 60, chords: [{ chord: "C", beats: 4 }, { chord: "Am", beats: 1 }] });
  assert.deepEqual(timeline.map((entry) => [entry.note, entry.start, entry.length]), [
    ["C3", 0, 4], ["G4", 0, 1], ["E4", 1, 1], ["C4", 2, 1], ["E4", 3, 1],
    ["A2", 4, 1], ["A4", 4, 1],
  ]);
  assert.deepEqual(accompanimentTimeline({ tempo: 60, notes: [] }), []);
  assert.equal(isChord("Am"), true);
  assert.equal(isChord("H7"), false);
});

test("a song made of chords gets one key per chord it uses, in a fixed order", () => {
  const piano = { tempo: 60, notes: [{ chord: "F", beats: 2 }, { chord: "C", beats: 1 }, { rest: 1 }, { chord: "F", beats: 1 }] };
  assert.deepEqual(pianoKeys(piano).map((key) => [key.key, key.note, key.name]), [["a", "C", "C"], ["s", "F", "F"]]);
  assert.deepEqual(melodyNotes(piano), ["F", "C", "F"]);
});

test("a song of notes gets only the keys it uses, low to high, named without letters (#360)", () => {
  const piano = { tempo: 60, notes: [{ note: "E5", beats: 1 }, { note: "C5", beats: 1 }, { rest: 1 }, { note: "B4", beats: 1 }] };
  assert.deepEqual(pianoKeys(piano).map((key) => [key.key, key.note, key.name]), [["a", "B4", "H"], ["s", "C5", "C"], ["d", "E5", "E"]]);
  assert.equal(nameForToken(pianoKeys(piano), "C5"), "C");
});

test("the same note name twice in a song shows its octave to tell the keys apart", () => {
  const piano = { tempo: 60, notes: [{ note: "G4", beats: 1 }, { note: "G5", beats: 1 }, { note: "C5", beats: 1 }] };
  assert.deepEqual(pianoKeys(piano).map((key) => key.name), ["G4", "C", "G5"]);
});

test("a chord in the melody plays its low root and triad together", () => {
  const timeline = melodyTimeline({ tempo: 60, notes: [{ chord: "C", beats: 2 }] });
  assert.deepEqual(timeline.map((entry) => [entry.note, entry.start, entry.length]), [["C3", 0, 2], ["C4", 0, 2], ["E4", 0, 2], ["G4", 0, 2]]);
  assert.deepEqual(chordTones("Am"), ["A2", "C4", "E4", "A4"]);
});

test("the keys to press keep chords as steps and only rests as line breaks", () => {
  const piano = { tempo: 60, notes: [{ chord: "F", beats: 2 }, { rest: 1 }, { chord: "C", beats: 1 }] };
  assert.deepEqual(stepRows(piano), ["F", null, "C"]);
  assert.deepEqual(stepRows({ tempo: 60, notes: [{ note: "F5", beats: 1 }, { rest: 1 }] }), ["F5", null]);
});

test("the replay keeps the player's own timing, starting at the first key (#360)", () => {
  const presses = [{ note: "C5", at: 1000 }, { note: "D5", at: 1400 }, { note: "E5", at: 2150 }];
  assert.deepEqual(replayTimeline(presses), {
    notes: [{ note: "C5", start: 0 }, { note: "D5", start: 0.4 }, { note: "E5", start: 1.15 }],
    length: 1.15,
  });
});

test("a long pause while playing is shortened in the replay", () => {
  const presses = [{ note: "C5", at: 0 }, { note: "D5", at: 20000 }];
  assert.deepEqual(replayTimeline(presses).notes, [{ note: "C5", start: 0 }, { note: "D5", start: 2 }]);
});
