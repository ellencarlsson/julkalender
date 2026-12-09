/**
 * Door 17's eating mission on the walkable map: the hunger bar, the "eat" controls (Space/E or the
 * Ät button on phones), picking Ellen up, found chokladbollar, the place hints, the messages, saving
 * what was taken and P for the map position.
 */
import { arrive, eat, fullness, nextHint } from "./lib/walkmap-quest.js";
import { CHOKLADBOLL_QUESTION, chokladbollIcon } from "./task-ui.js";

const MESSAGE_SECONDS = 3;
const HINT_TEXTS = {
  noPoints: "Du har ätit upp alla chokladbollar 😭 Leta efter fler eller klara fler sidequests.",
  noMore: "Det finns inga fler ledtrådar just nu.",
  failed: "Kunde inte köpa ledtråden. Försök igen.",
};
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

const tryEat = (quest, position) => take(quest, eat(quest.places, quest.eaten, position));

function hintKey(quest, placeId) {
  return `${quest.key}|hint-${placeId}`;
}

const boughtHints = (quest) => quest.places.filter((place) => quest.progress.isWordRevealed?.(hintKey(quest, place.id)));

function renderHints(quest, ...extra) {
  const bought = boughtHints(quest).map((place) => element("p", "walkmap-hint-text", place.hint));
  const next = nextHint(quest.places, quest.eaten, boughtHints(quest).map((place) => place.id));
  const buy = next ? Object.assign(element("button", "walkmap-hint-buy", CHOKLADBOLL_QUESTION), { type: "button" }) : null;
  buy?.addEventListener("click", () => buyHint(quest, next));
  quest.hintPanel.replaceChildren(...bought, ...extra, buy ?? element("p", "", HINT_TEXTS.noMore));
}

async function buyHint(quest, place) {
  if ((quest.progress.hintBalance?.() ?? 0) < 1) return renderHints(quest, element("p", "", HINT_TEXTS.noPoints));
  try {
    await quest.progress.useHint(hintKey(quest, place.id));
    renderHints(quest);
  } catch {
    renderHints(quest, element("p", "", HINT_TEXTS.failed));
  }
}

function hintControls(quest) {
  const button = Object.assign(element("button", "walkmap-hint-button"), { type: "button" });
  button.setAttribute("aria-label", "Ledtrådar");
  button.append(chokladbollIcon());
  quest.hintPanel = Object.assign(element("div", "walkmap-hint-panel"), { hidden: true });
  button.addEventListener("click", () => {
    quest.hintPanel.hidden = !quest.hintPanel.hidden;
    if (!quest.hintPanel.hidden) renderHints(quest);
  });
  return [button, quest.hintPanel];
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
 * Returns: { update(position), hasEllen(), ellenStart() } for the map's game loop.
 */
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
  field.append(hungerBar(quest), quest.message, eatButton, ...hintControls(quest), positionReadout(field, getPosition));
  renderBar(quest);
  const pickups = new Set(task.places.filter((place) => place.kind === "pickup").map((place) => place.id));
  return {
    update(position) {
      const picked = arrive(quest.places, quest.eaten, position);
      if (picked) take(quest, picked);
    },
    hasEllen: () => [...pickups].some((id) => quest.eaten.includes(id)),
    ellenStart: () => {
      const place = task.places.find((candidate) => pickups.has(candidate.id));
      return { x: place.x, y: place.y };
    },
  };
}
