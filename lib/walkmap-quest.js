/**
 * Door 17's eating mission. Places have a kind: "pickup" (Ellen, picked up by walking there; needed
 * before anything else), "food" (fills the hunger bar to 99% together), "treat" (a chokladboll) and
 * "dessert" (only at 99%; fills the bar and completes the mission).
 */

// Map pixels are metres; the places' positions are estimated, so "outside" is generous.
const REACH = 35;
const FOOD_FULLNESS = 99;

export const NOTHING_HERE = "Här finns inget att äta.";
export const ALREADY_EATEN = "Du har redan ätit här.";
export const ALREADY_TAKEN = "Du har redan tagit chokladbollen här.";

/** The nearest place within reach, since some places sit only a few metres apart. */
export function placeAt(places, position) {
  const distance = (place) => Math.hypot(place.x - position.x, place.y - position.y);
  const inReach = places.filter((place) => distance(place) <= REACH);
  return inReach.reduce((nearest, place) => (distance(place) < distance(nearest) ? place : nearest), inReach[0]) ?? null;
}

const ofKind = (places, kind) => places.filter((place) => place.kind === kind);
const pickupMissing = (places, eaten) => ofKind(places, "pickup").some((place) => !eaten.includes(place.id));

/** Percent full: each food place adds an equal share of 99, and dessert tops it up to 100. */
export function fullness(places, eaten) {
  const done = new Set(eaten);
  if (ofKind(places, "dessert").some((place) => done.has(place.id))) return 100;
  const food = ofKind(places, "food");
  return Math.round((FOOD_FULLNESS * food.filter((place) => done.has(place.id)).length) / food.length);
}

/** Knocking at the pickup place picks Ellen up: { eaten, message, chokladboll }, or null if there is no door to knock on. */
export function knock(places, eaten, position) {
  const place = placeAt(places, position);
  if (place?.kind !== "pickup" || eaten.includes(place.id)) return null;
  return { eaten: [...eaten, place.id], message: place.message, chokladboll: place.id };
}

/**
 * Places open in mission order: nothing before Ellen is picked up, then the food places and the treat,
 * and the dessert only once every food place is eaten. Locked places act as if nothing were there.
 * The nearest place of all decides, so standing outside a locked place never eats next door.
 */
function openPlaces(places, eaten) {
  if (pickupMissing(places, eaten)) return [];
  const allFoodEaten = ofKind(places, "food").every((food) => eaten.includes(food.id));
  return places.filter((place) => ["food", "treat"].includes(place.kind) || (place.kind === "dessert" && allFoodEaten));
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
  const result = { eaten: [...eaten, place.id], message: place.message, done: place.kind === "dessert" };
  return place.kind === "treat" ? { ...result, chokladboll: place.id } : result;
}

const HINT_ORDER = ["food", "treat", "dessert"];

/** The place the next bought hint is about: the pickup until Ellen is along, then untaken places, dessert last. */
export function nextHint(places, eaten, bought) {
  const open = (place) => place.hint && !eaten.includes(place.id) && !bought.includes(place.id);
  if (pickupMissing(places, eaten)) return ofKind(places, "pickup").find(open) ?? null;
  return HINT_ORDER.flatMap((kind) => ofKind(places, kind)).find(open) ?? null;
}
