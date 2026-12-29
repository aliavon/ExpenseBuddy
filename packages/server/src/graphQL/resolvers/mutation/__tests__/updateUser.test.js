const updateUser = require("../updateUser");
const { User } = require("../../../../database/schemas");
const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../../../../constants/errorCodes");

describe("updateUser mutation", () => {
  beforeEach(async () => {
    await User.deleteMany({});
  });

  const createUserData = (overrides = {}) => ({
    firstName: "John",
    lastName: "Doe",
    email: "John@example.com",
    password: "password123",
    ...overrides,
  });

  const createUserInDB = async (
    data = {},
    context = global.createMockContext()
  ) => {
    const userData = createUserData({
      familyId: context.auth.user.familyId,
      createdByUserId: context.auth.user.id,
      ...data,
    });
    const user = new User(userData);
    return await user.save();
  };

  it("should update user successfully", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id,
      firstName: "Jane",
      lastName: "Smith",
      email: "Jane@example.com",
      password: "password123",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("Jane");
    expect(result.lastName).toBe("Smith");
    expect(result._id.toString()).toBe(user._id.toString());
    expect(context.logger.info).toHaveBeenLastCalledWith(
      {
        id: result._id.toString(),
        updatedBy: context.auth.user.id,
        familyId: context.auth.user.familyId,
      },
      "Successfully updated family user"
    );
  });

  it("should update only specified fields", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB(
      {
        firstName: "John",
        middleName: "William",
        lastName: "Doe",
        isVerified: false,
      },
      context
    );

    const updateData = {
      id: user._id,
      firstName: "Johnny",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("Johnny");
    expect(result.middleName).toBe("William");
    expect(result.lastName).toBe("Doe");
    expect(result.isVerified).toBe(false);
  });

  it("should update all fields", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id,
      firstName: "Jane",
      middleName: "Marie",
      lastName: "Smith",
      isVerified: true,
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("Jane");
    expect(result.middleName).toBe("Marie");
    expect(result.lastName).toBe("Smith");
    expect(result.isVerified).toBe(true);
  });

  it("should handle special characters in names", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id,
      firstName: "José",
      middleName: "María",
      lastName: "García-López",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("José");
    expect(result.middleName).toBe("María");
    expect(result.lastName).toBe("García-López");
  });

  it("should handle unicode characters", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id,
      firstName: "李",
      lastName: "明",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("李");
    expect(result.lastName).toBe("明");
  });

  it("should handle emoji in names", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id,
      firstName: "John 😊",
      lastName: "Doe 🎉",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("John 😊");
    expect(result.lastName).toBe("Doe 🎉");
  });

  it("should handle empty middleName", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({ middleName: "William" }, context);

    const updateData = {
      id: user._id,
      middleName: "",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.middleName).toBe("");
  });

  it("should handle null middleName", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({ middleName: "William" }, context);

    const updateData = {
      id: user._id,
      middleName: null,
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.middleName).toBeNull();
  });

  it("should toggle isVerified status", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({ isVerified: false }, context);

    const updateData = {
      id: user._id,
      isVerified: true,
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.isVerified).toBe(true);
  });

  it("should handle very long names", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);
    const longName = "A".repeat(100);

    const updateData = {
      id: user._id,
      firstName: longName,
      lastName: longName,
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe(longName);
    expect(result.lastName).toBe(longName);
  });

  it("should update timestamps correctly", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);
    const originalUpdatedAt = user.updatedAt;

    await new Promise((resolve) => setTimeout(resolve, 10));

    const updateData = {
      id: user._id,
      firstName: "Updated",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.updatedAt.getTime()).toBeGreaterThan(
      originalUpdatedAt.getTime()
    );
    expect(result.createdAt).toEqual(user.createdAt);
  });

  it("should throw error for non-existent user", async () => {
    const nonExistentId = global.createMockId();
    const context = global.createMockContext();

    const updateData = {
      id: nonExistentId,
      firstName: "Jane",
    };

    await expect(
      updateUser(null, { user: updateData }, context)
    ).rejects.toThrow(GraphQLError);

    await expect(
      updateUser(null, { user: updateData }, context)
    ).rejects.toThrow(`User not found for id ${nonExistentId}`);
  });

  it("should throw error with correct error code for non-existent user", async () => {
    const nonExistentId = global.createMockId();
    const context = global.createMockContext();

    const updateData = {
      id: nonExistentId,
      firstName: "Jane",
    };

    try {
      await updateUser(null, { user: updateData }, context);
      fail("Expected GraphQLError to be thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(GraphQLError);
      expect(error.extensions.code).toBe(ERROR_CODES.GET_USER_ERROR);
    }
  });

  it("should handle database errors gracefully", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const originalFindOneAndUpdate = User.findOneAndUpdate;
    User.findOneAndUpdate = jest
      .fn()
      .mockRejectedValue(new Error("Database connection failed"));

    const updateData = {
      id: user._id,
      firstName: "Jane",
    };

    await expect(
      updateUser(null, { user: updateData }, context)
    ).rejects.toThrow("Database connection failed");

    User.findOneAndUpdate = originalFindOneAndUpdate;
  });

  it("should persist changes in database", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id,
      firstName: "Updated",
      lastName: "Name",
      email: "Updated@example.com",
      password: "password123",
    };

    await updateUser(null, { user: updateData }, context);

    const updatedUser = await User.findById(user._id);
    expect(updatedUser.firstName).toBe("Updated");
    expect(updatedUser.lastName).toBe("Name");
  });

  it("should handle partial updates without affecting other fields", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB(
      {
        firstName: "John",
        middleName: "William",
        lastName: "Doe",
        isVerified: true,
      },
      context
    );

    const updateData = {
      id: user._id,
      lastName: "Smith",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("John");
    expect(result.middleName).toBe("William");
    expect(result.lastName).toBe("Smith");
    expect(result.isVerified).toBe(true);
  });

  it("should handle multiple consecutive updates", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const firstUpdate = {
      id: user._id,
      firstName: "First",
    };

    const firstResult = await updateUser(null, { user: firstUpdate }, context);

    expect(firstResult.firstName).toBe("First");

    const secondUpdate = {
      id: user._id,
      lastName: "Second",
    };

    const secondResult = await updateUser(
      null,
      { user: secondUpdate },
      context
    );

    expect(secondResult.firstName).toBe("First");
    expect(secondResult.lastName).toBe("Second");
  });

  it("should handle ObjectId string format", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);

    const updateData = {
      id: user._id.toString(),
      firstName: "StringId",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("StringId");
  });

  it("should handle boolean values correctly", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({ isVerified: false }, context);

    const updateToTrue = {
      id: user._id,
      isVerified: true,
    };

    const trueResult = await updateUser(null, { user: updateToTrue }, context);

    expect(trueResult.isVerified).toBe(true);

    const updateToFalse = {
      id: user._id,
      isVerified: false,
    };

    const falseResult = await updateUser(
      null,
      { user: updateToFalse },
      context
    );

    expect(falseResult.isVerified).toBe(false);
  });

  it("should store a language preference", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({}, context);
    expect(user.language).toBe("en");

    const result = await updateUser(
      null,
      { user: { id: user._id, language: "pl" } },
      context
    );

    expect(result.language).toBe("pl");
    const stored = await User.findById(user._id).lean();
    expect(stored.language).toBe("pl");
  });

  it("should return updated document with new: true option", async () => {
    const context = global.createMockContext();
    const user = await createUserInDB({ firstName: "Original" }, context);

    const updateData = {
      id: user._id,
      firstName: "Updated",
    };

    const result = await updateUser(null, { user: updateData }, context);

    expect(result.firstName).toBe("Updated");
  });
});
