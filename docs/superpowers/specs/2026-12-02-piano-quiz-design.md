# Piano quiz (door 8)

## Why
Door 8 gets a task where the player plays a melody on the computer keyboard and has to guess the
song (The One That Got Away, Katy Perry). It should make the player think and tempt them to spend
chokladbollar on hints.

## What
- A quiz may have `piano: { tempo, notes: [{ note, beats }] }`. The answer form stays as for any quiz.
- Keys A S D F G H J K L play the white notes G4 A4 H4 C5 D5 E5 F5 G5 A5 (Swedish note names on the
  on-screen keys, which can also be tapped on a phone). Notes are made in the browser (Web Audio).
- The task shows the keys to press in order. A wrong key says so and starts over; the right next key
  lights up as it is played.
- When the whole melody is played right it plays back once in its real rhythm, with a "Spela igen"
  button, so the song can be recognised.
- A quiz may have `hints: ["...", "..."]`: hint n costs n chokladbollar (1, then 2), shown in order.
  Hidden atomic masses (`hideMass`) stay the first step before any text hint.
- Keys typed into a text field never play notes.

## Approaches
- Chosen: a piano field on the existing quiz type, reusing its answer form, XP and chokladboll hints.
- A separate task type would duplicate the answer form and hints.
- Audio files per note were dropped: Web Audio needs no assets.

## Not now
Black keys, saving half-played attempts, chords.

## Content (door 8)
Chorus transposed from E major to C major so only white keys are needed:
F5 F5 F5 E5 E5 | F5 F5 F5 E5 D5, answers "The One That Got Away" / "One That Got Away",
hints "Katy Perry" (1 chokladboll), "The One…" (2 chokladbollar).
