const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { createSessionStore } = require("../sessionStore");

describe("session store sweep", () => {
  it("removes sessions idle longer than the TTL and keeps fresh ones", () => {
    let now = 0;
    const store = createSessionStore({ ttlMs: 1000, now: () => now });
    store.set(1, { step: "date" });
    now = 600;
    store.set(2, { step: "date" });

    now = 1100;
    store.sweep();

    assert.equal(store.size(), 1);
    assert.deepEqual(store.get(2), { step: "date" });
    store.stop();
  });

  it("an expired session nobody reads again does not stay in memory", () => {
    let now = 0;
    const store = createSessionStore({ ttlMs: 1000, now: () => now });
    for (let chat = 0; chat < 100; chat += 1) {
      store.set(chat, { chat });
    }

    now = 5000;
    store.sweep();

    assert.equal(store.size(), 0);
    store.stop();
  });

  it("sweeps by itself on a timer", async () => {
    const store = createSessionStore({ ttlMs: 5, sweepIntervalMs: 10 });
    store.set(1, { step: "date" });

    await new Promise((resolve) => setTimeout(resolve, 80));

    assert.equal(store.size(), 0);
    store.stop();
  });

  it("the sweep timer does not keep the process alive", () => {
    const script = `
      const { createSessionStore } = require(${JSON.stringify(
        path.join(__dirname, "..", "sessionStore")
      )});
      createSessionStore().set(1, { step: "date" });
    `;

    const result = spawnSync(process.execPath, ["-e", script], {
      timeout: 5000,
    });

    assert.equal(result.error, undefined);
    assert.equal(result.status, 0);
  });
});
