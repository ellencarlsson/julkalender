/** Quiz answer checking: answers are compared as plain text after normalization. */

/** NFC so a decomposed "ä" matches a typed one; case, outer spaces and repeated spaces are ignored. */
export function normalizeAnswer(text) {
  return String(text ?? "").normalize("NFC").trim().toLocaleLowerCase("sv-SE").replace(/\s+/g, " ");
}

export function isCorrectAnswer(input, answers) {
  const given = normalizeAnswer(input);
  return given !== "" && (answers ?? []).some((answer) => normalizeAnswer(answer) === given);
}

/** "1:30", "01.30", "0130" or "1" as minutes after midnight; null when it is not a time. */
export function parseTime(text) {
  const match = String(text ?? "").trim().match(/^(\d{1,2})(?:\s*[:.,]?\s*(\d{2}))?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

/** A typed time counts as right anywhere from range.from to range.to, both included. */
export function isTimeInRange(input, range) {
  const given = parseTime(input);
  return given !== null && given >= parseTime(range.from) && given <= parseTime(range.to);
}

/** Letters to type in a code-word quiz: the first accepted answer without spaces. */
export function codeWordLength(answers) {
  return [...normalizeAnswer(answers?.[0]).replace(/ /g, "")].length;
}

/** Stored with the revealed crossword words, so a used hint costs one hint point like the lamp. */
export function quizHintKey(taskKey) {
  return `${taskKey}|hint`;
}

/**
 * Hint number n costs n chokladbollar (the first one task.hintCost, default 1), so it is stored as one key
 * per chokladboll; the first key of the first hint keeps the old single key.
 */
function hintKeys(taskKey, index, firstCost) {
  const cost = index === 0 ? firstCost : index + 1;
  return Array.from({ length: cost }, (_, part) => (index === 0 && part === 0 ? quizHintKey(taskKey) : `${taskKey}|hint${index + 1}-${part + 1}`));
}

/**
 * The chokladboll hints of a quiz in the order they are bought.
 *
 * Args:
 *   task: the quiz task, with an optional hint text, hints list, hintCost and hideMass flag.
 *   taskKey: the task key the hint keys are stored under.
 * Returns:
 *   [{ reveals, text?, keys }] where reveals is "mass" or "text" and each key costs one chokladboll.
 */
export function quizHintSteps(task, taskKey) {
  const texts = task.hints ?? (task.hint ? [task.hint] : []);
  const steps = [...(task.hideMass ? [{ reveals: "mass" }] : []), ...texts.map((text) => ({ reveals: "text", text }))];
  return steps.map((step, index) => ({ ...step, keys: hintKeys(taskKey, index, task.hintCost ?? 1) }));
}
