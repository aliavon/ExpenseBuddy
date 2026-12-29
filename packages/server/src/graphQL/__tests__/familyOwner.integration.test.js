const { createSchema } = require("graphql-yoga");
const { graphql } = require("graphql");
const mongoose = require("mongoose");

const typeDefs = require("../schema");
const resolvers = require("../resolvers");
const { User, Family } = require("../../database/schemas");
const createUserLoader = require("../../loaders/userLoader");

const schema = createSchema({ typeDefs, resolvers });

describe("Family.owner through the real schema", () => {
  it("returns the owner user with the loader the server puts in context", async () => {
    const context = global.createMockContext({
      loaders: { userLoader: createUserLoader() },
    });
    const userId = context.auth.user.id;
    const familyId = context.auth.user.familyId;

    await User.create({
      _id: new mongoose.Types.ObjectId(userId),
      firstName: "Olga",
      lastName: "Owner",
      email: "family-owner@example.com",
      password: "password12",
      familyId: new mongoose.Types.ObjectId(familyId),
    });
    await Family.create({
      _id: new mongoose.Types.ObjectId(familyId),
      name: "Owners",
      ownerId: new mongoose.Types.ObjectId(userId),
      currency: new mongoose.Types.ObjectId(),
    });

    const result = await graphql({
      schema,
      source: "{ myFamily { id owner { id firstName } } }",
      contextValue: context,
    });

    expect(result.errors).toBeUndefined();
    expect(result.data.myFamily.owner).toEqual({
      id: userId,
      firstName: "Olga",
    });
  });
});
