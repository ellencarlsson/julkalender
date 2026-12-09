/** Progress keys and parsing for the users/{uid} document. */

export const PHOTO_SENT_LABEL = "Markera rutan som klar när du har skickat en bild till spelledaren på att du har slutfört uppdraget";
export const CHALLENGE_DONE_LABEL = "Klart!";
export const QUIZ_DONE_LABEL = "Rätt svar!";
export const QUIZ_WRONG_LABEL = "Inte rätt, försök igen.";

/** Task ids are only unique within a door, so stored keys include the door number. */
export function taskKey(door, taskId) {
  return `${door}-${taskId}`;
}

export function completedTaskSet(data) {
  const tasks = Array.isArray(data?.completedTasks) ? data.completedTasks : [];
  return new Set(tasks.filter((task) => typeof task === "string"));
}

/** Partially filled crosswords keyed by task key; anything malformed is ignored. */
export function savedCrosswords(data) {
  const saved = data?.crosswords;
  if (typeof saved !== "object" || saved === null || Array.isArray(saved)) return new Map();
  const valid = Object.entries(saved).filter(([, rows]) => Array.isArray(rows) && rows.every((row) => typeof row === "string"));
  return new Map(valid);
}

/** Correct crossword words are stored per task, so XP for a word is only ever awarded once. */
export function wordKey(taskKey, wordId) {
  return `${taskKey}|${wordId}`;
}

/** A paid crossword clue tip is saved with the revealed words, so it costs one hint point and is refunded on reset. */
export function clueHintKey(taskKey, wordId) {
  return `${wordKey(taskKey, wordId)}|hint`;
}

export function correctWordSet(data) {
  const words = Array.isArray(data?.correctWords) ? data.correctWords : [];
  return new Set(words.filter((word) => typeof word === "string"));
}

const stringSet = (value) => new Set(Array.isArray(value) ? value.filter((item) => typeof item === "string") : []);

export function completedSideQuestSet(data) {
  return stringSet(data?.completedSideQuests);
}

export function revealedWordSet(data) {
  return stringSet(data?.revealedWords);
}

export function foundChokladbollSet(data) {
  return stringSet(data?.foundChokladbollar);
}
