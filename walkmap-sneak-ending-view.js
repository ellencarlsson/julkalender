/**
 * Door 24's ending on the walkable map, once every bike is flat: Haris walks home and taps Sov, wakes to day in
 * his own clothes, hears the bike shop's news when he stands still outside it, and last reads the letter with his
 * Christmas present at his door.
 */
import { drawEnvelope, letterSheet, placeThought } from "./walkmap-letter-view.js";
import { standStill } from "./lib/walkmap-quest.js";
import { HOME_STEP, LETTER_STEP, SHOP_STEP, SLEPT_STEP, canOpenEndLetter, canSleep, isDay, nextEnding, reachedEnding } from "./lib/walkmap-sneak-ending.js";

const SLEEP_MS = 3000;
const SAYS_SECONDS = 9;

// What to do next, keyed by the step still to come; going home for the letter is left for the player to work out.
const HINTS = {
  [HOME_STEP]: "Alla cyklar är punkterade. Smyg hem och sov!",
  [SLEPT_STEP]: "Hemma igen. Tryck på Sov.",
  [SHOP_STEP]: "God morgon! Gå till Torpas Cykelverkstad.",
  done: "Alla cyklar är punkterade!",
};

const element = (tag, className, text) => Object.assign(document.createElement(tag), { className, ...(text !== undefined && { textContent: text }) });

function button(label, onClick) {
  const control = Object.assign(element("button", "walkmap-knock", label), { type: "button", hidden: true });
  control.addEventListener("click", onClick);
  return control;
}

function addStep(end, step) {
  end.steps = [...end.steps, step];
  end.save();
}

/** The map fades to dark and back; it is day by the time it shows again. */
function sleep(end) {
  if (end.sleeping) return;
  end.sleeping = true;
  end.sleepButton.hidden = true;
  const dark = element("div", "walkmap-sleep", "Zzz …");
  end.field.append(dark);
  setTimeout(() => addStep(end, SLEPT_STEP), SLEEP_MS / 2);
  setTimeout(() => {
    dark.remove();
    end.sleeping = false;
    end.say(HINTS[SHOP_STEP]);
  }, SLEEP_MS);
}

function shopSays(end) {
  end.thought.textContent = end.ending.shop.says;
  end.thought.hidden = false;
  setTimeout(() => (end.thought.hidden = true), SAYS_SECONDS * 1000);
}

/** The letter counts as read once it is put away, so the door's reward never covers it. */
function openLetter(end) {
  if (end.reading) return;
  end.reading = true;
  end.openButton.hidden = true;
  const { text, image } = end.ending.letter;
  end.show(text, "letter", () => addStep(end, LETTER_STEP), image);
}

function update(end, position) {
  end.sleepButton.hidden = end.sleeping || !canSleep(end.ending, end.steps, position);
  end.openButton.hidden = end.reading || !canOpenEndLetter(end.ending, end.steps, position);
  end.still = standStill(end.still, position, performance.now());
  const step = reachedEnding(end.ending, end.steps, position, end.still.fire);
  if (!step) return;
  addStep(end, step);
  if (step === HOME_STEP) end.say(HINTS[SLEPT_STEP]);
  if (step === SHOP_STEP) shopSays(end);
}

function draw(end, context, camera) {
  if (nextEnding(end.steps) === LETTER_STEP && !end.reading) drawEnvelope(context, camera, end.ending.letter.at);
  const [x, y] = end.ending.shop.at;
  placeThought(end, camera, { x, y });
}

/**
 * options: { field, ending, steps, save(), say(text) } where ending is { home: [x, y], shop: { at, says },
 * letter: { at, text, image? } }, steps are the ending's steps done so far, save() stores them and say(text)
 * shows a short message.
 * Returns: { steps(), finished(), isDay(), hint(), update(position), draw(context, camera) }.
 */
export function addEnding({ field, ending, steps, save, say }) {
  const end = { field, ending, steps, save, say, still: null, sleeping: false, reading: false };
  end.sleepButton = button("Sov", () => sleep(end));
  end.openButton = button("Öppna brevet", () => openLetter(end));
  end.thought = Object.assign(element("p", "walkmap-thought"), { hidden: true });
  end.thought.setAttribute("role", "status");
  field.append(end.sleepButton, end.openButton, end.thought, letterSheet(end));
  return {
    steps: () => end.steps,
    finished: () => end.steps.includes(LETTER_STEP),
    isDay: () => isDay(end.steps),
    hint: () => HINTS[nextEnding(end.steps) ?? "done"] ?? HINTS.done,
    update: (position) => update(end, position),
    draw: (context, camera) => draw(end, context, camera),
  };
}
