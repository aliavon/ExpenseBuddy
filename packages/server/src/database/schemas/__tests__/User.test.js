const User = require("../User");

describe("User Schema", () => {
  it("should create user with required fields", async () => {
    const userData = {
      firstName: "John",
      lastName: "Doe",
      middleName: "Smith",
      email: "john.doe@example.com",
      password: "securePassword123",
    };

    const user = new User(userData);
    const savedUser = await user.save();

    expect(savedUser.firstName).toBe(userData.firstName);
    expect(savedUser.lastName).toBe(userData.lastName);
    expect(savedUser.middleName).toBe(userData.middleName);
    expect(savedUser.email).toBe(userData.email);
    expect(savedUser.isVerified).toBe(false);
    expect(savedUser.isEmailVerified).toBe(false);
    expect(savedUser.roleInFamily).toBe("MEMBER");
    expect(savedUser.isActive).toBe(true);
    expect(savedUser._id).toBeDefined();
    expect(savedUser.createdAt).toBeDefined();
    expect(savedUser.updatedAt).toBeDefined();
    // Password should be hashed
    expect(savedUser.password).not.toBe(userData.password);
  });

  it("should create user with default values", async () => {
    const userData = {
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
    };

    const user = new User(userData);
    const savedUser = await user.save();

    expect(savedUser.middleName).toBe("");
    expect(savedUser.isVerified).toBe(false);
    expect(savedUser.isEmailVerified).toBe(false);
    expect(savedUser.roleInFamily).toBe("MEMBER");
    expect(savedUser.isActive).toBe(true);
    expect(savedUser.familyId).toBe(null);
  });

  it("should fail validation without firstName", async () => {
    const user = new User({
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
    });

    let error;
    try {
      await user.save();
    } catch (err) {
      error = err;
    }

    expect(error).toBeDefined();
    expect(error.errors.firstName).toBeDefined();
  });

  it("should fail validation without lastName", async () => {
    const user = new User({
      firstName: "John",
      email: "john.doe@example.com",
      password: "securePassword123",
    });

    let error;
    try {
      await user.save();
    } catch (err) {
      error = err;
    }

    expect(error).toBeDefined();
    expect(error.errors.lastName).toBeDefined();
  });

  it("should update isVerified status", async () => {
    const user = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
    });

    user.isVerified = true;
    const updatedUser = await user.save();

    expect(updatedUser.isVerified).toBe(true);
  });

  it("should find users by search pattern", async () => {
    await User.create([
      {
        firstName: "John",
        lastName: "Doe",
        email: "john.doe@example.com",
        password: "password123",
      },
      {
        firstName: "Jane",
        lastName: "Smith",
        email: "jane.smith@example.com",
        password: "password123",
      },
      {
        firstName: "Bob",
        lastName: "Johnson",
        email: "bob.johnson@example.com",
        password: "password123",
      },
    ]);

    const users = await User.find({
      $or: [
        { firstName: { $regex: "Joh", $options: "i" } },
        { lastName: { $regex: "Joh", $options: "i" } },
      ],
    });

    expect(users).toHaveLength(2);
  });

  it("should update timestamps on save", async () => {
    const user = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
    });

    const originalUpdatedAt = user.updatedAt;

    // Wait a bit to ensure timestamp difference
    await new Promise((resolve) => setTimeout(resolve, 10));

    user.firstName = "Jane";
    const updatedUser = await user.save();

    expect(updatedUser.updatedAt.getTime()).toBeGreaterThan(
      originalUpdatedAt.getTime()
    );
  });

  it("should leave telegram fields unset by default", async () => {
    const savedUser = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.telegram@example.com",
      password: "securePassword123",
    });

    expect(savedUser.telegramChatId).toBeUndefined();
    expect(savedUser.telegramUsername).toBeUndefined();
    expect(savedUser.telegramLinkedAt).toBeUndefined();
  });

  it("should store telegram identity fields", async () => {
    const linkedAt = new Date("2026-08-19T12:00:00.000Z");
    const savedUser = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.telegram.linked@example.com",
      password: "securePassword123",
      telegramChatId: "123456",
      telegramUsername: "john_doe",
      telegramLinkedAt: linkedAt,
    });

    expect(savedUser.telegramChatId).toBe("123456");
    expect(savedUser.telegramUsername).toBe("john_doe");
    expect(savedUser.telegramLinkedAt).toEqual(linkedAt);
  });

  it("should allow multiple users without a telegram chat id", async () => {
    await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.unlinked@example.com",
      password: "password123",
    });
    await User.create({
      firstName: "Jane",
      lastName: "Smith",
      email: "jane.unlinked@example.com",
      password: "password123",
    });

    const count = await User.countDocuments({
      telegramChatId: { $exists: false },
    });
    expect(count).toBe(2);
  });

  it("should enforce unique telegramChatId", async () => {
    await User.init();

    await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.unique.tg@example.com",
      password: "password123",
      telegramChatId: "999001",
    });

    const duplicate = new User({
      firstName: "Jane",
      lastName: "Smith",
      email: "jane.unique.tg@example.com",
      password: "password123",
      telegramChatId: "999001",
    });

    let error;
    try {
      await duplicate.save();
    } catch (err) {
      error = err;
    }

    expect(error).toBeDefined();
    expect(error.code).toBe(11000);
  });

  // Authentication-related tests
  it("should fail validation without email", async () => {
    const user = new User({
      firstName: "John",
      lastName: "Doe",
      password: "securePassword123",
    });

    let error;
    try {
      await user.save();
    } catch (err) {
      error = err;
    }

    expect(error).toBeDefined();
    expect(error.errors.email).toBeDefined();
  });

  it("should fail validation without password", async () => {
    const user = new User({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
    });

    let error;
    try {
      await user.save();
    } catch (err) {
      error = err;
    }

    expect(error).toBeDefined();
    expect(error.errors.password).toBeDefined();
  });

  it("should hash password before saving", async () => {
    const plainPassword = "securePassword123";
    const user = new User({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: plainPassword,
    });

    const savedUser = await user.save();

    // Password should be hashed, not plain text
    expect(savedUser.password).not.toBe(plainPassword);
    expect(savedUser.password).toMatch(/^\$2[aby]\$\d+\$/);
  });

  it("should handle bcrypt hash error in pre-save hook", async () => {
    const bcrypt = require("bcryptjs");
    const originalHash = bcrypt.hash;

    // Mock bcrypt.hash to throw an error
    bcrypt.hash = jest.fn().mockRejectedValue(new Error("Bcrypt hash failed"));

    const user = new User({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe.error@example.com",
      password: "securePassword123",
    });

    await expect(user.save()).rejects.toThrow("Bcrypt hash failed");

    // Restore original bcrypt.hash
    bcrypt.hash = originalHash;
  });

  it("should compare password correctly", async () => {
    const plainPassword = "securePassword123";
    const user = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: plainPassword,
    });

    // Get user with password field
    const userWithPassword = await User.findById(user._id).select("+password");

    const isMatch = await userWithPassword.comparePassword(plainPassword);
    const isNotMatch = await userWithPassword.comparePassword("wrongPassword");

    expect(isMatch).toBe(true);
    expect(isNotMatch).toBe(false);
  });

  it("should exclude sensitive fields from JSON", async () => {
    const user = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
      passwordResetToken: "reset-token-123",
      emailVerificationToken: "verify-token-123",
    });

    const jsonUser = user.toJSON();

    expect(jsonUser.firstName).toBe("John");
    expect(jsonUser.email).toBe("john.doe@example.com");
    expect(jsonUser.password).toBeUndefined();
    expect(jsonUser.passwordResetToken).toBeUndefined();
    expect(jsonUser.emailVerificationToken).toBeUndefined();
  });

  it("should default language to en and reject unsupported values", async () => {
    const base = {
      firstName: "Lang",
      lastName: "User",
      password: "password123",
    };
    const created = await User.create({ ...base, email: "lang@example.com" });
    expect(created.language).toBe("en");

    const invalid = new User({
      ...base,
      email: "lang2@example.com",
      language: "de",
    });
    await expect(invalid.save()).rejects.toThrow(/language/);
  });

  it("should enforce unique email", async () => {
    const email = "duplicate@example.com";

    await User.create({
      firstName: "John",
      lastName: "Doe",
      email: email,
      password: "password123",
    });

    const duplicateUser = new User({
      firstName: "Jane",
      lastName: "Smith",
      email: email, // Same email
      password: "password123",
    });

    let error;
    try {
      await duplicateUser.save();
    } catch (err) {
      error = err;
    }

    expect(error).toBeDefined();
    expect(error.code).toBe(11000); // MongoDB duplicate key error
  });
});
