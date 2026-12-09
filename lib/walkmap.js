/** Walkable map logic in map pixels: moving with wall sliding, the following camera and the controls. */

const DEAD_ZONE = 0.15;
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

/**
 * Where the walker can stand, from a mask's RGBA pixels (white = walkable). His feet are one point,
 * because the map is 3 m per pixel and central streets are only a few pixels wide.
 */
export function maskWalkable(data, width, height) {
  return (x, y) => x >= 0 && y >= 0 && x < width && y < height && data[(Math.floor(y) * width + Math.floor(x)) * 4] > 127;
}

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/** The top-left map pixel to draw so the walker is centred, held inside the map. */
export function cameraOrigin(position, view, map) {
  return {
    x: Math.round(clamp(position.x - view.width / 2, 0, map.width - view.width)),
    y: Math.round(clamp(position.y - view.height / 2, 0, map.height - view.height)),
  };
}

/** The knob's offset from the joystick's centre as a direction, full speed at the rim. */
export function joystickVector(dx, dy, radius) {
  const length = Math.hypot(dx, dy) / radius;
  if (length < DEAD_ZONE) return { x: 0, y: 0 };
  const scale = Math.min(length, 1) / length / radius;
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
