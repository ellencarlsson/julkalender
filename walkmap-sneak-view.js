/**
 * Door 24's sneak mission on the walkable map: at night Haris punctures parked bikes by standing still next to
 * them, while people walk the streets with torches and cars drive by with headlights. If one of them sees him,
 * every bike is mended again and he starts over where he began.
 */
import { HERO_COLOURS, HERO_FRAMES } from "./lib/hero-sprite.js";
import { facingFor } from "./lib/walkmap.js";
import { standStill } from "./lib/walkmap-quest.js";
import { createSneakSound } from "./sneak-sound.js";
import { placeThought } from "./walkmap-letter-view.js";
import { addEnding } from "./walkmap-sneak-ending-view.js";
import { ENDING_STEPS, readEnding } from "./lib/walkmap-sneak-ending.js";
import { CAR_SIGHT_HALF_ANGLE, CAR_SIGHT_RANGE, SIGHT_HALF_ANGLE, SIGHT_RANGE, bikeInReach, readFlat, reviveKey, sees, walkerAt } from "./lib/walkmap-sneak.js";
import { chokladbollIcon } from "./task-ui.js";

const WALK_SPEED = 26;
const CAR_SPEED = 70;
const CAR_COLOURS = ["#b33a3a", "#3a5fb3", "#e0e0e0", "#3a3a3a"];
const FRAME_SECONDS = 0.22;
const SAFE_SECONDS = 2;
// After eating a chokladboll Haris stays where he was seen, so he needs a little longer to get away.
const REVIVE_SAFE_SECONDS = 4;
const NIGHT = "rgba(6, 10, 32, 0.8)";
const HARIS_LIGHT = 46;
const MESSAGE_SECONDS = 3.5;
const THOUGHT_SECONDS = 6;

// Other people in the street: Haris's pixel figure in other clothes and hair.
const PEOPLE_COLOURS = [
  { H: "#c9a15a", h: "#e0bf7a", J: "#7b2d3b", W: "#7b2d3b", P: "#2b2b33" },
  { H: "#1a1a1a", h: "#333333", J: "#2f5d50", W: "#d9d9d9", P: "#3a3a46" },
  { H: "#8c8c8c", h: "#b0b0b0", J: "#4b3b6b", W: "#4b3b6b", P: "#1f2a44" },
  { H: "#6b3a1f", h: "#8a5230", J: "#b5651d", W: "#f2f2f2", P: "#262626" },
].map((colours) => ({ ...HERO_COLOURS, ...colours }));

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function showMessage(sneak, text) {
  sneak.message.textContent = text;
  sneak.message.hidden = false;
  clearTimeout(sneak.messageTimer);
  sneak.messageTimer = setTimeout(() => (sneak.message.hidden = true), MESSAGE_SECONDS * 1000);
}

function renderCount(sneak) {
  sneak.count.textContent = `Punkterade cyklar: ${sneak.flat.length} / ${sneak.bikes.length}`;
}

function people(sneak) {
  return sneak.walkers.map((walker, index) => {
    const at = walkerAt(walker.route, walker.offset + sneak.time * (walker.speed ?? WALK_SPEED));
    return { ...at, facing: facingFor(at.direction, "down"), colours: PEOPLE_COLOURS[index % PEOPLE_COLOURS.length] };
  });
}

function cars(sneak) {
  return sneak.cars.map((car, index) => ({ ...walkerAt(car.route, car.offset + sneak.time * (car.speed ?? CAR_SPEED)), colour: CAR_COLOURS[index % CAR_COLOURS.length] }));
}

/** Who spots Haris, if anyone: "person", "car" or null. */
function spotter(sneak, position, isWalkable) {
  if (people(sneak).some((person) => sees(person, position, isWalkable))) return "person";
  return cars(sneak).some((car) => sees(car, position, isWalkable, CAR_SIGHT_RANGE, CAR_SIGHT_HALF_ANGLE)) ? "car" : null;
}

const allFlat = (sneak) => sneak.flat.length === sneak.bikes.length;

// With an ending the door is done once its letter is read, otherwise once every bike is flat.
const finished = (sneak) => (sneak.ending ? sneak.ending.finished() : allFlat(sneak));

async function save(sneak) {
  await sneak.progress.saveCrossword?.(sneak.key, [...sneak.flat.map(String), ...(sneak.ending?.steps() ?? [])]);
  if (!finished(sneak) || sneak.progress.isCompleted(sneak.key)) return;
  await sneak.progress.complete(sneak.key);
  sneak.card.classList.add("task--done");
}

function puncture(sneak, index) {
  sneak.flat = [...sneak.flat, index];
  renderCount(sneak);
  const left = sneak.bikes.length - sneak.flat.length;
  sneak.sound.hiss();
  if (left === 0) sneak.sound.stop();
  const allDone = sneak.ending ? `Pssst! ${sneak.ending.hint()}` : "Pssst! Alla cyklar är punkterade. Bra smugit!";
  showMessage(sneak, left === 0 ? allDone : `Pssst! Punktering. ${left} cyklar kvar.`);
  save(sneak).catch(() => showMessage(sneak, "Kunde inte spara. Försök igen."));
}

const seenBy = (by) => (by === "car" ? "En bil såg dig!" : "Någon såg dig!");

/** Seen: with a chokladboll left the player may eat it and carry on, otherwise it is back to the start. */
function caught(sneak, by) {
  if ((sneak.progress.hintBalance?.() ?? 0) < 1) return startOver(sneak, by);
  sneak.deciding = by;
  sneak.choiceText.textContent = `${seenBy(by)} Vill du använda en chokladboll för att respawna här den här gången? Nästa gång du blir upptäckt förlorar du dina punkterade cyklar och får börja om från din lägenhet.`;
  sneak.message.hidden = true;
  sneak.choice.hidden = false;
}

async function revive(sneak) {
  sneak.choice.hidden = true;
  try {
    await sneak.progress.useHint(reviveKey(sneak.key, (key) => sneak.progress.isWordRevealed?.(key) ?? false));
  } catch {
    return startOver(sneak, sneak.deciding);
  }
  sneak.deciding = null;
  sneak.safeUntil = sneak.time + REVIVE_SAFE_SECONDS;
  showMessage(sneak, "Mums! Du fortsätter härifrån. Smit iväg innan någon ser dig igen!");
}

/** Every bike is mended, Haris is sent back to where he began and nobody can see him for a moment. */
function startOver(sneak, by) {
  sneak.choice.hidden = true;
  sneak.deciding = null;
  sneak.flat = [];
  sneak.safeUntil = sneak.time + SAFE_SECONDS;
  sneak.moveHaris(sneak.start);
  sneak.still = null;
  renderCount(sneak);
  showMessage(sneak, `${seenBy(by)} Alla cyklar är lagade igen. Börja om från början.`);
  save(sneak).catch(() => {});
}

function update(sneak, position, seconds, isWalkable) {
  sneak.time += seconds;
  sneak.frame = Math.floor(sneak.time / FRAME_SECONDS) % 2;
  if (allFlat(sneak)) return sneak.ending?.update(position);
  if (sneak.deciding) return;
  const by = sneak.time >= sneak.safeUntil ? spotter(sneak, position, isWalkable) : null;
  if (by) return caught(sneak, by);
  sneak.still = standStill(sneak.still, position, performance.now());
  const bike = sneak.still.fire ? bikeInReach(sneak.bikes, sneak.flat, position) : -1;
  if (bike >= 0) puncture(sneak, bike);
}

/** A parked bike, about 9 map pixels long; a punctured one has flat, pale tyres. */
function drawBike(context, [x, y], flat, camera) {
  const left = Math.round(x - camera.x - 4);
  const top = Math.round(y - camera.y - 5);
  context.fillStyle = flat ? "#9a9a9a" : "#d8d8d8";
  const tyre = flat ? [[0, 4], [1, 4], [2, 4], [6, 4], [7, 4], [8, 4]] : [[1, 2], [0, 3], [2, 3], [1, 4], [7, 2], [6, 3], [8, 3], [7, 4]];
  tyre.forEach(([dx, dy]) => context.fillRect(left + dx, top + dy, 1, 1));
  context.fillStyle = "#7fb2f0";
  [[1, 3], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 3], [3, 1], [6, 1], [7, 0]].forEach(([dx, dy]) => context.fillRect(left + dx, top + dy, 1, 1));
  context.fillStyle = "#2a2a2a";
  context.fillRect(left + 2, top, 2, 1);
}

/** A small pixel car turned the way it drives, with headlights in front and rear lights behind. */
function drawCar(context, car, camera) {
  context.save();
  context.translate(Math.round(car.x - camera.x), Math.round(car.y - camera.y));
  context.rotate(Math.atan2(car.direction.y, car.direction.x));
  context.fillStyle = car.colour;
  context.fillRect(-7, -4, 14, 8);
  context.fillStyle = "#1c2433";
  context.fillRect(-3, -3, 6, 6);
  context.fillStyle = "#fff3b0";
  context.fillRect(6, -4, 2, 2);
  context.fillRect(6, 2, 2, 2);
  context.fillStyle = "#ff5a4a";
  context.fillRect(-8, -4, 1, 2);
  context.fillRect(-8, 2, 1, 2);
  context.restore();
}

// People hold their torch at chest height; a car's headlights sit at its middle.
function cone(context, viewer, camera, { range = SIGHT_RANGE, halfAngle = SIGHT_HALF_ANGLE, lift = 6 } = {}) {
  const angle = Math.atan2(viewer.direction.y, viewer.direction.x);
  const [x, y] = [viewer.x - camera.x, viewer.y - camera.y - lift];
  context.beginPath();
  context.moveTo(x, y);
  context.arc(x, y, range, angle - halfAngle, angle + halfAngle);
  context.closePath();
}

const HEADLIGHTS = { range: CAR_SIGHT_RANGE, halfAngle: CAR_SIGHT_HALF_ANGLE, lift: 0 };

function fillCones(sneak, context, camera) {
  people(sneak).forEach((person) => (cone(context, person, camera), context.fill()));
  cars(sneak).forEach((car) => (cone(context, car, camera, HEADLIGHTS), context.fill()));
}

function lightAroundHaris(dark, camera, haris) {
  const [x, y] = [haris.x - camera.x, haris.y - camera.y - 6];
  const glow = dark.createRadialGradient(x, y, 4, x, y, HARIS_LIGHT);
  glow.addColorStop(0, "rgba(0, 0, 0, 0.85)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  dark.fillStyle = glow;
  dark.fillRect(0, 0, dark.canvas.width, dark.canvas.height);
}

/** Darkness over the map, with light around Haris and in front of every torch. */
function drawNight(sneak, context, camera, haris) {
  if (sneak.ending?.isDay()) return;
  const { width, height } = context.canvas;
  if (sneak.night.width !== width || sneak.night.height !== height) Object.assign(sneak.night, { width, height });
  const dark = sneak.night.getContext("2d");
  dark.globalCompositeOperation = "source-over";
  dark.fillStyle = NIGHT;
  dark.clearRect(0, 0, width, height);
  dark.fillRect(0, 0, width, height);
  dark.globalCompositeOperation = "destination-out";
  lightAroundHaris(dark, camera, haris);
  dark.fillStyle = "rgba(0, 0, 0, 0.75)";
  fillCones(sneak, dark, camera);
  context.drawImage(sneak.night, 0, 0);
  context.fillStyle = "rgba(255, 226, 140, 0.16)";
  fillCones(sneak, context, camera);
}

const SOUND_LABELS = { on: "Ljud: på", off: "Ljud: av" };

/** Sound starts on the first tap or key press on the map, as browsers require, and stops once every bike is flat. */
function addSound(sneak, field) {
  sneak.sound = createSneakSound(() => field.isConnected && sneak.flat.length < sneak.bikes.length);
  const button = element("button", "walkmap-sound", SOUND_LABELS.on);
  button.type = "button";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    button.textContent = sneak.sound.toggleMute() ? SOUND_LABELS.off : SOUND_LABELS.on;
  });
  ["pointerdown", "keydown"].forEach((type) => field.addEventListener(type, () => sneak.sound.start()));
  field.append(button);
}

const HOW_TO = "Stå still bredvid en cykel för att punktera den. Ingen får se dig!";

/** The question asked when Haris is seen and a chokladboll could let him carry on. */
function addChoice(sneak, field) {
  sneak.choice = Object.assign(element("div", "walkmap-choice"), { hidden: true });
  sneak.choice.setAttribute("role", "dialog");
  sneak.choiceText = element("p", "walkmap-choice-text");
  const answer = (label, onClick) => {
    const control = Object.assign(element("button", "walkmap-choice-button", label), { type: "button" });
    control.addEventListener("click", (event) => (event.stopPropagation(), onClick()));
    return control;
  };
  const buttons = element("div", "walkmap-choice-buttons");
  buttons.append(answer("Ja", () => revive(sneak)), answer("Nej", () => startOver(sneak, sneak.deciding)));
  sneak.choice.append(chokladbollIcon(), sneak.choiceText, buttons);
  field.append(sneak.choice);
}

function endingFor(sneak, field, ending) {
  const steps = sneak.progress.isCompleted(sneak.key) ? ENDING_STEPS : readEnding(sneak.progress.crosswordEntries?.(sneak.key));
  const keep = () => save(sneak).catch(() => showMessage(sneak, "Kunde inte spara. Försök igen."));
  return addEnding({ field, ending, steps, save: keep, say: (text) => showMessage(sneak, text) });
}

/** Haris's thought as the night begins, before any bike is flat; the how-to waits until it is gone, so they never overlap. */
function addIntro(sneak, field, intro) {
  sneak.thought = Object.assign(element("p", "walkmap-thought"), { hidden: true });
  field.append(sneak.thought);
  if (allFlat(sneak)) return showMessage(sneak, sneak.ending?.hint() ?? "Alla cyklar är punkterade!");
  if (!intro || sneak.flat.length > 0) return showMessage(sneak, HOW_TO);
  sneak.thought.textContent = intro;
  sneak.thought.hidden = false;
  setTimeout(() => ((sneak.thought.hidden = true), field.isConnected && showMessage(sneak, HOW_TO)), THOUGHT_SECONDS * 1000);
}

function drawLit(sneak, context, camera) {
  sneak.bikes.forEach((bike, index) => drawBike(context, bike, sneak.flat.includes(index), camera));
  cars(sneak).forEach((car) => drawCar(context, car, camera));
}

function gameLoopHooks(sneak, getPosition) {
  return {
    update: (position, seconds, isWalkable) => update(sneak, position, seconds, isWalkable),
    drawLit(context, camera) {
      drawLit(sneak, context, camera);
      sneak.ending?.draw(context, camera);
      placeThought(sneak, camera, getPosition());
    },
    drawNight: (context, camera, haris) => drawNight(sneak, context, camera, haris),
    isDay: () => Boolean(sneak.ending?.isDay()),
    people: () => people(sneak).map((person) => ({ frames: HERO_FRAMES, colours: person.colours, facing: person.facing, frame: sneak.frame, position: { x: person.x, y: person.y } })),
  };
}

/**
 * options: { field, task, key, progress, card, moveHaris, getPosition } where task.sneak has bikes ([x, y] each)
 * and walkers ({ route: [[x, y], ...], speed?, offset? } each), optionally cars (the same as walkers) and intro
 * (Haris's thought as he sets off) and ending (what happens once every bike is flat, see addEnding), and
 * moveHaris(position) puts Haris somewhere.
 * Returns: { update(position, seconds, isWalkable), drawNight(context, camera, haris), drawLit(context, camera),
 *   isDay(), people() } for the map's game loop; drawLit draws the bikes and cars above the darkness.
 */
export function addSneak({ field, task, key, progress, card, moveHaris, getPosition }) {
  const bikes = task.sneak.bikes;
  const saved = progress.isCompleted(key) ? bikes.map((_, index) => index) : readFlat(progress.crosswordEntries?.(key), bikes.length);
  const [walkers, cars] = [task.sneak.walkers, task.sneak.cars ?? []].map((movers) => movers.map((mover) => ({ offset: 0, ...mover })));
  const [x, y] = task.start;
  const sneak = { field, bikes, walkers, cars, key, progress, card, moveHaris, flat: saved, time: 0, safeUntil: SAFE_SECONDS, frame: 0, still: null, start: { x, y } };
  sneak.night = document.createElement("canvas");
  sneak.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  sneak.message.setAttribute("role", "status");
  sneak.count = element("p", "walkmap-sneak-count");
  field.append(sneak.count, sneak.message);
  addSound(sneak, field);
  addChoice(sneak, field);
  if (task.sneak.ending) sneak.ending = endingFor(sneak, field, task.sneak.ending);
  addIntro(sneak, field, task.sneak.intro);
  renderCount(sneak);
  return gameLoopHooks(sneak, getPosition);
}
