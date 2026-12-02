/** Tests for the piano quiz logic. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PIANO_KEYS, keyForNote, noteForKey, noteFrequency, pressNote, melodyTimeline } from "../lib/piano.js";

test("keys A to L play the white notes G4 to A5", () => {
  assert.deepEqual(PIANO_KEYS.map((key) => key.key).join(""), "asdfghjkl");
  assert.equal(noteForKey("J"), "F5");
  assert.equal(noteForKey("q"), null);
  assert.equal(keyForNote("D5"), "g");
});

test("note frequencies follow A4 = 440 Hz", () => {
  assert.equal(noteFrequency("A4"), 440);
  assert.equal(Math.round(noteFrequency("C5")), 523);
});

test("playing the melody moves on with the right note and starts over with a wrong one", () => {
  const notes = ["F5", "F5", "E5"];
  assert.deepEqual(pressNote(notes, 0, "F5"), { index: 1, wrong: false, done: false });
  assert.deepEqual(pressNote(notes, 2, "E5"), { index: 3, wrong: false, done: true });
  assert.deepEqual(pressNote(notes, 2, "D5"), { index: 0, wrong: true, done: false });
});

test("the playback timeline turns beats into seconds at the tempo", () => {
  const timeline = melodyTimeline({ tempo: 120, notes: [{ note: "F5", beats: 1 }, { note: "E5", beats: 0.5 }] });
  assert.deepEqual(timeline, [{ note: "F5", start: 0, length: 0.5 }, { note: "E5", start: 0.5, length: 0.25 }]);
});
