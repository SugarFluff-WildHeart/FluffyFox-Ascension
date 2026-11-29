const test = require("node:test");
const assert = require("node:assert/strict");
const { createPlayerSelection } = require("../web/player-selection.js");

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function loadSelection(selection, playerId, progressionPromise, savedProgressPromise, commit) {
  const generation = selection.begin(playerId);
  try {
    const progression = await progressionPromise;
    if (!selection.isCurrent(playerId, generation)) return false;
    const savedProgress = await savedProgressPromise;
    if (!selection.isCurrent(playerId, generation)) return false;
    if (!selection.finish(playerId, generation)) return false;
    commit(playerId, progression, savedProgress);
    return true;
  } catch {
    selection.fail(playerId, generation);
    return false;
  }
}

test("does not send a reward while a newly selected player's data is loading or ineligible", async () => {
  const selection = createPlayerSelection();
  const requests = [];
  let progression = { level: 10 };
  let savedProgress = { completedTiers: [] };
  const commit = (_playerId, nextProgression, nextSavedProgress) => {
    progression = nextProgression;
    savedProgress = nextSavedProgress;
  };
  const canSendReward = (playerId) => selection.canDeliver(
    playerId,
    progression.level >= 5 && !savedProgress.completedTiers.includes(1)
  );
  const sendReward = (playerId) => {
    if (!canSendReward(playerId)) return false;
    requests.push(playerId);
    return true;
  };

  await loadSelection(selection, "player-high", Promise.resolve({ level: 10 }), Promise.resolve({ completedTiers: [] }), commit);
  assert.equal(selection.isReady("player-high"), true);

  const lowProgression = deferred();
  const lowSavedProgress = deferred();
  const lowLoad = loadSelection(selection, "player-low", lowProgression.promise, lowSavedProgress.promise, commit);

  // The old high-level snapshot must not authorize the newly selected player.
  assert.equal(sendReward("player-low"), false);
  assert.deepEqual(requests, []);

  lowProgression.resolve({ level: 1 });
  await Promise.resolve();
  assert.equal(sendReward("player-low"), false);
  assert.deepEqual(requests, []);

  lowSavedProgress.resolve({ completedTiers: [] });
  await lowLoad;
  assert.equal(sendReward("player-low"), false);
  assert.deepEqual(requests, []);

  await loadSelection(selection, "player-high", Promise.resolve({ level: 10 }), Promise.resolve({ completedTiers: [] }), commit);
  assert.equal(sendReward("player-high"), true);
  assert.deepEqual(requests, ["player-high"]);
});

test("ignores stale selection responses and leaves a failed load unable to deliver", async () => {
  const selection = createPlayerSelection();
  let loadedPlayer = null;
  let progression = {};
  let savedProgress = { completedTiers: [] };
  const commit = (playerId, nextProgression, nextSavedProgress) => {
    loadedPlayer = playerId;
    progression = nextProgression;
    savedProgress = nextSavedProgress;
  };

  const staleProgression = deferred();
  const staleSavedProgress = deferred();
  const staleLoad = loadSelection(selection, "player-stale", staleProgression.promise, staleSavedProgress.promise, commit);

  await loadSelection(selection, "player-current", Promise.resolve({ level: 7 }), Promise.resolve({ completedTiers: [] }), commit);
  staleProgression.resolve({ level: 99 });
  staleSavedProgress.resolve({ completedTiers: [1] });
  await staleLoad;

  assert.equal(loadedPlayer, "player-current");
  assert.deepEqual(progression, { level: 7 });
  assert.deepEqual(savedProgress, { completedTiers: [] });
  assert.equal(selection.canDeliver("player-current", progression.level >= 5), true);

  const failedLoad = await loadSelection(selection, "player-failed", Promise.reject(new Error("progression unavailable")), Promise.resolve({ completedTiers: [] }), commit);
  assert.equal(failedLoad, false);
  assert.equal(selection.isReady("player-failed"), false);
  assert.equal(selection.canDeliver("player-failed", true), false);
});
