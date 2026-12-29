// Every query on a family-scoped model must say which family it is for. A query that
// does not is a bug that reads or changes another family's rows, so it throws; code that
// really needs every family (a migration, a cross-family lookup by id) opts out with
// .setOptions({ skipTenantScope: true }).
const FILTERED_OPERATIONS = [
  "find",
  "findOne",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "updateOne",
  "updateMany",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "countDocuments",
  "distinct",
];

class TenantScopeError extends Error {
  constructor(modelName, operation) {
    super(
      `${modelName}.${operation} was called without a familyId filter; ` +
        "pass the family or set skipTenantScope: true"
    );
    this.name = "TenantScopeError";
  }
}

function isSet(value) {
  return value !== undefined && value !== null;
}

// A family is named at the top level or in a top-level $and branch. An $or does not count:
// one branch without it would match every family.
function namesFamily(filter) {
  if (!filter || typeof filter !== "object") return false;
  if (isSet(filter.familyId)) return true;
  return (
    Array.isArray(filter.$and) && filter.$and.some((part) => namesFamily(part))
  );
}

function tenantScoped(schema) {
  schema.pre(FILTERED_OPERATIONS, function () {
    if (this.getOptions().skipTenantScope) return;
    if (!namesFamily(this.getFilter())) {
      throw new TenantScopeError(this.model.modelName, this.op);
    }
  });

  schema.pre("aggregate", function () {
    if (this.options?.skipTenantScope) return;
    const first = this.pipeline()[0];
    if (!first || !namesFamily(first.$match)) {
      throw new TenantScopeError(this._model.modelName, "aggregate");
    }
  });
}

module.exports = tenantScoped;
module.exports.TenantScopeError = TenantScopeError;
module.exports.namesFamily = namesFamily;
