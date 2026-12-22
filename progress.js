/** Loads and saves the signed-in user's progress in users/{uid}. */
import {
  FieldPath,
  arrayRemove,
  arrayUnion,
  deleteField,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { completedSideQuestSet, completedTaskSet, correctWordSet, foundChokladbollSet, revealedWordSet, savedCrosswords } from "./lib/progress.js";
import { doorResetPlan } from "./lib/test-reset.js";

// arrayUnion + merge so saving from two devices at once never drops an entry.
const addToList = (ref, field, items) => setDoc(ref, { [field]: arrayUnion(...items) }, { merge: true });
const removeFromList = (ref, field, item) => setDoc(ref, { [field]: arrayRemove(item) }, { merge: true });

function taskMethods(ref, completed) {
  return {
    isCompleted: (key) => completed.has(key),
    async complete(key) {
      await addToList(ref, "completedTasks", [key]);
      completed.add(key);
    },
    async uncomplete(key) {
      await removeFromList(ref, "completedTasks", key);
      completed.delete(key);
    },
  };
}

function crosswordMethods(ref, crosswords, correctWords) {
  return {
    crosswordEntries: (key) => crosswords.get(key) ?? null,
    async saveCrossword(key, rows) {
      // Cached first so a crossword re-rendered while the write is in flight shows the latest letters.
      crosswords.set(key, rows);
      // merge replaces only this crossword inside the map, leaving other crosswords intact.
      await setDoc(ref, { crosswords: { [key]: rows } }, { merge: true });
    },
    isWordCorrect: (key) => correctWords.has(key),
    async markWordsCorrect(keys) {
      await addToList(ref, "correctWords", keys);
      keys.forEach((key) => correctWords.add(key));
    },
  };
}

function foundChokladbollMethods(ref, found) {
  return {
    foundChokladbollKeys: () => [...found],
    hasFoundChokladboll: (key) => found.has(key),
    /** A chokladboll picked up in a door is one more hint point. */
    async findChokladboll(key) {
      await addToList(ref, "foundChokladbollar", [key]);
      found.add(key);
    },
  };
}

function hintMethods(ref, completedSideQuests, revealedWords, correctWords) {
  return {
    isSideQuestCompleted: (id) => completedSideQuests.has(id),
    async completeSideQuest(id) {
      await addToList(ref, "completedSideQuests", [id]);
      completedSideQuests.add(id);
    },
    async uncompleteSideQuest(id) {
      await removeFromList(ref, "completedSideQuests", id);
      completedSideQuests.delete(id);
    },
    completedSideQuestIds: () => [...completedSideQuests],
    /** TEST_RESET_SIDEQUESTS: forgets the player's own completed side quests. */
    async resetSideQuests() {
      try {
        await updateDoc(ref, "completedSideQuests", deleteField());
      } catch (error) {
        if (error?.code !== "not-found") throw error;
      }
      completedSideQuests.clear();
    },
    revealedWordKeys: () => [...revealedWords],
    isWordRevealed: (key) => revealedWords.has(key),
    /** A used quiz hint costs one hint point like a revealed word, but gives no XP. */
    async useHint(key) {
      await addToList(ref, "revealedWords", [key]);
      revealedWords.add(key);
    },
    /** A revealed word costs one hint point and counts as a correct word for XP. */
    async revealWord(key) {
      await setDoc(ref, { revealedWords: arrayUnion(key), correctWords: arrayUnion(key) }, { merge: true });
      revealedWords.add(key);
      correctWords.add(key);
    },
  };
}

/** Deletes one door's progress for the signed-in user: "Starta om luckan" after door 24, and TEST_RESET_DOOR. */
function resetMethod(ref, completed, crosswords, correctWords, revealed, found) {
  return async function resetDoor(number, door) {
    const plan = doorResetPlan(number, door, correctWords);
    // Words revealed in this door are refunded too, so the door can be replayed with the same hints.
    const refunded = doorResetPlan(number, door, revealed).words;
    const foundHere = doorResetPlan(number, door, found).words;
    const crosswordFields = plan.crosswords.flatMap((key) => [new FieldPath("crosswords", key), deleteField()]);
    try {
      await updateDoc(ref, "completedTasks", arrayRemove(...plan.tasks), "correctWords", arrayRemove(...plan.words),
        "revealedWords", arrayRemove(...refunded), "foundChokladbollar", arrayRemove(...foundHere), ...crosswordFields);
    } catch (error) {
      if (error?.code !== "not-found") throw error;
    }
    plan.tasks.forEach((key) => completed.delete(key));
    plan.words.forEach((key) => correctWords.delete(key));
    plan.crosswords.forEach((key) => crosswords.delete(key));
    refunded.forEach((key) => revealed.delete(key));
    foundHere.forEach((key) => found.delete(key));
  };
}

/** TEST_COMPLETE / TEST_RESET_CALENDAR: marks many tasks done at once, or forgets all door progress. */
function calendarTestMethods(ref, completed, crosswords, correctWords, revealed) {
  return {
    async completeTasks(keys) {
      if (keys.length === 0) return;
      await addToList(ref, "completedTasks", keys);
      keys.forEach((key) => completed.add(key));
    },
    // Side quests are kept; they have their own "Rensa sidequests" tool.
    async resetCalendar() {
      try {
        await updateDoc(ref, "completedTasks", deleteField(), "correctWords", deleteField(),
          "revealedWords", deleteField(), "crosswords", deleteField());
      } catch (error) {
        if (error?.code !== "not-found") throw error;
      }
      [completed, crosswords, correctWords, revealed].forEach((saved) => saved.clear());
    },
  };
}

/** Restarting doors opens up for good once door 24 is finished, so restarting door 24 itself keeps it open. */
function replayMethods(ref, data) {
  let allowed = data?.canReplay === true;
  return {
    canReplay: () => allowed,
    async allowReplay() {
      if (allowed) return;
      await setDoc(ref, { canReplay: true }, { merge: true });
      allowed = true;
    },
  };
}

export async function loadProgress(db, uid) {
  const ref = doc(db, "users", uid);
  const snapshot = await getDoc(ref);
  const data = snapshot.exists() ? snapshot.data() : null;
  const [completed, crosswords, correctWords] = [completedTaskSet(data), savedCrosswords(data), correctWordSet(data)];
  const [sideQuests, revealed, found] = [completedSideQuestSet(data), revealedWordSet(data), foundChokladbollSet(data)];
  return {
    ...taskMethods(ref, completed),
    ...crosswordMethods(ref, crosswords, correctWords),
    ...hintMethods(ref, sideQuests, revealed, correctWords),
    ...foundChokladbollMethods(ref, found),
    resetDoor: resetMethod(ref, completed, crosswords, correctWords, revealed, found),
    ...replayMethods(ref, data),
    ...calendarTestMethods(ref, completed, crosswords, correctWords, revealed),
  };
}
