/** Door 17's eating mission: food places fill the hunger bar to 99%, then dessert fills it up. */

// Map pixels are metres; the places' positions are estimated, so "outside" is generous.
const REACH = 35;
const FOOD_FULLNESS = 99;

export const NOTHING_HERE = "Här finns inget att äta.";
export const ALREADY_EATEN = "Du har redan ätit här.";
export const NOT_FULL_YET = "Du är inte mätt nog för efterrätt än.";

/** The nearest place within reach, since some places sit only a few metres apart. */
export function placeAt(places, position) {
  const distance = (place) => Math.hypot(place.x - position.x, place.y - position.y);
  const inReach = places.filter((place) => distance(place) <= REACH);
  return inReach.reduce((nearest, place) => (distance(place) < distance(nearest) ? place : nearest), inReach[0]) ?? null;
}

const foodPlaces = (places) => places.filter((place) => place.kind === "food");

/** Percent full: each food place adds an equal share of 99, and dessert tops it up to 100. */
export function fullness(places, eaten) {
  const done = new Set(eaten);
  if (places.some((place) => place.kind === "dessert" && done.has(place.id))) return 100;
  const food = foodPlaces(places);
  return Math.round((FOOD_FULLNESS * food.filter((place) => done.has(place.id)).length) / food.length);
}

/**
 * What pressing "eat" at a position does.
 *
 * Returns: { eaten, message, done } with the updated list of eaten place ids, the message to show
 * and whether the mission is now complete.
 */
export function eat(places, eaten, position) {
  const place = placeAt(places, position);
  const unchanged = (message) => ({ eaten, message, done: false });
  if (!place) return unchanged(NOTHING_HERE);
  if (eaten.includes(place.id)) return unchanged(ALREADY_EATEN);
  const isDessert = place.kind === "dessert";
  if (isDessert && foodPlaces(places).some((food) => !eaten.includes(food.id))) return unchanged(NOT_FULL_YET);
  return { eaten: [...eaten, place.id], message: place.message, done: isDessert };
}
