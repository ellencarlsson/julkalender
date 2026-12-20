/**
 * Rules of the bike repair lesson, in scene units with the wheel and the hole at CENTRE: turn the tyre off the way
 * the arrow points, catch the hole in short bubble bursts while the tube drifts, sand gently on the hole, spread
 * just enough glue, drag the patch onto the hole and press it, pump against a leak and keep the pressure up, then
 * turn the tyre back on.
 */

export const STEPS = ["tyre", "hole", "sand", "glue", "patch", "pump", "refit"];
export const CENTRE = { x: 150, y: 80 };
// Turning works anywhere this far from the hub; nearer the centre the angle jumps too much under a finger.
export const GRIP_RADIUS = 22;
export const TURNS_NEEDED = 1.5 * 2 * Math.PI;
// Screen angles grow clockwise: the tyre comes off turning anticlockwise and goes back on clockwise.
export const TURN_DIRECTION = { tyre: -1, refit: 1 };

// The bubbles only rise now and then, and the tube drifts back and forth in the tub meanwhile.
export const BURST_EVERY = 2.4;
export const BURST_SECONDS = 0.6;
export const DRIFT = 45;
export const DRIFT_SPEED = 0.8;
export const HOLE_TOLERANCE = 11;
// Tapping wrong this many times turns the tube, and the hole is somewhere else.
export const MISSES_ALLOWED = 3;

export const SAND_RADIUS = 30;
export const SAND_DISTANCE = 1100;
// Rubbing faster than this (scene units a second) would wear through the tube, so it does not count.
export const SAND_MAX_SPEED = 900;

// The glue spreads while the finger is held; it must cover the sanded spot but not run past the patch.
export const GLUE_RATE = 13;
export const GLUE_RANGE = [19, 24];

export const PATCH_TOLERANCE = 7;
export const PRESS_SECONDS = 2;

// Each pump stroke adds pressure that leaks out; it must stay in the green zone for a while.
export const PUMP_STROKE = 8;
export const PUMP_LEAK = 9;
export const PRESSURE_RANGE = [68, 88];
export const PUMP_HOLD_SECONDS = 4;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const nextStep = (step) => STEPS[STEPS.indexOf(step) + 1] ?? null;

export const canTurn = (point) => distance(point, CENTRE) >= GRIP_RADIUS;

/** The signed turn round the wheel's centre from one point to the next, the short way round. */
export function turnBetween(from, to) {
  const angle = (point) => Math.atan2(point.y - CENTRE.y, point.x - CENTRE.x);
  const turn = angle(to) - angle(from);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** How far the tyre has come, 0 to 1: only turning the right way counts, and turning back undoes it. */
export const turnShare = (turned, direction) => Math.min(Math.max((turned * direction) / TURNS_NEEDED, 0), 1);

/** Where along the tube the hole is: in its middle, so the drifting bubbles never reach the tub's edge. */
export const holeAt = (random) => Math.round(100 + random() * 100);

export const tubeShift = (seconds) => Math.round(DRIFT * Math.sin(seconds * DRIFT_SPEED));

export const bubblesShowing = (seconds) => seconds % BURST_EVERY < BURST_SECONDS;

/** A tap finds the hole if it lands near where the hole is right now, wherever the tube has drifted. */
export const foundHole = (holeX, seconds, tapX) => Math.abs(holeX + tubeShift(seconds) - tapX) <= HOLE_TOLERANCE;

export const sandsHole = (point) => distance(point, CENTRE) <= SAND_RADIUS;

/** A rub counts on the hole and when gentle enough. */
export const gentleRub = (length, seconds) => seconds > 0 && length / seconds <= SAND_MAX_SPEED;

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
