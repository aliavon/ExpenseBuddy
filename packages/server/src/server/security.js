const {
  GraphQLError,
  Kind,
  NoSchemaIntrospectionCustomRule,
} = require("graphql");
const {
  getCorsOrigins,
  getGraphqlMaxDepth,
  isProduction,
  trustsProxy,
} = require("../config");

const CORS_METHODS = ["GET", "POST", "OPTIONS"];
// apollo-upload-client adds apollo-require-preflight to every request, so a browser
// preflight asks for it and is refused when it is missing from this list
const CORS_HEADERS = [
  "Content-Type",
  "Authorization",
  "Apollo-Require-Preflight",
];

// Browsers get CORS headers only for an allow-listed origin; any other origin gets none.
function corsFor(request) {
  const origin = request.headers.get("origin");
  if (origin && getCorsOrigins().includes(origin)) {
    return {
      origin,
      credentials: true,
      methods: CORS_METHODS,
      allowedHeaders: CORS_HEADERS,
    };
  }
  // false sends no CORS headers; an empty origin list would allow every origin
  return false;
}

// Depth of the deepest field chain, following fragments. Introspection fields are not
// counted: the introspection gate decides about them.
function operationDepth(operation, fragments) {
  const visiting = new Set();

  const selectionDepth = (selectionSet) => {
    if (!selectionSet) return 0;
    let deepest = 0;
    for (const selection of selectionSet.selections) {
      if (selection.kind === Kind.FIELD) {
        if (selection.name.value.startsWith("__")) continue;
        deepest = Math.max(deepest, 1 + selectionDepth(selection.selectionSet));
      } else if (selection.kind === Kind.INLINE_FRAGMENT) {
        deepest = Math.max(deepest, selectionDepth(selection.selectionSet));
      } else if (selection.kind === Kind.FRAGMENT_SPREAD) {
        const name = selection.name.value;
        const fragment = fragments[name];
        if (!fragment || visiting.has(name)) continue;
        visiting.add(name);
        deepest = Math.max(deepest, selectionDepth(fragment.selectionSet));
        visiting.delete(name);
      }
    }
    return deepest;
  };

  return selectionDepth(operation.selectionSet);
}

function depthLimitRule(context) {
  const fragments = {};
  for (const definition of context.getDocument().definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) {
      fragments[definition.name.value] = definition;
    }
  }

  return {
    OperationDefinition(operation) {
      const max = getGraphqlMaxDepth();
      const depth = operationDepth(operation, fragments);
      if (depth > max) {
        context.reportError(
          new GraphQLError(
            `Query is nested too deeply (depth ${depth}, maximum ${max})`,
            { nodes: [operation], extensions: { code: "QUERY_TOO_DEEP" } }
          )
        );
      }
    },
  };
}

// Read on every request so a changed NODE_ENV or limit takes effect without a restart
const useHardening = () => ({
  onValidate({ addValidationRule }) {
    addValidationRule(depthLimitRule);
    if (isProduction()) {
      addValidationRule(NoSchemaIntrospectionCustomRule);
    }
  },
});

// Address of the client. X-Forwarded-For is only believed behind a trusted proxy, and then
// only its last entry: the proxy appends the address it saw, earlier entries are the client's.
function clientAddress({ request, req } = {}) {
  if (trustsProxy()) {
    const forwarded = request?.headers?.get?.("x-forwarded-for");
    if (forwarded) {
      const last = forwarded.split(",").pop().trim();
      if (last) return last;
    }
  }
  return req?.socket?.remoteAddress || "unknown";
}

module.exports = {
  corsFor,
  depthLimitRule,
  operationDepth,
  useHardening,
  clientAddress,
};
