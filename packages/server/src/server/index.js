const { createSchema, createYoga } = require("graphql-yoga");

const createItemLoader = require("../loaders/itemLoader");
const createIncomeTypeLoader = require("../loaders/incomeTypeLoader");
const createUserLoader = require("../loaders/userLoader");
const createCurrencyLoader = require("../loaders/currencyLoader");

const schemas = require("../database/schemas");
const resolvers = require("../graphQL/resolvers");
const typeDefs = require("../graphQL/schema");
const logger = require("../logger");
const { enhanceContextWithAuth } = require("../auth");
const { isProduction } = require("../config");
const { corsFor, useHardening, clientAddress } = require("./security");

module.exports = createYoga({
  cors: corsFor,
  // the GraphiQL playground is a development tool
  graphiql: () => !isProduction(),
  plugins: [useHardening()],
  context: async (params) => {
    // Base context with existing services
    const baseContext = {
      schemas,
      logger,
      clientAddress: clientAddress(params),
      loaders: {
        itemLoader: createItemLoader(),
        incomeTypeLoader: createIncomeTypeLoader(),
        userLoader: createUserLoader(),
        currencyLoader: createCurrencyLoader(),
      },
    };

    // Enhance context with authentication
    return enhanceContextWithAuth(params, baseContext);
  },
  schema: createSchema({
    typeDefs,
    resolvers,
  }),
});
