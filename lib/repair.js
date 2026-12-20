/**
 * Rules of the bike repair lesson, in a 300 × 160 scene with the wheel and the hole in its middle: pry the tyre
 * off by dragging round the rim, spot the hole in short bubble bursts, sand on the hole, spread just enough glue,
 * drag the patch onto the hole and press it, pump against a slow leak and keep the pressure up, refit the tyre.
 */

export const STEPS = ["tyre", "hole", "sand", "glue", "patch", "pump", "refit"];
export const CENTRE = { x: 150, y: 80 };
// Turning works anywhere this far from the hub; nearer the centre the angle jumps too much under a finger.
export const GRIP_RADIUS = 22;
export const FULL_TURN = 2 * Math.PI;

// The bubbles only rise now and then, so Haris has to watch the tub.
export const BURST_EVERY = 2.4;
export const BURST_SECONDS = 0.7;
export const HOLE_TOLERANCE = 12;
// Tapping wrong this many times turns the tube, and the hole is somewhere else.
export const MISSES_ALLOWED = 3;

export const SAND_RADIUS = 34;
export const SAND_DISTANCE = 1100;

// The glue spreads while the finger is held; it must cover the sanded spot but not run past the patch.
export const GLUE_RATE = 12;
export const GLUE_RANGE = [18, 25];

export const PATCH_TOLERANCE = 9;
export const PRESS_SECONDS = 1.5;

// Each pump stroke adds pressure that slowly leaks out; it must stay in the green zone for a while.
export const PUMP_STROKE = 9;
export const PUMP_LEAK = 8;
export const PRESSURE_RANGE = [65, 90];
export const PUMP_HOLD_SECONDS = 3;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const nextStep = (step) => STEPS[STEPS.indexOf(step) + 1] ?? null;

export const canTurn = (point) => distance(point, CENTRE) >= GRIP_RADIUS;

/** The signed turn round the wheel's centre from one point to the next, the short way round. */
export function turnBetween(from, to) {
  const angle = (point) => Math.atan2(point.y - CENTRE.y, point.x - CENTRE.x);
  const turn = angle(to) - angle(from);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** Where along the tube the hole is: somewhere in its middle, so the bubbles never sit at the tub's edge. */
export const holeAt = (random) => Math.round(70 + random() * 160);

export const bubblesShowing = (seconds) => seconds % BURST_EVERY < BURST_SECONDS;

export const foundHole = (holeX, tapX) => Math.abs(holeX - tapX) <= HOLE_TOLERANCE;

export const sandsHole = (point) => distance(point, CENTRE) <= SAND_RADIUS;

export const sanded = (rubbed) => Math.min(rubbed / SAND_DISTANCE, 1);

/** Letting go of the glue: "low" (spread more), "ok" or "over" (wipe it off and start again). */
export function glueResult(radius) {
  if (radius > GLUE_RANGE[1]) return "over";
  return radius >= GLUE_RANGE[0] ? "ok" : "low";
}

export const patchSits = (patchCentre) => distance(patchCentre, CENTRE) <= PATCH_TOLERANCE;

/**
 * The pump after some seconds with this many strokes: { pressure, steady, burst }, where steady is how long the
 * pressure has stayed in the green zone and a burst tube starts again from nothing.
 */
export function pumped({ pressure, steady }, seconds, strokes = 0) {
  const now = Math.max(0, pressure - PUMP_LEAK * seconds) + strokes * PUMP_STROKE;
  if (now > PRESSURE_RANGE[1]) return { pressure: 0, steady: 0, burst: true };
  const inZone = now >= PRESSURE_RANGE[0];
  return { pressure: now, steady: inZone ? steady + seconds : 0, burst: false };
}

export const pumpedEnough = (pump) => pump.steady >= PUMP_HOLD_SECONDS;
