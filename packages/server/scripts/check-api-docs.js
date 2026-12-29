// Compares docs/api-contracts.md with the code: every GraphQL operation and internal Telegram
// route must be listed in the document, and the document must not list one the code lacks.
// Usage: node packages/server/scripts/check-api-docs.js   (exit 1 on any difference)
// requiring the handlers loads the auth config, which warns about missing development secrets
process.env.NODE_ENV = process.env.NODE_ENV || "test";

const fs = require("fs");
const path = require("path");
const { buildSchema } = require("graphql");
const typeDefs = require("../src/graphQL/schema");
const { ROUTES } = require("../src/telegram/internalHandler");

const DOC = path.resolve(__dirname, "../../../docs/api-contracts.md");

function sectionRows(markdown, heading) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return null;
  const rows = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) break;
    const match = lines[i].match(/^\|\s*`([^`]+)`\s*\|/);
    if (match) rows.push(match[1]);
  }
  return rows;
}

function compare(label, expected, documented, problems) {
  if (documented === null) {
    problems.push(`${label}: section is missing from the document`);
    return;
  }
  const documentedSet = new Set(documented);
  for (const name of expected) {
    if (!documentedSet.has(name))
      problems.push(`${label}: ${name} is in the code but not documented`);
  }
  const expectedSet = new Set(expected);
  for (const name of documented) {
    if (!expectedSet.has(name))
      problems.push(`${label}: ${name} is documented but not in the code`);
  }
  const seen = new Set();
  for (const name of documented) {
    if (seen.has(name)) problems.push(`${label}: ${name} is documented twice`);
    seen.add(name);
  }
}

function main() {
  const markdown = fs.readFileSync(DOC, "utf8");
  const schema = buildSchema(typeDefs);
  const problems = [];

  const queries = Object.keys(schema.getQueryType().getFields());
  const mutations = Object.keys(schema.getMutationType().getFields());
  const subscription = schema.getSubscriptionType();
  if (subscription) {
    problems.push(
      "the schema has a Subscription type, which this check does not cover"
    );
  }
  compare("Query", queries, sectionRows(markdown, "## Query"), problems);
  compare(
    "Mutation",
    mutations,
    sectionRows(markdown, "## Mutation"),
    problems
  );
  compare(
    "Internal routes",
    Object.values(ROUTES),
    sectionRows(markdown, "## Internal Telegram routes"),
    problems
  );

  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(
    `api-contracts.md matches the code: ${queries.length} queries, ${
      mutations.length
    } mutations, ${Object.values(ROUTES).length} internal routes`
  );
}

main();
