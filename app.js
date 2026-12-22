/** Google sign-in and page setup for the advent calendar. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { markDoor, showDoorContent, showDoorLoading, showDoorXp, showRestartButton } from "./door-view.js";
import { doorXp, isDoorCompleted } from "./lib/level.js";
import { DOOR_COUNT } from "./lib/unlock-time.js";
import { discardPendingCrossword } from "./crossword-view.js";
import { renderBackpack } from "./backpack-view.js";
import { createDoorReader } from "./doors.js";
import { hideFinalMessage, readFinalMessage, showFinalMessage } from "./final-message.js";
import { firebaseConfig } from "./firebase-config.js";
import { createHintTracker } from "./hint-tracker.js";
import { createLevelTracker } from "./level-tracker.js";
import { DOOR_STATE } from "./lib/door-state.js";
import { collectRewards } from "./lib/rewards.js";
import { sideQuestsFromDoor, visibleSideQuests } from "./lib/hints.js";
import { parseRoute } from "./lib/router.js";
import { isAdminUser } from "./lib/admin.js";
import { TEST_LOCKED_DOOR } from "./lib/test-door.js";
import { calendarTaskKeys, doorResetPlan } from "./lib/test-reset.js";
import { testButton } from "./test-tools.js";
import { loadProgress } from "./progress.js";
import { createLeaderboard } from "./leaderboard.js";
import { renderSideQuests } from "./sidequest-view.js";
import { readSideQuests } from "./sidequests.js";
import { createShell, hideLevelUp, showTestDoor } from "./ui.js";
import { closeHintPopoversOnOutsideTap } from "./task-ui.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const doors = createDoorReader(db);
let doorsSoFar = [];
let progressReady = null;
const levels = createLevelTracker({
  onMaxLevel: () => readFinalMessage(db).then(showFinalMessage),
  onChange: (loadedDoors, progress) => {
    doorsSoFar = loadedDoors;
    showSideQuestsIfOpen();
    renderBackpack(progress && collectRewards(loadedDoors, progress));
    updateOpenDoorXp(loadedDoors, progress);
    unlockReplayAfterLastDoor(loadedDoors, progress);
  },
});
const hints = createHintTracker();
const showShell = createShell({ onDoorOpen: openDoor, onSideQuestsOpen: openSideQuests });
const element = (id) => document.getElementById(id);

let loadedProgress = null;

function showSideQuestsIfOpen() {
  if (parseRoute(location.hash).view === "sidequests") openSideQuests();
}

function openSideQuests() {
  const onReset = isAdminUser(auth.currentUser) ? resetSideQuests : null;
  const quests = visibleSideQuests(hints.sideQuests(), doorsSoFar, loadedProgress);
  renderSideQuests(quests, loadedProgress && withLevelUpdates(loadedProgress), onReset);
}

/** TEST_RESET_SIDEQUESTS: clears the signed-in user's own ticked side quests and shows the list fresh. */
async function resetSideQuests() {
  await loadedProgress.resetSideQuests();
  hints.refresh();
  openSideQuests();
}

// The open door's restart action, so its button can appear the moment door 24 is finished.
let openRestart = null;

/** Finishing door 24 opens "Starta om luckan" under every door, for good. */
function unlockReplayAfterLastDoor(loadedDoors, progress) {
  if (!progress || progress.canReplay() || !isDoorCompleted(DOOR_COUNT, new Map(loadedDoors).get(DOOR_COUNT), progress)) return;
  progress.allowReplay().then(() => {
    if (openRestart && parseRoute(location.hash).door === openRestart.number) showRestartButton(openRestart.number, openRestart.restart);
  }, () => {});
}

/** Keeps the open door's XP beside its title in step with every task, word or digit completed. */
function updateOpenDoorXp(loadedDoors, progress) {
  const number = parseRoute(location.hash).door;
  const door = new Map(loadedDoors).get(number);
  if (progress && door) showDoorXp(doorXp(number, door, progress));
}

/** Starts loading progress; the no-op catch only silences "unhandled rejection" until a door awaits it. */
function startProgressLoad(uid) {
  const loading = loadProgress(db, uid);
  loading.then((progress) => {
    loadedProgress = progress;
    levels.setProgress(progress);
    hints.setProgress(progress);
    showSideQuestsIfOpen();
  }, () => {});
  return loading;
}

/** Wraps progress so completing a task updates the level ring and can celebrate a level-up. */
function withLevelUpdates(progress) {
  return {
    ...progress,
    async complete(key) {
      await progress.complete(key);
      levels.refresh({ celebrate: true });
    },
    async uncomplete(key) {
      await progress.uncomplete(key);
      levels.refresh();
    },
    async markWordsCorrect(keys) {
      await progress.markWordsCorrect(keys);
      levels.refresh({ celebrate: true });
    },
    // A saved sudoku can finish a digit, which is worth XP of its own.
    async saveCrossword(key, rows) {
      await progress.saveCrossword(key, rows);
      levels.refresh({ celebrate: true });
    },
    hintBalance: () => hints.balance(),
    async revealWord(key) {
      await progress.revealWord(key);
      hints.refresh();
      levels.refresh({ celebrate: true });
    },
    async useHint(key) {
      await progress.useHint(key);
      hints.refresh();
    },
    async findChokladboll(key) {
      await progress.findChokladboll(key);
      hints.refresh();
    },
    async completeSideQuest(id) {
      await progress.completeSideQuest(id);
      hints.refresh();
    },
    async uncompleteSideQuest(id) {
      await progress.uncompleteSideQuest(id);
      hints.refresh();
    },
  };
}

/** Shows the new level, hints and backpack after a door was restarted or a test tool changed progress. */
function refreshAfterReset() {
  hideLevelUp();
  levels.refresh();
  hints.refresh();
}

const thenReopen = (number, change) => async () => {
  await change();
  refreshAfterReset();
  openDoor(number);
};

/** Clears the signed-in user's progress in one door and opens it fresh: "Starta om luckan" and TEST_RESET_DOOR. */
function restartDoor(number, door, progress) {
  return thenReopen(number, () => {
    doorResetPlan(number, door, []).crosswords.forEach(discardPendingCrossword);
    return progress.resetDoor(number, door);
  });
}

/** TEST_RESET_DOOR / TEST_COMPLETE_DOOR: clear or finish the signed-in user's own progress in one door. */
function doorTestTools(number, door, progress) {
  return {
    onReset: restartDoor(number, door, progress),
    onComplete: thenReopen(number, () => progress.completeTasks(doorResetPlan(number, door, []).tasks)),
  };
}

/** TEST_RESET_CALENDAR: clears the signed-in user's progress in every door (side quests are kept). */
async function resetCalendar() {
  const [results, progress] = await Promise.all([doors.readAllDoors(), progressReady]);
  calendarTaskKeys(results).forEach(discardPendingCrossword);
  await progress.resetCalendar();
  refreshAfterReset();
}

/** TEST_COMPLETE_CALENDAR: marks every task in every readable door as done. */
async function completeCalendar() {
  const [results, progress] = await Promise.all([doors.readAllDoors(), progressReady]);
  await progress.completeTasks(calendarTaskKeys(results));
  refreshAfterReset();
}

function showCalendarTestTools() {
  element("calendar-tools").replaceChildren(
    testButton("Rensa hela kalendern", "Rensa din progress i alla luckor? Sidequests sparas. Bara för testning.", resetCalendar),
    testButton("Klara hela kalendern", "Klara alla uppgifter i alla luckor? Bara för testning.", completeCalendar),
  );
}

/** Re-reads the door on every open so a door that unlocked since page load shows up. */
async function openDoor(number) {
  const user = auth.currentUser;
  if (!user || !progressReady) return;
  if (number === TEST_LOCKED_DOOR && !isAdminUser(user)) {
    location.hash = "";
    return;
  }
  showDoorLoading();
  try {
    const [result, progress] = await Promise.all([doors.readDoor(number), progressReady]);
    markDoor(number, result.state);
    levels.setDoor(number, result);
    const testTools = result.door && isAdminUser(user) && doorTestTools(number, result.door, progress);
    const restart = result.door ? restartDoor(number, result.door, progress) : null;
    openRestart = restart && { number, restart };
    if (parseRoute(location.hash).door === number) showDoorContent(number, result, {
      ...withLevelUpdates(progress),
      leaderboard: createLeaderboard(db, user),
      newSideQuests: sideQuestsFromDoor(hints.sideQuests(), number),
    }, testTools, progress.canReplay?.() ? restart : null);
  } catch {
    progressReady = startProgressLoad(user.uid);
    if (parseRoute(location.hash).door === number) showDoorContent(number, { state: DOOR_STATE.ERROR });
  }
}

async function loadDoorStates(user) {
  const results = await doors.readAllDoors();
  results.forEach((result, index) => markDoor(index + 1, result.state));
  levels.setAllDoors(results);
  if (isAdminUser(user)) markDoor(TEST_LOCKED_DOOR, (await doors.readDoor(TEST_LOCKED_DOOR)).state);
}

function showUser(user) {
  element("signed-out").hidden = Boolean(user);
  element("signed-in").hidden = !user;
  element("user-name").textContent = user?.displayName ?? "";
}

function showError(message) {
  const errorElement = element("auth-error");
  errorElement.textContent = message;
  errorElement.hidden = !message;
}

async function signIn() {
  showError("");
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    if (error.code !== "auth/popup-closed-by-user") {
      showError("Inloggningen misslyckades. Försök igen.");
    }
  }
}

closeHintPopoversOnOutsideTap();
element("sign-in-button").addEventListener("click", signIn);
element("sign-out-button").addEventListener("click", () => signOut(auth));
onAuthStateChanged(auth, (user) => {
  showUser(user);
  hideFinalMessage();
  levels.reset();
  hints.reset();
  loadedProgress = null;
  progressReady = user ? startProgressLoad(user.uid) : null;
  showShell();
  showTestDoor(isAdminUser(user));
  if (user) loadDoorStates(user);
  element("calendar-tools").replaceChildren();
  if (isAdminUser(user)) showCalendarTestTools();
  if (user) readSideQuests(db).then((quests) => {
    hints.setSideQuests(quests);
    showSideQuestsIfOpen();
  }, () => {});
});

// Lets the load-error fallback in index.html know the app started; errors after this point are not load failures.
document.documentElement.dataset.appReady = "true";
