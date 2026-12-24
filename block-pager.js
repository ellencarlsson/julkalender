/** Shows a door's task cards one block at a time, with < > buttons to browse between them. */

/**
 * A door is paged when it asks for it (one recipe per page) or is made of several matching
 * tasks, like one round per champion class.
 */
export function isPagedDoor(tasks, door) {
  if (tasks.length < 2) return false;
  return door?.paged === true || tasks.every((task) => task.type === "matching");
}

const AUTO_NEXT_MS = 1800;

function arrowButton(text, label) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: "block-arrow", textContent: text });
  button.setAttribute("aria-label", label);
  return button;
}

/**
 * Wraps task cards in a pager that shows one card at a time.
 *
 * Args:
 *   cards: the task card elements, in door order.
 *   titles: one heading per card, shown between the arrows; "" shows a "1/7" counter instead.
 * Returns:
 *   The pager element.
 */
export function blockPager(cards, titles) {
  const [prev, next] = [arrowButton("<", "Föregående block"), arrowButton(">", "Nästa block")];
  const title = Object.assign(document.createElement("p"), { className: "block-title" });
  title.setAttribute("aria-live", "polite");
  const nav = Object.assign(document.createElement("div"), { className: "block-nav" });
  nav.append(prev, title, next);
  let index = 0;
  const show = (to) => {
    // A hidden card stays in the page, so it is told to stop anything it is playing.
    if (to !== index) cards[index].dispatchEvent(new CustomEvent("block-hidden"));
    index = to;
    cards.forEach((card, i) => (card.hidden = i !== index));
    title.textContent = titles[index] || `${index + 1}/${cards.length}`;
    prev.disabled = index === 0;
    next.disabled = index === cards.length - 1;
  };
  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  show(0);
  const pager = Object.assign(document.createElement("div"), { className: "block-pager" });
  // After a block is solved, give the player a moment to see the result, then show the next block.
  pager.addEventListener("task-solved", () => {
    if (index < cards.length - 1) setTimeout(() => show(index + 1), AUTO_NEXT_MS);
  });
  pager.append(nav, ...cards);
  return pager;
}
