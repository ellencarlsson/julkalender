/** Rules of the bike repair lesson: find the hole, sand round it, glue, patch and pump to the right pressure. */

export const STEPS = ["tyre", "hole", "sand", "glue", "patch", "pump"];
export const TYRE_PRIES = 3;
// The scene is 300 × 160 units; a tap this close to the bubbles along the tube finds the hole.
export const HOLE_TOLERANCE = 22;
export const SAND_DISTANCE = 700;
// Pump pressure in percent of the gauge: it rises while the pump is held, and the tube bursts past the green zone.
export const PUMP_RATE = 32;
export const PRESSURE_RANGE = [65, 90];

export const nextStep = (step) => STEPS[STEPS.indexOf(step) + 1] ?? null;

/** Where along the tube the hole is: somewhere in its middle, so the bubbles never sit at the tub's edge. */
export const holeAt = (random) => Math.round(70 + random() * 160);

export const foundHole = (holeX, tapX) => Math.abs(holeX - tapX) <= HOLE_TOLERANCE;

/** How sanded the spot is, 0 to 1, after rubbing this far back and forth. */
export const sanded = (distance) => Math.min(distance / SAND_DISTANCE, 1);

export const pressureAfter = (pressure, seconds) => pressure + PUMP_RATE * seconds;

/** The pressure means: "low" (pump more), "ok" (let go now) or "burst" (pumped past the green zone). */
export function pumpResult(pressure) {
  if (pressure > PRESSURE_RANGE[1]) return "burst";
  return pressure >= PRESSURE_RANGE[0] ? "ok" : "low";
}
