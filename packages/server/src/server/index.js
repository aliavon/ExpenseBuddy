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
const { useRefreshCookie } = require("../auth/refreshCookie");

module.exports = createYoga({
  cors: corsFor,
  // the GraphiQL playground is a development tool
  graphiql: () => !isProduction(),
  plugins: [useHardening(), useRefreshCookie()],
  context: async (params) => {
    const baseContext = {
      schemas,
      logger,
      clientAddress: clientAddress(params),
    };

    // Enhance context with authentication
    const context = await enhanceContextWithAuth(params, baseContext);

    // Family-scoped loaders need to know the family, which only authentication tells
    const familyId = context.auth?.user?.familyId;
    context.loaders = {
      itemLoader: createItemLoader(familyId),
      incomeTypeLoader: createIncomeTypeLoader(familyId),
      userLoader: createUserLoader(),
      currencyLoader: createCurrencyLoader(),
    };
    return context;
  },
  schema: createSchema({
    typeDefs,
    resolvers,
  }),
});
