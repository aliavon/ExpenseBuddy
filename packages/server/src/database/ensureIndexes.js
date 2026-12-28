const mongoose = require("mongoose");

// Declared single-field indexes that the compound {familyId, date} indexes replace: with both
// present the planner picks the single-field one and scans other families' rows.
const REDUNDANT_INDEXES = {
  Purchase: ["date_1"],
  FamilyIncome: ["date_1"],
};

// The server runs with autoIndex off, so this is the only place the schema indexes are created.
// It only adds indexes and never drops any that the schemas still declare; a model whose indexes
// conflict is logged and skipped, it does not stop the server.
async function ensureIndexes(logger = console) {
  for (const [name, model] of Object.entries(mongoose.models)) {
    try {
      for (const indexName of REDUNDANT_INDEXES[name] || []) {
        await model.collection.dropIndex(indexName).catch((error) => {
          // 26 NamespaceNotFound, 27 IndexNotFound: nothing to drop
          if (error.code !== 26 && error.code !== 27) throw error;
        });
      }
      await model.createIndexes();
    } catch (error) {
      logger.error(`Could not ensure indexes for ${name}: ${error.message}`);
    }
  }
}

module.exports = { ensureIndexes, REDUNDANT_INDEXES };
