/** "Använd ledtråd" for quiz tasks: chokladbollar (hint points) buy the task's hints, one step at a time, for good. */
import { quizHintSteps } from "./lib/quiz.js";
import { CHOKLADBOLL_QUESTION, chokladbollIcon, paragraph } from "./task-ui.js";

const HINT_MESSAGES = {
  ask: CHOKLADBOLL_QUESTION,
  askMore: (cost, first) => `Vill du äta upp ${cost} chokladbollar och få en ledtråd${first ? "" : " till"}?`,
  noPoints: "Du har ätit upp alla chokladbollar 😭 Klara fler sidequests för att samla fler.",
  tooFew: (cost) => `Den här ledtråden kostar ${cost} chokladbollar, och så många har du inte. Klara fler sidequests för att samla fler.`,
  failed: "Kunde inte använda ledtråden. Försök igen.",
};


function smallButton(text, className, onClick) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: `small ${className}`, textContent: text });
  button.addEventListener("click", onClick);
  return button;
}

/** Shows content in the pop-up under the chokladboll, or closes it when given nothing. */
function showPopover(ctx, ...children) {
  ctx.panel.replaceChildren(...children);
  ctx.panel.hidden = children.length === 0;
}

const isPaid = (ctx, step) => step.keys.every((key) => ctx.progress.isWordRevealed?.(key));
// Steps are read fresh every time, so a task whose hints follow its own state can pass a function.
const stepsOf = (ctx) => ctx.steps();
const nextStep = (ctx) => stepsOf(ctx).find((step) => !isPaid(ctx, step)) ?? null;
const hasText = (ctx) => stepsOf(ctx).some((step) => step.reveals === "text");
/** Every hint text bought so far, in order. */
const paidTexts = (ctx) =>
  stepsOf(ctx).filter((step) => step.reveals === "text" && isPaid(ctx, step)).map((step) => paragraph("quiz-hint-text", `Ledtråd: ${step.text}`));

/** After paying: masses show in the task, text shows in the pop-up, and a button with nothing left goes away. */
function showBought(ctx, step) {
  if (step.reveals === "mass") ctx.onReveal?.();
  if (step.reveals === "text") return showPopover(ctx, ...paidTexts(ctx));
  if (!nextStep(ctx) && !hasText(ctx)) return ctx.box.remove();
  showPopover(ctx);
}

async function spendHint(ctx, step) {
  ctx.panel.querySelectorAll("button").forEach((button) => (button.disabled = true));
  try {
    for (const key of step.keys) await ctx.progress.useHint(key);
    showBought(ctx, step);
  } catch {
    showPopover(ctx, paragraph("", HINT_MESSAGES.failed));
  }
}

function askToSpend(ctx, step) {
  const cost = step.keys.length;
  showPopover(
    ctx,
    ...paidTexts(ctx),
    paragraph("", cost > 1 ? HINT_MESSAGES.askMore(cost, stepsOf(ctx)[0] === step) : HINT_MESSAGES.ask),
    smallButton("Ja", "hint-yes", () => spendHint(ctx, step)),
    smallButton("Nej", "hint-no", () => showPopover(ctx)),
  );
}

/** The chokladboll toggles the pop-up; once every hint is paid for it just shows the texts again. */
function onHintIcon(ctx) {
  if (!ctx.panel.hidden) return showPopover(ctx);
  const step = nextStep(ctx);
  if (!step) return showPopover(ctx, ...paidTexts(ctx));
  const cost = step.keys.length;
  if ((ctx.progress.hintBalance?.() ?? 0) < cost) {
    return showPopover(ctx, paragraph("", cost > 1 ? HINT_MESSAGES.tooFew(cost) : HINT_MESSAGES.noPoints));
  }
  askToSpend(ctx, step);
}

function hintIcon(ctx) {
  const button = smallButton("", "quiz-hint-icon", () => onHintIcon(ctx));
  button.append(chokladbollIcon());
  const label = nextStep(ctx) ? "Använd ledtråd" : "Visa ledtråden";
  button.setAttribute("aria-label", nextStep(ctx) ? `${label} (kostar chokladbollar)` : label);
  button.title = label;
  return button;
}

/**
 * Builds the hint area of a quiz task: the chokladboll button and its pop-up.
 *
 * Args:
 *   options: { task, key, progress, onReveal, steps } where key is the task key, onReveal runs when
 *     hidden masses have just been paid for, and steps (optional) returns the current hint steps
 *     ({ keys, reveals: "text", text }) for hints that change as the task is played.
 * Returns:
 *   The hint element, or null when there is no hint text and nothing left to buy.
 */
export function createQuizHint({ task, key, progress, onReveal, steps }) {
  const fixed = steps ? null : quizHintSteps(task, key);
  const ctx = { task, progress, onReveal, steps: steps ?? (() => fixed) };
  if (!hasText(ctx) && !nextStep(ctx)) return null;
  ctx.box = Object.assign(document.createElement("div"), { className: "quiz-hint" });
  ctx.panel = Object.assign(document.createElement("div"), { className: "quiz-hint-panel hint-popover", hidden: true });
  ctx.panel.setAttribute("role", "status");
  ctx.box.append(hintIcon(ctx), ctx.panel);
  return ctx.box;
}
