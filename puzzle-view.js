/**
 * Picture puzzle: the picture is cut into square pieces that start shuffled and turned. Tap two pieces
 * to swap them, or tap the picked piece again to turn it a quarter clockwise. With task.spareMoves
 * there is a move limit; running out shuffles the puzzle again. The state is saved as you go.
 */
import { decodeState, encodeState, isSolved, minimumMoves, shuffledOrder, shuffledTurns, swapPieces, turnPiece } from "./lib/puzzle.js";
import { paragraph } from "./task-ui.js";

const element = (tag, className) => Object.assign(document.createElement(tag), { className });
const hasLimit = (task) => Number.isInteger(task.spareMoves);

/** Shows one piece of the picture by sliding the whole picture behind the tile. */
function paintPiece(tile, piece, turn, { cols, rows }) {
  const [col, row] = [piece % cols, Math.floor(piece / cols)];
  tile.style.backgroundPositionX = `${cols > 1 ? (col / (cols - 1)) * 100 : 0}%`;
  tile.style.backgroundPositionY = `${rows > 1 ? (row / (rows - 1)) * 100 : 0}%`;
  tile.style.setProperty("--turn", `${turn * 90}deg`);
}

function render(ctx) {
  ctx.tiles.forEach((tile, place) => {
    paintPiece(tile, ctx.order[place], ctx.turns[place], ctx.task);
    tile.classList.toggle("puzzle-piece--selected", place === ctx.selected);
  });
  if (ctx.moves) ctx.moves.textContent = `Drag kvar: ${ctx.movesLeft}`;
}

/** A fresh shuffle; the limit is the fewest moves it needs plus the spare ones, so every shuffle is as fair. */
function shuffle(ctx) {
  const count = ctx.task.cols * ctx.task.rows;
  ctx.order = shuffledOrder(count);
  ctx.turns = shuffledTurns(count);
  ctx.movesLeft = hasLimit(ctx.task) ? minimumMoves(ctx.order, ctx.turns) + ctx.task.spareMoves : null;
}

function save(ctx) {
  ctx.progress.saveCrossword?.(ctx.key, encodeState(ctx)).catch(() => {});
}

async function solve(ctx) {
  ctx.done = true;
  ctx.board.classList.add("puzzle-board--solved");
  ctx.moves?.remove();
  ctx.status.textContent = "Pusslet är klart!";
  try {
    await ctx.progress.complete(ctx.key);
    ctx.card.classList.add("task--done");
  } catch {
    ctx.status.textContent = "Kunde inte spara. Försök igen.";
  }
}

/** Tapping the picked piece turns it; tapping another swaps the two. */
function makeMove(ctx, place) {
  if (ctx.selected === place) ctx.turns = turnPiece(ctx.turns, place);
  else {
    ctx.order = swapPieces(ctx.order, ctx.selected, place);
    ctx.turns = swapPieces(ctx.turns, ctx.selected, place);
    ctx.selected = null;
  }
  if (ctx.movesLeft !== null) ctx.movesLeft--;
}

function afterMove(ctx) {
  ctx.status.textContent = "";
  if (isSolved(ctx.order, ctx.turns)) {
    save(ctx);
    return solve(ctx);
  }
  if (ctx.movesLeft === 0) {
    shuffle(ctx);
    ctx.selected = null;
    ctx.status.textContent = "Slut på drag! Pusslet har blandats om.";
  }
  save(ctx);
}

function onTap(ctx, place) {
  if (ctx.done) return;
  if (ctx.selected === null) ctx.selected = place;
  else {
    makeMove(ctx, place);
    afterMove(ctx);
  }
  render(ctx);
}

function pieceButton(ctx, place) {
  const tile = Object.assign(element("button", "puzzle-piece"), { type: "button" });
  tile.style.backgroundImage = `url("${ctx.task.picture}")`;
  tile.style.backgroundSize = `${ctx.task.cols * 100}% ${ctx.task.rows * 100}%`;
  tile.setAttribute("aria-label", `Pusselbit ${place + 1}`);
  tile.addEventListener("click", () => onTap(ctx, place));
  return tile;
}

/** Square pieces: the board's shape follows the grid, so the picture should have the same cols:rows shape. */
function buildBoard(ctx) {
  ctx.board = element("div", "puzzle-board");
  ctx.board.style.gridTemplateColumns = `repeat(${ctx.task.cols}, 1fr)`;
  ctx.board.style.aspectRatio = `${ctx.task.cols} / ${ctx.task.rows}`;
  ctx.tiles = ctx.order.map((_, place) => pieceButton(ctx, place));
  ctx.board.append(...ctx.tiles);
  if (ctx.done) ctx.board.classList.add("puzzle-board--solved");
  return ctx.board;
}

function restoreState(ctx) {
  const count = ctx.task.cols * ctx.task.rows;
  if (ctx.done) return Object.assign(ctx, { order: [...Array(count).keys()], turns: Array(count).fill(0), movesLeft: null });
  const saved = decodeState(ctx.progress.crosswordEntries?.(ctx.key), count);
  if (!saved) return shuffle(ctx);
  Object.assign(ctx, saved);
  // A save from when the door had a limit still carries moves left; without spareMoves it must not count down.
  if (!hasLimit(ctx.task)) ctx.movesLeft = null;
  else if (saved.movesLeft === null) ctx.movesLeft = minimumMoves(ctx.order, ctx.turns) + ctx.task.spareMoves;
}

/** A tap anywhere outside the board lets go of the picked piece; the listener leaves with the board. */
function listenForOutsideTaps(ctx) {
  const onTapAnywhere = (event) => {
    if (ctx.board.isConnected) ctx.shown = true;
    else if (ctx.shown) return document.removeEventListener("click", onTapAnywhere);
    if (ctx.selected === null || ctx.board.contains(event.target)) return;
    ctx.selected = null;
    render(ctx);
  };
  document.addEventListener("click", onTapAnywhere);
}

/**
 * Builds a picture puzzle task.
 *
 * Args:
 *   options: { task, key, progress, card } with task.picture, task.cols, task.rows and optional task.spareMoves.
 * Returns:
 *   The elements to append to the card.
 */
export function createPuzzle({ task, key, progress, card }) {
  const ctx = { task, key, progress, card, done: progress.isCompleted(key), selected: null };
  restoreState(ctx);
  const board = buildBoard(ctx);
  listenForOutsideTaps(ctx);
  ctx.status = paragraph("task-status puzzle-status", ctx.done ? "Pusslet är klart!" : "");
  ctx.status.setAttribute("role", "status");
  if (hasLimit(task) && !ctx.done) ctx.moves = paragraph("puzzle-moves", "");
  render(ctx);
  return ctx.moves ? [ctx.moves, board, ctx.status] : [board, ctx.status];
}
