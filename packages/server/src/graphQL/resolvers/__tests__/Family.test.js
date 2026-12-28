const FamilyResolver = require("../Family");
const { User } = require("../../../database/schemas");

// Mock database schemas
jest.mock("../../../database/schemas", () => ({
  User: {
    find: jest.fn().mockReturnValue({
      sort: jest.fn().mockResolvedValue([]),
    }),
  },
}));

// The shape the server puts in context.loaders: a loader instance, not the factory module
const userLoader = { load: jest.fn() };
const context = { loaders: { userLoader } };

describe("Family type resolver", () => {
  let mockUserQuery;

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset the mock query object
    mockUserQuery = {
      sort: jest.fn().mockResolvedValue([]),
    };
    User.find.mockReturnValue(mockUserQuery);
  });

  describe("id resolver", () => {
    it("should return id when available", () => {
      const family = {
        id: "family-id",
        _id: "mongo-id",
      };

      const result = FamilyResolver.id(family);
      expect(result).toBe("family-id");
    });

    it("should return _id when id is not available", () => {
      const family = {
        _id: "mongo-id",
      };

      const result = FamilyResolver.id(family);
      expect(result).toBe("mongo-id");
    });

    it("should return undefined when neither id nor _id are available", () => {
      const family = {};

      const result = FamilyResolver.id(family);
      expect(result).toBeUndefined();
    });

    it("should prioritize id over _id", () => {
      const family = {
        id: "graphql-id",
        _id: "mongodb-id",
      };

      const result = FamilyResolver.id(family);
      expect(result).toBe("graphql-id");
    });

    it("should return _id when id is null", () => {
      const family = {
        id: null,
        _id: "mongodb-id",
      };

      const result = FamilyResolver.id(family);
      expect(result).toBe("mongodb-id");
    });

    it("should return _id when id is empty string", () => {
      const family = {
        id: "",
        _id: "mongodb-id",
      };

      const result = FamilyResolver.id(family);
      expect(result).toBe("mongodb-id");
    });
  });

  describe("owner resolver", () => {
    it("should load owner using userLoader", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
        ownerId: "owner-id",
      };

      const mockOwner = {
        _id: "owner-id",
        firstName: "John",
        lastName: "Doe",
        email: "john@example.com",
      };

      userLoader.load.mockResolvedValue(mockOwner);

      const result = await FamilyResolver.owner(family, {}, context);

      expect(userLoader.load).toHaveBeenCalledWith("owner-id");
      expect(result).toEqual(mockOwner);
    });

    it("should return null if ownerId is missing", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
        ownerId: null,
      };

      const result = await FamilyResolver.owner(family, {}, context);

      expect(userLoader.load).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it("should return null if ownerId is undefined", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
        // ownerId is undefined
      };

      const result = await FamilyResolver.owner(family, {}, context);

      expect(userLoader.load).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it("should handle userLoader errors gracefully", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
        ownerId: "owner-id",
      };

      userLoader.load.mockRejectedValue(new Error("User not found"));
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();

      const result = await FamilyResolver.owner(family, {}, context);

      expect(userLoader.load).toHaveBeenCalledWith("owner-id");
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Error loading family owner:",
        expect.any(Error)
      );
      expect(result).toBeNull();

      consoleErrorSpy.mockRestore();
    });

    it("should load by _id when ownerId is already a populated user", async () => {
      const family = {
        _id: "family-id",
        ownerId: { _id: "owner-id", firstName: "Pop" },
      };
      userLoader.load.mockResolvedValue({ _id: "owner-id" });

      await FamilyResolver.owner(family, {}, context);

      expect(userLoader.load).toHaveBeenCalledWith("owner-id");
    });

    it("should convert ObjectId ownerId to string", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
        ownerId: { toString: () => "owner-object-id" }, // Mock ObjectId
      };

      const mockOwner = {
        _id: "owner-object-id",
        firstName: "Jane",
        lastName: "Smith",
      };

      userLoader.load.mockResolvedValue(mockOwner);

      const result = await FamilyResolver.owner(family, {}, context);

      expect(userLoader.load).toHaveBeenCalledWith("owner-object-id");
      expect(result).toEqual(mockOwner);
    });
  });

  describe("currency resolver", () => {
    const currencyLoader = { load: jest.fn() };
    const withLoader = { loaders: { currencyLoader } };

    beforeEach(() => currencyLoader.load.mockReset());

    it("loads the currency the family stores by id", async () => {
      currencyLoader.load.mockResolvedValue({ code: "PLN" });
      const result = await FamilyResolver.currency(
        { currency: "abc" },
        {},
        withLoader
      );
      expect(currencyLoader.load).toHaveBeenCalledWith("abc");
      expect(result).toEqual({ code: "PLN" });
    });

    it("returns an already populated currency without another lookup", async () => {
      const populated = { _id: "abc", code: "EUR" };
      await expect(
        FamilyResolver.currency({ currency: populated }, {}, withLoader)
      ).resolves.toBe(populated);
      expect(currencyLoader.load).not.toHaveBeenCalled();
    });

    it("returns null for a family without a currency", async () => {
      await expect(
        FamilyResolver.currency({}, {}, withLoader)
      ).resolves.toBeNull();
    });
  });

  describe("members resolver", () => {
    it("should return all active family members sorted correctly", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
      };

      const mockMembers = [
        {
          _id: "owner-id",
          firstName: "Alice",
          lastName: "Owner",
          roleInFamily: "OWNER",
          isActive: true,
          familyId: "family-id",
        },
        {
          _id: "admin-id",
          firstName: "Bob",
          lastName: "Admin",
          roleInFamily: "ADMIN",
          isActive: true,
          familyId: "family-id",
        },
        {
          _id: "member1-id",
          firstName: "Charlie",
          lastName: "Member",
          roleInFamily: "MEMBER",
          isActive: true,
          familyId: "family-id",
        },
        {
          _id: "member2-id",
          firstName: "David",
          lastName: "Member",
          roleInFamily: "MEMBER",
          isActive: true,
          familyId: "family-id",
        },
      ];

      mockUserQuery.sort.mockResolvedValue(mockMembers);

      const result = await FamilyResolver.members(family);

      expect(User.find).toHaveBeenCalledWith({
        familyId: "family-id",
        isActive: true,
      });
      expect(mockUserQuery.sort).toHaveBeenCalledWith({
        roleInFamily: 1,
        firstName: 1,
      });

      expect(result).toEqual(mockMembers);
    });

    it("should return empty array if no members found", async () => {
      const family = {
        _id: "empty-family-id",
        name: "Empty Family",
      };

      mockUserQuery.sort.mockResolvedValue([]);
      User.find.mockReturnValue(mockUserQuery);

      const result = await FamilyResolver.members(family);

      expect(User.find).toHaveBeenCalledWith({
        familyId: "empty-family-id",
        isActive: true,
      });
      expect(result).toEqual([]);
    });

    it("should handle family._id as ObjectId with toString method", async () => {
      const family = {
        _id: {
          toString: () => "object-id-family",
        },
        name: "ObjectId Family",
      };

      mockUserQuery.sort.mockResolvedValue([]);
      User.find.mockReturnValue(mockUserQuery);

      const result = await FamilyResolver.members(family);

      expect(User.find).toHaveBeenCalledWith({
        familyId: "object-id-family",
        isActive: true,
      });
      expect(result).toEqual([]);
    });

    it("should handle database errors gracefully", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
      };

      mockUserQuery.sort.mockRejectedValue(
        new Error("Database connection error")
      );
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();

      const result = await FamilyResolver.members(family);

      expect(User.find).toHaveBeenCalledWith({
        familyId: "family-id",
        isActive: true,
      });
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Error loading family members:",
        expect.any(Error)
      );
      expect(result).toEqual([]);

      consoleErrorSpy.mockRestore();
    });

    it("should only return active members", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
      };

      const mockMembers = [
        {
          _id: "active-member-id",
          firstName: "Active",
          lastName: "Member",
          roleInFamily: "MEMBER",
          isActive: true,
          familyId: "family-id",
        },
        // Inactive members should not be returned by the query
      ];

      mockUserQuery.sort.mockResolvedValue(mockMembers);

      const result = await FamilyResolver.members(family);

      expect(User.find).toHaveBeenCalledWith({
        familyId: "family-id",
        isActive: true, // Only active members
      });
      expect(result).toEqual(mockMembers);
    });

    it("should handle ObjectId family._id", async () => {
      const family = {
        _id: { toString: () => "family-object-id" }, // Mock ObjectId
        name: "Test Family",
      };

      const mockMembers = [
        {
          _id: "member-id",
          firstName: "Test",
          lastName: "Member",
          roleInFamily: "MEMBER",
          isActive: true,
          familyId: "family-object-id",
        },
      ];

      mockUserQuery.sort.mockResolvedValue(mockMembers);

      const result = await FamilyResolver.members(family);

      expect(User.find).toHaveBeenCalledWith({
        familyId: "family-object-id",
        isActive: true,
      });
      expect(result).toEqual(mockMembers);
    });

    it("should sort members by role then firstName", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
      };

      // Mock members are already sorted in expected order
      const mockMembers = [
        {
          _id: "owner-id",
          firstName: "Zebra", // Should come first due to OWNER role
          lastName: "Owner",
          roleInFamily: "OWNER",
          isActive: true,
        },
        {
          _id: "admin-id",
          firstName: "Alice", // Should come before Bob due to firstName
          lastName: "Admin",
          roleInFamily: "ADMIN",
          isActive: true,
        },
        {
          _id: "admin2-id",
          firstName: "Bob",
          lastName: "Admin2",
          roleInFamily: "ADMIN",
          isActive: true,
        },
        {
          _id: "member-id",
          firstName: "Charlie",
          lastName: "Member",
          roleInFamily: "MEMBER",
          isActive: true,
        },
      ];

      mockUserQuery.sort.mockResolvedValue(mockMembers);

      const result = await FamilyResolver.members(family);

      expect(mockUserQuery.sort).toHaveBeenCalledWith({
        roleInFamily: 1,
        firstName: 1,
      });
      expect(result).toEqual(mockMembers);
    });
  });

  describe("context and args handling", () => {
    it("should work without args", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
        ownerId: "owner-id",
      };

      const mockOwner = {
        _id: "owner-id",
        firstName: "Test",
        lastName: "Owner",
      };

      userLoader.load.mockResolvedValue(mockOwner);

      const result = await FamilyResolver.owner(family, null, context);

      expect(result).toEqual(mockOwner);
    });

    it("should work with context and args parameters", async () => {
      const family = {
        _id: "family-id",
        name: "Test Family",
      };

      const mockMembers = [
        {
          _id: "member-id",
          firstName: "Test",
          lastName: "Member",
          roleInFamily: "MEMBER",
          isActive: true,
        },
      ];

      mockUserQuery.sort.mockResolvedValue(mockMembers);

      const mockArgs = {};
      const mockContext = { auth: { user: { id: "user-id" } } };

      const result = await FamilyResolver.members(
        family,
        mockArgs,
        mockContext
      );

      expect(result).toEqual(mockMembers);
    });
  });
});
