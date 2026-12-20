/**
 * Door 22's outfit mission on the walkable map: Haris wakes up with a plan, works out where to get each missing
 * piece of a burglar outfit (no signs show where), and stands still outside each place to get it. A list on the
 * map shows only the pieces he has, each ticked; fully dressed he walks home, which ends the door.
 */
import { placeThought } from "./walkmap-letter-view.js";
import { standStill } from "./lib/walkmap-quest.js";
import { HOME_ROW, arrivedHome, isDressed, isHome, isOn, outfitHintSteps, pieceAt, readGot } from "./lib/walkmap-outfit.js";
import { createQuizHint } from "./quiz-hint.js";

const MESSAGE_SECONDS = 4;
const THOUGHT_SECONDS = 9;

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function showMessage(mission, text) {
  mission.message.textContent = text;
  mission.message.hidden = false;
  clearTimeout(mission.messageTimer);
  mission.messageTimer = setTimeout(() => (mission.message.hidden = true), MESSAGE_SECONDS * 1000);
}

function think(mission, text) {
  mission.thought.textContent = text;
  mission.thought.hidden = false;
  clearTimeout(mission.thoughtTimer);
  mission.thoughtTimer = setTimeout(() => (mission.thought.hidden = true), THOUGHT_SECONDS * 1000);
}

function pieceRow(item) {
  const row = element("li", "walkmap-outfit-piece");
  const picture = Object.assign(element("img", "walkmap-outfit-image"), { src: item.image, alt: item.name, draggable: false });
  row.append(picture, element("span", "walkmap-outfit-tick", "✓"));
  return row;
}

// Missing pieces stay out of the list, so it never tells what is left to find.
function renderList(mission) {
  mission.list.replaceChildren(...mission.items.filter((item) => isOn(item, mission.got)).map(pieceRow));
}

async function save(mission) {
  await mission.progress.saveCrossword?.(mission.key, [...mission.got, ...(mission.home ? [HOME_ROW] : [])]);
  if (!mission.home || mission.progress.isCompleted(mission.key)) return;
  await mission.progress.complete(mission.key);
  mission.card.classList.add("task--done");
}

function getPiece(mission, item) {
  mission.got = [...mission.got, item.id];
  renderList(mission);
  showMessage(mission, item.message);
  if (isDressed(mission.items, mission.got)) {
    think(mission, mission.outfit.done);
    mission.hint?.remove();
  }
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

function comeHome(mission) {
  mission.home = true;
  think(mission, mission.outfit.home.thought);
  save(mission).catch(() => showMessage(mission, "Kunde inte spara. Försök igen."));
}

function update(mission, position) {
  mission.still = standStill(mission.still, position, performance.now());
  if (!mission.still.fire) return;
  if (arrivedHome(mission.outfit, mission.got, mission.home, position)) return comeHome(mission);
  const item = pieceAt(mission.items, mission.got, position);
  if (item) getPiece(mission, item);
}

/** The chokladboll that tells, one hint at a time, where to look for a piece not got yet. */
function outfitHint(mission, task) {
  if (!task.outfit.hints?.length || isDressed(mission.items, mission.got)) return null;
  const isBought = (hintKey) => mission.progress.isWordRevealed?.(hintKey) ?? false;
  const steps = () => outfitHintSteps(task.outfit.hints, mission.got, mission.key, isBought);
  return createQuizHint({ task, key: mission.key, progress: mission.progress, steps });
}

/**
 * options: { field, task, key, progress, card, getPosition } where task.outfit is { intro, done, home, items }, home
 * is { at: [x, y], thought }, hints (optional) is [{ piece, text }] for the chokladboll and each
 * item is { id, name, image } with have: true when Haris owns it from the start, otherwise at: [x, y], place and
 * message for where he gets it.
 * Returns: { update(position), drawMarks(context, camera), hint } for the map's game loop; hint is the chokladboll
 * element to show with the map, or null.
 */
export function addOutfit({ field, task, key, progress, card, getPosition }) {
  const items = task.outfit.items;
  const mission = { field, outfit: task.outfit, items, key, progress, card, still: null };
  const saved = progress.crosswordEntries?.(key);
  mission.got = progress.isCompleted(key) ? items.map((item) => item.id) : readGot(items, saved);
  mission.home = progress.isCompleted(key) || isHome(saved);
  mission.list = element("ul", "walkmap-outfit");
  mission.list.setAttribute("aria-label", "Bovkläder");
  mission.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  mission.message.setAttribute("role", "status");
  mission.thought = Object.assign(element("p", "walkmap-thought"), { hidden: true });
  mission.thought.setAttribute("role", "status");
  field.append(mission.list, mission.message, mission.thought);
  renderList(mission);
  if (mission.got.length === 0 && !progress.isCompleted(key)) think(mission, task.outfit.intro);
  mission.hint = outfitHint(mission, task);
  return {
    hint: mission.hint,
    update: (position) => update(mission, position),
    drawMarks: (context, camera) => placeThought(mission, camera, getPosition()),
  };
}
