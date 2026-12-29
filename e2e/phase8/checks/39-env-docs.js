// Cross-checks .env.example, docs/deployment.md and the compose files:
// every variable of .env.example is documented, every variable the runbook names exists.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const envExample = read(".env.example");
const doc = read("docs/deployment.md");
const compose = read("docker-compose.yml") + "\n" + read("docker-compose.dev.yml");

const exampleVars = new Set(
  [...envExample.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1])
);
const composeVars = new Set(
  [...compose.matchAll(/\$\{([A-Z][A-Z0-9_]*)|^\s*-\s*([A-Z][A-Z0-9_]*)=/gm)].map(
    (match) => match[1] || match[2]
  )
);
const documented = new Set(
  [...doc.matchAll(/`([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)`/g)].map((match) => match[1])
);

const undocumented = [...exampleVars].filter((name) => !documented.has(name));
const unknown = [...documented].filter(
  (name) => !exampleVars.has(name) && !composeVars.has(name)
);

console.log(
  `.env.example: ${exampleVars.size} variables, runbook names ${documented.size}, compose uses ${composeVars.size}`
);
if (undocumented.length) console.error("not in docs/deployment.md:", undocumented.join(", "));
if (unknown.length) console.error("in docs/deployment.md but nowhere in .env.example or compose:", unknown.join(", "));
process.exit(undocumented.length || unknown.length ? 1 : 0);
