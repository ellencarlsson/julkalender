/** Haris as pixel art seen from above: dark brown hair, black track jacket with white sleeve stripes. */

export const HERO_COLOURS = {
  H: "#3b2414", h: "#5c3a20", S: "#e8bf98", E: "#24160c", J: "#18181c", W: "#f2f2f2", P: "#3d4a6b", B: "#e6e6e6",
};

const DOWN_TOP = [
  "...HHHH...",
  "..HHhHHH..",
  "..HHHHHH..",
  "..HSSSSH..",
  "..SESSES..",
  "...SSSS...",
  "..JJJJJJ..",
  "WJJJJJJJJW",
  "WJJJJJJJJW",
  "WJJJJJJJJW",
  ".S.JJJJ.S.",
  "...PPPP...",
];

const UP_TOP = [
  "...HHHH...",
  "..HHHHHH..",
  "..HHhHHH..",
  "..HHHHHH..",
  "..HHHHHH..",
  "...SSSS...",
  "..JJJJJJ..",
  "WJJJJJJJJW",
  "WJJJJJJJJW",
  "WJJJJJJJJW",
  ".S.JJJJ.S.",
  "...PPPP...",
];

const SIDE_TOP = [
  "...HHHH...",
  "..HHHHhH..",
  "..HHHHHH..",
  "..SSHHHH..",
  "..ESSHHH..",
  "...SSSS...",
  "...JJJJ...",
  "...JJWJ...",
  "...JJWJ...",
  "...JJWJ...",
  "...JJSJ...",
  "...PPPP...",
];

const FRONT_LEGS = [["...P..P...", "...B..B..."], ["....PP....", "....BB...."]];
const SIDE_LEGS = [["...P..P...", "..BB.BB..."], ["....PP....", "...BB....."]];

const mirror = (rows) => rows.map((row) => [...row].reverse().join(""));
const frames = (top, legs) => legs.map((pair) => [...top, ...pair]);

/** Two walking frames per direction, each a list of rows where every letter is a HERO_COLOURS key. */
export const HERO_FRAMES = {
  down: frames(DOWN_TOP, FRONT_LEGS),
  up: frames(UP_TOP, FRONT_LEGS),
  left: frames(SIDE_TOP, SIDE_LEGS),
  right: frames(SIDE_TOP, SIDE_LEGS).map(mirror),
};

export const HERO_WIDTH = DOWN_TOP[0].length;
export const HERO_HEIGHT = DOWN_TOP.length + FRONT_LEGS[0].length;

/** Ellen beside Haris: the same shape with long blond hair and a red jacket without stripes. */
export const ELLEN_COLOURS = { ...HERO_COLOURS, H: "#f1e5bf", h: "#fdf7e3", J: "#bba383", W: "#97805f", P: "#2f3445" };

// Long hair falls past the face on both sides (front) or down the back (behind).
const LONG_HAIR = {
  down: [[3, [2, 7]], [4, [2, 7]], [5, [2, 7]]],
  up: [[5, [3, 4, 5, 6]], [6, [3, 4, 5, 6]]],
  left: [[5, [6, 7]], [6, [6]]],
  right: [[5, [2, 3]], [6, [3]]],
};

function withLongHair(rows, direction) {
  const copy = rows.map((row) => [...row]);
  for (const [y, columns] of LONG_HAIR[direction]) columns.forEach((x) => (copy[y][x] = "H"));
  return copy.map((row) => row.join(""));
}

export const ELLEN_FRAMES = Object.fromEntries(
  Object.entries(HERO_FRAMES).map(([direction, frames]) => [direction, frames.map((rows) => withLongHair(rows, direction))]),
);
