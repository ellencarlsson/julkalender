/**
 * Door 17's eating mission on the walkable map: the hunger bar, eating by standing still, knocking at
 * Ellen's door (button or Space/E), found chokladbollar, the place hints, the messages on the map and
 * in the list under it, saving what was taken and P for the map position.
 */
import { eat, ellenAlong, fullness, knock, nextHint, placeAt, standStill, storyLog } from "./lib/walkmap-quest.js";
import { createQuizHint } from "./quiz-hint.js";

const MESSAGE_SECONDS = 3;
const KNOCK_KEYS = new Set([" ", "e", "E"]);

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

/** Shows the newest lines on the map for a while, a little longer when there are several. */
function showMessage(quest, lines) {
  quest.message.textContent = lines.join("\n");
  quest.message.hidden = false;
  clearTimeout(quest.messageTimer);
  quest.messageTimer = setTimeout(() => (quest.message.hidden = true), (MESSAGE_SECONDS + 2 * (lines.length - 1)) * 1000);
}

const storySoFar = (quest) => storyLog(quest.places, quest.eaten, quest.milestones);

function renderLog(quest) {
  const lines = storySoFar(quest);
  quest.log.replaceChildren(...lines.map((line) => element("li", "walkmap-log-line", line)));
  quest.log.hidden = lines.length === 0;
}

// The hunger bar shows up together with Ellen.
function renderBar(quest) {
  quest.bar.hidden = !quest.places.some((place) => place.kind === "pickup" && quest.eaten.includes(place.id));
  const percent = fullness(quest.places, quest.eaten);
  quest.fill.style.width = `${percent}%`;
  quest.percent.textContent = `${percent}%`;
  quest.bar.setAttribute("aria-valuenow", String(percent));
}

async function save(quest, { done, chokladboll }) {
  await quest.progress.saveCrossword(quest.key, quest.eaten);
  if (chokladboll) await quest.progress.findChokladboll?.(`${quest.key}|${chokladboll}`);
  if (!done || quest.progress.isCompleted(quest.key)) return;
  await quest.progress.complete(quest.key);
  quest.card.classList.add("task--done");
}

function take(quest, result) {
  if (result.eaten === quest.eaten) return showMessage(quest, [result.message]);
  const told = storySoFar(quest).length;
  quest.eaten = result.eaten;
  showMessage(quest, storySoFar(quest).slice(told));
  renderBar(quest);
  renderLog(quest);
  save(quest, result).catch(() => showMessage(quest, ["Kunde inte spara. Försök igen."]));
}

function tryKnock(quest, position) {
  const knocked = knock(quest.places, quest.eaten, position);
  if (knocked) take(quest, knocked);
}

/** Two seconds standing still outside a place eats there (or says why not); Ellen's door is knocked on instead. */
function eatWhenStill(quest, position) {
  quest.still = standStill(quest.still, position, performance.now());
  const place = quest.still.fire ? placeAt(quest.places, position) : null;
  if (place && place.kind !== "pickup") take(quest, eat(quest.places, quest.eaten, position));
}

function hintKey(quest, placeId) {
  return `${quest.key}|hint-${placeId}`;
}

/**
 * The mission's hints as steps for the calendar's chokladboll hint: every hint bought so far, then
 * the one the next chokladboll buys (which follows what Haris has done).
 */
function hintSteps(quest) {
  const step = (place) => ({ keys: [hintKey(quest, place.id)], reveals: "text", text: place.hint });
  const bought = quest.places.filter((place) => place.hint && quest.progress.isWordRevealed?.(hintKey(quest, place.id)));
  const next = nextHint(quest.places, quest.eaten, bought.map((place) => place.id));
  return [...bought, ...(next ? [next] : [])].map(step);
}

function hungerBar(quest) {
  quest.bar = element("div", "walkmap-hunger");
  quest.bar.setAttribute("role", "progressbar");
  quest.bar.setAttribute("aria-label", "Mättnad");
  quest.bar.setAttribute("aria-valuemin", "0");
  quest.bar.setAttribute("aria-valuemax", "100");
  quest.fill = element("span", "walkmap-hunger-fill");
  quest.percent = element("span", "walkmap-hunger-percent");
  const track = element("span", "walkmap-hunger-track");
  track.append(quest.fill);
  quest.bar.append(element("span", "walkmap-hunger-label", "Mättnad"), track, quest.percent);
  return quest.bar;
}

function positionReadout(field, getPosition) {
  const readout = Object.assign(element("p", "walkmap-position"), { hidden: true });
  field.addEventListener("keydown", (event) => {
    if (event.key !== "p" && event.key !== "P") return;
    readout.hidden = !readout.hidden;
  });
  const timer = setInterval(() => {
    if (!field.isConnected) clearInterval(timer);
    else if (!readout.hidden) readout.textContent = `${Math.round(getPosition().x)}, ${Math.round(getPosition().y)}`;
  }, 200);
  return readout;
}

/**
 * options: { field, task, key, progress, card, getPosition } where task.places lists the places.
 * Returns: { update(position), hasEllen(), ellenStart() } for the map's game loop, and log (the
 *   message list) and hint (the calendar's chokladboll hint) to show under the map.
 */
export function addQuest({ field, task, key, progress, card, getPosition }) {
  const saved = progress.crosswordEntries?.(key);
  const quest = { places: task.places, milestones: task.milestones, key, progress, card, eaten: Array.isArray(saved) ? saved : [] };
  quest.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  quest.message.setAttribute("role", "status");
  quest.log = element("ol", "walkmap-log");
  const knockButton = Object.assign(element("button", "walkmap-knock", "Knacka på"), { type: "button", hidden: true });
  knockButton.addEventListener("click", () => tryKnock(quest, getPosition()));
  field.addEventListener("keydown", (event) => {
    if (!KNOCK_KEYS.has(event.key) || event.repeat) return;
    event.preventDefault();
    tryKnock(quest, getPosition());
  });
  field.append(hungerBar(quest), quest.message, knockButton, positionReadout(field, getPosition));
  renderBar(quest);
  renderLog(quest);
  const pickups = new Set(task.places.filter((place) => place.kind === "pickup").map((place) => place.id));
  return {
    hint: createQuizHint({ task, key, progress, steps: () => hintSteps(quest) }),
    log: quest.log,
    update(position) {
      const knocked = knock(quest.places, quest.eaten, position);
      knockButton.hidden = !knocked;
      knockButton.textContent = knocked?.returning ? "Lämna tillbaka Ellen" : "Knacka på";
      eatWhenStill(quest, position);
    },
    hasEllen: () => ellenAlong(quest.places, quest.eaten),
    ellenStart: () => {
      const place = task.places.find((candidate) => pickups.has(candidate.id));
      return { x: place.x, y: place.y };
    },
  };
}
