/**
 * The outfit mission on the walkable map (doors 22 and 23): Haris wakes up with a plan, works out where to get each
 * missing piece (no signs show where), and stands still outside each place to get it. A guide walking a route may
 * tell where some pieces are, which can only be found after meeting him. A list on the map shows the pieces
 * he has, each ticked, and where the door opts in the missing ones greyed; with everything he walks home, which ends the door.
 */
import { createChase } from "./walkmap-chase-view.js";
import { placeThought } from "./walkmap-letter-view.js";
import { HERO_COLOURS, HERO_FRAMES } from "./lib/hero-sprite.js";
import { facingFor } from "./lib/walkmap.js";
import { standStill } from "./lib/walkmap-quest.js";
import { walkerAt } from "./lib/walkmap-sneak.js";
import { GUIDE_REACH, GUIDE_ROW, HOME_ROW, TIP_ROW, arrivedHome, atTip, atWardrobe, gotTip, isDressed, isHome, isOn, listedPieces, metGuide, outfitHintSteps, pieceAt, readGot, wardrobeLeft } from "./lib/walkmap-outfit.js";
import { createQuizHint } from "./quiz-hint.js";

const MESSAGE_SECONDS = 4;
const GUIDE_SECONDS = 8;
const TIP_SECONDS = 20;
const THOUGHT_SECONDS = 9;
const GUIDE_SPEED = 30;
const GUIDE_FRAME_SECONDS = 0.22;
// Haris's pixel figure in a white T-shirt, bare arms, black hair and jeans.
const GUIDE_COLOURS = { ...HERO_COLOURS, H: "#111111", h: "#2a2a2a", J: "#f5f5f5", W: "#e8bf98", P: "#34466e" };

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function showMessage(mission, text, seconds = MESSAGE_SECONDS) {
  mission.message.textContent = text;
  mission.message.hidden = false;
  clearTimeout(mission.messageTimer);
  mission.messageTimer = setTimeout(() => (mission.message.hidden = true), seconds * 1000);
}

function think(mission, text) {
  mission.thought.textContent = text;
  mission.thought.hidden = false;
  clearTimeout(mission.thoughtTimer);
  mission.thoughtTimer = setTimeout(() => (mission.thought.hidden = true), THOUGHT_SECONDS * 1000);
}

function pieceRow(item, on) {
  const row = element("li", on ? "walkmap-outfit-piece" : "walkmap-outfit-piece walkmap-outfit-piece--missing");
  const picture = Object.assign(element("img", "walkmap-outfit-image"), { src: item.image, alt: item.name, draggable: false });
  row.append(picture);
  if (on) row.append(element("span", "walkmap-outfit-tick", "✓"));
  return row;
}

// Missing pieces stay out of the list unless the door opts in, so by default it never tells what is left to find.
function renderList(mission) {
  const shown = listedPieces(mission.items, mission.got, mission.outfit.showMissing);
  mission.list.replaceChildren(...shown.map((item) => pieceRow(item, isOn(item, mission.got))));
  mission.list.hidden = shown.length === 0;
}

async function save(mission) {
  const flags = [[mission.met, GUIDE_ROW], [mission.tipped, TIP_ROW], [mission.home, HOME_ROW]];
  const rows = [...mission.got, ...flags.filter(([on]) => on).map(([, row]) => row)];
  await mission.progress.saveCrossword?.(mission.key, rows);
  if (!mission.home || mission.progress.isCompleted(mission.key)) return;
  await mission.progress.complete(mission.key);
  mission.card.classList.add("task--done");
}

function getPieces(mission, ids, message) {
  mission.got = [...mission.got, ...ids];
  renderList(mission);
  showMessage(mission, message);
  if (isDressed(mission.items, mission.got)) {
    think(mission, mission.outfit.done);
    mission.hint?.remove();
  }
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

function openWardrobe(mission) {
  const ids = wardrobeLeft(mission.items, mission.got).map((item) => item.id);
  if (ids.length > 0) getPieces(mission, ids, mission.outfit.wardrobe.message);
}

function wardrobeButton(mission) {
  const button = Object.assign(element("button", "walkmap-knock", "Rota i garderoben"), { type: "button", hidden: true });
  button.addEventListener("click", () => openWardrobe(mission));
  return button;
}

function comeHome(mission) {
  mission.home = true;
  think(mission, mission.outfit.home.thought);
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

/** Where the guide is now on his route, walking it back and forth. */
function guideAt(mission) {
  const { route, speed = GUIDE_SPEED } = mission.outfit.guide;
  const seconds = performance.now() / 1000;
  const at = walkerAt(route, seconds * speed);
  return { position: { x: at.x, y: at.y }, facing: facingFor(at.direction, "down"), frame: Math.floor(seconds / GUIDE_FRAME_SECONDS) % 2 };
}

/** Walking up to the guide makes him speak; he speaks again only after Haris has stepped away. */
function meetGuide(mission, position) {
  const guide = guideAt(mission).position;
  const distance = Math.hypot(guide.x - position.x, guide.y - position.y);
  if (distance > 2 * GUIDE_REACH) mission.talking = false;
  if (distance > GUIDE_REACH || mission.talking) return;
  mission.talking = true;
  showMessage(mission, mission.outfit.guide.says, GUIDE_SECONDS);
  if (mission.met) return;
  mission.met = true;
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

/** Standing at the tip place after meeting the guide shows the tip; it shows again on every later stop there. */
function hearTip(mission) {
  showMessage(mission, mission.outfit.tip.says, TIP_SECONDS);
  if (mission.tipped) return;
  mission.tipped = true;
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

const needsChase = (mission) => !!mission.outfit.chase && !mission.home && isDressed(mission.items, mission.got);

/** Once the last piece is got the police come after Haris; reaching home gets away, no standing still needed. */
function runChase(mission, position, seconds) {
  const last = mission.items.find((item) => item.id === mission.got.at(-1));
  mission.chase ??= createChase({ ...mission.chaseOptions, field: mission.field, config: mission.outfit.chase, from: last.at ?? mission.outfit.home.at, say: (text) => showMessage(mission, text) });
  mission.chase.update(position, seconds);
  if (!arrivedHome(mission.outfit, mission.got, mission.home, position)) return;
  mission.chase.end();
  mission.chase = null;
  comeHome(mission);
}

function update(mission, position, seconds) {
  mission.wardrobeButton.hidden = !atWardrobe(mission.outfit, mission.got, position);
  if (mission.outfit.guide) meetGuide(mission, position);
  if (needsChase(mission)) return runChase(mission, position, seconds);
  mission.still = standStill(mission.still, position, performance.now());
  if (!mission.still.fire) return;
  if (arrivedHome(mission.outfit, mission.got, mission.home, position)) return comeHome(mission);
  const item = pieceAt(mission.items, mission.got, position, { guide: mission.met, tip: mission.tipped });
  if (item) return getPieces(mission, [item.id], item.message);
  if (atTip(mission.outfit.tip, mission.met || !mission.outfit.guide, position)) hearTip(mission);
}

/** The chokladboll that tells, one hint at a time, where to look for a piece not got yet. */
function outfitHint(mission, task) {
  if (!task.outfit.hints?.length || isDressed(mission.items, mission.got)) return null;
  const isBought = (hintKey) => mission.progress.isWordRevealed?.(hintKey) ?? false;
  const steps = () => outfitHintSteps(task.outfit.hints, mission.got, mission.key, isBought);
  return createQuizHint({ task, key: mission.key, progress: mission.progress, steps });
}

/**
 * options: { field, task, key, progress, card, getPosition, moveHaris, isWalkable } where task.outfit is { intro, done, home, items, showMissing? }, showMissing
 * lists missing pieces greyed instead of hiding them, wardrobe
 * (needed when an item has wardrobe: true) is { message } for the button at home that gets those pieces, home
 * is { at: [x, y], thought }, hints (optional) is [{ piece, text }] for the chokladboll, guide (optional) is
 * { route: [[x, y], ...], says, speed? }, tip (optional) is { at: [x, y], says } heard after the guide, chase (optional) is
 * { seen, caught, delay?, speed?, runners?, cars? } for police after Haris from the last piece to home, and each
 * item is { id, name, image } with have: true when Haris owns it from the start, wardrobe: true when he gets it at home, otherwise at: [x, y], place and
 * message for where he gets it, and afterGuide or afterTip: true when it can only be found after meeting the guide or hearing the tip.
 * Returns: { update(position, seconds), drawMarks(context, camera), people(), hint } for the map's game loop; people() gives
 * the guide and police to draw, and hint is the chokladboll element to show with the map, or null.
 */
export function addOutfit({ field, task, key, progress, card, getPosition, moveHaris, isWalkable }) {
  const items = task.outfit.items;
  const mission = { field, outfit: task.outfit, items, key, progress, card, still: null, chaseOptions: { moveHaris, isWalkable } };
  const saved = progress.crosswordEntries?.(key);
  mission.got = progress.isCompleted(key) ? items.map((item) => item.id) : readGot(items, saved);
  mission.home = progress.isCompleted(key) || isHome(saved);
  mission.met = progress.isCompleted(key) || metGuide(saved);
  mission.tipped = progress.isCompleted(key) || gotTip(saved);
  mission.list = element("ul", "walkmap-outfit");
  mission.list.setAttribute("aria-label", "Saker");
  mission.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  mission.message.setAttribute("role", "status");
  mission.thought = Object.assign(element("p", "walkmap-thought"), { hidden: true });
  mission.thought.setAttribute("role", "status");
  mission.wardrobeButton = wardrobeButton(mission);
  field.append(mission.list, mission.message, mission.thought, mission.wardrobeButton);
  renderList(mission);
  if (mission.got.length === 0 && !progress.isCompleted(key)) think(mission, task.outfit.intro);
  mission.hint = outfitHint(mission, task);
  return {
    hint: mission.hint,
    update: (position, seconds) => update(mission, position, seconds),
    drawMarks: (context, camera) => (mission.chase?.draw(context, camera), placeThought(mission, camera, getPosition())),
    people: () => [...(task.outfit.guide ? [{ frames: HERO_FRAMES, colours: GUIDE_COLOURS, ...guideAt(mission) }] : []), ...(mission.chase?.people() ?? [])],
  };
}
