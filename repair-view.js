/**
 * The bike repair lesson at Torpas Cykelverkstad: pry the tyre off, find the hole by the bubbles in a tub of
 * water, sand round it, glue, put the patch on and pump the tube up into the green zone.
 */
import { PRESSURE_RANGE, STEPS, TYRE_PRIES, foundHole, holeAt, nextStep, pressureAfter, pumpResult, sanded } from "./lib/repair.js";

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 300;
const HOLE = { x: 150, y: 80 };
const NEAR_HOLE = 45;
const GLUE_DRY_MS = 1500;
const PATCH_SETTLE_MS = 700;
const PUMP_TICK_MS = 50;

const INSTRUCTIONS = {
  tyre: `Bänd loss däcket: tryck på däcket ${TYRE_PRIES} gånger.`,
  hole: "Slangen ligger i vatten. Tryck där bubblorna kommer upp, där är hålet.",
  sand: "Slipa runt hålet: dra fingret fram och tillbaka över slangen.",
  glue: "Stryk på lim: tryck på hålet.",
  patch: "Tryck på lappen och sedan på hålet.",
  pump: "Håll in Pumpa och släpp när visaren är i det gröna.",
};

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function shape(tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

/** A tap or pointer position in scene units. */
function scenePoint(scene, event) {
  const box = scene.getBoundingClientRect();
  const scale = WIDTH / box.width;
  return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
}

const nearHole = (point) => Math.hypot(point.x - HOLE.x, point.y - HOLE.y) <= NEAR_HOLE;

function wheel(scene, tyreShift = 0) {
  scene.append(shape("circle", { cx: 150, cy: 80, r: 52, fill: "none", stroke: "#9a9a9a", "stroke-width": 3 }));
  for (let spoke = 0; spoke < 8; spoke += 1) {
    const angle = (spoke * Math.PI) / 4;
    scene.append(shape("line", { x1: 150, y1: 80, x2: 150 + 50 * Math.cos(angle), y2: 80 + 50 * Math.sin(angle), stroke: "#b5b5b5", "stroke-width": 1.5 }));
  }
  scene.append(shape("circle", { cx: 150, cy: 80, r: 5, fill: "#555" }));
  const tyre = shape("circle", { cx: 150, cy: 80 - tyreShift, r: 60, fill: "none", stroke: "#222", "stroke-width": 12 });
  scene.append(tyre);
  return tyre;
}

/** A close-up of the tube with its hole, as the sanding, glue and patch steps see it. */
function tubeCloseUp(lesson, scene) {
  scene.append(shape("rect", { x: 0, y: 55, width: WIDTH, height: 50, rx: 18, fill: "#2b2b2b" }));
  lesson.sandMark = shape("ellipse", { cx: HOLE.x, cy: HOLE.y, rx: 42, ry: 20, fill: "#8a8a8a", opacity: sanded(lesson.sandDistance) });
  scene.append(lesson.sandMark, shape("ellipse", { cx: HOLE.x, cy: HOLE.y, rx: 4, ry: 2.5, fill: "#000" }));
}

function drawTyre(lesson, scene) {
  const tyre = wheel(scene, lesson.pries * 8);
  tyre.setAttribute("opacity", String(1 - lesson.pries / (TYRE_PRIES + 1)));
  scene.append(shape("rect", { x: 140, y: 6 - lesson.pries * 3, width: 8, height: 26, rx: 2, fill: "#f2c14e", transform: `rotate(-25 144 19)` }));
}

function drawHole(lesson, scene) {
  scene.append(shape("rect", { x: 15, y: 35, width: 270, height: 115, rx: 10, fill: "#4a86c5" }));
  scene.append(shape("rect", { x: 30, y: 84, width: 240, height: 18, rx: 9, fill: "#2b2b2b" }));
  for (let bubble = 0; bubble < 4; bubble += 1) {
    const dot = shape("circle", { cx: lesson.holeX + (bubble % 2 ? 3 : -3), cy: 80, r: 3 + (bubble % 3), fill: "rgba(255, 255, 255, 0.8)", class: "walkmap-repair-bubble" });
    dot.style.animationDelay = `${bubble * 0.35}s`;
    scene.append(dot);
  }
}

function drawGlue(lesson, scene) {
  tubeCloseUp(lesson, scene);
  if (lesson.glued) scene.append(shape("ellipse", { cx: HOLE.x, cy: HOLE.y, rx: 30, ry: 14, fill: "rgba(240, 230, 170, 0.75)" }));
}

function drawPatch(lesson, scene) {
  tubeCloseUp(lesson, scene);
  scene.append(shape("ellipse", { cx: HOLE.x, cy: HOLE.y, rx: 30, ry: 14, fill: "rgba(240, 230, 170, 0.75)" }));
  const [x, y] = lesson.patched ? [HOLE.x - 22, HOLE.y - 16] : [240, 12];
  const stroke = lesson.patchPicked ? "#ffffff" : "#7a3d14";
  scene.append(shape("rect", { x, y, width: 44, height: 32, rx: 6, fill: "#e07b39", stroke, "stroke-width": lesson.patchPicked ? 3 : 1.5 }));
}

const DRAW = {
  tyre: drawTyre,
  hole: drawHole,
  sand: tubeCloseUp,
  glue: drawGlue,
  patch: drawPatch,
  pump: (lesson, scene) => wheel(scene),
};

function render(lesson) {
  lesson.scene.replaceChildren();
  DRAW[lesson.step](lesson, lesson.scene);
  lesson.instruction.textContent = INSTRUCTIONS[lesson.step];
  lesson.counter.textContent = `Steg ${STEPS.indexOf(lesson.step) + 1} av ${STEPS.length}`;
  lesson.pump.hidden = lesson.step !== "pump";
}

function say(lesson, text) {
  lesson.feedback.textContent = text;
}

function advance(lesson) {
  const step = nextStep(lesson.step);
  say(lesson, "");
  if (!step) return finish(lesson);
  lesson.step = step;
  render(lesson);
}

function finish(lesson) {
  lesson.panel.replaceChildren(
    element("h3", "walkmap-repair-title", "Snyggt jobbat!"),
    element("p", "walkmap-repair-instruction", "Nu kan du laga en punktering. Cykelverkstaden kommer att behöva dig."),
  );
  const done = Object.assign(element("button", "walkmap-letter-close", "Klar"), { type: "button" });
  done.addEventListener("click", () => (lesson.panel.remove(), lesson.onDone()));
  lesson.panel.append(done);
  done.focus();
}

function tapTyre(lesson) {
  lesson.pries += 1;
  if (lesson.pries >= TYRE_PRIES) return advance(lesson);
  render(lesson);
}

function tapTub(lesson, point) {
  if (!foundHole(lesson.holeX, point.x)) return say(lesson, "Inga bubblor där. Titta noga!");
  say(lesson, "Där är hålet!");
  setTimeout(() => advance(lesson), PATCH_SETTLE_MS);
}

function tapGlue(lesson, point) {
  if (lesson.glued || !nearHole(point)) return;
  lesson.glued = true;
  render(lesson);
  say(lesson, "Låt limmet torka lite …");
  setTimeout(() => advance(lesson), GLUE_DRY_MS);
}

function tapPatch(lesson, point) {
  if (lesson.patched) return;
  if (!lesson.patchPicked) lesson.patchPicked = point.x > 220 && point.y < 60;
  else if (nearHole(point)) lesson.patched = true;
  render(lesson);
  if (lesson.patched) setTimeout(() => advance(lesson), PATCH_SETTLE_MS);
}

const TAPS = { tyre: tapTyre, hole: tapTub, glue: tapGlue, patch: tapPatch };

/** Rubbing back and forth on the tube while the finger is down sands it. */
function rub(lesson, event) {
  if (lesson.step !== "sand" || !lesson.rubbing) return;
  const point = scenePoint(lesson.scene, event);
  if (lesson.lastRub) lesson.sandDistance += Math.hypot(point.x - lesson.lastRub.x, point.y - lesson.lastRub.y);
  lesson.lastRub = point;
  lesson.sandMark.setAttribute("opacity", String(sanded(lesson.sandDistance)));
  say(lesson, `Slipat: ${Math.round(sanded(lesson.sandDistance) * 100)} %`);
  if (sanded(lesson.sandDistance) === 1) (lesson.rubbing = false), advance(lesson);
}

function addSceneInput(lesson) {
  const scene = lesson.scene;
  scene.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    lesson.rubbing = true;
    lesson.lastRub = null;
    TAPS[lesson.step]?.(lesson, scenePoint(scene, event));
  });
  scene.addEventListener("pointermove", (event) => rub(lesson, event));
  ["pointerup", "pointercancel"].forEach((type) => scene.addEventListener(type, () => (lesson.rubbing = false)));
}

function showPressure(lesson) {
  lesson.needle.style.left = `${Math.min(lesson.pressure, 100)}%`;
}

function pumpTick(lesson) {
  lesson.pressure = pressureAfter(lesson.pressure, PUMP_TICK_MS / 1000);
  showPressure(lesson);
  if (pumpResult(lesson.pressure) !== "burst") return;
  stopPumping(lesson);
  lesson.pressure = 0;
  showPressure(lesson);
  say(lesson, "Pang! Slangen sprack. Pumpa igen och släpp i det gröna.");
}

function stopPumping(lesson) {
  clearInterval(lesson.pumpTimer);
  lesson.pumpTimer = null;
}

function letGo(lesson) {
  if (!lesson.pumpTimer) return;
  stopPumping(lesson);
  if (pumpResult(lesson.pressure) === "ok") return advance(lesson);
  say(lesson, "För lite luft. Pumpa lite till.");
}

/** The pump button and its gauge, with the green zone where letting go is just right. */
function pumpControls(lesson) {
  lesson.pump = element("div", "walkmap-repair-pump");
  const gauge = element("div", "walkmap-repair-gauge");
  const zone = element("span", "walkmap-repair-zone");
  Object.assign(zone.style, { left: `${PRESSURE_RANGE[0]}%`, width: `${PRESSURE_RANGE[1] - PRESSURE_RANGE[0]}%` });
  lesson.needle = element("span", "walkmap-repair-needle");
  gauge.append(zone, lesson.needle);
  const button = Object.assign(element("button", "walkmap-repair-pump-button", "Pumpa"), { type: "button" });
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (!lesson.pumpTimer) lesson.pumpTimer = setInterval(() => pumpTick(lesson), PUMP_TICK_MS);
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach((type) => button.addEventListener(type, () => letGo(lesson)));
  lesson.pump.append(gauge, button);
  return lesson.pump;
}

function closeButton(lesson) {
  const close = Object.assign(element("button", "walkmap-repair-leave", "Stäng"), { type: "button" });
  close.addEventListener("click", () => (stopPumping(lesson), lesson.panel.remove(), lesson.onClose()));
  return close;
}

/**
 * Opens the lesson over the map. options: { host (where the panel goes), onDone() when the bike is mended,
 * onClose() when it is put away before that }.
 */
export function openRepair({ host, onDone, onClose = () => {} }) {
  const lesson = { step: STEPS[0], pries: 0, holeX: holeAt(Math.random), sandDistance: 0, pressure: 0, onDone, onClose };
  lesson.panel = element("div", "walkmap-repair");
  lesson.panel.setAttribute("role", "dialog");
  lesson.panel.addEventListener("pointerdown", (event) => event.stopPropagation());
  lesson.counter = element("p", "walkmap-repair-counter");
  lesson.instruction = element("p", "walkmap-repair-instruction");
  lesson.scene = shape("svg", { viewBox: `0 0 ${WIDTH} 160`, class: "walkmap-repair-scene" });
  lesson.feedback = element("p", "walkmap-repair-feedback");
  lesson.feedback.setAttribute("role", "status");
  const title = element("h3", "walkmap-repair-title", "Lär dig laga en punktering");
  lesson.panel.append(title, lesson.counter, lesson.instruction, lesson.scene, pumpControls(lesson), lesson.feedback, closeButton(lesson));
  addSceneInput(lesson);
  render(lesson);
  host.append(lesson.panel);
  return lesson.panel;
}
