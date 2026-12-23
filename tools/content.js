/** Validates door and final-message JSON before it is uploaded to Firestore. */
import { DOOR_COUNT, isValidDoor } from "../lib/unlock-time.js";
import { CLUES, CODE_LENGTH, EXTRA_CODE_LENGTH, isCodePosition, isDigit, isPrize } from "../lib/rewards.js";
import { isValidSolution, parseGrid } from "../lib/sudoku.js";
import { MAX_SONG_KEYS, isChord, isPianoNote, melodyNotes } from "../lib/piano.js";
import { findWord, gridLetters } from "../lib/wordsearch.js";
import { LEVEL_COUNT as SLED_LEVEL_COUNT } from "../lib/sled.js";

const BLOCK = "#";
const SPACE = " ";
const DIRECTIONS = ["across", "down"];

const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isNonEmptyString = (value) => typeof value === "string" && value.trim() !== "";
const isNonEmptyStringList = (value) => Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);

function gridCells(grid) {
  return grid.map((row) => [...row.normalize("NFC")]);
}

const isLetter = (cells, r, c) => /^\p{L}$/u.test(cells[r]?.[c] ?? "");

/** A gap is only valid inside a word: letters (or further gaps leading to letters) on both sides. */
function isInsideWord(cells, r, c) {
  const reaches = (dr, dc) => {
    let [rr, cc] = [r + dr, c + dc];
    while (cells[rr]?.[cc] === SPACE) [rr, cc] = [rr + dr, cc + dc];
    return isLetter(cells, rr, cc);
  };
  return (reaches(0, -1) && reaches(0, 1)) || (reaches(-1, 0) && reaches(1, 0));
}

const isTile = (tile) => (Number.isInteger(tile) && tile >= 1 && tile <= 118) || (typeof tile === "string" && /^\p{L}$/u.test(tile));
const validTiles = (tiles) => Array.isArray(tiles) && tiles.length > 0 && tiles.every(isTile);

/** Pre-answered pictures shown above a quiz, so the player can work out the pattern. */
function exampleErrors(examples) {
  if (!Array.isArray(examples) || examples.length === 0) return ["examples must be a non-empty list"];
  return examples.flatMap((example, index) =>
    isPlainObject(example) && isNonEmptyString(example.name) && IMAGE_PATH.test(example.image ?? "") &&
    (example.formula === undefined || isNonEmptyString(example.formula))
      ? []
      : [`examples[${index}] must have a name, an image like images/name.svg and optionally a non-empty formula`],
  );
}

const isStringList = (value) => Array.isArray(value) && value.every((cell) => typeof cell === "string");

function exampleTableErrors(task) {
  if (task.examples === undefined) return ["examplesTable requires examples"];
  const { title, headers, rows } = isPlainObject(task.examplesTable) ? task.examplesTable : {};
  const errors = isNonEmptyString(title) ? [] : ["examplesTable.title must be a non-empty string"];
  if (!isNonEmptyStringList(headers)) return [...errors, "examplesTable.headers must be a non-empty list of strings"];
  if (!Array.isArray(rows) || rows.length === 0) return [...errors, "examplesTable.rows must be a non-empty list"];
  const badRows = rows.flatMap((row, index) => (isStringList(row) && row.length === headers.length ? [] : [index]));
  return [...errors, ...badRows.map((index) => `examplesTable.rows[${index}] must be ${headers.length} strings`)];
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const validTimeRange = (range) => isPlainObject(range) && TIME.test(range.from) && TIME.test(range.to) && range.from <= range.to;

const isPositive = (value) => typeof value === "number" && value > 0;
const validPianoEntry = (entry) =>
  isPlainObject(entry) && (isPositive(entry.rest) || ((isPianoNote(entry.note) || isChord(entry.chord)) && isPositive(entry.beats)));
// One key per chord or per note, so a song is either chords or notes, never both.
const mixesNotesAndChords = (notes) => notes.some((entry) => entry?.note) && notes.some((entry) => entry?.chord);
const validPiano = (piano) =>
  isPlainObject(piano) && isPositive(piano.tempo) && Array.isArray(piano.notes) &&
  piano.notes.every(validPianoEntry) && !mixesNotesAndChords(piano.notes) && melodyNotes(piano).length > 0 &&
  new Set(melodyNotes(piano)).size <= MAX_SONG_KEYS &&
  (piano.chords === undefined || (Array.isArray(piano.chords) && piano.chords.every((entry) => isChord(entry?.chord) && isPositive(entry.beats))));

/** Extra quiz parts: a piano melody to play and several hints bought in order. */
function quizExtraErrors(task) {
  const errors = [];
  if (task.piano !== undefined && !validPiano(task.piano)) {
    errors.push('piano must be { "tempo": 120, "notes": [{ "note": "F5", "beats": 1 }, { "rest": 1 }], "chords": [{ "chord": "C", "beats": 4 }] } with at most 9 different white notes D4-C6 and chords C, Dm, Em, F, G, Am');
  }
  if (task.hints !== undefined && (!isNonEmptyStringList(task.hints) || task.hint !== undefined)) {
    errors.push("hints must be a non-empty list of texts, and not together with hint");
  }
  return errors;
}

function validateQuiz(task) {
  const errors = [];
  // A tile sum or a picture is the question itself, so the question text may be left out then.
  if (!isNonEmptyString(task.question) && !((task.tiles || task.image) && task.question === undefined)) {
    errors.push("question must be a non-empty string");
  }
  if (!isNonEmptyStringList(task.answers)) errors.push("answers must be a non-empty list of strings");
  for (const field of ["letters", "exam", "hideMass"]) {
    if (task[field] !== undefined && typeof task[field] !== "boolean") errors.push(`${field} must be true or false`);
  }
  if (task.hideMass === true && !task.tiles) errors.push("hideMass needs tiles");
  if (task.tiles !== undefined && !validTiles(task.tiles)) errors.push("tiles must be a list of atomic numbers 1-118 or single letters");
  if (task.solvedImage !== undefined && !IMAGE_PATH.test(task.solvedImage)) errors.push("solvedImage must be a path like images/name.jpg");
  if (task.timeRange !== undefined && !validTimeRange(task.timeRange)) errors.push('timeRange must be { "from": "HH:MM", "to": "HH:MM" } with from before to');
  if (task.examples !== undefined) errors.push(...exampleErrors(task.examples));
  errors.push(...quizExtraErrors(task));
  if (task.examplesTable !== undefined) errors.push(...exampleTableErrors(task));
  for (const field of ["submitLabel", "solvedAlt", "formula"]) {
    if (task[field] !== undefined && !isNonEmptyString(task[field])) errors.push(`${field} must be a non-empty string`);
  }
  return errors;
}

function validateChallenge(task) {
  const errors = isNonEmptyString(task.description) ? [] : ["description must be a non-empty string"];
  if (task.checkLabel !== undefined && !isNonEmptyString(task.checkLabel)) errors.push("checkLabel must be a non-empty string");
  return errors;
}

/** Any task may show a recipe card: a bake to do (door 5) or one to guess (door 14). */
function recipeErrors(recipe) {
  if (recipe === undefined) return [];
  const valid = isPlainObject(recipe) && isNonEmptyStringList(recipe.ingredients) && isNonEmptyStringList(recipe.steps);
  return valid ? [] : ['recipe must be { "ingredients": ["..."], "steps": ["..."] }'];
}

function validateGrid(grid) {
  if (!isNonEmptyStringList(grid)) return ["grid must be a non-empty list of rows"];
  const cells = gridCells(grid);
  const errors = [];
  if (cells.some((row) => row.length !== cells[0].length)) errors.push("grid rows must all have the same length");
  if (cells.flat().some((cell) => cell !== BLOCK && cell !== SPACE && !/^\p{L}$/u.test(cell))) {
    errors.push(`grid may only contain letters, spaces and ${BLOCK}`);
  }
  if (errors.length === 0 && cells.some((row, r) => row.some((cell, c) => cell === SPACE && !isInsideWord(cells, r, c)))) {
    errors.push("a space must sit between two letters of the same word");
  }
  return errors;
}

function validateClue(clue, index, cells) {
  const where = `clues[${index}]`;
  if (!isPlainObject(clue)) return [`${where} must be an object`];
  const errors = [];
  if (!Number.isInteger(clue.number) || clue.number < 1) errors.push(`${where}.number must be a positive integer`);
  if (!DIRECTIONS.includes(clue.direction)) errors.push(`${where}.direction must be "across" or "down"`);
  if (!isNonEmptyString(clue.text)) errors.push(`${where}.text must be a non-empty string`);
  if (clue.hint !== undefined && !isNonEmptyString(clue.hint)) errors.push(`${where}.hint must be a non-empty string`);
  const cell = cells[clue.row]?.[clue.col];
  if (!Number.isInteger(clue.row) || !Number.isInteger(clue.col) || cell === undefined || cell === BLOCK || cell === SPACE) {
    errors.push(`${where}: row/col must point at a letter cell in grid`);
  }
  return errors;
}

function validateCrossword(task) {
  const errors = validateGrid(task.grid);
  if (!Array.isArray(task.clues) || task.clues.length === 0) return [...errors, "clues must be a non-empty list"];
  if (errors.length > 0) return errors;
  const cells = gridCells(task.grid);
  return task.clues.flatMap((clue, index) => validateClue(clue, index, cells));
}

function validateSide(side, where) {
  if (!isPlainObject(side)) return [`${where} must be an object`];
  const hasText = isNonEmptyString(side.text);
  const hasImage = isNonEmptyString(side.image) && IMAGE_PATH.test(side.image);
  if (hasText === hasImage) return [`${where} must have either text or an image like images/name.jpg`];
  if (side.backdrop !== undefined && !(hasText && IMAGE_PATH.test(side.backdrop))) return [`${where}.backdrop must be an image path behind a text`];
  return [];
}

function validateMatching(task) {
  if (!Array.isArray(task.pairs) || task.pairs.length < 2) return ["pairs must be a list of at least 2 pairs"];
  const promptErrors = task.prompt === undefined || isNonEmptyString(task.prompt) ? [] : ["prompt must be a non-empty string"];
  const hintErrors = task.pairHint === undefined || typeof task.pairHint === "boolean" ? [] : ["pairHint must be true or false"];
  const hideErrors = task.hideInstruction === undefined || typeof task.hideInstruction === "boolean" ? [] : ["hideInstruction must be true or false"];
  return promptErrors.concat(hintErrors, hideErrors, pairErrors(task.pairs));
}

function validateCrafting(task) {
  const isPicture = (item) => isPlainObject(item) && isNonEmptyString(item.name) && IMAGE_PATH.test(item.image ?? "");
  const errors = [];
  const ingredients = Array.isArray(task.ingredients) ? task.ingredients : [];
  if (ingredients.length === 0 || !ingredients.every((item) => isPicture(item) && isNonEmptyString(item.id))) {
    errors.push('ingredients must be a list of { "id": "...", "name": "...", "image": "images/..." }');
  }
  if (!isPicture(task.result)) errors.push('result must be { "name": "...", "image": "images/..." }');
  const ids = new Set(ingredients.map((item) => item?.id));
  const rows = Array.isArray(task.pattern) ? task.pattern : [];
  const validRow = (row) => Array.isArray(row) && row.length <= 3 && row.every((cell) => cell === null || ids.has(cell));
  if (rows.length === 0 || rows.length > 3 || !rows.every(validRow) || !rows.flat().some((cell) => cell !== null)) {
    errors.push("pattern must be up to 3 rows of up to 3 ingredient ids (null for an empty cell)");
  }
  return errors;
}

function validatePick(task) {
  const options = Array.isArray(task.options) ? task.options : [];
  const valid = options.length >= 2 && options.every((option) => isPlainObject(option) && isNonEmptyString(option.text));
  const errors = valid ? [] : ['options must be at least 2 { "text": "...", "correct": true } cards'];
  if (valid && !options.some((option) => option.correct === true)) errors.push("at least one option must have correct: true");
  if (task.question !== undefined && !isNonEmptyString(task.question)) errors.push("question must be a non-empty string");
  return errors;
}

function validateOrdering(task) {
  const isPicture = (item) => isPlainObject(item) && isNonEmptyString(item.name) && IMAGE_PATH.test(item.image ?? "");
  const errors = [];
  if (!Array.isArray(task.items) || task.items.length < 2 || !task.items.every(isPicture)) {
    errors.push('items must be at least 2 { "name": "...", "image": "images/..." } in the right order');
  }
  if (task.anchor !== undefined && !(isPlainObject(task.anchor) && IMAGE_PATH.test(task.anchor.image ?? ""))) {
    errors.push('anchor must be { "image": "images/...", "alt": "..." }');
  }
  return errors;
}

function pairErrors(pairs) {
  return pairs.flatMap((pair, index) =>
    isPlainObject(pair)
      ? [...validateSide(pair.item, `pairs[${index}].item`), ...validateSide(pair.target, `pairs[${index}].target`)]
      : [`pairs[${index}] must be an object`],
  );
}

const SUDOKU_PUZZLE = /^[1-9.]{81}$/;
const SUDOKU_SOLUTION = /^[1-9]{81}$/;

/** The solution must be a valid grid and every given digit must agree with it. */
function validateSudoku(task) {
  if (!SUDOKU_PUZZLE.test(task.puzzle ?? "")) return ["puzzle must be 81 characters of 1-9 or ."];
  if (!SUDOKU_SOLUTION.test(task.solution ?? "")) return ["solution must be 81 digits 1-9"];
  if (!isValidSolution(parseGrid(task.solution))) return ["solution is not a valid sudoku"];
  const clash = [...task.puzzle].some((char, index) => char !== "." && char !== task.solution[index]);
  return clash ? ["puzzle digits must match the solution"] : [];
}

function validateTyping(task) {
  return isNonEmptyStringList(task.sentences) ? [] : ["sentences must be a non-empty list of sentences"];
}

const CATCH_IMAGES = ["background", "bucket", "good"];
const isImageList = (value) => Array.isArray(value) && value.length > 0 && value.every((path) => IMAGE_PATH.test(path));

const isFactorMap = (value) => typeof value === "object" && value !== null && !Array.isArray(value)
  && Object.entries(value).every(([path, factor]) => IMAGE_PATH.test(path) && typeof factor === "number" && factor > 0);
const isLevelMap = (value) => typeof value === "object" && value !== null && !Array.isArray(value)
  && Object.entries(value).every(([path, level]) => IMAGE_PATH.test(path) && [1, 2, 3, 4].includes(level));

/** bad is one picture or a list of pictures; any of them falls as a thing not to catch. large lists the pictures that fall
    big, fromLevel maps a picture to the first level it falls on, pickWeight to how often it is picked
    and speed to a factor on the fall speed. */
function validateCatch(task) {
  const errors = CATCH_IMAGES.filter((field) => !IMAGE_PATH.test(task[field] ?? "")).map((field) => `${field} must be a path like images/name.webp`);
  if (!IMAGE_PATH.test(task.bad ?? "") && !isImageList(task.bad)) errors.push("bad must be a picture path or a list of them");
  if (task.large !== undefined && !isImageList(task.large)) errors.push("large must be a list of picture paths");
  if (task.fromLevel !== undefined && !isLevelMap(task.fromLevel)) errors.push("fromLevel must map picture paths to a level 1-4");
  for (const field of ["pickWeight", "speed"]) {
    if (task[field] !== undefined && !isFactorMap(task[field])) errors.push(`${field} must map picture paths to a positive number`);
  }
  if (!(Number.isInteger(task.goal) && task.goal > 0)) errors.push("goal must be a positive whole number");
  if (task.prompt !== undefined && !isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  return errors;
}

const isObstacle = (value) => IMAGE_PATH.test(value?.image ?? "") && isNonEmptyString(value?.name) && [undefined, true, false].includes(value?.moves);

const isCandy = (value) => isNonEmptyString(value?.id) && IMAGE_PATH.test(value?.image ?? "") && isNonEmptyString(value?.one) && isNonEmptyString(value?.many);

/** One goal per level: a non-empty map from a known candy id to the exact number to pick up. */
function sledGoalErrors(task) {
  const ids = (Array.isArray(task.candies) ? task.candies : []).map((candy) => candy?.id);
  if (!(Array.isArray(task.candies) && task.candies.length > 0 && task.candies.every(isCandy) && new Set(ids).size === ids.length)) {
    return ['candies must be a non-empty list of { "id", "image", "one", "many" } with different ids'];
  }
  const isGoal = (goal) => isPlainObject(goal) && Object.keys(goal).length > 0
    && Object.entries(goal).every(([id, count]) => ids.includes(id) && Number.isInteger(count) && count > 0);
  return Array.isArray(task.goals) && task.goals.length === SLED_LEVEL_COUNT && task.goals.every(isGoal)
    ? []
    : [`goals must be ${SLED_LEVEL_COUNT} maps from a candy id to a positive whole number, one per level`];
}

/** rider is the picture sitting in the sled picture; each obstacle's name finishes "Du körde in i ..." when the rider hits it. */
function validateSled(task) {
  const errors = ["rider", "sled"].filter((field) => !IMAGE_PATH.test(task[field] ?? "")).map((field) => `${field} must be a path like images/name.webp`);
  if (!(Array.isArray(task.obstacles) && task.obstacles.length > 0 && task.obstacles.every(isObstacle))) {
    errors.push('obstacles must be a non-empty list of { "image": "images/...", "name": "...", optionally "moves": true }');
  }
  errors.push(...sledGoalErrors(task));
  if (task.prompt !== undefined && !isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  return errors;
}

/** target is the picture to tap; each decoy's name finishes "Du mosade ..." when it is tapped. */
function validateWhack(task) {
  const errors = IMAGE_PATH.test(task.target ?? "") ? [] : ["target must be a path like images/name.webp"];
  const isDecoy = (value) => IMAGE_PATH.test(value?.image ?? "") && isNonEmptyString(value?.name);
  if (!(Array.isArray(task.decoys) && task.decoys.length > 0 && task.decoys.every(isDecoy))) errors.push('decoys must be a non-empty list of { "image": "images/...", "name": "..." }');
  if (task.prompt !== undefined && !isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  return errors;
}

const isPuzzleSide = (value) => Number.isInteger(value) && value >= 2 && value <= 8;

function validatePuzzle(task) {
  // picture, not image: image is the plain picture every task can show above itself, which would give the answer away.
  const errors = IMAGE_PATH.test(task.picture ?? "") ? [] : ["picture must be a path like images/name.webp"];
  if (!isPuzzleSide(task.cols) || !isPuzzleSide(task.rows)) errors.push("cols and rows must be whole numbers 2-8");
  if (task.prompt !== undefined && !isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  const validSpare = task.spareMoves === undefined || (Number.isInteger(task.spareMoves) && task.spareMoves >= 0);
  if (!validSpare) errors.push("spareMoves must be a whole number 0 or more");
  return errors;
}

function groupItemErrors(item, where) {
  if (!isPlainObject(item)) return [`${where} must be an object`];
  const hasImage = item.image !== undefined;
  if (hasImage && !IMAGE_PATH.test(item.image)) return [`${where}.image must be a path like images/name.webp`];
  if (item.tall !== undefined && !(hasImage && typeof item.tall === "boolean")) return [`${where}.tall must be true or false on a picture`];
  return hasImage || isNonEmptyString(item.text) ? [] : [`${where} must have text or an image`];
}

/** One or more groups, each with a name and 2 or more items; groups may differ in size. */
function validateGrouping(task) {
  if (!Array.isArray(task.groups) || task.groups.length === 0) return ["groups must be a non-empty list of groups"];
  const hintErrors = task.itemHint === undefined || typeof task.itemHint === "boolean" ? [] : ["itemHint must be true or false"];
  return hintErrors.concat(task.groups.flatMap((group, g) => {
    const where = `groups[${g}]`;
    if (!isPlainObject(group) || !isNonEmptyString(group.name)) return [`${where} must have a name`];
    if (!Array.isArray(group.items) || group.items.length < 2) return [`${where}.items must be a list of at least 2 items`];
    return group.items.flatMap((item, i) => groupItemErrors(item, `${where}.items[${i}]`));
  }));
}

const isPercent = (value) => typeof value === "number" && value >= 0 && value <= 100;

function hotspotAreaErrors(area) {
  const { x, y, width, height } = isPlainObject(area) ? area : {};
  if (![x, y, width, height].every(isPercent)) return ["area needs x, y, width and height in percent (0-100)"];
  if (width <= 0 || height <= 0 || x + width > 100 || y + height > 100) return ["area must have a size and stay inside the picture"];
  return [];
}

function validateHotspot(task) {
  // picture, not image: image is the plain picture every task can show above itself.
  const errors = IMAGE_PATH.test(task.picture ?? "") ? [] : ["picture must be a path like images/name.webp"];
  if (!isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  if (![undefined, "bottom", "bottom-left"].includes(task.captionAt)) errors.push('captionAt must be "bottom" or "bottom-left"');
  if (task.solvedImage !== undefined && !IMAGE_PATH.test(task.solvedImage)) errors.push("solvedImage must be a path like images/name.jpg");
  if (task.areas === undefined) return [...errors, ...hotspotAreaErrors(task.area)];
  if (!Array.isArray(task.areas) || task.areas.length === 0) return [...errors, "areas must be a list of areas"];
  return [...errors, ...task.areas.flatMap((area, index) => hotspotAreaErrors(area).map((error) => `areas[${index}]: ${error}`))];
}

/** rows are equally long strings of letters; every word must be written somewhere in them. */
function validateWalkmap(task) {
  const errors = ["map", "walk"].filter((field) => !IMAGE_PATH.test(task[field] ?? "")).map((field) => `${field} must be a path like images/name.png`);
  const start = task.start;
  if (!(Array.isArray(start) && start.length === 2 && start.every((n) => Number.isInteger(n) && n >= 0))) errors.push("start must be [x, y] in map pixels");
  if (task.prompt !== undefined && !isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  if (task.places !== undefined) errors.push(...validatePlaces(task.places));
  if (task.milestones !== undefined && !validMilestones(task.milestones)) errors.push("milestones must map pickup, food, dessert and return to lists of texts");
  if (task.sneak !== undefined) errors.push(...validateSneak(task.sneak));
  if (task.outfit !== undefined) errors.push(...validateOutfit(task.outfit));
  if (task.letter !== undefined || task.shop !== undefined || task.home !== undefined) errors.push(...validateLetter(task));
  return errors;
}

/** The letter mission: a letter at home to open, the shop it sends Haris to and his home to walk back to. */
function outfitItemErrors(item, index) {
  const where = `outfit.items[${index}]`;
  if (!(isPlainObject(item) && [item.id, item.name].every(isNonEmptyString) && IMAGE_PATH.test(item.image ?? ""))) return [`${where} needs id, name and image`];
  if (item.have === true || item.wardrobe === true) return [];
  return isMapPoint(item.at) && [item.place, item.message].every(isNonEmptyString) ? [] : [`${where} needs have: true, wardrobe: true or at: [x, y], place and message`];
}

function guideErrors(outfit) {
  const guide = outfit.guide;
  const needsGuide = outfit.items.some((item) => item?.afterGuide !== undefined && item.afterGuide !== false);
  if (guide === undefined) return needsGuide ? ["afterGuide needs an outfit.guide"] : [];
  const route = Array.isArray(guide?.route) && guide.route.length >= 2 && guide.route.every(isMapPoint);
  const speed = guide?.speed === undefined || (Number.isFinite(guide.speed) && guide.speed > 0);
  return route && speed && isNonEmptyString(guide.says) ? [] : ["outfit.guide must be { route: [[x, y], ...], says, speed? }"];
}

function wardrobeErrors(outfit) {
  if (!outfit.items.some((item) => item?.wardrobe === true)) return [];
  return isNonEmptyString(outfit.wardrobe?.message) ? [] : ["wardrobe: true needs an outfit.wardrobe { message }"];
}

function tipErrors(outfit) {
  const needsTip = outfit.items.some((item) => item?.afterTip !== undefined && item.afterTip !== false);
  if (outfit.tip === undefined) return needsTip ? ["afterTip needs an outfit.tip"] : [];
  return isMapPoint(outfit.tip?.at) && isNonEmptyString(outfit.tip.says) ? [] : ["outfit.tip must be { at: [x, y], says }"];
}

function chaseErrors(chase) {
  if (chase === undefined) return [];
  const isPositive = (value) => value === undefined || (Number.isFinite(value) && value > 0);
  const ok = isNonEmptyString(chase?.seen) && isNonEmptyString(chase.caught) && isPositive(chase.delay) && isPositive(chase.speed) && isPositive(chase.runnerSpeed);
  const runners = chase?.runners === undefined || (Array.isArray(chase.runners) && chase.runners.every(isMapPoint));
  const isCar = (car) => Array.isArray(car?.route) && car.route.length >= 2 && car.route.every(isMapPoint) && isPositive(car.speed) && (car.offset === undefined || Number.isFinite(car.offset));
  const cars = chase?.cars === undefined || (Array.isArray(chase.cars) && chase.cars.every(isCar));
  return ok && runners && cars ? [] : ["outfit.chase must be { seen, caught, delay?, speed?, runnerSpeed?, runners?, cars? }"];
}

function validateOutfit(outfit) {
  if (!(isPlainObject(outfit) && [outfit.intro, outfit.done].every(isNonEmptyString))) return ["outfit must have intro and done texts"];
  if (!(isMapPoint(outfit.home?.at) && isNonEmptyString(outfit.home.thought))) return ["outfit.home must be { at: [x, y], thought }"];
  if (!Array.isArray(outfit.items) || outfit.items.length === 0) return ["outfit.items must be a non-empty list"];
  const ids = outfit.items.map((item) => item?.id);
  const duplicates = ids.length === new Set(ids).size ? [] : ["outfit item ids must be unique"];
  const toGet = new Set(outfit.items.filter((item) => item?.have !== true).map((item) => item?.id));
  const validHint = (hint) => isPlainObject(hint) && toGet.has(hint.piece) && isNonEmptyString(hint.text);
  const hintErrors = outfit.hints === undefined || (Array.isArray(outfit.hints) && outfit.hints.every(validHint)) ? [] : ["outfit.hints must be [{ piece, text }] for pieces to get"];
  return duplicates.concat(hintErrors, outfit.items.flatMap(outfitItemErrors), guideErrors(outfit), tipErrors(outfit), wardrobeErrors(outfit), chaseErrors(outfit.chase));
}

function validateLetter({ letter, shop, home }) {
  const errors = [];
  const optionalText = (value) => value === undefined || isNonEmptyString(value);
  if (!(isMapPoint(letter?.at) && isNonEmptyString(letter.text) && optionalText(letter.intro))) errors.push("letter must be { at: [x, y], text, intro? }");
  if (!(isMapPoint(shop?.at) && [shop.name, shop.message].every(isNonEmptyString))) errors.push("shop must be { at: [x, y], name, message }");
  if (!(isMapPoint(home?.at) && isNonEmptyString(home.thought))) errors.push("home must be { at: [x, y], thought }");
  return errors;
}

const isMapPoint = (point) => Array.isArray(point) && point.length === 2 && point.every((n) => Number.isInteger(n) && n >= 0);
const isSneakWalker = (walker) => Array.isArray(walker?.route) && walker.route.length >= 2 && walker.route.every(isMapPoint)
  && ["speed", "offset"].every((field) => walker[field] === undefined || (typeof walker[field] === "number" && walker[field] >= 0));

const isSneakEnding = ({ home, shop, letter }) => isMapPoint(home) && isMapPoint(shop?.at) && isNonEmptyString(shop.says)
  && isMapPoint(letter?.at) && isNonEmptyString(letter.text) && (letter.image === undefined || isNonEmptyString(letter.image));

/** The bike mission: bikes to puncture, people walking routes back and forth and cars driving them. */
function validateSneak(sneak) {
  const errors = [];
  if (!(Array.isArray(sneak?.bikes) && sneak.bikes.length > 0 && sneak.bikes.every(isMapPoint))) errors.push("sneak.bikes must be a non-empty list of [x, y]");
  if (!(Array.isArray(sneak?.walkers) && sneak.walkers.every(isSneakWalker))) errors.push("sneak.walkers must be a list of { route: [[x, y], ...] with at least two points, optionally speed and offset }");
  if (!(sneak?.intro === undefined || isNonEmptyString(sneak.intro))) errors.push("sneak.intro must be text");
  if (!(sneak?.ending === undefined || isSneakEnding(sneak.ending))) errors.push("sneak.ending must be { home: [x, y], shop: { at, says }, letter: { at, text, image? } }");
  if (!(sneak?.cars === undefined || (Array.isArray(sneak.cars) && sneak.cars.every(isSneakWalker)))) errors.push("sneak.cars must be a list of { route: [[x, y], ...] with at least two points, optionally speed and offset }");
  return errors;
}

const PLACE_KINDS = new Set(["food", "dessert", "pickup", "treat"]);
// A pickup's returnMessage shows when Ellen is walked home.
const OPTIONAL_PLACE_TEXTS = ["hint", "returnMessage"];
const MILESTONES = new Set(["pickup", "food", "dessert", "return"]);

const validMilestones = (milestones) => typeof milestones === "object" && milestones !== null && !Array.isArray(milestones)
  && Object.entries(milestones).every(([step, texts]) => MILESTONES.has(step) && Array.isArray(texts) && texts.every(isNonEmptyString));

function validatePlaces(places) {
  if (!Array.isArray(places) || places.length === 0) return ["places must be a non-empty list"];
  const valid = (place) => isNonEmptyString(place?.id) && PLACE_KINDS.has(place.kind) && isNonEmptyString(place.message)
    && [place.x, place.y].every((n) => Number.isInteger(n) && n >= 0) && OPTIONAL_PLACE_TEXTS.every((field) => place[field] === undefined || isNonEmptyString(place[field]));
  const errors = places.filter((place) => !valid(place))
    .map((place) => `place ${place?.id ?? "?"} needs id, kind food/dessert/pickup/treat, message, whole x, y and text hint, returnMessage if any`);
  if (!places.some((place) => place.kind === "food")) errors.push("places need at least one food place");
  return errors;
}

function validateWordSearch(task) {
  const rows = Array.isArray(task.rows) ? task.rows : [];
  const grid = gridLetters(rows.filter((row) => typeof row === "string"));
  const even = grid.length >= 2 && grid.length === rows.length && grid.every((row) => row.length === grid[0].length && row.every((letter) => /^\p{L}$/u.test(letter)));
  if (!even) return ["rows must be at least 2 equally long strings of letters"];
  const words = Array.isArray(task.words) && task.words.length > 0 && task.words.every(isNonEmptyString) ? task.words : null;
  if (!words) return ["words must be a list of words to find"];
  if (task.hideWords !== undefined && typeof task.hideWords !== "boolean") return ["hideWords must be true or false"];
  if (task.wordHints !== undefined && typeof task.wordHints !== "boolean") return ["wordHints must be true or false"];
  return words.filter((word) => !findWord(grid, word)).map((word) => `word "${word}" is not in the grid`);
}

/** The floor patterns style.css draws for murdoku rooms. */
const MURDOKU_FLOORS = ["parkett", "kakel", "gras", "halm", "plank", "sten"];
const isCell = (value, size) => Array.isArray(value) && value.length === 2 && value.every((n) => Number.isInteger(n) && n >= 0 && n < size);

function murdokuBoardErrors(task, size) {
  const rooms = task.rooms;
  if (!(Array.isArray(rooms) && rooms.length === size && rooms.every((line) => typeof line === "string" && line.length === size))) {
    return [`rooms must be ${size} strings of ${size} room letters, one per person`];
  }
  const letters = new Set(rooms.join(""));
  const named = isPlainObject(task.roomNames) && [...letters].every((letter) => isNonEmptyString(task.roomNames[letter]));
  const errors = named ? [] : ["roomNames must name every room letter"];
  const things = [...(task.objects ?? []), ...(Array.isArray(task.items) ? task.items : [])];
  if (task.objects !== undefined && !Array.isArray(task.objects)) errors.push("objects must be a list");
  const hasPicture = (thing) => isNonEmptyString(thing.icon) || IMAGE_PATH.test(thing.image ?? "");
  if (!things.every((thing) => isPlainObject(thing) && isCell(thing.cell, size) && isNonEmptyString(thing.name) && hasPicture(thing))) {
    errors.push('objects and items must be { "cell": [row, column], "name": "...", "icon": "..." } or with "image": "images/..."');
  }
  const floors = task.floors;
  if (floors !== undefined && !(isPlainObject(floors) && Object.entries(floors).every(([room, floor]) => letters.has(room) && MURDOKU_FLOORS.includes(floor)))) {
    errors.push(`floors must map room letters to one of ${MURDOKU_FLOORS.join(", ")}`);
  }
  return errors;
}

/** Every person once, one per row and column, never on a blocked square, and each culprit alone in its item's room unless the item is misleading. */
function murdokuSolutionErrors(task, size, names) {
  const solution = task.solution;
  if (!(isPlainObject(solution) && names.length === size && names.every((name) => isCell(solution[name], size)) && Object.keys(solution).length === size)) {
    return ["solution must give every person a [row, column]"];
  }
  const cells = names.map((name) => solution[name]);
  const errors = [];
  if (new Set(cells.map(([row]) => row)).size < size || new Set(cells.map(([, column]) => column)).size < size) errors.push("solution must have one person per row and column");
  const blocked = (cell) => [...(task.objects ?? []).filter((object) => object.blocks), ...task.items].some((thing) => thing.cell[0] === cell[0] && thing.cell[1] === cell[1]);
  if (cells.some(blocked)) errors.push("solution puts someone on a blocked square");
  const room = ([row, column]) => task.rooms[row][column];
  for (const item of task.items.filter((thing) => !thing.misleading)) {
    const there = names.filter((name) => room(solution[name]) === room(item.cell));
    if (!(there.length === 1 && there[0] === item.culprit)) errors.push(`${item.culprit} must be alone in the room with ${item.name}`);
  }
  return errors;
}

/** A murdoku: rooms, furniture, items with a question and culprit each, the people with pictures, clues and the solution. */
function validateMurdoku(task) {
  const people = Array.isArray(task.people) ? task.people : [];
  const names = people.map((person) => person?.name);
  const size = people.length;
  if (!(size >= 3 && size <= 8 && people.every((person) => isNonEmptyString(person?.name) && IMAGE_PATH.test(person.image ?? "")) && new Set(names).size === size)) {
    return ['people must be 3-8 { "name": "...", "image": "images/..." } with different names'];
  }
  const errors = murdokuBoardErrors(task, size);
  if (!isNonEmptyStringList(task.clues)) errors.push("clues must be a non-empty list of clues");
  if (task.prompt !== undefined && !isNonEmptyString(task.prompt)) errors.push("prompt must be a non-empty string");
  if (task.rules !== undefined && !isNonEmptyStringList(task.rules)) errors.push("rules must be a non-empty list of rules");
  const items = Array.isArray(task.items) ? task.items : [];
  if (!(items.length > 0 && items.every((item) => isNonEmptyString(item?.question) && names.includes(item?.culprit)))) {
    errors.push('items must be at least one { "question": "...", "culprit": "<a person>" } besides cell, name and icon');
  }
  if (items.some((item) => item?.reveal !== undefined && !isNonEmptyString(item.reveal))) errors.push("an item's reveal must be a non-empty string");
  if (items.some((item) => item?.misleading !== undefined && typeof item.misleading !== "boolean")) errors.push("an item's misleading must be true or false");
  return errors.length > 0 ? errors : murdokuSolutionErrors(task, size, names);
}

const TASK_VALIDATORS = {
  quiz: validateQuiz,
  challenge: validateChallenge,
  crossword: validateCrossword,
  matching: validateMatching,
  sudoku: validateSudoku,
  ordering: validateOrdering,
  crafting: validateCrafting,
  pick: validatePick,
  typing: validateTyping,
  catch: validateCatch,
  sled: validateSled,
  whack: validateWhack,
  puzzle: validatePuzzle,
  hotspot: validateHotspot,
  grouping: validateGrouping,
  wordsearch: validateWordSearch,
  walkmap: validateWalkmap,
  murdoku: validateMurdoku,
};
export const TASK_TYPES = Object.keys(TASK_VALIDATORS);

// Subfolders are allowed (images/door-1/x.png), parent references are not.
const IMAGE_PATH = /^images\/(?!.*\.\.)[\w./-]+\.(jpe?g|png|webp|gif|svg)$/i;

function validateImage(task) {
  // A hotspot's alt describes its picture instead.
  if (task.image === undefined) return task.alt === undefined || task.picture !== undefined ? [] : ["alt requires image"];
  const errors = IMAGE_PATH.test(task.image) ? [] : ["image must be a path like images/name.jpg"];
  if (task.alt !== undefined && !isNonEmptyString(task.alt)) errors.push("alt must be a non-empty string");
  return errors;
}

/** Optional school-assignment touches any task may have. */
function validateWorksheet(task) {
  const errors = [];
  for (const field of ["worksheet", "worksheetName", "envelopeSent", "letterSent"]) {
    if (task[field] !== undefined && !isNonEmptyString(task[field])) errors.push(`${field} must be a non-empty string`);
  }
  const lines = task.envelope;
  if (lines !== undefined && !(isNonEmptyStringList(lines) && lines.length <= 5)) errors.push("envelope must be 1-5 address lines");
  const address = task.letterAddress;
  if (address !== undefined && !(isNonEmptyStringList(address) && address.length <= 5)) errors.push("letterAddress must be 1-5 lines");
  return errors;
}

function validateTaskCommon(task) {
  const errors = [...validateWorksheet(task)];
  if (task.pageTitle !== undefined && !isNonEmptyString(task.pageTitle)) errors.push("pageTitle must be a non-empty string");
  if (task.hint !== undefined && !isNonEmptyString(task.hint)) errors.push("hint must be a non-empty string");
  if (task.hintCost !== undefined && !(Number.isInteger(task.hintCost) && task.hintCost > 0)) errors.push("hintCost must be a positive whole number");
  if (task.story !== undefined && !isNonEmptyString(task.story)) errors.push("story must be a non-empty string");
  if (task.statements !== undefined && !(Array.isArray(task.statements) && task.statements.length > 0 && task.statements.every((s) => isNonEmptyString(s?.who) && isNonEmptyString(s?.text)))) {
    errors.push('statements must be a non-empty list of { "who": "...", "text": "..." }');
  }
  if (!isNonEmptyString(task.id)) errors.push("id must be a non-empty string");
  if (task.weight !== undefined && !(Number.isFinite(task.weight) && task.weight > 0)) {
    errors.push("weight must be a positive number");
  }
  if (task.clue !== undefined && !isNonEmptyString(task.clue)) errors.push("clue must be a non-empty string");
  if (task.ticket !== undefined && !(isPlainObject(task.ticket) && IMAGE_PATH.test(task.ticket.image ?? ""))) {
    errors.push('ticket must be { "image": "images/..." } with optional locked, unlocked and note texts');
  }
  return [...errors, ...recipeErrors(task.recipe), ...validateImage(task)];
}

function validateTask(task, index) {
  const where = `tasks[${index}]`;
  if (!isPlainObject(task)) return [`${where} must be an object`];
  const validator = TASK_VALIDATORS[task.type];
  const typeErrors = validator ? validator(task) : [`type must be one of: ${TASK_TYPES.join(", ")}`];
  return [...validateTaskCommon(task), ...typeErrors].map((error) => `${where}.${error}`);
}

function duplicateIdErrors(tasks) {
  const ids = tasks.map((task) => task?.id).filter(isNonEmptyString);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  return duplicates.map((id) => `task id "${id}" is used more than once`);
}

/** A task may wait for another task in the same door ("requires": its id) before it can be played. */
function requiresErrors(tasks) {
  const ids = new Set(tasks.map((task) => task?.id));
  return tasks
    .filter((task) => task?.requires !== undefined && !(isNonEmptyString(task.requires) && ids.has(task.requires) && task.requires !== task.id))
    .map((task) => `task "${task.id}" requires must be the id of another task in this door`);
}

function rewardItemErrors(item, label) {
  const hasPicture = isPlainObject(item) && (IMAGE_PATH.test(item.image ?? "") || isNonEmptyString(item.emoji));
  const errors = [];
  if (isPlainObject(item) && item.note !== undefined && !isNonEmptyString(item.note)) errors.push(`${label}.note must be a non-empty string`);
  if (!(hasPicture && isNonEmptyString(item.name))) errors.push(`${label} must be { "name": "...", "image": "images/..." } or { "name": "...", "emoji": "🍿" }`);
  return errors;
}

function rewardErrors(reward) {
  if (reward === undefined) return [];
  if (!isPlainObject(reward)) return ["reward must be an object"];
  const errors = [];
  const hasDigit = reward.digit !== undefined || reward.position !== undefined || reward.row !== undefined;
  if (hasDigit && !(isDigit(reward.digit) && isCodePosition(reward.position, reward.row))) {
    errors.push(`reward needs both digit ("0"-"9") and position (1-${CODE_LENGTH}, or 1-${EXTRA_CODE_LENGTH} with "row": 2)`);
  }
  if (reward.digits !== undefined && !(Array.isArray(reward.digits) && reward.digits.length > 0)) errors.push("reward.digits must be a non-empty list");
  if (Array.isArray(reward.digits)) reward.digits.forEach((part, index) => {
    if (!(isPlainObject(part) && isDigit(part.digit) && isCodePosition(part.position, part.row))) errors.push(`reward.digits[${index}] must be { digit, position, row? }`);
  });
  if (reward.item !== undefined) errors.push(...rewardItemErrors(reward.item, "reward.item"));
  if (reward.items !== undefined && !(Array.isArray(reward.items) && reward.items.length > 0)) errors.push("reward.items must be a non-empty list");
  if (Array.isArray(reward.items)) reward.items.forEach((item, index) => errors.push(...rewardItemErrors(item, `reward.items[${index}]`)));
  if (reward.clue !== undefined && !CLUES.includes(reward.clue)) errors.push(`reward.clue must be one of ${CLUES.join(", ")}`);
  if (reward.prize !== undefined && !(isPrize(reward.prize) && IMAGE_PATH.test(reward.prize.image))) {
    errors.push('reward.prize must be { "image": "images/...", "text": "..." }');
  }
  const gives = hasDigit || [reward.digits, reward.item, reward.items, reward.clue, reward.prize].some((part) => part !== undefined);
  if (!gives) errors.push("reward must have a digit, an item, a clue or a prize");
  return errors;
}

export function validateDoor(source) {
  if (!isPlainObject(source)) return ["door must be a JSON object"];
  const errors = [];
  if (!isValidDoor(source.door)) errors.push(`door must be an integer 1-${DOOR_COUNT}`);
  if (source.title !== undefined && typeof source.title !== "string") errors.push("title must be a string");
  if (source.paged !== undefined && typeof source.paged !== "boolean") errors.push("paged must be true or false");
  if (!Array.isArray(source.tasks) || source.tasks.length === 0) {
    return [...errors, "tasks must be a non-empty list"];
  }
  return [...errors, ...rewardErrors(source.reward), ...source.tasks.flatMap(validateTask), ...duplicateIdErrors(source.tasks), ...requiresErrors(source.tasks)];
}

export function validateFinal(source) {
  return isPlainObject(source) && isNonEmptyString(source.message) ? [] : ["message must be a non-empty string"];
}

const SIDE_QUEST_ID = /^[a-z0-9-]+$/;

function validateSideQuest(quest, index) {
  const where = `sidequests[${index}]`;
  if (!isPlainObject(quest)) return [`${where} must be an object`];
  const errors = [];
  if (!isNonEmptyString(quest.id) || !SIDE_QUEST_ID.test(quest.id)) errors.push(`${where}.id must use only a-z, 0-9 and -`);
  if (!isNonEmptyString(quest.text)) errors.push(`${where}.text must be a non-empty string`);
  if (quest.reward !== undefined && !(Number.isInteger(quest.reward) && quest.reward > 0)) {
    errors.push(`${where}.reward must be a positive whole number`);
  }
  if (quest.door !== undefined && !isValidDoor(quest.door)) {
    errors.push(`${where}.door must be a door number 1-${DOOR_COUNT}`);
  }
  return errors;
}

export function validateSideQuests(source) {
  if (!Array.isArray(source?.sidequests)) return ["sidequests must be a list"];
  const errors = source.sidequests.flatMap(validateSideQuest);
  const ids = source.sidequests.map((quest) => quest?.id);
  const duplicates = [...new Set(ids.filter((id, index) => id && ids.indexOf(id) !== index))];
  return [...errors, ...duplicates.map((id) => `side quest id "${id}" is used more than once`)];
}

export function toSideQuestDocument(quest, order) {
  return { id: quest.id, text: quest.text, reward: quest.reward ?? 1, order, ...(quest.door && { door: quest.door }) };
}

function parseEntry({ name, text }) {
  try {
    return { name, source: JSON.parse(text) };
  } catch {
    return { name, error: `${name}: not valid JSON` };
  }
}

function entryKind(source) {
  if (isPlainObject(source) && "message" in source) return "final";
  if (isPlainObject(source) && "sidequests" in source) return "sidequests";
  return "door";
}

const VALIDATORS = { final: validateFinal, sidequests: validateSideQuests, door: validateDoor };

function addEntry(content, { name, source }) {
  const kind = entryKind(source);
  const errors = VALIDATORS[kind](source).map((error) => `${name}: ${error}`);
  content.errors.push(...errors);
  if (kind === "final") content.finals.push(source);
  else if (kind === "sidequests") content.sideQuestFiles.push(source);
  else if (errors.length === 0) content.doors.push(source);
}

function batchErrors({ doors, finals, sideQuestFiles }) {
  const numbers = doors.map((source) => source.door);
  const duplicates = [...new Set(numbers.filter((number, index) => numbers.indexOf(number) !== index))];
  const errors = duplicates.map((number) => `door ${number} is in more than one file`);
  if (finals.length > 1) errors.push("more than one file contains a final message");
  if (sideQuestFiles.length > 1) errors.push("more than one file contains side quests");
  return errors;
}

/**
 * Parses and validates a batch of content files.
 *
 * Args:
 *   files: list of { name, text } with the raw file contents.
 * Returns:
 *   { errors, doors, final, sideQuests } where doors are valid door objects, final is the final-message
 *   object or null, and sideQuests is the list from a sidequests file or null when none was given.
 */
export function parseContentFiles(files) {
  const content = { errors: [], doors: [], finals: [], sideQuestFiles: [] };
  for (const entry of files.map(parseEntry)) {
    if (entry.error) content.errors.push(entry.error);
    else addEntry(content, entry);
  }
  content.errors.push(...batchErrors(content));
  const sideQuests = content.sideQuestFiles[0]?.sidequests ?? null;
  return { errors: content.errors, doors: content.doors, final: content.finals[0] ?? null, sideQuests };
}

export function toDoorDocument(source) {
  const document = { door: source.door, title: source.title ?? "", tasks: source.tasks };
  if (source.paged) document.paged = true;
  return source.reward ? { ...document, reward: source.reward } : document;
}

export function toFinalDocument(source) {
  return { text: source.message };
}
