/** Tests for validating content before it is uploaded from the terminal. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseContentFiles, toDoorDocument, toFinalDocument, toSideQuestDocument, validateDoor, validateFinal } from "../tools/content.js";
import { CODE_LENGTH } from "../lib/rewards.js";

const quizDoor = (overrides = {}) => ({
  door: 1,
  tasks: [{ id: "q", type: "quiz", question: "Uggla?", answers: ["Hedwig"], ...overrides }],
});
const crosswordDoor = (grid, clues) => ({ door: 3, tasks: [{ id: "c", type: "crossword", grid, clues }] });
const file = (name, source) => ({ name, text: JSON.stringify(source) });

test("valid quiz door has no errors", () => {
  assert.deepEqual(validateDoor(quizDoor()), []);
});

test("valid challenge and crossword doors have no errors", () => {
  assert.deepEqual(validateDoor({ door: 2, tasks: [{ id: "b", type: "challenge", description: "Baka" }] }), []);
  const clue = { number: 1, direction: "across", row: 0, col: 0, text: "Högtid" };
  assert.deepEqual(validateDoor(crosswordDoor(["JUL", "A#U", "GÅS"], [clue])), []);
});

test("door number outside 1-24 is rejected", () => {
  assert.match(validateDoor({ ...quizDoor(), door: 25 }).join(), /door must be/);
});

test("door without tasks is rejected", () => {
  assert.match(validateDoor({ door: 1, tasks: [] }).join(), /tasks/);
});

test("quiz without answers is rejected", () => {
  assert.match(validateDoor(quizDoor({ answers: [] })).join(), /answers/);
});

test("unknown task type is rejected", () => {
  assert.match(validateDoor(quizDoor({ type: "dance" })).join(), /type must be one of/);
});

test("duplicate task ids are rejected", () => {
  const door = quizDoor();
  door.tasks.push({ ...door.tasks[0] });
  assert.match(validateDoor(door).join(), /used more than once/);
});

test("non-positive weight is rejected", () => {
  assert.match(validateDoor(quizDoor({ weight: 0 })).join(), /weight/);
});

test("crossword with uneven rows is rejected", () => {
  assert.match(validateDoor(crosswordDoor(["AB", "C"], [])).join(), /same length/);
});

test("crossword clue on a black square is rejected", () => {
  const clue = { number: 1, direction: "across", row: 1, col: 1, text: "x" };
  assert.match(validateDoor(crosswordDoor(["AB", "C#"], [clue])).join(), /letter cell/);
});

test("final message must be non-empty", () => {
  assert.deepEqual(validateFinal({ message: "Hej" }), []);
  assert.equal(validateFinal({ message: " " }).length, 1);
});

test("answers are stored as plain text", () => {
  assert.deepEqual(toDoorDocument(quizDoor()).tasks[0].answers, ["Hedwig"]);
});

test("door document drops unknown top-level fields and defaults title", () => {
  assert.deepEqual(Object.keys(toDoorDocument({ ...quizDoor(), extra: 1 })).sort(), ["door", "tasks", "title"]);
  assert.equal(toDoorDocument(quizDoor()).title, "");
});

test("final document stores the message as text", () => {
  assert.deepEqual(toFinalDocument({ message: "Hej" }), { text: "Hej" });
});

test("parseContentFiles splits doors and final message", () => {
  const content = parseContentFiles([file("door-1.json", quizDoor()), file("final.json", { message: "Hej" })]);
  assert.deepEqual(content.errors, []);
  assert.equal(content.doors.length, 1);
  assert.deepEqual(content.final, { message: "Hej" });
});

test("parseContentFiles reports invalid JSON with the file name", () => {
  assert.deepEqual(parseContentFiles([{ name: "x.json", text: "{" }]).errors, ["x.json: not valid JSON"]);
});

test("parseContentFiles prefixes errors with the file name", () => {
  const { errors } = parseContentFiles([file("door-25.json", { ...quizDoor(), door: 25 })]);
  assert.match(errors[0], /^door-25\.json: /);
});

test("parseContentFiles rejects the same door in two files", () => {
  const { errors } = parseContentFiles([file("a.json", quizDoor()), file("b.json", quizDoor())]);
  assert.deepEqual(errors, ["door 1 is in more than one file"]);
});

test("parseContentFiles rejects two final messages", () => {
  const { errors } = parseContentFiles([file("a.json", { message: "A" }), file("b.json", { message: "B" })]);
  assert.deepEqual(errors, ["more than one file contains a final message"]);
});

test("crossword grids may contain spaces inside multi-word answers", () => {
  const clue = { number: 1, direction: "across", row: 0, col: 0, text: "Låt" };
  assert.deepEqual(validateDoor(crosswordDoor(["STUPID SONG"], [clue])), []);
});

test("a space at the edge or next to a black square is rejected", () => {
  const clue = { number: 1, direction: "across", row: 0, col: 1, text: "x" };
  assert.match(validateDoor(crosswordDoor([" AB"], [clue])).join(), /space must sit between/);
  assert.match(validateDoor(crosswordDoor(["A #B"], [{ ...clue, col: 0 }])).join(), /space must sit between/);
});

test("a clue cannot start on a space", () => {
  const clue = { number: 1, direction: "across", row: 0, col: 1, text: "x" };
  assert.match(validateDoor(crosswordDoor(["A B"], [clue])).join(), /letter cell/);
});

const challengeDoor = (overrides = {}) => ({
  door: 2,
  tasks: [{ id: "d", type: "challenge", description: "Hitta", ...overrides }],
});

test("a challenge may replace the checkbox text with a non-empty checkLabel", () => {
  assert.deepEqual(validateDoor(challengeDoor({ checkLabel: "Vi har bakat pepparkakor" })), []);
  assert.match(validateDoor(challengeDoor({ checkLabel: "" })).join(), /checkLabel must be/);
});

test("task with an image in images/ and alt text is valid", () => {
  assert.deepEqual(validateDoor(challengeDoor({ image: "images/door-2-dexter.jpg", alt: "Dexter" })), []);
});

test("image outside images/ or with unknown extension is rejected", () => {
  assert.match(validateDoor(challengeDoor({ image: "https://example.com/x.jpg" })).join(), /image must be/);
  assert.match(validateDoor(challengeDoor({ image: "images/x.txt" })).join(), /image must be/);
});

test("alt without image is rejected", () => {
  assert.match(validateDoor(challengeDoor({ alt: "Dexter" })).join(), /alt requires image/);
});

const sideQuestFile = (sidequests) => file("sidequests.json", { sidequests });

test("a side quest may name the door that hands it out", () => {
  const content = parseContentFiles([sideQuestFile([{ id: "snogubbe", text: "Bygga en snögubbe", door: 14 }])]);
  assert.deepEqual(content.errors, []);
  assert.deepEqual(toSideQuestDocument(content.sideQuests[0], 0), { id: "snogubbe", text: "Bygga en snögubbe", reward: 1, order: 0, door: 14 });
  assert.notDeepEqual(parseContentFiles([sideQuestFile([{ id: "x", text: "X", door: 25 }])]).errors, []);
});

test("a side quests file is parsed and validated", () => {
  const content = parseContentFiles([sideQuestFile([{ id: "lol", text: "Få stats 10/0/5" }, { id: "hjortar", text: "Hälsa", reward: 2 }])]);
  assert.deepEqual(content.errors, []);
  assert.equal(content.sideQuests.length, 2);
  assert.deepEqual(toSideQuestDocument(content.sideQuests[0], 0), { id: "lol", text: "Få stats 10/0/5", reward: 1, order: 0 });
});

test("side quests need a simple id, text and a whole-number reward", () => {
  const { errors } = parseContentFiles([sideQuestFile([{ id: "Bad Id", text: "" }, { id: "x", text: "t", reward: 1.5 }])]);
  assert.match(errors.join(), /id must use only/);
  assert.match(errors.join(), /text must be/);
  assert.match(errors.join(), /reward must be/);
});

test("duplicate side quest ids are rejected", () => {
  const { errors } = parseContentFiles([sideQuestFile([{ id: "lol", text: "a" }, { id: "lol", text: "b" }])]);
  assert.match(errors.join(), /used more than once/);
});

test("no sidequests file means sideQuests is null, so existing side quests are left alone", () => {
  assert.equal(parseContentFiles([file("door-1.json", quizDoor())]).sideQuests, null);
});

const matchingDoor = (pairs) => ({ door: 11, tasks: [{ id: "hattar", type: "matching", pairs }] });

test("a matching task with text and image sides is valid", () => {
  const pairs = [{ item: { text: "Sorteringshatten" }, target: { text: "Harry" } }, { item: { text: "Cowboyhatt" }, target: { image: "images/arthur.jpg" } }];
  assert.deepEqual(validateDoor(matchingDoor(pairs)), []);
});

test("a matching task may hide its instruction with hideInstruction true or false", () => {
  const pairs = [{ item: { text: "a" }, target: { text: "b" } }, { item: { text: "c" }, target: { text: "d" } }];
  const door = (hideInstruction) => ({ door: 11, tasks: [{ id: "h", type: "matching", pairs, hideInstruction }] });
  assert.deepEqual(validateDoor(door(true)), []);
  assert.match(validateDoor(door("ja")).join(), /hideInstruction must be/);
});

test("matching needs at least two pairs, each side either text or an image", () => {
  assert.match(validateDoor(matchingDoor([{ item: { text: "a" }, target: { text: "b" } }])).join(), /at least 2 pairs/);
  const bad = [{ item: { text: "a", image: "images/x.jpg" }, target: { text: "b" } }, { item: {}, target: { image: "https://x.se/y.jpg" } }];
  assert.equal(validateDoor(matchingDoor(bad)).length, 3);
});

test("images may live in a subfolder of images/, but not outside it", () => {
  const pairs = (image) => [{ item: { image }, target: { text: "Arthur" } }, { item: { text: "b" }, target: { text: "c" } }];
  assert.deepEqual(validateDoor(matchingDoor(pairs("images/door-1/hatt-cowboy.png"))), []);
  assert.match(validateDoor(matchingDoor(pairs("images/../secret.png"))).join(), /either text or an image/);
});

test("a matching task may have a prompt heading, but not an empty one", () => {
  const pairs = [{ item: { text: "a" }, target: { text: "b" } }, { item: { text: "c" }, target: { text: "d" } }];
  const withPrompt = (prompt) => ({ door: 7, tasks: [{ id: "marksman", type: "matching", prompt, pairs }] });
  assert.deepEqual(validateDoor(withPrompt("Marksman")), []);
  assert.match(validateDoor(withPrompt("")).join(), /prompt must be/);
});

test("a code-word quiz may use letter boxes, a hint and its own submit label", () => {
  assert.deepEqual(validateDoor(quizDoor({ letters: true, hint: "Alfabetet", submitLabel: "Skicka" })), []);
  assert.match(validateDoor(quizDoor({ letters: "yes" })).join(), /letters must be/);
  assert.match(validateDoor(quizDoor({ hint: "" })).join(), /hint must be/);
});

test("a quiz may show its sum as periodic table tiles", () => {
  assert.deepEqual(validateDoor(quizDoor({ tiles: [6, 1, 8, "L", 18] })), []);
  assert.match(validateDoor(quizDoor({ tiles: [6, 119] })).join(), /tiles must be/);
  assert.match(validateDoor(quizDoor({ tiles: ["LL"] })).join(), /tiles must be/);
});

test("a tile quiz may leave out the question text, a plain quiz may not", () => {
  assert.deepEqual(validateDoor(quizDoor({ question: undefined, tiles: [6, 1] })), []);
  assert.match(validateDoor(quizDoor({ question: undefined })).join(), /question must be/);
});

test("a sled game needs rider and sled pictures, named obstacles, candies and an exact goal per level (#378, #385)", () => {
  const candies = [{ id: "polkagris", image: "images/door-19/polkagris.webp", one: "en polkagris", many: "polkagrisar" }];
  const goals = [{ polkagris: 15 }, { polkagris: 15 }, { polkagris: 10 }, { polkagris: 8 }];
  const sled = (overrides = {}) => ({ door: 19, tasks: [{ id: "s", type: "sled", rider: "images/door-19/enhorning.webp", sled: "images/door-19/pulka.webp", obstacles: [{ image: "images/door-18/julgran.webp", name: "en gran" }], candies, goals, ...overrides }] });
  assert.deepEqual(validateDoor(sled()), []);
  assert.match(validateDoor(sled({ rider: "enhorning.webp" })).join(), /rider/);
  assert.match(validateDoor(sled({ sled: undefined })).join(), /sled must be/);
  assert.match(validateDoor(sled({ obstacles: [{ image: "images/door-18/julgran.webp" }] })).join(), /obstacles/);
  assert.deepEqual(validateDoor(sled({ obstacles: [{ image: "images/door-18/findus.webp", name: "Findus", moves: true }] })), []);
  assert.match(validateDoor(sled({ obstacles: [{ image: "images/door-18/findus.webp", name: "Findus", moves: "ja" }] })).join(), /obstacles/);
  assert.match(validateDoor(sled({ candies: [{ id: "polkagris", image: "images/door-19/polkagris.webp" }] })).join(), /candies/);
  assert.match(validateDoor(sled({ goals: goals.slice(1) })).join(), /goals/);
  assert.match(validateDoor(sled({ goals: [...goals.slice(1), { kanelbulle: 2 }] })).join(), /goals/);
  assert.match(validateDoor(sled({ goals: [...goals.slice(1), { polkagris: 0 }] })).join(), /goals/);
});

test("a whack game needs a target picture and named decoys (#397)", () => {
  const whack = (overrides = {}) => ({ door: 19, tasks: [{ id: "w", type: "whack", target: "images/door-19/enhorning.webp", decoys: [{ image: "images/door-19/krakan.webp", name: "Kråkan" }], ...overrides }] });
  assert.deepEqual(validateDoor(whack()), []);
  assert.match(validateDoor(whack({ target: "enhorning.webp" })).join(), /target/);
  assert.match(validateDoor(whack({ decoys: [] })).join(), /decoys/);
  assert.match(validateDoor(whack({ decoys: [{ image: "images/door-19/krakan.webp" }] })).join(), /decoys/);
});

test("a walkable map's letter mission needs the letter and the shop (#404)", () => {
  const door = (extra) => ({ door: 21, tasks: [{ id: "k", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 2], ...extra }] });
  const shop = { at: [9, 9], name: "Verkstad", message: "Hjälp!" };
  const home = { at: [1, 2], thought: "Hmm" };
  assert.deepEqual(validateDoor(door({ letter: { at: [3, 2], text: "Brev", intro: "Ett brev" }, shop, home })), []);
  assert.match(validateDoor(door({ letter: { at: [3, 2] }, shop, home })).join(), /letter must/);
  assert.match(validateDoor(door({ letter: { at: [3, 2], text: "Brev" }, home })).join(), /shop must/);
  assert.match(validateDoor(door({ letter: { at: [3, 2], text: "Brev" }, shop: { ...shop, message: "" }, home })).join(), /shop must/);
  assert.match(validateDoor(door({ letter: { at: [3, 2], text: "Brev" }, shop })).join(), /home must/);
});

test("a walkable map's sneak mission needs bikes and walkers with routes (#399)", () => {
  const sneak = (value) => ({ door: 24, tasks: [{ id: "k", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 2], sneak: value }] });
  assert.deepEqual(validateDoor(sneak({ bikes: [[5, 6]], walkers: [{ route: [[0, 0], [10, 0]], speed: 30, offset: 12 }] })), []);
  assert.match(validateDoor(sneak({ bikes: [], walkers: [] })).join(), /sneak.bikes/);
  assert.match(validateDoor(sneak({ bikes: [[5, 6]], walkers: [{ route: [[0, 0]] }] })).join(), /sneak.walkers/);
  assert.match(validateDoor(sneak({ bikes: [[5.5, 6]], walkers: [] })).join(), /sneak.bikes/);
  assert.deepEqual(validateDoor(sneak({ bikes: [[5, 6]], walkers: [], cars: [{ route: [[0, 0], [90, 0]], speed: 70 }] })), []);
  assert.match(validateDoor(sneak({ bikes: [[5, 6]], walkers: [], cars: [{ route: [[0, 0]] }] })).join(), /sneak.cars/);
});

test("a picture quiz may leave out the question text (#377)", () => {
  assert.deepEqual(validateDoor(quizDoor({ question: undefined, image: "images/door-18/hexan.svg" })), []);
  assert.match(validateDoor(quizDoor({ question: "", image: "images/door-18/hexan.svg" })).join(), /question must be/);
});

test("a tile quiz may reveal a picture when solved", () => {
  assert.deepEqual(validateDoor(quizDoor({ tiles: [6], solvedImage: "images/door-2/chokladboll.webp", solvedAlt: "En chokladboll" })), []);
  assert.match(validateDoor(quizDoor({ tiles: [6], solvedImage: "https://x/y.png" })).join(), /solvedImage must be/);
});

const SUDOKU_SOLUTION = "489316752357248619612975384576824931194753826823169475741682593968531247235497168";
const SUDOKU_PUZZLE = "4.93.675...724...961.....8.57..24.31...7..8..8.3.6..7...1...5...68..1.47...4.71.8";
const sudokuDoor = (overrides = {}) => ({ door: 3, tasks: [{ id: "s", type: "sudoku", puzzle: SUDOKU_PUZZLE, solution: SUDOKU_SOLUTION, ...overrides }] });

test("a sudoku needs a valid solution that agrees with the given digits", () => {
  assert.deepEqual(validateDoor(sudokuDoor()), []);
  assert.match(validateDoor(sudokuDoor({ puzzle: "123" })).join(), /puzzle must be/);
  assert.match(validateDoor(sudokuDoor({ solution: SUDOKU_SOLUTION.replace("4", "5") })).join(), /not a valid sudoku/);
  assert.match(validateDoor(sudokuDoor({ puzzle: "5" + SUDOKU_PUZZLE.slice(1) })).join(), /must match the solution/);
});

test("a quiz may show a formula in place of a picture", () => {
  assert.deepEqual(validateDoor(quizDoor({ formula: "C₄H₆" })), []);
  assert.match(validateDoor(quizDoor({ formula: "" })).join(), /formula must be/);
});

test("exam must be true or false", () => {
  assert.deepEqual(validateDoor(quizDoor({ exam: true })), []);
  assert.match(validateDoor(quizDoor({ exam: "yes" })).join(), /exam must be/);
});

test("a typing race needs a non-empty list of sentences", () => {
  const typingDoor = (sentences) => ({ door: 4, tasks: [{ id: "t", type: "typing", sentences }] });
  assert.deepEqual(validateDoor(typingDoor(["God jul!"])), []);
  assert.match(validateDoor(typingDoor([])).join(), /sentences must be/);
  assert.match(validateDoor(typingDoor(["ok", ""])).join(), /sentences must be/);
});

test("a catch game needs its four pictures and a goal", () => {
  const images = { background: "images/door-3/kanelbulletrad.webp", bucket: "images/door-3/hink.webp", good: "images/door-3/kanelbulle.webp", bad: "images/door-3/apple.svg" };
  const catchDoor = (overrides) => ({ door: 3, tasks: [{ id: "c", type: "catch", ...images, goal: 12, ...overrides }] });
  assert.deepEqual(validateDoor(catchDoor({})), []);
  assert.match(validateDoor(catchDoor({ bad: "https://x/apple.png" })).join(), /bad must be/);
  assert.match(validateDoor(catchDoor({ goal: 0 })).join(), /goal must be/);
  assert.deepEqual(validateDoor(catchDoor({ large: ["images/door-3/mamma-mu.webp"] })), []);
  assert.match(validateDoor(catchDoor({ large: "images/door-3/mamma-mu.webp" })).join(), /large must be/);
  assert.deepEqual(validateDoor(catchDoor({ fromLevel: { "images/door-3/mamma-mu.webp": 3 } })), []);
  assert.match(validateDoor(catchDoor({ fromLevel: { "images/door-3/mamma-mu.webp": 7 } })).join(), /fromLevel must/);
  assert.deepEqual(validateDoor(catchDoor({ pickWeight: { "images/door-3/mamma-mu.webp": 3 }, speed: { "images/door-3/mamma-mu.webp": 0.7 } })), []);
  assert.match(validateDoor(catchDoor({ speed: { "images/door-3/mamma-mu.webp": 0 } })).join(), /speed must/);
  assert.deepEqual(validateDoor(catchDoor({ bad: ["images/door-3/apple.svg", "images/door-3/skruv.svg"] })), []);
  assert.match(validateDoor(catchDoor({ bad: [] })).join(), /bad must be/);
});

test("a puzzle needs a picture and 2-8 columns and rows", () => {
  const puzzleDoor = (overrides) => ({ door: 12, tasks: [{ id: "p", type: "puzzle", picture: "images/door-12/jul.webp", cols: 6, rows: 3, ...overrides }] });
  assert.deepEqual(validateDoor(puzzleDoor({})), []);
  assert.match(validateDoor(puzzleDoor({ cols: 1 })).join(), /cols and rows/);
  assert.match(validateDoor(puzzleDoor({ picture: "jul.webp" })).join(), /picture must be/);
  assert.deepEqual(validateDoor(puzzleDoor({ spareMoves: 15 })), []);
  assert.match(validateDoor(puzzleDoor({ spareMoves: -1 })).join(), /spareMoves must/);
});

test("grouping needs named groups of 2+ items, as text or pictures, sizes may differ", () => {
  const group = (name, items) => ({ name, items });
  const door = (groups) => ({ door: 15, tasks: [{ id: "g", type: "grouping", groups }] });
  const fruit = group("Frukt", [{ text: "äpple" }, { text: "päron" }]);
  assert.deepEqual(validateDoor(door([fruit, group("Djur", [{ image: "images/door-15/ko.webp", alt: "Ko" }, { text: "katt" }])])), []);
  assert.deepEqual(validateDoor(door([fruit])), []);
  assert.match(validateDoor(door([])).join(), /non-empty list of groups/);
  assert.match(validateDoor(door([fruit, group("Djur", [{ text: "ko" }])])).join(), /at least 2 items/);
  assert.deepEqual(validateDoor(door([fruit, group("Tre", [{ text: "a" }, { text: "b" }, { text: "c" }])])), []);
  assert.match(validateDoor(door([fruit, group("", [{ text: "a" }, { text: "b" }])])).join(), /must have a name/);
  assert.match(validateDoor(door([fruit, group("Djur", [{ text: "ko" }, {}])])).join(), /text or an image/);
});

test("grouping may turn on the chokladboll item hint with a boolean", () => {
  const groups = [{ name: "Frukt", items: [{ text: "äpple" }, { text: "päron" }] }];
  const door = (itemHint) => ({ door: 15, tasks: [{ id: "g", type: "grouping", groups, itemHint }] });
  assert.deepEqual(validateDoor(door(true)), []);
  assert.match(validateDoor(door("ja")).join(), /itemHint must be true or false/);
});

test("a grouping picture may be tall, a text item may not", () => {
  const door = (item) => ({ door: 15, tasks: [{ id: "g", type: "grouping", groups: [{ name: "a", items: [item, { text: "b" }] }] }] });
  assert.deepEqual(validateDoor(door({ image: "images/door-23/a.webp", alt: "a", tall: true })), []);
  assert.match(validateDoor(door({ text: "a", tall: true })).join(), /tall must be true or false on a picture/);
});

test("a word search may hide its word list with a boolean", () => {
  const door = (hideWords) => ({ door: 21, tasks: [{ id: "w", type: "wordsearch", rows: ["AB", "CD"], words: ["AB"], hideWords }] });
  assert.deepEqual(validateDoor(door(true)), []);
  assert.match(validateDoor(door("ja")).join(), /hideWords must be true or false/);
});

test("a walkable map may hold an outfit mission of owned and found pieces", () => {
  const items = [{ id: "mossa", name: "Mössa", image: "images/door-22/mossa.webp", have: true }, { id: "skor", name: "Skor", image: "images/door-22/skor.webp", at: [717, 1924], place: "Ellen", message: "Skor!" }];
  const door = (outfit) => ({ door: 22, tasks: [{ id: "m", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 1], outfit }] });
  const home = { at: [2654, 1184], thought: "Imorgon" };
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items })), []);
  assert.match(validateDoor(door({ intro: "Plan", home, items })).join(), /intro and done/);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", items })).join(), /outfit.home must be/);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: [{ ...items[1], at: undefined }] })).join(), /have: true, wardrobe: true or at/);
  const closet = [{ ...items[0], have: undefined, wardrobe: true }, items[1]];
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items: closet, wardrobe: { message: "Hittade" } })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: closet })).join(), /outfit.wardrobe/);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: [items[0], items[0]] })).join(), /unique/);
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items, hints: [{ piece: "skor", text: "Små skor" }] })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items, hints: [{ piece: "mossa", text: "Har den" }] })).join(), /outfit.hints must be/);
  const knife = [{ ...items[1], afterGuide: true }];
  const guide = { route: [[1, 1], [9, 9]], says: "Hos Ellen" };
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items: knife, guide })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: knife })).join(), /afterGuide needs/);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: knife, guide: { route: [[1, 1]], says: "x" } })).join(), /outfit.guide must be/);
  const tipped = [{ ...items[1], afterTip: true }];
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items: tipped, tip: { at: [5, 5], says: "Där" } })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: tipped })).join(), /afterTip needs/);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items: tipped, tip: { at: [5, 5] } })).join(), /outfit.tip must be/);
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items, chase: { seen: "Spring", caught: "Tagen", delay: 5 } })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items, chase: { seen: "Spring", speed: -1 } })).join(), /outfit.chase must be/);
  const police = { seen: "Spring", caught: "Tagen", runners: [[3, 3]], cars: [{ route: [[1, 1], [9, 1]], offset: 4 }] };
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items, chase: police })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items, chase: { ...police, cars: [{ route: [[1, 1]] }] } })).join(), /outfit.chase must be/);
  assert.deepEqual(validateDoor(door({ intro: "Plan", done: "Klar", home, items, chase: { ...police, runnerSpeed: 75 } })), []);
  assert.match(validateDoor(door({ intro: "Plan", done: "Klar", home, items, chase: { ...police, runnerSpeed: 0 } })).join(), /outfit.chase must be/);
});

test("svg images are accepted", () => {
  assert.deepEqual(validateDoor(quizDoor({ image: "images/door-22/butan.svg", alt: "Butan" })), []);
});

test("a quiz may show named example pictures", () => {
  const examples = [{ image: "images/door-22/metan.svg", name: "metan" }];
  assert.deepEqual(validateDoor(quizDoor({ examples })), []);
});

test("an example may show a molecular formula under its name", () => {
  const examples = (formula) => [{ image: "images/door-22/metan.svg", name: "metan", formula }];
  assert.deepEqual(validateDoor(quizDoor({ examples: examples("CH₄") })), []);
  assert.match(validateDoor(quizDoor({ examples: examples("") })).join(), /examples\[0\]/);
});

test("examples must be a non-empty list of image + name", () => {
  assert.match(validateDoor(quizDoor({ examples: [] })).join(), /examples must be/);
  assert.match(validateDoor(quizDoor({ examples: [{ image: "images/metan.svg" }] })).join(), /examples\[0\]/);
  assert.match(validateDoor(quizDoor({ examples: [{ image: "https://x/y.svg", name: "metan" }] })).join(), /examples\[0\]/);
});

test("examples may have a table, but only together with examples", () => {
  const examples = [{ image: "images/door-22/metan.svg", name: "metan" }];
  const table = { title: "Metanserien", headers: ["Antal kol", "Enkelbindning"], rows: [["1", "metan"]] };
  assert.deepEqual(validateDoor(quizDoor({ examples, examplesTable: table })), []);
  assert.match(validateDoor(quizDoor({ examplesTable: table })).join(), /examplesTable requires examples/);
});

test("an examples table needs a title, headers and rows as wide as the headers", () => {
  const examples = [{ image: "images/door-22/metan.svg", name: "metan" }];
  const table = (overrides) => ({ title: "M", headers: ["a", "b"], rows: [["1", "x"]], ...overrides });
  assert.match(validateDoor(quizDoor({ examples, examplesTable: table({ title: "" }) })).join(), /examplesTable.title/);
  assert.match(validateDoor(quizDoor({ examples, examplesTable: table({ headers: [] }) })).join(), /examplesTable.headers/);
  assert.match(validateDoor(quizDoor({ examples, examplesTable: table({ rows: [["1"]] }) })).join(), /examplesTable.rows\[0\]/);
});

test("a task may look like a worksheet and carry an envelope", () => {
  assert.deepEqual(validateDoor(quizDoor({ worksheet: "Matematik", envelope: ["Till eleven", "Alfabetsvägen 1–26"] })), []);
  assert.match(validateDoor(quizDoor({ worksheet: "" })).join(), /worksheet must be/);
  assert.match(validateDoor(quizDoor({ envelope: [] })).join(), /envelope must be/);
  assert.match(validateDoor(quizDoor({ envelope: ["a", "b", "c", "d", "e", "f"] })).join(), /envelope must be/);
});

test("door rewards: a code digit with its position and/or an item", () => {
  const door = (reward) => ({ ...quizDoor(), reward });
  const popcorn = { name: "Popcorn", image: "images/items/popcorn.webp" };
  assert.deepEqual(validateDoor(door({ digit: "7", position: 3, item: popcorn })), []);
  assert.deepEqual(validateDoor(door({ item: popcorn })), []);
  assert.deepEqual(validateDoor(door({ item: { name: "Popcorn", emoji: "🍿" } })), []);
  assert.equal(validateDoor(door({ item: "Popcorn" })).length, 1);
  assert.equal(validateDoor(door({ item: { name: "Popcorn", image: "popcorn.webp" } })).length, 1);
  assert.equal(validateDoor(door({ digit: "7" })).length, 1);
  assert.equal(validateDoor(door({ digit: "77", position: 3 })).length, 1);
  assert.equal(validateDoor(door({ digit: "7", position: CODE_LENGTH + 1 })).length, 1);
  assert.equal(validateDoor(door({})).length, 1);
  assert.deepEqual(validateDoor(door({ clue: "code-title" })), []);
  assert.deepEqual(validateDoor(door({ clue: "code-extra" })), []);
  assert.deepEqual(validateDoor(door({ digit: "5", position: 4, row: 2 })), []);
  assert.equal(validateDoor(door({ digit: "5", position: 5, row: 2 })).length, 1);
  assert.equal(validateDoor(door({ digit: "5", position: 1, row: 3 })).length, 1);
  assert.equal(validateDoor(door({ clue: "code-middle" })).length, 1);
  assert.deepEqual(toDoorDocument(door({ item: popcorn })).reward, { item: popcorn });
  assert.deepEqual(validateDoor(door({ items: [popcorn, { name: "Kniv", emoji: "🔪" }] })), []);
  assert.match(validateDoor(door({ items: [popcorn, { name: "Kniv" }] })).join(), /reward.items\[1\] must be/);
  assert.match(validateDoor(door({ items: [] })).join(), /reward.items must be a non-empty list/);
  assert.deepEqual(validateDoor(door({ digits: [{ digit: "6", position: 4, row: 2 }] })), []);
  assert.match(validateDoor(door({ digits: [{ digit: "6", position: 5, row: 2 }] })).join(), /reward.digits\[0\] must be/);
  assert.equal("reward" in toDoorDocument(quizDoor()), false);
});

test("a worksheet may carry the student's name and a sent-letter message", () => {
  assert.deepEqual(validateDoor(quizDoor({ worksheet: "Matte", worksheetName: "Haris", envelope: ["A"], envelopeSent: "Brevet kom iväg!" })), []);
  assert.match(validateDoor(quizDoor({ worksheetName: "" })).join(), /worksheetName must be/);
});

test("a task may be a letter on the parchment with an address and a sent message", () => {
  assert.deepEqual(validateDoor(quizDoor({ letterAddress: ["Till Tomten", "Nordpolen"], letterSent: "Kom iväg!" })), []);
  assert.match(validateDoor(quizDoor({ letterAddress: [] })).join(), /letterAddress must be/);
  assert.match(validateDoor(quizDoor({ letterSent: "" })).join(), /letterSent must be/);
});

test("a door may show its tasks one per page, each with its own page title", () => {
  assert.deepEqual(validateDoor({ ...quizDoor({ pageTitle: "Recept 1" }), paged: true }), []);
  assert.match(validateDoor({ ...quizDoor(), paged: "yes" }).join(), /paged must be/);
  assert.match(validateDoor(quizDoor({ pageTitle: "" })).join(), /pageTitle must be/);
});

test("the paged flag is kept in the uploaded door document", () => {
  assert.equal(toDoorDocument({ ...quizDoor(), paged: true }).paged, true);
  assert.equal("paged" in toDoorDocument(quizDoor()), false);
});

test("ordering tasks list pictures in order and may require another task", () => {
  const item = (name) => ({ name, image: `images/p/${name}.svg` });
  const naming = { id: "namn", type: "quiz", question: "?", answers: ["a"] };
  const ordering = (extra) => ({ id: "ordning", type: "ordering", items: [item("a"), item("b")], ...extra });
  assert.deepEqual(validateDoor({ door: 6, tasks: [naming, ordering({ requires: "namn", anchor: { image: "images/p/sol.svg" } })] }), []);
  assert.equal(validateDoor({ door: 6, tasks: [ordering({ items: [item("a")] })] }).length, 1);
  assert.equal(validateDoor({ door: 6, tasks: [naming, ordering({ requires: "saknas" })] }).length, 1);
});

test("crafting tasks need pictured ingredients, a result and a pattern of their ids", () => {
  const plank = { id: "plank", name: "Plankor", image: "images/mc/plank.svg" };
  const task = (extra) => ({ id: "c", type: "crafting", ingredients: [plank], result: { name: "Bänk", image: "images/mc/bank.svg" }, pattern: [["plank", "plank"], ["plank", "plank"]], ...extra });
  assert.deepEqual(validateDoor({ door: 1, tasks: [task()] }), []);
  assert.equal(validateDoor({ door: 1, tasks: [task({ pattern: [["stick"]] })] }).length, 1);
  assert.equal(validateDoor({ door: 1, tasks: [task({ pattern: [[null]] })] }).length, 1);
  assert.equal(validateDoor({ door: 1, tasks: [task({ result: { name: "Bänk" } })] }).length, 1);
});

test("pick tasks need text cards with at least one right one", () => {
  const pick = (options) => ({ door: 1, tasks: [{ id: "p", type: "pick", question: "Vilka?", options }] });
  assert.deepEqual(validateDoor(pick([{ text: "A", correct: true }, { text: "B" }])), []);
  assert.equal(validateDoor(pick([{ text: "A" }, { text: "B" }])).length, 1);
  assert.equal(validateDoor(pick([{ text: "A", correct: true }])).length, 1);
});

test("a challenge may carry a recipe with ingredients and steps", () => {
  const bake = (recipe) => ({ door: 5, tasks: [{ id: "b", type: "challenge", description: "Baka", recipe }] });
  assert.deepEqual(validateDoor(bake({ ingredients: ["3 ägg"], steps: ["Knäck i 3 ägg."] })), []);
  assert.equal(validateDoor(bake({ ingredients: [], steps: ["x"] })).length, 1);
  assert.deepEqual(validateDoor(quizDoor({ recipe: { ingredients: ["2 ägg"], steps: ["Vispa."] } })), []);
});

test("a quiz may show a ticket picture that unlocks with the code", () => {
  assert.deepEqual(validateDoor(quizDoor({ ticket: { image: "images/door-24/biobiljett.webp" } })), []);
  assert.equal(validateDoor(quizDoor({ ticket: { image: "biljett.webp" } })).length, 1);
});

test("a door may give the prize", () => {
  const prize = { image: "images/door-24/cinema-ticket.svg", text: "Grattis!" };
  assert.deepEqual(validateDoor({ ...quizDoor(), reward: { prize } }), []);
  assert.equal(validateDoor({ ...quizDoor(), reward: { prize: { image: "images/x.svg" } } }).length, 1);
});

test("a text side may have a backdrop picture behind it", () => {
  const door = (item) => ({ door: 3, tasks: [{ id: "m", type: "matching", pairs: [{ item, target: { text: "a" } }, { item: { text: "c" }, target: { text: "d" } }] }] });
  assert.deepEqual(validateDoor(door({ text: "Mending", backdrop: "images/door-1/enchanted-book.svg" })), []);
  assert.equal(validateDoor(door({ text: "Mending", backdrop: "book.svg" })).length, 1);
});

test("a hotspot needs a picture, a prompt and an area inside the picture", () => {
  const hotspotDoor = (overrides) => ({ door: 8, tasks: [{ id: "h", type: "hotspot", picture: "images/door-8/hogwarts.webp", prompt: "Tryck på tornet", area: { x: 60, y: 10, width: 10, height: 30 }, ...overrides }] });
  assert.deepEqual(validateDoor(hotspotDoor({})), []);
  assert.deepEqual(validateDoor(hotspotDoor({ alt: "Hogwarts" })), []);
  assert.match(validateDoor(hotspotDoor({ picture: "hogwarts.webp" })).join(), /picture must be/);
  assert.match(validateDoor(hotspotDoor({ prompt: "" })).join(), /prompt must be/);
  assert.match(validateDoor(hotspotDoor({ area: { x: 60, y: 10 } })).join(), /area needs/);
  assert.match(validateDoor(hotspotDoor({ area: { x: 95, y: 10, width: 10, height: 30 } })).join(), /stay inside/);
  const hats = [{ x: 10, y: 10, width: 5, height: 5 }, { x: 50, y: 50, width: 10, height: 10 }];
  assert.deepEqual(validateDoor(hotspotDoor({ area: undefined, areas: hats })), []);
  assert.match(validateDoor(hotspotDoor({ area: undefined, areas: [] })).join(), /areas must be/);
  assert.deepEqual(validateDoor(hotspotDoor({ captionAt: "bottom-left" })), []);
  assert.match(validateDoor(hotspotDoor({ captionAt: "top" })).join(), /captionAt must be/);
  assert.match(validateDoor(hotspotDoor({ area: undefined, areas: [hats[0], { x: 1 }] })).join(), /areas\[1\]: area needs/);
});

test("a quiz time range needs HH:MM times with from before to", () => {
  const timeDoor = (timeRange) => ({ door: 2, tasks: [{ id: "t", type: "quiz", question: "När?", answers: ["01:30"], timeRange }] });
  assert.deepEqual(validateDoor(timeDoor({ from: "01:15", to: "01:45" })), []);
  assert.match(validateDoor(timeDoor({ from: "1:15", to: "01:45" })).join(), /timeRange must be/);
  assert.match(validateDoor(timeDoor({ from: "02:00", to: "01:00" })).join(), /timeRange must be/);
});

test("a word search needs equal rows of letters and words that are in the grid", () => {
  const door = (overrides) => ({ door: 21, tasks: [{ id: "w", type: "wordsearch", rows: ["GTAX", "XMUX"], words: ["GTA", "Mu"], ...overrides }] });
  assert.deepEqual(validateDoor(door({})), []);
  assert.match(validateDoor(door({ rows: ["GTAX", "XMU"] })).join(), /rows must be/);
  assert.match(validateDoor(door({ rows: ["GTA1", "XMUX"] })).join(), /rows must be/);
  assert.match(validateDoor(door({ words: [] })).join(), /words must be/);
  assert.match(validateDoor(door({ words: ["GTA", "Teemo"] })).join(), /"Teemo" is not in the grid/);
});

test("a pick task may have a hint", () => {
  const door = (overrides) => ({ door: 8, tasks: [{ id: "p", type: "pick", options: [{ text: "A", correct: true }, { text: "B" }], ...overrides }] });
  assert.deepEqual(validateDoor(door({ hint: "Tänk på julen." })), []);
  assert.match(validateDoor(door({ hint: "" })).join(), /hint must be/);
});

test("a matching pair hint is true or false", () => {
  const pairs = [{ item: { text: "A" }, target: { text: "1" } }, { item: { text: "B" }, target: { text: "2" } }];
  const hintDoor = (pairHint) => ({ door: 7, tasks: [{ id: "m", type: "matching", pairs, pairHint }] });
  assert.deepEqual(validateDoor(hintDoor(true)), []);
  assert.match(validateDoor(hintDoor("ja")).join(), /pairHint must be/);
});

test("a crossword clue may have a tip, which must be text", () => {
  const clue = { number: 1, direction: "across", row: 0, col: 0, text: "Högtid" };
  assert.deepEqual(validateDoor(crosswordDoor(["JUL", "A#U", "GÅS"], [{ ...clue, hint: "Firas i december" }])), []);
  assert.match(validateDoor(crosswordDoor(["JUL", "A#U", "GÅS"], [{ ...clue, hint: "" }])).join(), /hint/);
});

test("tiles may hide their atomic masses until the hint is used", () => {
  assert.deepEqual(validateDoor(quizDoor({ tiles: [6, 1], hint: "Periodiska systemet", hideMass: true })), []);
  assert.match(validateDoor(quizDoor({ tiles: [6, 1], hint: "x", hideMass: "ja" })).join(), /hideMass must be true or false/);
  assert.deepEqual(validateDoor(quizDoor({ tiles: [6, 1], hideMass: true })), []);
  assert.match(validateDoor(quizDoor({ hideMass: true })).join(), /hideMass needs tiles/);
});

test("a quiz may have a piano melody and several hints", () => {
  const piano = { tempo: 134, notes: [{ note: "F5", beats: 0.5 }, { note: "E5", beats: 1 }] };
  assert.deepEqual(validateDoor(quizDoor({ piano, hints: ["Katy Perry", "The One…"] })), []);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 134, notes: [{ note: "C#5", beats: 1 }] } })).join(), /piano/);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 0, notes: [{ note: "F5", beats: 1 }] } })).join(), /piano/);
  assert.match(validateDoor(quizDoor({ hints: [] })).join(), /hints/);
  assert.match(validateDoor(quizDoor({ hints: ["a"], hint: "b" })).join(), /hints/);
});

test("a piano song may use the low notes but at most nine different ones (#361)", () => {
  const song = (names) => ({ tempo: 120, notes: names.map((note) => ({ note, beats: 1 })) });
  assert.deepEqual(validateDoor(quizDoor({ piano: song(["D4", "E4", "F4"]) })), []);
  assert.deepEqual(validateDoor(quizDoor({ piano: song(["B5", "C6"]) })), []);
  assert.match(validateDoor(quizDoor({ piano: song(["C4"]) })).join(), /piano/);
  const ten = ["D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5", "E5", "F5"];
  assert.match(validateDoor(quizDoor({ piano: song(ten) })).join(), /piano/);
});

test("a piano melody may have rests but needs at least one note", () => {
  const note = { note: "F5", beats: 1 };
  assert.deepEqual(validateDoor(quizDoor({ piano: { tempo: 120, notes: [note, { rest: 1.5 }, note] } })), []);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 120, notes: [{ rest: 1 }] } })).join(), /piano/);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 120, notes: [note, { rest: 0 }] } })).join(), /piano/);
});

test("a piano melody may have chords under it", () => {
  const notes = [{ note: "F5", beats: 1 }];
  assert.deepEqual(validateDoor(quizDoor({ piano: { tempo: 120, notes, chords: [{ chord: "Am", beats: 4 }] } })), []);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 120, notes, chords: [{ chord: "H7", beats: 4 }] } })).join(), /chords/);
});

test("a piano song may be made of chords, but not mixed with notes", () => {
  assert.deepEqual(validateDoor(quizDoor({ piano: { tempo: 90, notes: [{ chord: "F", beats: 2 }, { rest: 1 }] } })), []);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 90, notes: [{ chord: "F", beats: 2 }, { note: "F5", beats: 1 }] } })).join(), /piano/);
  assert.match(validateDoor(quizDoor({ piano: { tempo: 90, notes: [{ chord: "H7", beats: 2 }] } })).join(), /piano/);
});

test("a walkable map needs its map, its walk mask and a start point", () => {
  const walkmap = { id: "karta", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [427, 333] };
  assert.deepEqual(validateDoor({ door: 10, tasks: [walkmap] }), []);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, start: [1.5, 2] }] }).join(), /start must be/);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, walk: "map.png" }] }).join(), /walk must be/);
});

test("walkable map places need an id, a kind, a message and a position", () => {
  const walkmap = { id: "karta", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 1] };
  const pizza = { id: "pizza", kind: "food", x: 10, y: 20, message: "mmmm vit pizza" };
  assert.deepEqual(validateDoor({ door: 10, tasks: [{ ...walkmap, places: [pizza] }] }), []);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, places: [{ ...pizza, kind: "drink" }] }] }).join(), /place pizza needs/);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, places: [{ ...pizza, kind: "dessert" }] }] }).join(), /at least one food/);
});

test("walkable map places may be a pickup or a treat and carry a hint (#344)", () => {
  const walkmap = { id: "karta", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 1] };
  const places = [
    { id: "pizza", kind: "food", x: 10, y: 20, message: "mmmm vit pizza", hint: "honung" },
    { id: "sturegatan", kind: "pickup", x: 1, y: 2, message: "Du har hämtat Ellen" },
    { id: "annie", kind: "treat", x: 3, y: 4, message: "Du tog chokladbollen" },
  ];
  assert.deepEqual(validateDoor({ door: 10, tasks: [{ ...walkmap, places }] }), []);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, places: [{ ...places[0], hint: "" }] }] }).join(), /place pizza needs/);
});

test("a pickup may carry a return message (#353)", () => {
  const walkmap = { id: "karta", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 1] };
  const pizza = { id: "pizza", kind: "food", x: 10, y: 20, message: "Mmmm, vit pizza!" };
  const ellen = { id: "sturegatan", kind: "pickup", x: 1, y: 2, message: "Du har hämtat Ellen", returnMessage: "Du har lämnat tillbaka Ellen." };
  assert.deepEqual(validateDoor({ door: 10, tasks: [{ ...walkmap, places: [pizza, ellen] }] }), []);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, places: [pizza, { ...ellen, returnMessage: "" }] }] }).join(), /place sturegatan needs/);
});

test("a walkable map's milestones list texts for its milestones (#355)", () => {
  const walkmap = { id: "karta", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 1] };
  const places = [{ id: "pizza", kind: "food", x: 10, y: 20, message: "Mmmm, vit pizza!" }];
  const milestones = { pickup: ["HUNGRI HUNGRI", "Stå stilla i två sekunder för att äta."], return: ["Sno en."] };
  assert.deepEqual(validateDoor({ door: 10, tasks: [{ ...walkmap, places, milestones }] }), []);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, places, milestones: { later: ["x"] } }] }).join(), /milestones must/);
  assert.match(validateDoor({ door: 10, tasks: [{ ...walkmap, places, milestones: { food: [""] } }] }).join(), /milestones must/);
});

const murdokuTask = (overrides = {}) => ({
  id: "m",
  type: "murdoku",
  rooms: ["AAB", "ABB", "CCC"],
  roomNames: { A: "Köket", B: "Hallen", C: "Trädgården" },
  objects: [{ cell: [0, 0], name: "Spis", icon: "x", blocks: true }],
  items: [{ cell: [0, 2], name: "Degen", icon: "z", question: "Vem tog degen?", culprit: "Ellen" }],
  people: [{ name: "Ellen", image: "images/e.webp" }, { name: "Haris", image: "images/h.webp" }, { name: "Findus", image: "images/f.webp" }],
  clues: ["Haris var i köket."],
  solution: { Ellen: [1, 2], Haris: [0, 1], Findus: [2, 0] },
  ...overrides,
});
const murdokuDoor = (overrides) => ({ door: 18, tasks: [murdokuTask(overrides)] });

test("a murdoku needs a square board of rooms, one person per row and column, and a culprit alone with the item (#365)", () => {
  assert.deepEqual(validateDoor(murdokuDoor()), []);
  assert.match(validateDoor(murdokuDoor({ rooms: ["AAB", "AB", "CCC"] })).join(), /rooms/);
  assert.match(validateDoor(murdokuDoor({ roomNames: { A: "Köket", B: "Hallen" } })).join(), /roomNames/);
  assert.match(validateDoor(murdokuDoor({ solution: { Ellen: [1, 2], Haris: [1, 0], Findus: [2, 0] } })).join(), /row and column/);
  assert.match(validateDoor(murdokuDoor({ solution: { Ellen: [1, 2], Haris: [0, 0], Findus: [2, 1] } })).join(), /blocked/);
  assert.match(validateDoor(murdokuDoor({ solution: { Ellen: [1, 2], Haris: [0, 1] } })).join(), /solution/);
  const twoInHallen = { Ellen: [1, 2], Haris: [0, 1], Findus: [2, 0] };
  assert.match(validateDoor(murdokuDoor({ solution: twoInHallen, items: [{ cell: [0, 2], name: "Degen", icon: "z", question: "Vem?", culprit: "Haris" }] })).join(), /alone/);
  assert.match(validateDoor(murdokuDoor({ clues: [] })).join(), /clues/);
});

test("a misleading murdoku item may point away from its culprit, and an item may carry a reveal text (#375)", () => {
  const twoInHallen = { Ellen: [1, 2], Haris: [0, 1], Findus: [2, 0] };
  const crumbs = { cell: [0, 2], name: "Smulor", icon: "z", question: "Vem?", culprit: "Haris", misleading: true, reveal: "Det var Haris!" };
  assert.deepEqual(validateDoor(murdokuDoor({ solution: twoInHallen, items: [crumbs] })), []);
  assert.match(validateDoor(murdokuDoor({ items: [{ ...crumbs, misleading: "ja" }] })).join(), /misleading/);
  assert.match(validateDoor(murdokuDoor({ items: [{ ...crumbs, reveal: "" }] })).join(), /reveal/);
});

test("a murdoku may list rules, give items a picture instead of an icon and name a floor per room (#367)", () => {
  const crumbs = { cell: [0, 2], name: "Smulor", image: "images/door-18/smulor.webp", question: "Vem?", culprit: "Ellen" };
  assert.deepEqual(validateDoor(murdokuDoor({ rules: ["En per rad."], items: [crumbs], floors: { A: "kakel", B: "parkett", C: "gras" } })), []);
  assert.match(validateDoor(murdokuDoor({ rules: [] })).join(), /rules/);
  assert.match(validateDoor(murdokuDoor({ items: [{ ...crumbs, image: "smulor.webp" }] })).join(), /icon/);
  assert.match(validateDoor(murdokuDoor({ floors: { A: "lava" } })).join(), /floors/);
});

test("a sneak mission may open with Haris's thought (#421)", () => {
  const sneak = (value) => ({ door: 24, tasks: [{ id: "k", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 2], sneak: value }] });
  const base = { bikes: [[5, 6]], walkers: [{ route: [[0, 0], [10, 0]] }] };
  assert.deepEqual(validateDoor(sneak({ ...base, intro: "Nu kör vi." })), []);
  assert.match(validateDoor(sneak({ ...base, intro: "" })).join(), /sneak.intro/);
});

test("a sneak mission may have an ending with home, the shop and a letter (#423)", () => {
  const sneak = (value) => ({ door: 24, tasks: [{ id: "k", type: "walkmap", map: "images/door-17/map.png", walk: "images/door-17/walk.png", start: [1, 2], sneak: value }] });
  const base = { bikes: [[5, 6]], walkers: [{ route: [[0, 0], [10, 0]] }] };
  const ending = { home: [1, 2], shop: { at: [9, 9], says: "Tack!" }, letter: { at: [1, 3], text: "Brev", image: "images/door-24/biobiljett.webp" } };
  assert.deepEqual(validateDoor(sneak({ ...base, ending })), []);
  assert.match(validateDoor(sneak({ ...base, ending: { ...ending, shop: { at: [9, 9] } } })).join(), /sneak.ending/);
});
