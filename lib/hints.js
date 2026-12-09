/** Hint points: earned from completed side quests and chokladbollar found in doors, spent on hints. */
import { isDoorCompleted } from "./level.js";

export const DEFAULT_SIDE_QUEST_REWARD = 1;

const rewardOf = (quest) => (Number.isInteger(quest?.reward) && quest.reward > 0 ? quest.reward : DEFAULT_SIDE_QUEST_REWARD);

/**
 * Current hint point balance, derived from what is stored rather than kept as a counter,
 * so saving from two devices at once can never double-count.
 *
 * Args:
 *   sideQuests: the side quests that currently exist ({ id, reward }).
 *   completedIds: iterable of completed side quest ids.
 *   revealedWords: iterable of word keys revealed with a hint point.
 *   foundChokladbollar: iterable of keys of chokladbollar found in doors, one point each.
 * Returns:
 *   Earned minus spent, never below 0.
 */
export function hintBalance(sideQuests, completedIds, revealedWords, foundChokladbollar = []) {
  const completed = new Set(completedIds);
  const fromQuests = sideQuests.filter((quest) => completed.has(quest.id)).reduce((sum, quest) => sum + rewardOf(quest), 0);
  return Math.max(0, fromQuests + new Set(foundChokladbollar).size - new Set(revealedWords).size);
}

export function sideQuestReward(quest) {
  return rewardOf(quest);
}

/** A side quest with "door" is a door's reward: hidden until that door is completed. */
export function visibleSideQuests(quests, doors, progress) {
  const loaded = new Map(doors);
  return quests.filter((quest) => !quest.door || (Boolean(progress) && isDoorCompleted(quest.door, loaded.get(quest.door), progress)));
}

export function sideQuestsFromDoor(quests, number) {
  return quests.filter((quest) => quest.door === number);
}
