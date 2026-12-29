const TTL_MS = 30 * 60 * 1000;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;

function createSessionStore({
  ttlMs = TTL_MS,
  sweepIntervalMs = SWEEP_INTERVAL_MS,
  now = Date.now,
} = {}) {
  const sessions = new Map();

  function get(chatId) {
    const key = String(chatId);
    const current = sessions.get(key);
    if (!current) {
      return null;
    }
    if (current.expiresAt <= now()) {
      sessions.delete(key);
      return null;
    }
    return current.value;
  }

  function set(chatId, value) {
    sessions.set(String(chatId), {
      value,
      expiresAt: now() + ttlMs,
    });
    return value;
  }

  function clear(chatId) {
    sessions.delete(String(chatId));
  }

  // get() drops an expired session only when its chat comes back; a chat that never returns
  // would stay in the map for good.
  function sweep() {
    const current = now();
    for (const [key, entry] of sessions) {
      if (entry.expiresAt <= current) {
        sessions.delete(key);
      }
    }
  }

  const timer = setInterval(sweep, sweepIntervalMs);
  // an unref'd timer does not keep the process alive
  timer.unref();

  function stop() {
    clearInterval(timer);
  }

  return { get, set, clear, sweep, size: () => sessions.size, stop };
}

module.exports = { createSessionStore };
