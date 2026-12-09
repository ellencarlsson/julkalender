/**
 * Door 17's eating mission on the walkable map: the hunger bar, the "eat" controls (Space/E or the
 * Ät button on phones), the messages, saving what was eaten and P for the map position.
 */
import { eat, fullness } from "./lib/walkmap-quest.js";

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

async function save(quest, done) {
  await quest.progress.saveCrossword(quest.key, quest.eaten);
  if (!done || quest.progress.isCompleted(quest.key)) return;
  await quest.progress.complete(quest.key);
  quest.card.classList.add("task--done");
}

function tryEat(quest, position) {
  const result = eat(quest.places, quest.eaten, position);
  showMessage(quest, result.message);
  if (result.eaten === quest.eaten) return;
  quest.eaten = result.eaten;
  renderBar(quest);
  save(quest, result.done).catch(() => showMessage(quest, "Kunde inte spara. Försök igen."));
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

/** options: { field, task, key, progress, card, getPosition } where task.places lists the places. */
export function addQuest({ field, task, key, progress, card, getPosition }) {
  const saved = progress.crosswordEntries?.(key);
  const quest = { places: task.places, key, progress, card, eaten: Array.isArray(saved) ? saved : [] };
  quest.message = Object.assign(element("p", "walkmap-message"), { hidden: true });
  quest.message.setAttribute("role", "status");
  const eatButton = Object.assign(element("button", "walkmap-eat", "Ät"), { type: "button" });
  eatButton.addEventListener("click", () => tryEat(quest, getPosition()));
  field.addEventListener("keydown", (event) => {
    if (!EAT_KEYS.has(event.key) || event.repeat) return;
    event.preventDefault();
    tryEat(quest, getPosition());
  });
  field.append(hungerBar(quest), quest.message, eatButton, positionReadout(field, getPosition));
  renderBar(quest);
}
