/**
 * The bike repair lesson at Torpas Cykelverkstad, over the whole screen and done by hand: turn the tyre off the
 * way the arrow points, catch the hole while the tube drifts in the tub, sand gently on the hole, hold to spread
 * just enough glue, drag the patch onto the hole and press it, pump against a leak and keep the pressure in the
 * green zone, then turn the tyre back on.
 */
import {
  CENTRE, GLUE_RANGE, GLUE_RATE, MISSES_ALLOWED, PRESSURE_RANGE, PRESS_SECONDS, PUMP_HOLD_SECONDS, STEPS, TURN_DIRECTION,
  bubblesShowing, canTurn, foundHole, gentleRub, glueResult, holeAt, nextStep, patchSits, pumped, pumpedEnough, sanded,
  tubeShift, turnBetween, turnShare,
} from "./lib/repair.js";
import { buzz, ding, pop, puff } from "./repair-sound.js";

const SVG = "http://www.w3.org/2000/svg";
const TICK_MS = 50;
const STEP_PAUSE_MS = 800;
const PATCH_SIZE = { width: 40, height: 30 };
const PATCH_START = { x: 202, y: 24 };
const PROGRESS_RADIUS = 72;
const PROGRESS_LENGTH = 2 * Math.PI * PROGRESS_RADIUS;

// Each step's scene is zoomed in on what matters, so it fills a phone's width.
const WHEEL_VIEW = "68 -2 164 164";
const CLOSE_UP_VIEW = "72 2 156 156";
const VIEWS = { tyre: WHEEL_VIEW, hole: "12 32 276 120", sand: CLOSE_UP_VIEW, glue: CLOSE_UP_VIEW, patch: CLOSE_UP_VIEW, pump: WHEEL_VIEW, refit: WHEEL_VIEW };

const INSTRUCTIONS = {
  tyre: "Bänd loss däcket: dra runt hjulet åt pilens håll, ett och ett halvt varv. Fel håll skruvar tillbaka det.",
  hole: "Slangen glider fram och tillbaka i vattnet. Håll utkik efter bubblorna och tryck precis där de kommer upp.",
  sand: "Slipa runt hålet: gnid lugnt fram och tillbaka var som helst på bilden, så slipar sandpappret. För hårt räknas inte.",
  glue: "Håll in knappen för att stryka på lim. Släpp när limmet är mellan de streckade ringarna.",
  patch: "Dra var som helst på bilden för att flytta lappen exakt över hålet. Håll sedan in knappen tills den sitter.",
  pump: "Tryck på Pumpa i jämn takt. Luften läcker ut, så håll visaren i det gröna i fyra sekunder.",
  refit: "Sätt tillbaka däcket: dra runt hjulet åt pilens håll, ett och ett halvt varv.",
};

const FINISHED = "Nu kan du laga cyklar! Med dig i verkstaden hoppas vi verkligen att vi klarar oss undan konkursen.";

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function shape(tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}

/** A pointer position in scene units, whatever part of the scene the step's view shows. */
function scenePoint(scene, event) {
  const point = Object.assign(scene.createSVGPoint(), { x: event.clientX, y: event.clientY });
  const inScene = point.matrixTransform(scene.getScreenCTM().inverse());
  return { x: inScene.x, y: inScene.y };
}

const say = (lesson, text) => (lesson.feedback.textContent = text);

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

/** A ring round the wheel that fills as it turns, with an arrow at the top showing which way to turn. */
function progressRing(scene, share, direction) {
  const ring = { cx: CENTRE.x, cy: CENTRE.y, r: PROGRESS_RADIUS, fill: "none", "stroke-width": 5 };
  scene.append(shape("circle", { ...ring, stroke: "#d8cfb8" }));
  // The ring starts at the top; anticlockwise it is mirrored round the wheel's upright axis.
  const mirror = direction < 0 ? `translate(${2 * CENTRE.x} 0) scale(-1 1) ` : "";
  scene.append(shape("circle", { ...ring, stroke: "#8fc27a", "stroke-linecap": "round", "stroke-dasharray": `${share * PROGRESS_LENGTH} ${PROGRESS_LENGTH}`, transform: `${mirror}rotate(-90 ${CENTRE.x} ${CENTRE.y})` }));
  const top = CENTRE.y - PROGRESS_RADIUS;
  const tipX = CENTRE.x + direction * 14;
  scene.append(shape("path", { d: `M ${tipX - direction * 8} ${top - 7} L ${tipX} ${top} L ${tipX - direction * 8} ${top + 7} Z`, fill: "#c0392b" }));
}

function drawTurning(lesson, scene) {
  const direction = TURN_DIRECTION[lesson.step];
  const share = turnShare(lesson.turned, direction);
  progressRing(scene, share, direction);
  wheel(scene, lesson.step === "tyre" ? share : 1 - share, (lesson.turned * 180) / Math.PI);
  lever(lesson, scene);
}

function drawTub(lesson, scene) {
  const shift = tubeShift(lesson.clock);
  scene.append(shape("rect", { x: 15, y: 35, width: 270, height: 115, rx: 10, fill: "#4a86c5" }));
  scene.append(shape("rect", { x: 70 + shift, y: 84, width: 160, height: 18, rx: 9, fill: "#2b2b2b" }));
  if (!bubblesShowing(lesson.clock)) return;
  const rise = (lesson.clock * 40) % 40;
  [[-3, 0], [3, 9], [-1, 18]].forEach(([dx, dy], index) => {
    scene.append(shape("circle", { cx: lesson.holeX + shift + dx, cy: 80 - ((rise + dy) % 40), r: 2 + index, fill: "rgba(255, 255, 255, 0.85)" }));
  });
}

/** A close-up of the tube with its hole, as sanding, glue and the patch see it. */
function tubeCloseUp(lesson, scene) {
  scene.append(shape("rect", { x: 0, y: 55, width: 300, height: 50, rx: 18, fill: "#2b2b2b" }));
  scene.append(shape("ellipse", { cx: CENTRE.x, cy: CENTRE.y, rx: 38, ry: 20, fill: "#8a8a8a", opacity: sanded(lesson.rubbed) }));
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
  scene.append(shape("rect", { x: CENTRE.x - PATCH_SIZE.width / 2, y: CENTRE.y - PATCH_SIZE.height / 2, ...PATCH_SIZE, rx: 6, fill: "none", stroke: "#f2c14e", "stroke-dasharray": "3 3" }));
  const pressed = Math.min(lesson.pressed / PRESS_SECONDS, 1);
  const { x, y } = lesson.patch;
  scene.append(shape("rect", { x: x - PATCH_SIZE.width / 2, y: y - PATCH_SIZE.height / 2, ...PATCH_SIZE, rx: 6, fill: "#e07b39", stroke: "#7a3d14", "stroke-width": 1.5 + 3 * pressed }));
}

const DRAW = { tyre: drawTurning, hole: drawTub, sand: drawSanding, glue: drawGlue, patch: drawPatch, pump: (lesson, scene) => wheel(scene, 0), refit: drawTurning };

function render(lesson) {
  lesson.scene.setAttribute("viewBox", VIEWS[lesson.step]);
  lesson.art.replaceChildren();
  DRAW[lesson.step](lesson, lesson.art);
  lesson.instruction.textContent = INSTRUCTIONS[lesson.step];
  lesson.counter.textContent = `Steg ${STEPS.indexOf(lesson.step) + 1} av ${STEPS.length}`;
  lesson.pumpBox.hidden = lesson.step !== "pump";
  lesson.holdButton.hidden = !HOLD_LABELS[lesson.step];
  lesson.holdButton.textContent = HOLD_LABELS[lesson.step] ?? "";
  lesson.needle.style.left = `${Math.min(lesson.pump.pressure, 100)}%`;
}

function advance(lesson) {
  const step = nextStep(lesson.step);
  if (!step) return finish(lesson);
  Object.assign(lesson, { step, clock: 0, turned: 0, last: null, busy: false });
  say(lesson, "");
  render(lesson);
}

/** Praises the step with a ding, then moves on, ignoring input in between. */
function stepDone(lesson, text) {
  lesson.busy = true;
  ding();
  say(lesson, text);
  setTimeout(() => advance(lesson), STEP_PAUSE_MS);
}

/** Dragging round the hub turns the wheel; turning against the arrow undoes the work, never past the start. */
const turning = {
  down(lesson, point) {
    lesson.last = canTurn(point) ? point : null;
    if (!lesson.last) say(lesson, "Sätt fingret en bit ut på hjulet, inte mitt i.");
  },
  move(lesson, point) {
    if (!canTurn(point)) return (lesson.last = null);
    const direction = TURN_DIRECTION[lesson.step];
    const turn = lesson.last ? turnBetween(lesson.last, point) : 0;
    lesson.turned = Math.max((lesson.turned + turn) * direction, 0) * direction;
    lesson.last = point;
    const share = turnShare(lesson.turned, direction);
    say(lesson, turn * direction < -0.01 ? "Fel håll! Följ pilen." : `${Math.round(share * 100)} %`);
    if (share === 1) stepDone(lesson, lesson.step === "tyre" ? "Däcket är av!" : "Däcket sitter!");
  },
};

const hole = {
  down(lesson, point) {
    if (foundHole(lesson.holeX, lesson.clock, point.x) && point.y > 60 && point.y < 125) return stepDone(lesson, "Där är hålet!");
    buzz();
    lesson.misses += 1;
    if (lesson.misses < MISSES_ALLOWED) return say(lesson, "Inga bubblor där. Titta noga!");
    Object.assign(lesson, { misses: 0, holeX: holeAt(Math.random) });
    say(lesson, "Oj, du vred på slangen. Nu sitter hålet någon annanstans!");
  },
};

const SANDPAPER_SWING = 14;
const swing = (value) => Math.max(-SANDPAPER_SWING, Math.min(SANDPAPER_SWING, value));

/** The finger rubs anywhere, so the hole stays in view; the sandpaper on the hole swings with it. */
const sand = {
  down: (lesson, point) => Object.assign(lesson, { last: point, rubStart: point }),
  move(lesson, point) {
    if (!lesson.last) return;
    const length = Math.hypot(point.x - lesson.last.x, point.y - lesson.last.y);
    const gentle = gentleRub(length, lesson.moveSeconds);
    if (gentle) lesson.rubbed += length;
    lesson.last = point;
    lesson.paper = { x: swing(point.x - lesson.rubStart.x), y: swing(point.y - lesson.rubStart.y) / 2 };
    say(lesson, gentle ? `Slipat: ${Math.round(sanded(lesson.rubbed) * 100)} %` : "Lugnt! För hårt, då går slangen sönder.");
    if (sanded(lesson.rubbed) === 1) stepDone(lesson, "Fint slipat!");
  },
  up: (lesson) => Object.assign(lesson, { last: null, paper: { x: 0, y: 0 } }),
};

function drawSanding(lesson, scene) {
  tubeCloseUp(lesson, scene);
  const { x, y } = lesson.paper;
  scene.append(shape("rect", { x: CENTRE.x - 22 + x, y: CENTRE.y - 15 + y, width: 44, height: 30, rx: 3, fill: "#c9a46a", stroke: "#7a5a2a", opacity: 0.85 }));
}

const glue = {
  press: (lesson) => (lesson.gluing = true),
  release(lesson) {
    if (!lesson.gluing) return;
    lesson.gluing = false;
    const result = glueResult(lesson.glue);
    if (result === "ok") return stepDone(lesson, "Lagom med lim!");
    if (result === "low") return say(lesson, "För lite lim, lappen fastnar inte. Håll in igen.");
    buzz();
    lesson.glue = 0;
    say(lesson, "För mycket lim! Du torkade bort det. Försök igen.");
  },
};

/** The patch follows the finger from wherever it lands, so the finger need not cover the hole. */
const patch = {
  down(lesson, point) {
    if (!lesson.placed) lesson.grab = { x: point.x - lesson.patch.x, y: point.y - lesson.patch.y };
  },
  move(lesson, point) {
    if (lesson.grab) lesson.patch = { x: point.x - lesson.grab.x, y: point.y - lesson.grab.y };
  },
  up(lesson) {
    if (!lesson.grab) return;
    lesson.grab = null;
    lesson.placed = patchSits(lesson.patch);
    if (lesson.placed) lesson.patch = { ...CENTRE };
    say(lesson, lesson.placed ? "Bra! Håll nu in knappen och tryck fast lappen." : "Lappen måste sitta exakt i den streckade rutan.");
  },
  press(lesson) {
    if (lesson.placed) lesson.pressing = true;
    else say(lesson, "Dra först lappen över hålet.");
  },
  release(lesson) {
    if (lesson.pressing) Object.assign(lesson, { pressing: false, pressed: 0 }), say(lesson, "Släppte du för tidigt? Håll kvar längre.");
  },
};

const HANDLERS = { tyre: turning, hole, sand, glue, patch, refit: turning };
const HOLD_LABELS = { glue: "Håll in: stryk lim", patch: "Håll in: tryck fast" };

function pumpTick(lesson, seconds) {
  lesson.pump = pumped(lesson.pump, seconds, lesson.strokes);
  lesson.strokes = 0;
  if (lesson.pump.burst) return pop(), say(lesson, "Pang! Slangen sprack. Börja pumpa från början.");
  if (pumpedEnough(lesson.pump)) return stepDone(lesson, "Perfekt tryck!");
  if (lesson.pump.steady > 0) return say(lesson, `Håll trycket … ${Math.ceil(PUMP_HOLD_SECONDS - lesson.pump.steady)}`);
  if (lesson.pump.pressure > 0) say(lesson, "Mer luft!");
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

function close(lesson) {
  clearInterval(lesson.timer);
  lesson.panel.remove();
}

function finish(lesson) {
  clearInterval(lesson.timer);
  const card = element("div", "walkmap-repair-card");
  card.append(element("h3", "walkmap-repair-title", "Snyggt jobbat!"), element("p", "walkmap-repair-instruction", FINISHED));
  const done = Object.assign(element("button", "walkmap-repair-pump-button", "Tack!"), { type: "button" });
  done.addEventListener("click", () => (close(lesson), lesson.onDone()));
  card.append(done);
  lesson.panel.replaceChildren(card);
  done.focus();
}

function handle(lesson, type, event) {
  if (lesson.busy) return;
  event.preventDefault();
  lesson.moveSeconds = (event.timeStamp - (lesson.lastEventAt ?? event.timeStamp)) / 1000;
  lesson.lastEventAt = event.timeStamp;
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
    if (lesson.step !== "pump" || lesson.busy) return;
    lesson.strokes += 1;
    puff();
  });
  lesson.pumpBox.append(gauge, button);
  return lesson.pumpBox;
}

/** The button held for glue and for pressing the patch, beside the scene so the finger hides nothing. */
function holdButton(lesson) {
  lesson.holdButton = Object.assign(element("button", "walkmap-repair-pump-button walkmap-repair-hold"), { type: "button" });
  const act = (type) => (event) => {
    event.preventDefault();
    if (lesson.busy) return;
    HANDLERS[lesson.step]?.[type]?.(lesson);
    render(lesson);
  };
  lesson.holdButton.addEventListener("pointerdown", act("press"));
  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => lesson.holdButton.addEventListener(type, act("release")));
  lesson.holdButton.addEventListener("contextmenu", (event) => event.preventDefault());
  return lesson.holdButton;
}

function closeButton(lesson) {
  const leave = Object.assign(element("button", "walkmap-repair-leave", "Stäng"), { type: "button" });
  leave.addEventListener("click", () => (close(lesson), lesson.onClose()));
  return leave;
}

function newLesson(onDone, onClose) {
  return {
    step: STEPS[0], clock: 0, turned: 0, last: null, busy: false, holeX: holeAt(Math.random), misses: 0, rubbed: 0, paper: { x: 0, y: 0 }, glue: 0, gluing: false,
    patch: { ...PATCH_START }, grab: null, placed: false, pressing: false, pressed: 0, pump: { pressure: 0, steady: 0 }, strokes: 0, onDone, onClose,
  };
}

function buildScene(lesson) {
  lesson.scene = shape("svg", { class: "walkmap-repair-scene" });
  // The drawing is redrawn on every move; the finger always lands on this pane on top, which stays.
  lesson.art = shape("g", {});
  lesson.scene.append(lesson.art, shape("rect", { x: -200, y: -200, width: 700, height: 600, fill: "transparent" }));
  return lesson.scene;
}

/**
 * Opens the lesson over the whole screen. options: { onDone() when the bike is mended, onClose() when it is put
 * away before that }.
 */
export function openRepair({ onDone, onClose = () => {} }) {
  const lesson = newLesson(onDone, onClose);
  lesson.panel = element("div", "walkmap-repair");
  lesson.panel.setAttribute("role", "dialog");
  lesson.panel.setAttribute("aria-modal", "true");
  lesson.counter = element("p", "walkmap-repair-counter");
  lesson.instruction = element("p", "walkmap-repair-instruction");
  lesson.feedback = element("p", "walkmap-repair-feedback");
  lesson.feedback.setAttribute("role", "status");
  const top = element("div", "walkmap-repair-top");
  top.append(element("h3", "walkmap-repair-title", "Lär dig laga en punktering"), lesson.counter, lesson.instruction);
  lesson.panel.append(top, buildScene(lesson), lesson.feedback, holdButton(lesson), pumpControls(lesson), closeButton(lesson));
  addSceneInput(lesson);
  document.body.append(lesson.panel);
  render(lesson);
  lesson.timer = setInterval(() => (lesson.panel.isConnected ? tick(lesson, TICK_MS / 1000) : clearInterval(lesson.timer)), TICK_MS);
  return lesson.panel;
}
