/**
 * Whack game: the target (the unicorn) and decoys (other animals) pop up from snow piles. Tapping the target
 * counts; tapping a decoy restarts the level. Four levels, from very easy to hard; the finished levels are
 * saved and the last one completes the task.
 */
import { encodeLevels, levelsDone } from "./lib/catch.js";
import { HOLE_COUNT, LEVEL_COUNT, levelSettings, pickHole, pickPopper } from "./lib/whack.js";

const FIRST_POP_MS = 600;
const HIT_MS = 260;
const OOPS_PAUSE_MS = 500;

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function picture(src, className) {
  return Object.assign(element("img", className), { src, alt: "", draggable: false });
}

const busyHoles = (ctx) => new Set(ctx.holes.flatMap((hole, index) => (hole.popper ? [index] : [])));

function popperFor(ctx) {
  if (pickPopper(Math.random, levelSettings(ctx.level).decoyChance) === "target") return { image: ctx.task.target, target: true };
  const decoy = ctx.task.decoys[Math.floor(Math.random() * ctx.task.decoys.length)];
  return { image: decoy.image, name: decoy.name, target: false };
}

function popUp(ctx, now) {
  const index = pickHole(Math.random, busyHoles(ctx));
  if (index < 0) return;
  const hole = ctx.holes[index];
  hole.popper = { ...popperFor(ctx), until: now + levelSettings(ctx.level).showMs };
  hole.character.src = hole.popper.image;
  hole.node.classList.add("whack-hole--up");
}

function popDown(hole) {
  hole.popper = null;
  hole.node.classList.remove("whack-hole--up", "whack-hole--hit");
}

function tick(ctx, now) {
  if (!ctx.running) return;
  ctx.holes.filter((hole) => hole.popper && !hole.popper.hit && now > hole.popper.until).forEach(popDown);
  const { gapMs, maxUp } = levelSettings(ctx.level);
  if (now >= ctx.nextPop && busyHoles(ctx).size < maxUp) {
    popUp(ctx, now);
    ctx.nextPop = now + gapMs * (0.7 + Math.random() * 0.6);
  }
  requestAnimationFrame((time) => tick(ctx, time));
}

function hitTarget(ctx, hole) {
  hole.popper.hit = true;
  hole.node.classList.add("whack-hole--hit");
  setTimeout(() => popDown(hole), HIT_MS);
  ctx.hits++;
  renderCounter(ctx);
  if (ctx.hits >= levelSettings(ctx.level).goal) finishLevel(ctx);
}

/** The decoy shakes for a moment before the restart screen, so it is clear who was tapped. */
function hitDecoy(ctx, hole) {
  ctx.running = false;
  const { name } = hole.popper;
  hole.node.classList.add("whack-hole--oops");
  setTimeout(() => {
    clearHoles(ctx);
    showOverlay(ctx, `Aj! Du fångade ${name}. Börja om nivå ${ctx.level}.`, "Försök igen");
  }, OOPS_PAUSE_MS);
}

function onTap(ctx, hole) {
  if (!ctx.running || !hole.popper || hole.popper.hit) return;
  if (hole.popper.target) hitTarget(ctx, hole);
  else hitDecoy(ctx, hole);
}

function clearHoles(ctx) {
  ctx.holes.forEach((hole) => {
    hole.node.classList.remove("whack-hole--oops");
    popDown(hole);
  });
}

function renderCounter(ctx) {
  ctx.count.textContent = `${ctx.hits} / ${levelSettings(ctx.level).goal}`;
}

function start(ctx) {
  clearHoles(ctx);
  ctx.overlay.hidden = true;
  if (ctx.done === LEVEL_COUNT && ctx.level < LEVEL_COUNT) ctx.level = LEVEL_COUNT;
  Object.assign(ctx, { hits: 0, running: true, nextPop: performance.now() + FIRST_POP_MS });
  renderCounter(ctx);
  requestAnimationFrame((time) => tick(ctx, time));
}

function showOverlay(ctx, text, buttonText) {
  ctx.running = false;
  ctx.overlayText.textContent = text;
  ctx.overlayButton.textContent = buttonText;
  ctx.overlay.hidden = false;
}

const isUnlocked = (ctx, level) => level <= Math.min(LEVEL_COUNT, ctx.done + 1);
const levelIntro = (ctx) => `Nivå ${ctx.level}: fånga enhörningen ${levelSettings(ctx.level).goal} gånger, men inte de andra djuren!`;

function chooseLevel(ctx, level) {
  if (ctx.running || !isUnlocked(ctx, level)) return;
  Object.assign(ctx, { level, hits: 0 });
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
  ctx.running = false;
  const finished = ctx.level;
  ctx.done = Math.max(ctx.done, finished);
  if (finished < LEVEL_COUNT) Object.assign(ctx, { level: finished + 1, hits: 0 });
  renderStars(ctx);
  renderCounter(ctx);
  setTimeout(() => clearHoles(ctx), HIT_MS);
  if (finished < LEVEL_COUNT) showOverlay(ctx, `Nivå ${finished} klar! Nästa nivå går lite fortare. ${levelIntro(ctx)}`, `Starta nivå ${ctx.level}`);
  else showOverlay(ctx, `Alla ${LEVEL_COUNT} nivåer klara!`, `Spela nivå ${LEVEL_COUNT} igen`);
  try {
    await saveProgress(ctx);
  } catch {
    ctx.overlayText.textContent = "Kunde inte spara. Försök igen.";
  }
}

function overlay(ctx) {
  const allDone = ctx.done === LEVEL_COUNT;
  ctx.overlay = element("div", "catch-overlay");
  ctx.overlayText = element("p", "", allDone ? `Du har klarat alla ${LEVEL_COUNT} nivåer!` : levelIntro(ctx));
  ctx.overlayButton = Object.assign(element("button", "catch-start", allDone ? `Spela nivå ${LEVEL_COUNT} igen` : `Starta nivå ${ctx.level}`), { type: "button" });
  ctx.overlayButton.addEventListener("click", () => start(ctx));
  ctx.overlay.append(ctx.overlayText, ctx.overlayButton);
  return ctx.overlay;
}

/** One snow pile: the character sits behind the snow in front of it and slides up when it pops up. */
function buildHole(ctx) {
  const node = element("div", "whack-hole");
  const character = picture(ctx.task.target, "whack-character");
  const hole = { node, character, popper: null };
  character.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    onTap(ctx, hole);
  });
  node.append(character, element("div", "whack-snow"));
  return hole;
}

function buildField(ctx) {
  ctx.field = element("div", "catch-field whack-field");
  ctx.field.setAttribute("aria-label", "Tryck på enhörningen när den tittar upp ur snön, men inte på de andra djuren.");
  ctx.holes = Array.from({ length: HOLE_COUNT }, () => buildHole(ctx));
  const grid = element("div", "whack-grid");
  grid.append(...ctx.holes.map((hole) => hole.node));
  ctx.count = element("span", "");
  ctx.counter = element("p", "catch-counter");
  ctx.counter.append(picture(ctx.task.target, "catch-counter-icon"), ctx.count);
  renderCounter(ctx);
  ctx.stars = element("div", "catch-stars");
  ctx.stars.setAttribute("role", "group");
  renderStars(ctx);
  ctx.field.append(grid, ctx.counter, ctx.stars, overlay(ctx));
  return ctx.field;
}

/**
 * Builds a whack game task.
 *
 * Args:
 *   options: { task, key, progress, card } with task.target (the picture to tap) and task.decoys ({ image, name }
 *   each, the name read as "Du fångade <name>").
 * Returns:
 *   The elements to append to the card.
 */
export function createWhackGame({ task, key, progress, card }) {
  const done = progress.isCompleted(key) ? LEVEL_COUNT : levelsDone(progress.crosswordEntries?.(key), LEVEL_COUNT);
  const ctx = { task, key, progress, card, done, level: Math.min(LEVEL_COUNT, done + 1), hits: 0, running: false };
  return [buildField(ctx)];
}
