const mongoose = require("mongoose");
const DataLoader = require("dataloader");

const { calculatePermissions } = require("../authContext");
const { mongooseGlobals } = require("../../config");

describe("createMockContext matches the server context", () => {
  it("has exactly the permission keys calculatePermissions returns", () => {
    const context = global.createMockContext();

    expect(Object.keys(context.auth.permissions).sort()).toEqual(
      Object.keys(calculatePermissions("OWNER")).sort()
    );
    expect(context.auth.permissions).toEqual(calculatePermissions("OWNER"));
  });

  it("derives the permissions from the user's role", () => {
    const user = global.createMockUser({ roleInFamily: "MEMBER" });
    const { buildAuthContext } = require("../authContext");

    const auth = buildAuthContext(user, global.createMockFamily());

    expect(auth.permissions).toEqual(calculatePermissions("MEMBER"));
    expect(auth.permissions.canManageMembers).toBe(false);
  });

  it("gives the user an id equal to its _id and a family that matches familyId", () => {
    const { auth } = global.createMockContext();

    expect(auth.user.id).toBe(auth.user._id.toString());
    expect(auth.family._id.toString()).toBe(auth.user.familyId.toString());
  });

  it("uses real DataLoader instances whose load can still be stubbed", async () => {
    const { loaders } = global.createMockContext();

    for (const loader of Object.values(loaders)) {
      expect(loader).toBeInstanceOf(DataLoader);
      expect(jest.isMockFunction(loader.load)).toBe(true);
    }
    loaders.userLoader.load.mockResolvedValueOnce({ id: "stubbed" });
    await expect(loaders.userLoader.load("x")).resolves.toEqual({
      id: "stubbed",
    });
    await expect(
      loaders.userLoader.load(new mongoose.Types.ObjectId().toString())
    ).resolves.toBeNull();
  });

  it("runs the tests with the strictQuery value of the server config", () => {
    expect(mongooseGlobals.strictQuery).toBe(true);
    expect(mongoose.get("strictQuery")).toBe(mongooseGlobals.strictQuery);
  });
});
