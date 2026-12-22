/**
 * Door 21's letter mission on the walkable map: Haris opens the letter lying at home (tap it, the button or
 * Space/E), walks to the shop it is about and stands still outside it, learns to mend a puncture there, gets a
 * thank-you note, and last walks home, where a thought bubble ends the door.
 */
import { HOME_STEP, LETTER_STEP, REPAIR_STEP, SHOP_STEP, STEP_ORDER, arrivedAtShop, arrivedHome, canOpenLetter, readSteps, repairWaiting, tappedLetter } from "./lib/walkmap-letter.js";
import { openRepair } from "./repair-view.js";
import { standStill } from "./lib/walkmap-quest.js";

const OPEN_KEYS = new Set([" ", "e", "E"]);
const GLOW_SECONDS = 1.2;
// In map pixels; the map is drawn two or so screen pixels per map pixel.
const ENVELOPE_SIZE = 14;
// Wider than the emoji, so the blinking glow shows around it.
const GLOW_RADIUS = 14;
const MESSAGE_SECONDS = 4;
const THOUGHT_SECONDS = 9;
// The bubble sits this many map pixels above Haris's feet, over his head.
const THOUGHT_LIFT = 18;

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function showMessage(mission, text) {
  mission.message.textContent = text;
  mission.message.hidden = false;
  clearTimeout(mission.messageTimer);
  mission.messageTimer = setTimeout(() => (mission.message.hidden = true), MESSAGE_SECONDS * 1000);
}

const CLOSE_LABELS = { letter: "Lägg undan brevet", notice: "Stäng" };

/** The text's paragraphs (split at blank lines); in a letter the first is the greeting and the last the signature. */
function paragraphs(text, kind) {
  const parts = text.split(/\n\s*\n/);
  return parts.map((part, index) => {
    const role = kind !== "letter" ? "" : index === 0 ? " walkmap-letter-greeting" : index === parts.length - 1 && parts.length > 1 ? " walkmap-letter-signature" : "";
    return element("p", `walkmap-letter-text${role}`, part);
  });
}

/**
 * The opened letter, as handwriting on a lined, folded sheet, or the shop's notice on plain paper; mission has
 * field. Sets mission.show(text, kind, afterClose?, image?), which opens it with kind "letter" or "notice" and an
 * optional picture after the text; its button puts it away and then calls afterClose. Returns the sheet.
 */
export function letterSheet(mission) {
  const sheet = Object.assign(element("div", "walkmap-letter"), { hidden: true });
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "false");
  const body = element("div", "walkmap-letter-body");
  const close = Object.assign(element("button", "walkmap-letter-close"), { type: "button" });
  close.addEventListener("click", (event) => {
    event.stopPropagation();
    sheet.hidden = true;
    mission.field.focus();
    const next = mission.afterClose;
    mission.afterClose = null;
    next?.();
  });
  sheet.append(body, close);
  mission.show = (text, kind, afterClose = null, image = null) => {
    mission.afterClose = afterClose;
    sheet.className = `walkmap-letter walkmap-letter--${kind}`;
    body.replaceChildren(...paragraphs(text, kind));
    if (image) body.append(Object.assign(element("img", "walkmap-letter-image"), { src: image, alt: "" }));
    close.textContent = CLOSE_LABELS[kind];
    sheet.hidden = false;
    // A long letter scrolls; it must open at its greeting, not at the button below.
    close.focus({ preventScroll: true });
    sheet.scrollTop = 0;
  };
  return sheet;
}

async function save(mission) {
  await mission.progress.saveCrossword?.(mission.key, mission.steps);
  if (!mission.steps.includes(HOME_STEP) || mission.progress.isCompleted(mission.key)) return;
  await mission.progress.complete(mission.key);
  mission.card.classList.add("task--done");
}

function addStep(mission, step) {
  mission.steps = [...mission.steps, step];
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

const letterRead = (mission) => mission.steps.includes(LETTER_STEP);

/** Haris takes the letter with him once it is read, so it opens only the first time. */
function openLetter(mission) {
  if (letterRead(mission)) return;
  mission.show(mission.letter.text, "letter");
  addStep(mission, LETTER_STEP);
}

/** The repair lesson over the map; mending the bike earns the shop's thank-you note. */
function startRepair(mission) {
  if (mission.repairing) return;
  mission.repairing = true;
  const done = () => {
    mission.repairing = false;
    addStep(mission, REPAIR_STEP);
  };
  openRepair({ onDone: done, onClose: () => (mission.repairing = false) });
}

function thinkAtHome(mission) {
  addStep(mission, HOME_STEP);
  mission.thought.textContent = mission.home.thought;
  mission.thought.hidden = false;
  setTimeout(() => (mission.thought.hidden = true), THOUGHT_SECONDS * 1000);
}

function update(mission, position) {
  mission.openButton.hidden = letterRead(mission) || !canOpenLetter(mission.letter, position);
  mission.repairButton.hidden = mission.repairing || !repairWaiting(mission.shop, mission.steps, position);
  mission.still = standStill(mission.still, position, performance.now());
  if (!mission.still.fire) return;
  if (arrivedHome(mission.home, mission.steps, position)) return thinkAtHome(mission);
  if (!arrivedAtShop(mission.shop, mission.steps, position)) return;
  addStep(mission, SHOP_STEP);
  mission.show(mission.shop.message, "notice", () => startRepair(mission));
}

/** Keeps the thought bubble over Haris's head as the map scrolls; mission has field and thought. */
export function placeThought(mission, camera, haris) {
  if (mission.thought.hidden) return;
  const canvas = mission.field.querySelector("canvas");
  const scale = canvas.clientWidth / canvas.width;
  mission.thought.style.left = `${canvas.offsetLeft + (haris.x - camera.x) * scale}px`;
  mission.thought.style.top = `${canvas.offsetTop + (haris.y - THOUGHT_LIFT - camera.y) * scale}px`;
}

function drawLetter(mission, context, camera) {
  if (!letterRead(mission)) drawEnvelope(context, camera, mission.letter.at);
}

/** An envelope emoji with a soft pulsing glow at a spot on the map. */
export function drawEnvelope(context, camera, at) {
  const [x, y] = [Math.round(at[0] - camera.x), Math.round(at[1] - camera.y)];
  const wave = Math.sin((performance.now() / 1000 / GLOW_SECONDS) * 2 * Math.PI);
  context.fillStyle = `rgba(255, 236, 150, ${0.55 + 0.3 * wave})`;
  context.beginPath();
  context.arc(x, y, GLOW_RADIUS + 2 * wave, 0, 2 * Math.PI);
  context.fill();
  context.font = `${ENVELOPE_SIZE}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  // Colour emoji take their opacity from the fill, so it must not be the glow's see-through yellow.
  context.fillStyle = "#000000";
  context.fillText("✉️", x, y);
}

/** The shop's sign: a small wrench board with its name above, readable from a little way off. */
function drawShop(mission, context, camera) {
  const [x, y] = [Math.round(mission.shop.at[0] - camera.x), Math.round(mission.shop.at[1] - camera.y)];
  context.fillStyle = "#2b2b33";
  context.fillRect(x - 8, y - 14, 16, 10);
  context.fillStyle = "#f2c14e";
  context.fillRect(x - 7, y - 13, 14, 8);
  context.fillStyle = "#2b2b33";
  [[-4, -11], [-3, -10], [-2, -9], [-1, -9], [0, -9], [1, -9], [2, -8], [3, -7], [-4, -9]].forEach(([dx, dy]) => context.fillRect(x + dx, y + dy, 1, 1));
  context.fillRect(x - 1, y - 4, 2, 4);
  context.font = "bold 7px sans-serif";
  context.textAlign = "center";
  context.lineWidth = 2;
  context.strokeStyle = "rgba(20, 20, 30, 0.85)";
  context.strokeText(mission.shop.name, x, y - 17);
  context.fillStyle = "#ffffff";
  context.fillText(mission.shop.name, x, y - 17);
}

/** A tap on the map's canvas, in map pixels. */
function tapSpot(canvas, camera, event) {
  const box = canvas.getBoundingClientRect();
  return { x: camera.x + ((event.clientX - box.left) * canvas.width) / box.width, y: camera.y + ((event.clientY - box.top) * canvas.height) / box.height };
}

function addControls(mission, getPosition) {
  mission.openButton = Object.assign(element("button", "walkmap-knock", "Öppna brevet"), { type: "button", hidden: true });
  mission.openButton.addEventListener("click", () => openLetter(mission));
  mission.repairButton = Object.assign(element("button", "walkmap-knock", "Laga cykeln"), { type: "button", hidden: true });
  mission.repairButton.addEventListener("click", () => startRepair(mission));
  mission.field.addEventListener("keydown", (event) => {
    if (!OPEN_KEYS.has(event.key) || event.repeat || !canOpenLetter(mission.letter, getPosition())) return;
    event.preventDefault();
    openLetter(mission);
  });
  mission.field.addEventListener("click", (event) => {
    const canvas = mission.field.querySelector("canvas");
    if (event.target === canvas && mission.camera && tappedLetter(mission.letter, tapSpot(canvas, mission.camera, event))) openLetter(mission);
  });
}

/**
 * options: { field, task, key, progress, card, getPosition } where task.letter is { at: [x, y], text, intro? },
 * task.shop is { at: [x, y], name, message } and task.home is { at: [x, y], thought }.
 * Returns: { update(position), drawMarks(context, camera) } for the map's game loop.
 */
export function addLetter({ field, task, key, progress, card, getPosition }) {
  const mission = { field, letter: task.letter, shop: task.shop, home: task.home, key, progress, card, still: null };
  mission.steps = progress.isCompleted(key) ? STEP_ORDER : readSteps(progress.crosswordEntries?.(key));
  mission.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  mission.message.setAttribute("role", "status");
  addControls(mission, getPosition);
  mission.thought = Object.assign(element("p", "walkmap-thought"), { hidden: true });
  mission.thought.setAttribute("role", "status");
  field.append(mission.message, mission.openButton, mission.repairButton, mission.thought, letterSheet(mission));
  if (!mission.steps.length && task.letter.intro) showMessage(mission, task.letter.intro);
  return {
    update: (position) => update(mission, position),
    drawMarks(context, camera) {
      mission.camera = camera;
      placeThought(mission, camera, getPosition());
      drawShop(mission, context, camera);
      drawLetter(mission, context, camera);
    },
  };
}
