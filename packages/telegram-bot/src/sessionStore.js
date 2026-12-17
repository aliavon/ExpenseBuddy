const TTL_MS = 30 * 60 * 1000;

function createSessionStore() {
  const sessions = new Map();

  function get(chatId) {
    const key = String(chatId);
    const current = sessions.get(key);
    if (!current) {
      return null;
    }
    if (current.expiresAt <= Date.now()) {
      sessions.delete(key);
      return null;
    }
    return current.value;
  }

  function set(chatId, value) {
    sessions.set(String(chatId), {
      value,
      expiresAt: Date.now() + TTL_MS,
    });
    return value;
  }

  function clear(chatId) {
    sessions.delete(String(chatId));
  }

  return { get, set, clear };
}

module.exports = { createSessionStore };
