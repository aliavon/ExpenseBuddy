const { hasFamilyRole, joinedAs, leftFamily } = require("../familyRole");

describe("hasFamilyRole", () => {
  const user = { familyId: "f1", roleInFamily: "OWNER" };

  it("is true for the matching family and an allowed role", () => {
    expect(hasFamilyRole(user, "f1", "OWNER")).toBe(true);
    expect(hasFamilyRole(user, "f1", "OWNER", "ADMIN")).toBe(true);
  });

  it("is false for another family, another role, no family or no user", () => {
    expect(hasFamilyRole(user, "f2", "OWNER")).toBe(false);
    expect(hasFamilyRole(user, "f1", "ADMIN")).toBe(false);
    expect(hasFamilyRole({ roleInFamily: "OWNER" }, "f1", "OWNER")).toBe(false);
    expect(hasFamilyRole(null, "f1", "OWNER")).toBe(false);
    expect(
      hasFamilyRole({ ...user, roleInFamily: undefined }, "f1", "OWNER")
    ).toBe(false);
  });

  it("accepts a populated family document as familyId and any role casing", () => {
    expect(
      hasFamilyRole(
        { familyId: { _id: "f1" }, roleInFamily: "owner" },
        "f1",
        "OWNER"
      )
    ).toBe(true);
  });

  it("writes familyId and role together", () => {
    expect(joinedAs("f1", "MEMBER")).toEqual({
      familyId: "f1",
      roleInFamily: "MEMBER",
    });
    expect(leftFamily()).toEqual({ familyId: null, roleInFamily: "MEMBER" });
  });
});
