const getInventoryStocksSchema = require("../getInventoryStocksSchema");
const getInventoryMovementsSchema = require("../getInventoryMovementsSchema");
const upsertInventoryStockSchema = require("../upsertInventoryStockSchema");
const adjustInventoryQuantitySchema = require("../adjustInventoryQuantitySchema");

const oid = "507f1f77bcf86cd799439011";

describe("inventory GraphQL validation schemas", () => {
  describe("getInventoryStocksSchema", () => {
    it("accepts minimal valid payload", () => {
      const { error } = getInventoryStocksSchema.validate({
        pagination: { page: 1, limit: 10 },
      });
      expect(error).toBeUndefined();
    });

    it("rejects invalid sortBy", () => {
      const { error } = getInventoryStocksSchema.validate({
        pagination: { page: 1, limit: 5 },
        sort: { sortBy: "invalidField", sortOrder: "desc" },
      });
      expect(error).toBeDefined();
    });
  });

  describe("getInventoryMovementsSchema", () => {
    it("accepts filters and sort", () => {
      const { error } = getInventoryMovementsSchema.validate({
        filters: {
          itemId: oid,
          dateFrom: "2024-01-01T00:00:00.000Z",
          dateTo: "2024-12-31T23:59:59.999Z",
        },
        pagination: { page: 1, limit: 20 },
        sort: { sortBy: "createdAt", sortOrder: "asc" },
      });
      expect(error).toBeUndefined();
    });
  });

  describe("upsertInventoryStockSchema", () => {
    it("accepts input", () => {
      const { error } = upsertInventoryStockSchema.validate({
        input: {
          itemId: oid,
          unit: "kg",
          minThreshold: 2,
          currentQuantity: 5,
        },
      });
      expect(error).toBeUndefined();
    });
  });

  describe("adjustInventoryQuantitySchema", () => {
    it("accepts input", () => {
      const { error } = adjustInventoryQuantitySchema.validate({
        input: {
          itemId: oid,
          delta: -1,
          reason: "CONSUMPTION",
          note: "x",
        },
      });
      expect(error).toBeUndefined();
    });
  });
});
