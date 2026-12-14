/**
 * Sled game: the rider sleds up the screen while the snowy hill scrolls down past it. The player steers left and right
 * past obstacles and picks up candy. Four levels, from very easy to very hard: picking up exactly the
 * number of candies finishes a level, but hitting an obstacle restarts it. The finished levels are
 * saved; the last level completes the task.
 */
import { encodeLevels, levelsDone } from "./lib/catch.js";
import { CANDY_REACH, LEVEL_COUNT, OBSTACLE_REACH, RIDER_Y, clampRider, goalText, isGoalMet, isOverGoal, levelSettings, pickCandy, pickKind, slide, spawnX, touches } from "./lib/sled.js";

const KEY_SPEED = 130;
const SPAWN_Y = -10;
const GONE_Y = 112;
const CRASH_PAUSE_MS = 450;
// The sled's runners, in percent of the field width either side of the rider's middle.
const RUNNER_GAP = 7;
const TRAIL_STEP = 2.5;

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function picture(src, className) {
  const image = Object.assign(element("img", className), { src, alt: "", draggable: false });
  image.setAttribute("aria-hidden", "true");
  return image;
}

function place(node, x, y) {
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
}

function thingNode(ctx, kind) {
  if (kind === "candy") {
    const id = pickCandy(Math.random, levelGoal(ctx));
    return { node: picture(candyById(ctx, id).image, "sled-thing sled-candy"), candy: id };
  }
  const obstacle = ctx.task.obstacles[Math.floor(Math.random() * ctx.task.obstacles.length)];
  const moving = obstacle.moves ? { direction: Math.random() < 0.5 ? -1 : 1 } : {};
  return { node: picture(obstacle.image, `sled-thing sled-obstacle${obstacle.moves ? " sled-obstacle--moving" : ""}`), name: obstacle.name, ...moving };
}

function spawn(ctx) {
  const kind = pickKind(Math.random, levelSettings(ctx.level).obstacleChance);
  const thing = { kind, x: spawnX(Math.random), y: SPAWN_Y, ...thingNode(ctx, kind) };
  place(thing.node, thing.x, thing.y);
  ctx.field.append(thing.node);
  ctx.things.push(thing);
}

function removeThing(ctx, thing) {
  thing.node.remove();
  ctx.things = ctx.things.filter((other) => other !== thing);
}

const levelGoal = (ctx) => ctx.task.goals[ctx.level - 1];
const candyById = (ctx, id) => ctx.task.candies.find((candy) => candy.id === id);

function pickUp(ctx, thing) {
  removeThing(ctx, thing);
  ctx.picked[thing.candy] = (ctx.picked[thing.candy] ?? 0) + 1;
  if (isOverGoal(ctx.picked, levelGoal(ctx), thing.candy)) return tooMany(ctx, thing.candy);
  renderCounter(ctx);
  if (isGoalMet(ctx.picked, levelGoal(ctx))) finishLevel(ctx);
}

/** One chip per candy on this level: its picture and how many of the goal are picked up. */
function renderCounter(ctx) {
  const chips = Object.entries(levelGoal(ctx)).map(([id, count]) => {
    const chip = element("span", "sled-count");
    chip.append(picture(candyById(ctx, id).image, "catch-counter-icon"), element("span", "", `${ctx.picked[id] ?? 0} / ${count}`));
    return chip;
  });
  ctx.counter.replaceChildren(...chips);
}

function tooMany(ctx, id) {
  clearThings(ctx);
  showOverlay(ctx, `Oj! Du tog ${candyById(ctx, id).one} för mycket. Börja om nivå ${ctx.level}.`, "Försök igen");
}

/** A sliding obstacle faces the way it is going. */
function slideThing(thing, sideSpeed, dt) {
  Object.assign(thing, slide(thing.x, thing.direction, sideSpeed, dt));
  thing.node.style.setProperty("--face", thing.direction);
}

/** Moves everything down the screen, moving obstacles also sideways; candy within reach is picked up and an obstacle within reach is a crash. */
function moveThings(ctx, dt) {
  const { speed, sideSpeed } = levelSettings(ctx.level);
  for (const thing of [...ctx.things]) {
    thing.y += speed * dt;
    if (thing.direction) slideThing(thing, sideSpeed, dt);
    place(thing.node, thing.x, thing.y);
    const reach = thing.kind === "candy" ? CANDY_REACH : OBSTACLE_REACH;
    if (touches(ctx.riderX, thing, reach)) {
      if (thing.kind === "obstacle") return crash(ctx, thing);
      pickUp(ctx, thing);
      if (!ctx.running) return;
    } else if (thing.y > GONE_Y) removeThing(ctx, thing);
  }
}

/** Pressed snow where the sled has been: a soft band with two runner lines, sliding down with the hill. */
function drawTrail(ctx) {
  const canvas = ctx.trail;
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const pen = canvas.getContext("2d");
  pen.clearRect(0, 0, width, height);
  Object.assign(pen, { lineCap: "round", lineJoin: "round" });
  const line = (offset, style, lineWidth) => {
    Object.assign(pen, { strokeStyle: style, lineWidth });
    pen.beginPath();
    ctx.trailPoints.forEach((point, index) => pen[index ? "lineTo" : "moveTo"](((point.x + offset) / 100) * width, (point.y / 100) * height));
    pen.stroke();
  };
  line(0, "rgba(196, 212, 232, 0.45)", width * 0.17);
  for (const offset of [-RUNNER_GAP, RUNNER_GAP]) line(offset, "rgba(150, 172, 200, 0.55)", width * 0.016);
}

/** The last point follows the sled; a new one is left behind only every TRAIL_STEP, which keeps the curve smooth. */
function moveTrail(ctx, dt) {
  const speed = levelSettings(ctx.level).speed;
  const points = ctx.trailPoints.filter((point) => (point.y += speed * dt) < GONE_Y);
  const settled = points.length > 1 && points.at(-2).y - RIDER_Y < TRAIL_STEP;
  if (settled) points.pop();
  ctx.trailPoints = [...points, { x: ctx.riderX, y: RIDER_Y }];
  drawTrail(ctx);
}

/** The snow pattern scrolls down with the things on the hill, so the whole slope seems to slide past. */
function scrollSnow(ctx, dt) {
  ctx.scroll += levelSettings(ctx.level).speed * dt;
  ctx.field.style.setProperty("--snow-offset", `${(ctx.scroll / 100) * ctx.field.clientHeight}px`);
}

function tick(ctx, now) {
  if (!ctx.running) return;
  const dt = Math.min(0.05, (now - ctx.last) / 1000);
  ctx.last = now;
  if (ctx.keyDirection) steer(ctx, ctx.riderX + ctx.keyDirection * KEY_SPEED * dt);
  ctx.untilSpawn -= dt;
  if (ctx.untilSpawn <= 0) {
    spawn(ctx);
    ctx.untilSpawn = levelSettings(ctx.level).spawn;
  }
  scrollSnow(ctx, dt);
  moveTrail(ctx, dt);
  moveThings(ctx, dt);
  if (ctx.running) requestAnimationFrame((time) => tick(ctx, time));
}

/** The rider leans the way it is heading. */
function steer(ctx, x) {
  const next = clampRider(x);
  const lean = Math.max(-1, Math.min(1, (next - ctx.riderX) / 2));
  ctx.riderX = next;
  ctx.rider.style.left = `${next}%`;
  ctx.rider.style.setProperty("--lean", `${lean * 12}deg`);
}

function clearThings(ctx) {
  ctx.things.forEach((thing) => thing.node.remove());
  ctx.things = [];
}

function start(ctx) {
  clearThings(ctx);
  ctx.trailPoints = [];
  ctx.rider.classList.remove("sled-rider--crashed");
  Object.assign(ctx, { picked: {}, running: true, untilSpawn: 0.6, last: performance.now() });
  renderCounter(ctx);
  ctx.overlay.hidden = true;
  ctx.field.focus();
  requestAnimationFrame((time) => tick(ctx, time));
}

function showOverlay(ctx, text, buttonText) {
  ctx.running = false;
  ctx.overlayText.textContent = text;
  ctx.overlayButton.textContent = buttonText;
  ctx.overlay.hidden = false;
}

/** The rider tumbles for a moment before the restart screen, so the crash is seen. */
function crash(ctx, thing) {
  ctx.running = false;
  ctx.rider.classList.add("sled-rider--crashed");
  setTimeout(() => showOverlay(ctx, `Krasch! Du körde in i ${thing.name}. Börja om nivå ${ctx.level}.`, "Försök igen"), CRASH_PAUSE_MS);
}

const isUnlocked = (ctx, level) => level <= Math.min(LEVEL_COUNT, ctx.done + 1);
/** With more than one kind of candy, taking too many becomes possible, so the intro warns about it. */
function levelIntro(ctx) {
  const goal = levelGoal(ctx);
  const warning = Object.keys(goal).length > 1 ? " Inte en enda för mycket!" : "";
  return `Nivå ${ctx.level}: plocka ${goalText(goal, ctx.task.candies)}!${warning}`;
}

function chooseLevel(ctx, level) {
  if (ctx.running || !isUnlocked(ctx, level)) return;
  Object.assign(ctx, { level, picked: {} });
  renderStars(ctx);
  renderCounter(ctx);
  showOverlay(ctx, levelIntro(ctx), `Starta nivå ${level}`);
}

function starButton(ctx, level) {
  const star = element("button", level <= ctx.level ? "catch-star catch-star--on" : "catch-star", "★");
  Object.assign(star, { type: "button", disabled: !isUnlocked(ctx, level) });
  star.setAttribute("aria-label", `Nivå ${level}`);
  star.addEventListener("click", () => chooseLevel(ctx, level));
  return star;
}

function renderStars(ctx) {
  ctx.stars.replaceChildren(...Array.from({ length: LEVEL_COUNT }, (_, index) => starButton(ctx, index + 1)));
  ctx.stars.setAttribute("aria-label", `Nivå ${ctx.level} av ${LEVEL_COUNT}`);
}

async function saveProgress(ctx) {
  await ctx.progress.saveCrossword?.(ctx.key, encodeLevels(ctx.done));
  if (ctx.done === LEVEL_COUNT && !ctx.progress.isCompleted(ctx.key)) {
    await ctx.progress.complete(ctx.key);
    ctx.card.classList.add("task--done");
  }
}

async function finishLevel(ctx) {
  clearThings(ctx);
  const finished = ctx.level;
  ctx.done = Math.max(ctx.done, finished);
  if (finished < LEVEL_COUNT) Object.assign(ctx, { level: finished + 1, picked: {} });
  renderStars(ctx);
  renderCounter(ctx);
  if (finished < LEVEL_COUNT) showOverlay(ctx, `Nivå ${finished} klar! Nästa nivå går lite fortare. ${levelIntro(ctx)}`, `Starta nivå ${ctx.level}`);
  else showOverlay(ctx, `Alla ${LEVEL_COUNT} nivåer klara!`, `Åk nivå ${LEVEL_COUNT} igen`);
  try {
    await saveProgress(ctx);
  } catch {
    ctx.overlayText.textContent = "Kunde inte spara. Försök igen.";
  }
}

const KEY_DIRECTIONS = { ArrowLeft: -1, ArrowRight: 1 };

/** The rider follows the mouse or finger across the hill, or the arrow keys while held. */
function addControls(ctx) {
  ctx.field.addEventListener("pointermove", (event) => {
    const box = ctx.field.getBoundingClientRect();
    if (ctx.running) steer(ctx, ((event.clientX - box.left) / box.width) * 100);
  });
  ctx.field.addEventListener("keydown", (event) => {
    if (!(event.key in KEY_DIRECTIONS)) return;
    ctx.keyDirection = KEY_DIRECTIONS[event.key];
    event.preventDefault();
  });
  ctx.field.addEventListener("keyup", (event) => {
    if (KEY_DIRECTIONS[event.key] === ctx.keyDirection) ctx.keyDirection = 0;
  });
}

function overlay(ctx) {
  const allDone = ctx.done === LEVEL_COUNT;
  ctx.overlay = element("div", "catch-overlay");
  ctx.overlayText = element("p", "", allDone ? `Du har klarat alla ${LEVEL_COUNT} nivåer!` : levelIntro(ctx));
  ctx.overlayButton = Object.assign(element("button", "catch-start", allDone ? `Åk nivå ${LEVEL_COUNT} igen` : `Starta nivå ${ctx.level}`), { type: "button" });
  ctx.overlayButton.addEventListener("click", () => start(ctx));
  ctx.overlay.append(ctx.overlayText, ctx.overlayButton);
  return ctx.overlay;
}

function buildRider(ctx) {
  ctx.rider = element("div", "sled-rider");
  ctx.rider.style.top = `${RIDER_Y}%`;
  ctx.rider.append(picture(ctx.task.rider, "sled-rider-image"), picture(ctx.task.sled, "sled-pulka"));
  return ctx.rider;
}

function buildField(ctx) {
  ctx.field = element("div", "catch-field sled-field");
  ctx.field.tabIndex = 0;
  ctx.field.setAttribute("aria-label", "Styr pulkan förbi hindren och plocka polkagrisar. Styr med musen, fingret eller piltangenterna.");
  ctx.counter = element("p", "catch-counter sled-counter");
  renderCounter(ctx);
  ctx.stars = element("div", "catch-stars");
  ctx.stars.setAttribute("role", "group");
  renderStars(ctx);
  ctx.trail = element("canvas", "sled-trail");
  ctx.field.append(ctx.trail, buildRider(ctx), ctx.counter, ctx.stars, overlay(ctx));
  steer(ctx, 50);
  addControls(ctx);
  return ctx.field;
}

/**
 * Builds a sled game task.
 *
 * Args:
 *   options: { task, key, progress, card } with task.rider and task.sled (pictures), obstacles ({ image, name }
 *   each, the name read as "Du körde in i <name>", and moves: true for one that slides across the hill), candies
 *   ({ id, image, one, many } each, as in "Du tog <one> för mycket" and "plocka 4 <many>") and goals (one per
 *   level, candy id to the exact number to pick up).
 * Returns:
 *   The elements to append to the card.
 */
export function createSledGame({ task, key, progress, card }) {
  const done = progress.isCompleted(key) ? LEVEL_COUNT : levelsDone(progress.crosswordEntries?.(key), LEVEL_COUNT);
  const level = Math.min(LEVEL_COUNT, done + 1);
  const ctx = { task, key, progress, card, done, level, things: [], trailPoints: [], picked: {}, scroll: 0, running: false, keyDirection: 0, riderX: 50 };
  return [buildField(ctx)];
}
