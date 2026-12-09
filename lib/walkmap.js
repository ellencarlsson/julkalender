/** Walkable map logic in map pixels: moving with wall sliding, the following camera and the controls. */

const DEAD_ZONE = 0.04;
// Share of the joystick's radius that already gives full speed, so barely moving the finger is enough (#357).
const FULL_SPEED_AT = 0.12;
const KEY_AXES = {
  ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0],
};

// Turned this far at most, so walking into a slanted wall or a house corner glides along it.
const GLIDE_ANGLES = [Math.PI / 8, Math.PI / 4].flatMap((angle) => [angle, -angle]);

function turned(direction, angle) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return { x: (direction.x * cos - direction.y * sin) * cos, y: (direction.x * sin + direction.y * cos) * cos };
}

/** Moves straight when it can; otherwise slides along a free axis, or glides a little to the side of a wall. */
export function step(position, direction, distance, isWalkable) {
  const x = position.x + direction.x * distance;
  const y = position.y + direction.y * distance;
  if (isWalkable(x, y)) return { x, y };
  if (direction.y && isWalkable(position.x, y)) return { x: position.x, y };
  if (direction.x && isWalkable(x, position.y)) return { x, y: position.y };
  for (const angle of GLIDE_ANGLES) {
    const side = turned(direction, angle);
    const glided = { x: position.x + side.x * distance, y: position.y + side.y * distance };
    if (isWalkable(glided.x, glided.y)) return glided;
  }
  return { ...position };
}

/** Where the walker can stand, from one byte per mask pixel (1 = walkable). His feet are one point. */
export function maskWalkable(open, width, height) {
  return (x, y) => x >= 0 && y >= 0 && x < width && y < height && open[Math.floor(y) * width + Math.floor(x)] === 1;
}

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/** The top-left map pixel to draw so the walker is centred, held inside the map. */
export function cameraOrigin(position, view, map) {
  return {
    x: Math.round(clamp(position.x - view.width / 2, 0, map.width - view.width)),
    y: Math.round(clamp(position.y - view.height / 2, 0, map.height - view.height)),
  };
}

/** The knob's offset from the joystick's centre as a direction, full speed a short way out. */
export function joystickVector(dx, dy, radius) {
  const length = Math.hypot(dx, dy) / radius;
  if (length < DEAD_ZONE) return { x: 0, y: 0 };
  const scale = Math.min(length / FULL_SPEED_AT, 1) / length / radius;
  return { x: dx * scale, y: dy * scale };
}

const axisFor = (key) => KEY_AXES[key.length === 1 ? key.toLowerCase() : key];

export const isSteeringKey = (key) => Boolean(axisFor(key));

export function keyVector(heldKeys) {
  let x = 0;
  let y = 0;
  for (const key of heldKeys) {
    const axis = axisFor(key);
    if (axis) [x, y] = [x + axis[0], y + axis[1]];
  }
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}

export function facingFor(direction, previous) {
  if (!direction.x && !direction.y) return previous;
  if (Math.abs(direction.x) > Math.abs(direction.y)) return direction.x > 0 ? "right" : "left";
  return direction.y > 0 ? "down" : "up";
}

/** Adds the walker's new position to the trail a follower walks along, keeping the newest points. */
export function extendTrail(trail, position, maxLength) {
  const last = trail.at(-1);
  if (last && Math.hypot(position.x - last.x, position.y - last.y) < 0.5) return trail;
  return [...trail, { x: position.x, y: position.y }].slice(-maxLength);
}

/** The point the given distance back along the trail from its newest end, or null while the trail is shorter. */
export function trailPoint(trail, distance) {
  let left = distance;
  for (let i = trail.length - 1; i > 0; i -= 1) {
    const [to, from] = [trail[i], trail[i - 1]];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length >= left) return { x: to.x + ((from.x - to.x) * left) / length, y: to.y + ((from.y - to.y) * left) / length };
    left -= length;
  }
  return null;
}

/** Haris's last position is saved beside the mission in the crossword map, which only holds string rows. */
export function positionKey(taskKey) {
  return `${taskKey}|position`;
}

export function savedPositionRows(position) {
  return [`${Math.round(position.x)},${Math.round(position.y)}`];
}

export function readPosition(rows) {
  const parts = rows?.[0]?.split(",").map(Number) ?? [];
  if (parts.length !== 2 || !parts.every(Number.isFinite)) return null;
  return { x: parts[0], y: parts[1] };
}
