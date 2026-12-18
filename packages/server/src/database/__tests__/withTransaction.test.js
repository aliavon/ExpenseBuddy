const mongoose = require("mongoose");
const withTransaction = require("../withTransaction");

const Counter = mongoose.model(
  "TxCounter",
  new mongoose.Schema({ value: Number })
);
const Log = mongoose.model("TxLog", new mongoose.Schema({ note: String }));

describe("withTransaction", () => {
  beforeAll(async () => {
    await Counter.createCollection();
    await Log.createCollection();
  });

  it("commits both writes and returns the callback result", async () => {
    const result = await withTransaction(async (session) => {
      await Counter.create([{ value: 1 }], { session });
      await Log.create([{ note: "ok" }], { session });
      return "done";
    });

    expect(result).toBe("done");
    expect(await Counter.countDocuments()).toBe(1);
    expect(await Log.countDocuments()).toBe(1);
  });

  it("rolls both writes back when the callback throws", async () => {
    await expect(
      withTransaction(async (session) => {
        await Counter.create([{ value: 2 }], { session });
        await Log.create([{ note: "lost" }], { session });
        throw new Error("fail after writes");
      })
    ).rejects.toThrow("fail after writes");

    expect(await Counter.countDocuments()).toBe(0);
    expect(await Log.countDocuments()).toBe(0);
  });

  it("does not see uncommitted data outside the session", async () => {
    await withTransaction(async (session) => {
      await Counter.create([{ value: 3 }], { session });
      expect(await Counter.countDocuments()).toBe(0);
      expect(await Counter.countDocuments().session(session)).toBe(1);
    });
    expect(await Counter.countDocuments()).toBe(1);
  });
});
