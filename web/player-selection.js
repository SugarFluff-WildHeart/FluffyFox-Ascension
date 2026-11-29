(function (root) {
  "use strict";

  function createPlayerSelection() {
    let generation = 0;
    let selectedPlayerId = null;
    let loadedPlayerId = null;
    let loading = false;
    let failed = false;

    function begin(playerId) {
      generation += 1;
      selectedPlayerId = playerId || null;
      loadedPlayerId = null;
      loading = Boolean(selectedPlayerId);
      failed = false;
      return generation;
    }

    function isCurrent(playerId, requestGeneration) {
      return requestGeneration === generation && selectedPlayerId === playerId;
    }

    function finish(playerId, requestGeneration) {
      if (!isCurrent(playerId, requestGeneration)) return false;
      loading = false;
      loadedPlayerId = playerId;
      failed = false;
      return true;
    }

    function fail(playerId, requestGeneration) {
      if (!isCurrent(playerId, requestGeneration)) return false;
      loading = false;
      loadedPlayerId = null;
      failed = true;
      return true;
    }

    function isReady(playerId) {
      return Boolean(playerId) && !loading && !failed &&
        selectedPlayerId === playerId && loadedPlayerId === playerId;
    }

    function canDeliver(playerId, eligible) {
      return isReady(playerId) && Boolean(eligible);
    }

    function snapshot() {
      return { generation, selectedPlayerId, loadedPlayerId, loading, failed };
    }

    return { begin, isCurrent, finish, fail, isReady, canDeliver, snapshot };
  }

  const api = { createPlayerSelection };
  root.FluffyFoxAscensionPlayerSelection = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
