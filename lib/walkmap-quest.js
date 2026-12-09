/**
 * Door 10's eating mission, in order: knock at the "pickup" place to bring Ellen along, eat at every
 * "food" place (together 99% of the hunger bar), the "dessert" (tops it up), walk Ellen back to her
 * door, and last take the "treat" (a chokladboll in a shop window), which completes the level.
 */

// Map pixels are metres; the places' positions are estimated, so "outside" is generous.
const REACH = 35;
const FOOD_FULLNESS = 99;

export const NOTHING_HERE = "Här finns inget att äta.";
export const ALREADY_EATEN = "Du har redan ätit här.";
export const ALREADY_TAKEN = "Du har redan tagit chokladbollen här.";

/** The nearest place within reach, since some places sit only a few metres apart. */
export function placeAt(places, position) {
  const away = (place) => distance(place, position);
  const inReach = places.filter((place) => away(place) <= REACH);
  return inReach.reduce((nearest, place) => (away(place) < away(nearest) ? place : nearest), inReach[0]) ?? null;
}

const ofKind = (places, kind) => places.filter((place) => place.kind === kind);
const pickupMissing = (places, eaten) => ofKind(places, "pickup").some((place) => !eaten.includes(place.id));
const backHome = (place) => `${place.id}|back`;
const allTaken = (places, kind, eaten) => ofKind(places, kind).every((place) => eaten.includes(place.id));
const ellenHome = (places, eaten) => ofKind(places, "pickup").every((place) => eaten.includes(backHome(place)));
const distance = (place, position) => Math.hypot(place.x - position.x, place.y - position.y);

/** Whether Ellen walks along: picked up and not yet back home. */
export function ellenAlong(places, eaten) {
  return ofKind(places, "pickup").some((place) => eaten.includes(place.id) && !eaten.includes(backHome(place)));
}

/** Percent full: each food place adds an equal share of 99, and dessert tops it up to 100. */
export function fullness(places, eaten) {
  const done = new Set(eaten);
  if (ofKind(places, "dessert").some((place) => done.has(place.id))) return 100;
  const food = ofKind(places, "food");
  return Math.round((FOOD_FULLNESS * food.filter((place) => done.has(place.id)).length) / food.length);
}

/**
 * Knocking at Ellen's door picks her up: { eaten, message, chokladboll }; after the dessert it walks
 * her back home instead: { eaten, message, returning: true }. Null when there is nothing to knock for.
 */
export function knock(places, eaten, position) {
  const place = placeAt(places, position);
  if (place?.kind !== "pickup" || eaten.includes(backHome(place))) return null;
  if (!eaten.includes(place.id)) return { eaten: [...eaten, place.id], message: place.message, chokladboll: place.id };
  if (!allTaken(places, "food", eaten) || !allTaken(places, "dessert", eaten)) return null;
  return { eaten: [...eaten, backHome(place)], message: place.returnMessage ?? place.message, returning: true };
}

/** One saved step's messages: the place's own, then the story told once that milestone is reached. */
function stepMessages(places, done, id, milestones) {
  const pickup = ofKind(places, "pickup").find((place) => backHome(place) === id);
  if (pickup) return [pickup.returnMessage ?? pickup.message, ...(milestones.return ?? [])];
  const place = places.find((one) => one.id === id);
  if (!place) return [];
  const reached = { pickup: true, dessert: true, food: allTaken(places, "food", done) };
  return [place.message, ...(reached[place.kind] ? milestones[place.kind] ?? [] : [])];
}

/**
 * Every message so far, oldest first, rebuilt from the saved steps so it survives a reload.
 *
 * Args:
 *   milestones: optional { pickup, food, dessert, return } lists of texts told after picking Ellen up,
 *     the last restaurant, the dessert and walking Ellen home.
 */
export function storyLog(places, eaten, milestones = {}) {
  return eaten.flatMap((id, index) => stepMessages(places, eaten.slice(0, index + 1), id, milestones));
}

const STAND_STILL_MS = 2000;

/**
 * Tracks Haris standing still: { x, y, since, fired, fire }, where fire is true on the one update
 * that reaches two seconds on the same spot. Where the map opened counts as already fired, so a
 * restored position never eats before Haris has walked.
 */
export function standStill(state, position, now) {
  if (!state) return { x: position.x, y: position.y, since: now, fired: true, fire: false };
  if (Math.hypot(position.x - state.x, position.y - state.y) > 1) return { x: position.x, y: position.y, since: now, fired: false, fire: false };
  const fire = !state.fired && now - state.since >= STAND_STILL_MS;
  return { ...state, fired: state.fired || fire, fire };
}
/**
 * Places open in mission order: nothing before Ellen is picked up, then the food places, the dessert
 * once every food place is eaten, and the treat once the dessert is eaten and Ellen is back home.
 * Locked places act as if nothing were there.
 * The nearest place of all decides, so standing outside a locked place never eats next door.
 */
function openPlaces(places, eaten) {
  if (pickupMissing(places, eaten)) return [];
  const unlocked = {
    food: true,
    dessert: allTaken(places, "food", eaten),
    treat: allTaken(places, "dessert", eaten) && ellenHome(places, eaten),
  };
  return places.filter((place) => unlocked[place.kind]);
}

function refusal(places, eaten, place) {
  if (!place || !openPlaces(places, eaten).includes(place)) return NOTHING_HERE;
  if (eaten.includes(place.id)) return place.kind === "treat" ? ALREADY_TAKEN : ALREADY_EATEN;
  return null;
}

/**
 * What pressing "eat" at a position does.
 *
 * Returns: { eaten, message, done } with the updated eaten place ids, the message to show and whether
 * the mission is now complete; a treat also returns chokladboll: the place id it was found at.
 */
export function eat(places, eaten, position) {
  const place = placeAt(places, position);
  const refused = refusal(places, eaten, place);
  if (refused) return { eaten, message: refused, done: false };
  const after = [...eaten, place.id];
  const result = { eaten: after, message: place.message, done: places.every((one) => after.includes(one.id)) && ellenHome(places, after) };
  return place.kind === "treat" ? { ...result, chokladboll: place.id } : result;
}

const HINT_ORDER = ["food", "dessert", "treat"];

/** The place the next bought hint is about: the pickup until Ellen is along, then untaken places in mission order. */
export function nextHint(places, eaten, bought) {
  const open = (place) => place.hint && !eaten.includes(place.id) && !bought.includes(place.id);
  if (pickupMissing(places, eaten)) return ofKind(places, "pickup").find(open) ?? null;
  return HINT_ORDER.flatMap((kind) => ofKind(places, kind)).find(open) ?? null;
}
