/** Tests for the murdoku logic. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodePlacement, encodePlacement, isBlocked, peopleInRoom, personAt, placementProblem, roomEdges, roomLabelCells } from "../lib/murdoku.js";

const task = {
  rooms: ["AAB", "ABB", "CCC"],
  roomNames: { A: "Köket", B: "Hallen", C: "Trädgården" },
  objects: [{ cell: [0, 0], name: "Spis", icon: "x", blocks: true }, { cell: [2, 2], name: "Bänk", icon: "y" }],
  items: [{ cell: [0, 2], name: "Degen", icon: "z", question: "Vem?", culprit: "Ellen" }],
  people: [{ name: "Ellen" }, { name: "Haris" }, { name: "Findus" }],
  solution: { Ellen: [1, 2], Haris: [0, 1], Findus: [2, 0] },
};

test("blocking furniture and the item take up their square, other furniture does not", () => {
  assert.equal(isBlocked(task, [0, 0]), true);
  assert.equal(isBlocked(task, [0, 2]), true);
  assert.equal(isBlocked(task, [2, 2]), false);
  assert.equal(isBlocked(task, [1, 1]), false);
});

test("a square draws a border where the room changes or the board ends", () => {
  assert.deepEqual(roomEdges(task, [0, 1]), { top: true, bottom: true, left: false, right: true });
  assert.deepEqual(roomEdges(task, [1, 1]), { top: true, bottom: true, left: true, right: false });
});

test("each room is named in its first square", () => {
  assert.deepEqual([...roomLabelCells(task)], [["A", [0, 0]], ["B", [0, 2]], ["C", [2, 0]]]);
});

test("a placement is saved as rows and read back, ignoring unknown people and squares off the board", () => {
  const placement = new Map([["Ellen", [1, 1]], ["Haris", [0, 1]]]);
  assert.deepEqual(encodePlacement(placement), ["Ellen@1,1", "Haris@0,1"]);
  assert.deepEqual(decodePlacement(task, ["Ellen@1,1", "Haris@0,1", "Pettson@2,2", "Findus@3,0", "trasig"]), placement);
  assert.equal(personAt(placement, [0, 1]), "Haris");
  assert.equal(personAt(placement, [2, 2]), null);
});

test("checking tells first who is missing, then a clash, then whether it is the solution", () => {
  assert.equal(placementProblem(task, new Map([["Ellen", [1, 1]]])), "missing");
  assert.equal(placementProblem(task, new Map([["Ellen", [1, 1]], ["Haris", [1, 0]], ["Findus", [2, 0]]])), "clash");
  assert.equal(placementProblem(task, new Map([["Ellen", [1, 0]], ["Haris", [0, 1]], ["Findus", [2, 2]]])), "wrong");
  assert.equal(placementProblem(task, new Map(Object.entries(task.solution))), null);
});

test("the people in a room are those standing on its squares", () => {
  assert.deepEqual(peopleInRoom(task, new Map(Object.entries(task.solution)), "B"), ["Ellen"]);
});
