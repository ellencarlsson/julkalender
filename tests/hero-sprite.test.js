import { test } from "node:test";
import assert from "node:assert/strict";
import { BURGLAR_COLOURS, BURGLAR_FRAMES, HERO_FRAMES } from "../lib/hero-sprite.js";

test("the burglar Haris keeps his shape and every pixel has a colour (#417)", () => {
  for (const [direction, frames] of Object.entries(BURGLAR_FRAMES)) {
    frames.forEach((rows, frame) => {
      assert.deepEqual(rows.map((row) => row.length), HERO_FRAMES[direction][frame].map((row) => row.length));
      for (const letter of rows.join("").replaceAll(".", "")) assert.ok(BURGLAR_COLOURS[letter], `${direction} ${letter}`);
    });
  }
});

test("the burglar wears a beanie, a mask over the eyes, a striped jumper and gloves (#417)", () => {
  const [rows] = BURGLAR_FRAMES.down;
  assert.ok(!rows[0].includes("H"));
  assert.equal(rows[4], "..MOMMOM..");
  assert.notEqual(rows[7], rows[8]);
  assert.ok(rows[10].includes("G") && !rows[10].includes("S"));
});
