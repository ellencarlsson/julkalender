/** Backpack rewards: gift card code digits and items that completed doors hand out. */
import { isDoorCompleted } from "./level.js";

export const CODE_LENGTH = 16;
/** Boxes 1-8 are the first half of the code, 9-16 the second. */
export const FIRST_HALF = Math.ceil(CODE_LENGTH / 2);
/** A second, shorter code row of its own, below the gift card code; a digit reward with row 2 goes there. */
export const EXTRA_CODE_LENGTH = 4;
const EXTRA_ROW = 2;
/** Clues a door can give, revealing the code step by step; code-extra shows the second row. */
export const CLUES = ["code-start", "code-end", "code-title", "code-all", "code-extra"];
/** code-all reveals both halves of the code at once. */
const REVEALS = { "code-all": ["code-start", "code-end"] };
const revealedParts = (clue) => REVEALS[clue] ?? [clue];

const CLUE_LABELS = {
  "code-title": "Hemlig kod",
  "code-start": `Kodrutor 1-${FIRST_HALF}`,
  "code-end": `Kodrutor ${FIRST_HALF + 1}-${CODE_LENGTH}`,
  "code-all": "Hemlig kod",
  "code-extra": "Ny kodrad",
};

/** What a door gives for the secret code, as short lines to show when the door is done. */
export function codeRewardLines(reward) {
  const lines = [];
  if (CLUES.includes(reward?.clue)) lines.push(CLUE_LABELS[reward.clue]);
  rewardDigits(reward).forEach(({ digit }) => lines.push(`Kodsiffra ${digit}`));
  return lines;
}

/**
 * Collects the rewards of every completed door.
 *
 * Args:
 *   doors: [number, door] pairs for the doors loaded so far.
 *   progress: the player's progress ({ isCompleted(key) }).
 * Returns:
 *   { code, extraCode, items, clues, prize } where code has CODE_LENGTH entries and extraCode
 *   EXTRA_CODE_LENGTH (a digit, or null while still missing),
 *   items lists the collected { name, image | emoji } items in door order (reward.item, then reward.items) and clues is the Set of
 *   CLUES found, and prize the { image, text } of a completed prize door (or null).
 */
export function collectRewards(doors, progress) {
  const code = Array(CODE_LENGTH).fill(null);
  const extraCode = Array(EXTRA_CODE_LENGTH).fill(null);
  const items = [];
  const clues = new Set();
  let prize = null;
  const completed = [...doors].filter(([number, door]) => isDoorCompleted(number, door, progress)).sort(([a], [b]) => a - b);
  for (const [, door] of completed) {
    const reward = door.reward ?? {};
    rewardDigits(reward).forEach(({ digit, position, row }) => ((row === EXTRA_ROW ? extraCode : code)[position - 1] = digit));
    items.push(...rewardItems(reward));
    if (CLUES.includes(reward.clue)) revealedParts(reward.clue).forEach((part) => clues.add(part));
    if (isPrize(reward.prize)) prize = reward.prize;
  }
  return { code, extraCode, items, clues, prize };
}

const isText = (value) => typeof value === "string" && value.trim() !== "";
/** An item has a name and a picture: an image path or, until the pictures exist, an emoji. */
export const isItem = (value) =>
  typeof value === "object" && value !== null && isText(value.name) && (isText(value.image) || isText(value.emoji));
/** The big prize (the cinema ticket): its picture and what to do; the code is only in the backpack code boxes. */
export const isPrize = (value) =>
  typeof value === "object" && value !== null && isText(value.image) && isText(value.text);
export const isDigit = (value) => typeof value === "string" && /^\d$/.test(value);
const rowLength = (row) => (row === undefined ? CODE_LENGTH : row === EXTRA_ROW ? EXTRA_CODE_LENGTH : 0);
/** A box on the gift card code, or with row 2 on the second code row. */
export const isCodePosition = (value, row) => Number.isInteger(value) && value >= 1 && value <= rowLength(row);

/** The items a door gives: its one item and then any in its items list. */
export const rewardItems = (reward) => [reward?.item, ...(Array.isArray(reward?.items) ? reward.items : [])].filter(isItem);

const isCodeDigit = (part) => isDigit(part?.digit) && isCodePosition(part?.position, part?.row);

/** The code digits a door gives: its own { digit, position, row? } and then any in its digits list. */
export const rewardDigits = (reward) => [reward, ...(Array.isArray(reward?.digits) ? reward.digits : [])].filter(isCodeDigit);
