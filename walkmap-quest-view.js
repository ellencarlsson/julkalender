/**
 * Door 17's eating mission on the walkable map: the hunger bar, the "eat" controls (Space/E or the
 * Ät button on phones), picking Ellen up, found chokladbollar, the place hints, the messages, saving
 * what was taken and P for the map position.
 */
import { eat, ellenAlong, fullness, knock, nextHint, remindAt } from "./lib/walkmap-quest.js";
import { createQuizHint } from "./quiz-hint.js";

const MESSAGE_SECONDS = 3;
const EAT_KEYS = new Set([" ", "e", "E"]);

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function showMessage(quest, text) {
  quest.message.textContent = text;
  quest.message.hidden = false;
  clearTimeout(quest.messageTimer);
  quest.messageTimer = setTimeout(() => (quest.message.hidden = true), MESSAGE_SECONDS * 1000);
}

function renderBar(quest) {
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
  showMessage(quest, result.message);
  if (result.eaten === quest.eaten) return;
  quest.eaten = result.eaten;
  renderBar(quest);
  save(quest, result).catch(() => showMessage(quest, "Kunde inte spara. Försök igen."));
}

/** Shows the treat's reminder once per visit, when Haris heads home without it. */
function remind(quest, position) {
  const reminder = quest.reminded ? null : remindAt(quest.places, quest.eaten, position);
  if (!reminder) return;
  quest.reminded = true;
  showMessage(quest, reminder);
}

/** Space/E knocks while Haris stands at Ellen's door, and eats everywhere else. */
function act(quest, position) {
  take(quest, knock(quest.places, quest.eaten, position) ?? eat(quest.places, quest.eaten, position));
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
 * Returns: { update(position), hasEllen(), ellenStart() } for the map's game loop, and hint: the
 *   calendar's chokladboll hint element to show under the map.
 */
export function addQuest({ field, task, key, progress, card, getPosition }) {
  const saved = progress.crosswordEntries?.(key);
  const quest = { places: task.places, key, progress, card, eaten: Array.isArray(saved) ? saved : [] };
  quest.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  quest.message.setAttribute("role", "status");
  const eatButton = Object.assign(element("button", "walkmap-eat", "Ät"), { type: "button" });
  eatButton.addEventListener("click", () => act(quest, getPosition()));
  const knockButton = Object.assign(element("button", "walkmap-knock", "Knacka på"), { type: "button", hidden: true });
  knockButton.addEventListener("click", () => act(quest, getPosition()));
  field.addEventListener("keydown", (event) => {
    if (!EAT_KEYS.has(event.key) || event.repeat) return;
    event.preventDefault();
    act(quest, getPosition());
  });
  field.append(hungerBar(quest), quest.message, eatButton, knockButton, positionReadout(field, getPosition));
  renderBar(quest);
  const pickups = new Set(task.places.filter((place) => place.kind === "pickup").map((place) => place.id));
  return {
    hint: createQuizHint({ task, key, progress, steps: () => hintSteps(quest) }),
    update(position) {
      const knocked = knock(quest.places, quest.eaten, position);
      knockButton.hidden = !knocked;
      knockButton.textContent = knocked?.returning ? "Lämna tillbaka Ellen" : "Knacka på";
      remind(quest, position);
    },
    hasEllen: () => ellenAlong(quest.places, quest.eaten),
    ellenStart: () => {
      const place = task.places.find((candidate) => pickups.has(candidate.id));
      return { x: place.x, y: place.y };
    },
  };
}
