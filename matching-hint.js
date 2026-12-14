/** "Använd ledtråd" for tasks with a chosen piece: choose it, then one chokladboll puts it in its right place. */
import { CHOKLADBOLL_QUESTION, chokladbollIcon, paragraph } from "./task-ui.js";

const MESSAGES = {
  choose: "Tryck först på en karaktär och sedan på chokladbollen, så paras den ihop rätt.",
  ask: CHOKLADBOLL_QUESTION,
  noPoints: "Du har ätit upp alla chokladbollar 😭 Klara fler sidequests för att samla fler.",
  failed: "Kunde inte använda ledtråden. Försök igen.",
};

/** One saved hint per pair, stored with the other used hints. */
export const pairHintKey = (taskKey, pair) => `${taskKey}|pair|${pair}`;

function smallButton(text, className, onClick) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: `small ${className}`, textContent: text });
  button.addEventListener("click", onClick);
  return button;
}

function showPopover(hint, ...children) {
  hint.panel.replaceChildren(...children);
  hint.panel.hidden = children.length === 0;
}

async function spend(hint, pair) {
  hint.panel.querySelectorAll("button").forEach((button) => (button.disabled = true));
  try {
    await hint.progress.useHint(hint.hintKey(hint.key, pair));
    showPopover(hint);
    hint.onReveal(pair);
  } catch {
    showPopover(hint, paragraph("", MESSAGES.failed));
  }
}

function onIcon(hint) {
  if (!hint.panel.hidden) return showPopover(hint);
  const pair = hint.selectedPair();
  if (pair === null) return showPopover(hint, paragraph("", hint.chooseText));
  if ((hint.progress.hintBalance?.() ?? 0) < 1) return showPopover(hint, paragraph("", MESSAGES.noPoints));
  showPopover(
    hint,
    paragraph("", MESSAGES.ask),
    smallButton("Ja", "hint-yes", () => spend(hint, pair)),
    smallButton("Nej", "hint-no", () => showPopover(hint)),
  );
}

/**
 * Builds the chokladboll button and pop-up of a matching task.
 *
 * Args:
 *   options: { key, progress, selectedPair, onReveal, chooseText?, hintKey? } where selectedPair() gives the
 *   chosen piece (or null), onReveal(piece) places it once the chokladboll is spent, chooseText is shown when
 *   nothing is chosen and hintKey(taskKey, piece) names the saved hint.
 * Returns:
 *   The hint element, styled like the quiz hint.
 */
export function createMatchingHint({ key, progress, selectedPair, onReveal, chooseText = MESSAGES.choose, hintKey = pairHintKey }) {
  const box = Object.assign(document.createElement("div"), { className: "quiz-hint" });
  const hint = { key, progress, selectedPair, onReveal, chooseText, hintKey };
  hint.panel = Object.assign(document.createElement("div"), { className: "quiz-hint-panel hint-popover", hidden: true });
  hint.panel.setAttribute("role", "status");
  const icon = smallButton("", "quiz-hint-icon", () => onIcon(hint));
  icon.append(chokladbollIcon());
  icon.setAttribute("aria-label", "Använd ledtråd (kostar 1 chokladboll)");
  icon.title = "Använd ledtråd";
  box.append(icon, hint.panel);
  return box;
}
