const UserResolver = require("../User");

describe("User.language resolver", () => {
  it("returns en for users stored without the field", () => {
    expect(UserResolver.language({ firstName: "Old" })).toBe("en");
  });

  it("returns the stored language", () => {
    expect(UserResolver.language({ language: "pl" })).toBe("pl");
  });
});
