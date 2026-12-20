/**
 * The bike repair lesson at Torpas Cykelverkstad, done by hand: drag the tyre lever round the rim, spot the hole
 * when the bubbles rise, sand on the hole, hold to spread just enough glue, drag the patch onto the hole and press
 * it, pump against a slow leak and keep the pressure in the green zone, then drag the tyre back on.
 */
import {
  CENTRE, FULL_TURN, GLUE_RANGE, GLUE_RATE, MISSES_ALLOWED, PRESSURE_RANGE, PRESS_SECONDS, PUMP_HOLD_SECONDS, STEPS,
  bubblesShowing, foundHole, glueResult, canTurn, holeAt, nextStep, patchSits, pumped, pumpedEnough, sanded, sandsHole, turnBetween,
} from "./lib/repair.js";

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 300;
const TICK_MS = 50;
const STEP_PAUSE_MS = 700;
const PATCH_SIZE = { width: 44, height: 32 };
const PATCH_START = { x: 262, y: 28 };

const INSTRUCTIONS = {
  tyre: "Bänd loss däcket: sätt fingret på hjulet och dra runt det ett helt varv, som en ratt. Den gröna ringen visar hur långt du har kvar.",
  hole: "Slangen ligger i vatten. Håll utkik efter bubblorna och tryck där de kommer upp.",
  sand: "Slipa runt hålet: gnid fram och tillbaka precis över hålet.",
  glue: "Håll fingret på hålet för att stryka på lim. Släpp när limmet är mellan de streckade ringarna.",
  patch: "Dra lappen till hålet och håll sedan fingret på den för att trycka fast den.",
  pump: "Tryck på Pumpa om och om igen. Luften läcker ut, så håll visaren i det gröna i tre sekunder.",
  refit: "Sätt tillbaka däcket: dra runt hjulet ett helt varv till, tills ringen är full.",
};

const FINISHED = "Nu kan du laga cyklar! Med dig i verkstaden hoppas vi verkligen att vi klarar oss undan konkursen.";

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function shape(tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

/** A pointer position in scene units. */
function scenePoint(scene, event) {
  const box = scene.getBoundingClientRect();
  const scale = WIDTH / box.width;
  return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
}

const say = (lesson, text) => (lesson.feedback.textContent = text);


const PROGRESS_RADIUS = 72;
const PROGRESS_LENGTH = 2 * Math.PI * PROGRESS_RADIUS;

/** The rim and spokes, turned by spin degrees, and the tyre lifted off by tyreOff (0 on, 1 off). */
function wheel(scene, tyreOff, spin = 0) {
  const rim = shape("g", { transform: `rotate(${spin} ${CENTRE.x} ${CENTRE.y})` });
  rim.append(shape("circle", { cx: CENTRE.x, cy: CENTRE.y, r: 52, fill: "none", stroke: "#9a9a9a", "stroke-width": 3 }));
  for (let spoke = 0; spoke < 8; spoke += 1) {
    const angle = (spoke * Math.PI) / 4;
    rim.append(shape("line", { x1: CENTRE.x, y1: CENTRE.y, x2: CENTRE.x + 50 * Math.cos(angle), y2: CENTRE.y + 50 * Math.sin(angle), stroke: "#b5b5b5", "stroke-width": 1.5 }));
  }
  rim.append(shape("circle", { cx: CENTRE.x, cy: CENTRE.y, r: 5, fill: "#555" }), shape("circle", { cx: CENTRE.x, cy: CENTRE.y - 52, r: 3, fill: "#c0392b" }));
  scene.append(rim);
  scene.append(shape("circle", { cx: CENTRE.x, cy: CENTRE.y - tyreOff * 30, r: 60, fill: "none", stroke: "#222", "stroke-width": 12, opacity: 1 - tyreOff * 0.75 }));
}

/** The yellow tyre lever under the finger while it turns, or waiting at the top before that. */
function lever(lesson, scene) {
  const at = lesson.last ?? { x: CENTRE.x, y: CENTRE.y - 60 };
  const angle = Math.atan2(at.y - CENTRE.y, at.x - CENTRE.x);
  const tip = { x: CENTRE.x + 60 * Math.cos(angle), y: CENTRE.y + 60 * Math.sin(angle) };
  scene.append(shape("rect", { x: tip.x - 4, y: tip.y - 14, width: 8, height: 28, rx: 2, fill: "#f2c14e", stroke: "#7a5a12", transform: `rotate(${(angle * 180) / Math.PI + 90} ${tip.x} ${tip.y})` }));
}

/** A ring round the wheel that fills as it turns, so it is clear how far is left. */
function progressRing(scene, share) {
  const ring = { cx: CENTRE.x, cy: CENTRE.y, r: PROGRESS_RADIUS, fill: "none", "stroke-width": 5 };
  scene.append(shape("circle", { ...ring, stroke: "#d8cfb8" }));
  scene.append(shape("circle", { ...ring, stroke: "#8fc27a", "stroke-linecap": "round", "stroke-dasharray": `${share * PROGRESS_LENGTH} ${PROGRESS_LENGTH}`, transform: `rotate(-90 ${CENTRE.x} ${CENTRE.y})` }));
}

function drawTurning(lesson, scene) {
  const share = Math.min(Math.abs(lesson.turned) / FULL_TURN, 1);
  progressRing(scene, share);
  wheel(scene, lesson.step === "tyre" ? share : 1 - share, (lesson.turned * 180) / Math.PI);
  lever(lesson, scene);
}

function drawTub(lesson, scene) {
  scene.append(shape("rect", { x: 15, y: 35, width: 270, height: 115, rx: 10, fill: "#4a86c5" }));
  scene.append(shape("rect", { x: 30, y: 84, width: 240, height: 18, rx: 9, fill: "#2b2b2b" }));
  if (!bubblesShowing(lesson.clock)) return;
  const rise = ((lesson.clock % 1) * 40) % 40;
  [[-3, 0], [3, 9], [-1, 18]].forEach(([dx, dy], index) => {
    scene.append(shape("circle", { cx: lesson.holeX + dx, cy: 80 - ((rise + dy) % 40), r: 2 + index, fill: "rgba(255, 255, 255, 0.85)" }));
  });
}

/** A close-up of the tube with its hole, as sanding, glue and the patch see it. */
function tubeCloseUp(lesson, scene) {
  scene.append(shape("rect", { x: 0, y: 55, width: WIDTH, height: 50, rx: 18, fill: "#2b2b2b" }));
  scene.append(shape("ellipse", { cx: CENTRE.x, cy: CENTRE.y, rx: 42, ry: 20, fill: "#8a8a8a", opacity: sanded(lesson.rubbed) }));
  scene.append(shape("ellipse", { cx: CENTRE.x, cy: CENTRE.y, rx: 4, ry: 2.5, fill: "#000" }));
}

function drawGlue(lesson, scene) {
  tubeCloseUp(lesson, scene);
  GLUE_RANGE.forEach((radius) => scene.append(shape("circle", { cx: CENTRE.x, cy: CENTRE.y, r: radius, fill: "none", stroke: "#f2c14e", "stroke-dasharray": "3 3" })));
  if (lesson.glue > 0) scene.append(shape("circle", { cx: CENTRE.x, cy: CENTRE.y, r: lesson.glue, fill: "rgba(240, 230, 170, 0.7)" }));
}

function drawPatch(lesson, scene) {
  tubeCloseUp(lesson, scene);
  scene.append(shape("circle", { cx: CENTRE.x, cy: CENTRE.y, r: lesson.glue, fill: "rgba(240, 230, 170, 0.7)" }));
  const pressed = Math.min(lesson.pressed / PRESS_SECONDS, 1);
  const { x, y } = lesson.patch;
  scene.append(shape("rect", { x: x - PATCH_SIZE.width / 2, y: y - PATCH_SIZE.height / 2, ...PATCH_SIZE, rx: 6, fill: "#e07b39", stroke: "#7a3d14", "stroke-width": 1.5 + 3 * pressed }));
}

const DRAW = { tyre: drawTurning, hole: drawTub, sand: tubeCloseUp, glue: drawGlue, patch: drawPatch, pump: (lesson, scene) => wheel(scene, 0), refit: drawTurning };

function render(lesson) {
  lesson.art.replaceChildren();
  DRAW[lesson.step](lesson, lesson.art);
  lesson.instruction.textContent = INSTRUCTIONS[lesson.step];
  lesson.counter.textContent = `Steg ${STEPS.indexOf(lesson.step) + 1} av ${STEPS.length}`;
  lesson.pumpBox.hidden = lesson.step !== "pump";
  lesson.needle.style.left = `${Math.min(lesson.pump.pressure, 100)}%`;
}


function advance(lesson) {
  const step = nextStep(lesson.step);
  if (!step) return finish(lesson);
  Object.assign(lesson, { step, clock: 0, turned: 0, last: null, busy: false });
  say(lesson, "");
  render(lesson);
}

/** Shows a word of praise, then moves on, ignoring input in between. */
function stepDone(lesson, text) {
  lesson.busy = true;
  say(lesson, text);
  setTimeout(() => advance(lesson), STEP_PAUSE_MS);
}

/** Dragging round the hub turns the wheel; over the hub itself the finger just takes a new grip. */
const turning = {
  down(lesson, point) {
    lesson.last = canTurn(point) ? point : null;
    if (!lesson.last) say(lesson, "Sätt fingret en bit ut på hjulet, inte mitt i.");
  },
  move(lesson, point) {
    if (!canTurn(point)) return (lesson.last = null);
    if (lesson.last) lesson.turned += turnBetween(lesson.last, point);
    lesson.last = point;
    say(lesson, `${Math.round(Math.min(Math.abs(lesson.turned) / FULL_TURN, 1) * 100)} %`);
    if (Math.abs(lesson.turned) >= FULL_TURN) stepDone(lesson, lesson.step === "tyre" ? "Däcket är av!" : "Däcket sitter!");
  },
};

const hole = {
  down(lesson, point) {
    if (foundHole(lesson.holeX, point.x) && point.y > 60 && point.y < 125) return stepDone(lesson, "Där är hålet!");
    lesson.misses += 1;
    if (lesson.misses < MISSES_ALLOWED) return say(lesson, "Inga bubblor där. Titta noga!");
    Object.assign(lesson, { misses: 0, holeX: holeAt(Math.random) });
    say(lesson, "Oj, du vred på slangen. Nu sitter hålet någon annanstans!");
  },
};

const sand = {
  down: (lesson, point) => (lesson.last = point),
  move(lesson, point) {
    if (!lesson.last) return;
    if (sandsHole(point)) lesson.rubbed += Math.hypot(point.x - lesson.last.x, point.y - lesson.last.y);
    lesson.last = point;
    say(lesson, sandsHole(point) ? `Slipat: ${Math.round(sanded(lesson.rubbed) * 100)} %` : "Slipa precis över hålet!");
    if (sanded(lesson.rubbed) === 1) stepDone(lesson, "Fint slipat!");
  },
};

const glue = {
  down: (lesson, point) => (lesson.gluing = sandsHole(point)),
  up(lesson) {
    if (!lesson.gluing) return;
    lesson.gluing = false;
    const result = glueResult(lesson.glue);
    if (result === "ok") return stepDone(lesson, "Lagom med lim!");
    if (result === "low") return say(lesson, "För lite lim, lappen fastnar inte. Håll in igen.");
    lesson.glue = 0;
    say(lesson, "För mycket lim! Du torkade bort det. Försök igen.");
  },
};

const onPatch = (lesson, point) => Math.abs(point.x - lesson.patch.x) <= PATCH_SIZE.width / 2 && Math.abs(point.y - lesson.patch.y) <= PATCH_SIZE.height / 2;

const patch = {
  down(lesson, point) {
    if (!onPatch(lesson, point)) return;
    if (lesson.placed) return (lesson.pressing = true);
    lesson.grab = { x: point.x - lesson.patch.x, y: point.y - lesson.patch.y };
  },
  move(lesson, point) {
    if (lesson.grab) lesson.patch = { x: point.x - lesson.grab.x, y: point.y - lesson.grab.y };
  },
  up(lesson) {
    if (lesson.pressing) return Object.assign(lesson, { pressing: false, pressed: 0 }), say(lesson, "Släppte du för tidigt? Håll kvar längre.");
    if (!lesson.grab) return;
    lesson.grab = null;
    lesson.placed = patchSits(lesson.patch);
    if (lesson.placed) lesson.patch = { ...CENTRE };
    say(lesson, lesson.placed ? "Bra! Håll nu fingret på lappen och tryck fast den." : "Lappen måste sitta mitt över hålet.");
  },
};

const HANDLERS = { tyre: turning, hole, sand, glue, patch, refit: turning };


function pumpTick(lesson, seconds) {
  lesson.pump = pumped(lesson.pump, seconds, lesson.strokes);
  lesson.strokes = 0;
  if (lesson.pump.burst) return say(lesson, "Pang! Slangen sprack. Börja pumpa från början.");
  if (pumpedEnough(lesson.pump)) return stepDone(lesson, "Perfekt tryck!");
  if (lesson.pump.steady > 0) say(lesson, `Håll trycket … ${Math.ceil(PUMP_HOLD_SECONDS - lesson.pump.steady)}`);
}

function tick(lesson, seconds) {
  lesson.clock += seconds;
  if (lesson.busy) return;
  if (lesson.step === "glue" && lesson.gluing) lesson.glue += GLUE_RATE * seconds;
  if (lesson.step === "patch" && lesson.pressing) lesson.pressed += seconds;
  if (lesson.step === "patch" && lesson.pressed >= PRESS_SECONDS) stepDone(lesson, "Lappen sitter!");
  if (lesson.step === "pump") pumpTick(lesson, seconds);
  if (!["sand", "refit", "tyre"].includes(lesson.step)) render(lesson);
}


function finish(lesson) {
  clearInterval(lesson.timer);
  lesson.panel.replaceChildren(element("h3", "walkmap-repair-title", "Snyggt jobbat!"), element("p", "walkmap-repair-instruction", FINISHED));
  const done = Object.assign(element("button", "walkmap-letter-close", "Tack!"), { type: "button" });
  done.addEventListener("click", () => (lesson.panel.remove(), lesson.onDone()));
  lesson.panel.append(done);
  done.focus();
}

function handle(lesson, type, event) {
  if (lesson.busy) return;
  event.preventDefault();
  HANDLERS[lesson.step]?.[type]?.(lesson, scenePoint(lesson.scene, event));
  if (type !== "up" || lesson.step !== "pump") render(lesson);
}

/** The scene captures the pointer, so a drag that strays past its edge keeps going. */
function addSceneInput(lesson) {
  lesson.scene.addEventListener("pointerdown", (event) => {
    try {
      lesson.scene.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that has already ended cannot be captured, and there is nothing left to drag.
    }
    handle(lesson, "down", event);
  });
  lesson.scene.addEventListener("pointermove", (event) => event.buttons !== 0 && handle(lesson, "move", event));
  ["pointerup", "pointercancel"].forEach((type) => lesson.scene.addEventListener(type, (event) => handle(lesson, "up", event)));
}

/** The pump button and its gauge, with the green zone to keep the pressure in. */
function pumpControls(lesson) {
  lesson.pumpBox = element("div", "walkmap-repair-pump");
  const gauge = element("div", "walkmap-repair-gauge");
  const zone = element("span", "walkmap-repair-zone");
  Object.assign(zone.style, { left: `${PRESSURE_RANGE[0]}%`, width: `${PRESSURE_RANGE[1] - PRESSURE_RANGE[0]}%` });
  lesson.needle = element("span", "walkmap-repair-needle");
  gauge.append(zone, lesson.needle);
  const button = Object.assign(element("button", "walkmap-repair-pump-button", "Pumpa"), { type: "button" });
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (lesson.step === "pump" && !lesson.busy) lesson.strokes += 1;
  });
  lesson.pumpBox.append(gauge, button);
  return lesson.pumpBox;
}

function closeButton(lesson) {
  const close = Object.assign(element("button", "walkmap-repair-leave", "Stäng"), { type: "button" });
  close.addEventListener("click", () => (clearInterval(lesson.timer), lesson.panel.remove(), lesson.onClose()));
  return close;
}

function newLesson(onDone, onClose) {
  return {
    step: STEPS[0], clock: 0, turned: 0, last: null, busy: false, holeX: holeAt(Math.random), misses: 0, rubbed: 0, glue: 0, gluing: false,
    patch: { ...PATCH_START }, grab: null, placed: false, pressing: false, pressed: 0, pump: { pressure: 0, steady: 0 }, strokes: 0, onDone, onClose,
  };
}

/**
 * Opens the lesson over the map. options: { host (where the panel goes), onDone() when the bike is mended,
 * onClose() when it is put away before that }.
 */
export function openRepair({ host, onDone, onClose = () => {} }) {
  const lesson = newLesson(onDone, onClose);
  lesson.panel = element("div", "walkmap-repair");
  lesson.panel.setAttribute("role", "dialog");
  lesson.panel.addEventListener("pointerdown", (event) => event.stopPropagation());
  lesson.counter = element("p", "walkmap-repair-counter");
  lesson.instruction = element("p", "walkmap-repair-instruction");
  lesson.scene = shape("svg", { viewBox: `0 0 ${WIDTH} 160`, class: "walkmap-repair-scene" });
  // The drawing is redrawn on every move; the finger always lands on this pane on top, which stays.
  lesson.art = shape("g", {});
  lesson.scene.append(lesson.art, shape("rect", { width: WIDTH, height: 160, fill: "transparent" }));
  lesson.feedback = element("p", "walkmap-repair-feedback");
  lesson.feedback.setAttribute("role", "status");
  lesson.panel.append(element("h3", "walkmap-repair-title", "Lär dig laga en punktering"), lesson.counter, lesson.instruction, lesson.scene, pumpControls(lesson), lesson.feedback, closeButton(lesson));
  addSceneInput(lesson);
  render(lesson);
  host.append(lesson.panel);
  lesson.timer = setInterval(() => (lesson.panel.isConnected ? tick(lesson, TICK_MS / 1000) : clearInterval(lesson.timer)), TICK_MS);
  return lesson.panel;
}
