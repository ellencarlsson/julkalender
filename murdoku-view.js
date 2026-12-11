/**
 * Murdoku task: tap a person, then a square, to place them on the board of rooms (tap a placed person to
 * pick them up again). Kolla checks the board; once it is right, each question asks who did it.
 */
import { decodePlacement, encodePlacement, isBlocked, itemAt, objectAt, personAt, placementProblem, roomAt, roomEdges, roomLabelCells } from "./lib/murdoku.js";
import { CHALLENGE_DONE_LABEL } from "./lib/progress.js";
import { doneState, paragraph } from "./task-ui.js";

const SAVE_DELAY_MS = 400;
const PROBLEMS = {
  missing: "Ställ ut alla först.",
  clash: "Två står på samma rad eller i samma kolumn.",
  wrong: "Något stämmer inte med ledtrådarna. Försök igen!",
};
const RIGHT_BOARD = "Rätt! Nu vet du var alla var.";

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function portrait(person) {
  const picture = Object.assign(element("img", "mdk-portrait"), { src: person.image, alt: person.name, draggable: false });
  return picture;
}

const personByName = (task, name) => task.people.find((person) => person.name === name);

/** A square's furniture or item as its picture or icon, with the name on hover. */
function squareThing(thing, className) {
  const picture = thing.image ? Object.assign(element("img", `${className} mdk-thing-image`), { src: thing.image, alt: "" }) : element("span", className, thing.icon);
  picture.title = thing.name;
  picture.setAttribute("aria-hidden", "true");
  return picture;
}

function squareLabel(ctx, cell) {
  const parts = [ctx.task.roomNames[roomAt(ctx.task, cell)]];
  const thing = itemAt(ctx.task, cell) ?? objectAt(ctx.task, cell);
  if (thing) parts.push(thing.name);
  const name = personAt(ctx.placement, cell);
  if (name) parts.push(name);
  return `Rad ${cell[0] + 1}, kolumn ${cell[1] + 1}: ${parts.join(", ")}`;
}

function squareClasses(ctx, cell) {
  const edges = roomEdges(ctx.task, cell);
  const sides = Object.keys(edges).filter((side) => edges[side]).map((side) => `mdk-edge-${side}`);
  const letter = roomAt(ctx.task, cell);
  const room = `mdk-room-${Object.keys(ctx.task.roomNames).indexOf(letter) % 6}`;
  const floor = ctx.task.floors?.[letter];
  return ["mdk-square", room, ...(floor ? [`mdk-floor-${floor}`] : []), ...sides, ...(isBlocked(ctx.task, cell) ? ["mdk-square--blocked"] : [])].join(" ");
}

function drawSquare(ctx, cell) {
  const square = element("button", squareClasses(ctx, cell));
  square.type = "button";
  const label = ctx.labels.get(`${cell}`);
  if (label) square.append(element("span", "mdk-room-name", ctx.task.roomNames[label]));
  const thing = itemAt(ctx.task, cell);
  const object = objectAt(ctx.task, cell);
  if (object) square.append(squareThing(object, "mdk-object"));
  if (thing) square.append(squareThing(thing, "mdk-item"));
  const name = personAt(ctx.placement, cell);
  if (name) square.append(portrait(personByName(ctx.task, name)));
  square.setAttribute("aria-label", squareLabel(ctx, cell));
  square.disabled = ctx.locked;
  square.addEventListener("click", () => tapSquare(ctx, cell));
  return square;
}

function drawBoard(ctx) {
  const size = ctx.task.rooms.length;
  ctx.board.style.setProperty("--mdk-size", size);
  const squares = [];
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) squares.push(drawSquare(ctx, [row, column]));
  ctx.board.replaceChildren(...squares);
}

function trayButton(ctx, person) {
  const button = element("button", "mdk-person");
  button.type = "button";
  button.setAttribute("aria-pressed", String(ctx.selected === person.name));
  button.append(portrait(person), element("span", "mdk-person-name", person.name));
  button.addEventListener("click", () => select(ctx, ctx.selected === person.name ? null : person.name));
  return button;
}

function drawTray(ctx) {
  const waiting = ctx.task.people.filter((person) => !ctx.placement.has(person.name));
  ctx.tray.replaceChildren(...waiting.map((person) => trayButton(ctx, person)));
  ctx.tray.hidden = ctx.locked || waiting.length === 0;
}

function redraw(ctx) {
  drawBoard(ctx);
  drawTray(ctx);
}

function select(ctx, name) {
  ctx.selected = name;
  ctx.status.textContent = name ? `Tryck på rutan där ${name} stod.` : "";
  redraw(ctx);
}

function save(ctx) {
  clearTimeout(ctx.saveTimer);
  ctx.saveTimer = setTimeout(() => ctx.progress.saveCrossword?.(ctx.key, encodePlacement(ctx.placement)), SAVE_DELAY_MS);
}

/** Moves the chosen person to the square; whoever stood there goes back to the people waiting. */
function place(ctx, cell) {
  if (isBlocked(ctx.task, cell)) {
    ctx.status.textContent = "Där kan ingen stå.";
    return;
  }
  const standing = personAt(ctx.placement, cell);
  if (standing) ctx.placement.delete(standing);
  ctx.placement.set(ctx.selected, cell);
  ctx.selected = null;
  ctx.status.textContent = "";
  save(ctx);
  redraw(ctx);
}

function tapSquare(ctx, cell) {
  if (ctx.selected) return place(ctx, cell);
  const standing = personAt(ctx.placement, cell);
  if (!standing) return;
  ctx.placement.delete(standing);
  save(ctx);
  select(ctx, standing);
}

function checkBoard(ctx) {
  const problem = placementProblem(ctx.task, ctx.placement);
  if (problem) {
    ctx.status.textContent = PROBLEMS[problem];
    return;
  }
  ctx.locked = true;
  ctx.selected = null;
  ctx.status.textContent = RIGHT_BOARD;
  ctx.checkButton.remove();
  redraw(ctx);
  ctx.questions.hidden = false;
}

function answerButton(ctx, question, person) {
  const button = element("button", "mdk-answer");
  button.type = "button";
  button.append(portrait(person), element("span", "mdk-person-name", person.name));
  button.addEventListener("click", () => answer(ctx, question, person.name));
  return button;
}

function questionBlock(ctx, item) {
  const block = element("div", "mdk-question");
  const status = paragraph("task-status", "");
  status.setAttribute("role", "status");
  const answers = element("div", "mdk-answers");
  const question = { item, block, status, answers, solved: false };
  answers.append(...ctx.task.people.map((person) => answerButton(ctx, question, person)));
  block.append(element("p", "mdk-question-text", item.question), answers, status);
  ctx.questionStates.push(question);
  return block;
}

function answer(ctx, question, name) {
  if (name !== question.item.culprit) {
    question.status.textContent = `Nej, det var inte ${name}.`;
    return;
  }
  question.solved = true;
  question.answers.replaceWith(element("p", "mdk-culprit", `Det var ${name}!`));
  question.status.remove();
  if (ctx.questionStates.every((state) => state.solved)) finish(ctx);
}

async function finish(ctx) {
  try {
    await ctx.progress.complete(ctx.key);
    ctx.card.classList.add("task--done");
    ctx.status.replaceWith(Object.assign(doneState(ctx.xp && ctx.xp < 100 ? `Löst! +${ctx.xp} XP` : CHALLENGE_DONE_LABEL), { className: "task-done-state task-done-signed match-success" }));
    ctx.card.dispatchEvent(new CustomEvent("task-solved", { bubbles: true }));
  } catch {
    ctx.status.textContent = "Kunde inte spara. Försök igen.";
  }
}

function ruleList(task) {
  if (!task.rules) return [];
  const list = element("ul", "mdk-rules");
  list.append(...task.rules.map((rule) => element("li", "", rule)));
  return [element("h3", "mdk-heading", "Regler"), list];
}

function clueList(task) {
  const list = element("ol", "mdk-clues");
  list.append(...task.clues.map((clue) => element("li", "", clue)));
  return list;
}

function legendLine(title, things) {
  const line = element("p", "mdk-legend");
  line.append(element("strong", "", `${title} `));
  things.forEach((thing, index) => line.append(...(index ? [", "] : []), squareThing(thing, "mdk-legend-icon"), ` ${thing.name}`));
  return line;
}

/** What each icon on the board is: first what takes up its square, then what you can stand on. */
function legend(task) {
  const things = [...new Map([...task.items, ...(task.objects ?? [])].map((thing) => [thing.name, thing])).values()];
  const blocks = (thing) => thing.blocks || task.items.includes(thing);
  const lines = [legendLine("Ingen kan stå på:", things.filter(blocks))];
  const free = things.filter((thing) => !blocks(thing));
  if (free.length) lines.push(legendLine("Man kan stå på:", free));
  const legendBox = element("div", "mdk-legend-box");
  legendBox.append(...lines);
  return legendBox;
}

function solvedView(task) {
  const placement = new Map(Object.entries(task.solution));
  const ctx = { task, placement, locked: true, labels: labelMap(task), board: element("div", "mdk-board"), selected: null };
  drawBoard(ctx);
  const culprits = task.items.map((item) => element("p", "mdk-culprit", `${item.question} Det var ${item.culprit}!`));
  return [ctx.board, ...culprits, doneState(CHALLENGE_DONE_LABEL)];
}

const labelMap = (task) => new Map([...roomLabelCells(task)].map(([room, cell]) => [`${cell}`, room]));

/**
 * Builds a murdoku task.
 *
 * Args:
 *   options: { task, key, progress, card, xp } where task has rooms, roomNames, optional floors and rules, objects, items (each with a
 *     question and culprit), people, clues and solution.
 * Returns:
 *   The elements to append to the card.
 */
export function createMurdoku({ task, key, progress, card, xp }) {
  if (progress.isCompleted(key)) return solvedView(task);
  const placement = decodePlacement(task, progress.crosswordEntries?.(key));
  const ctx = { task, key, progress, card, xp, placement, selected: null, locked: false, labels: labelMap(task), questionStates: [] };
  ctx.board = element("div", "mdk-board");
  ctx.tray = element("div", "mdk-tray");
  ctx.status = paragraph("task-status", "");
  ctx.status.setAttribute("role", "status");
  ctx.checkButton = Object.assign(element("button", "pick-check", "Kolla"), { type: "button" });
  ctx.checkButton.addEventListener("click", () => checkBoard(ctx));
  ctx.questions = element("div", "mdk-questions");
  ctx.questions.append(...task.items.map((item) => questionBlock(ctx, item)));
  ctx.questions.hidden = true;
  if (!placementProblem(task, placement)) checkBoard(ctx);
  else redraw(ctx);
  const check = ctx.locked ? [] : [ctx.checkButton];
  return [...ruleList(task), element("h3", "mdk-heading", "Ledtrådar"), clueList(task), ctx.tray, ctx.board, legend(task), ...check, ctx.status, ctx.questions];
}
