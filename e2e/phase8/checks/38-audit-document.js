// Checks docs/security-audit.md: every scanner row has a version and a result, every finding has
// a status, and no high or critical finding lacks a fixed, accepted or deferred status.
const fs = require("fs");
const path = require("path");

const text = fs.readFileSync(path.join(__dirname, "../../../docs/security-audit.md"), "utf8");
const lines = text.split(String.fromCharCode(10));

function section(title) {
  const start = lines.findIndex((l) => l.trim() === "## " + title);
  if (start < 0) throw new Error("missing section: " + title);
  const rows = [];
  for (let i = start + 1; i < lines.length && !lines[i].startsWith("## "); i += 1) {
    if (lines[i].startsWith("|") && !/^\|[-| ]+\|$/.test(lines[i].trim())) {
      rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
    }
  }
  return rows.slice(1);
}

const problems = [];

const scanners = section("Scanners");
if (scanners.length < 5) problems.push("fewer than 5 scanner rows");
for (const [name, version, scope, result] of scanners) {
  if (!version || !scope || !result) problems.push("scanner row incomplete: " + name);
}
if (!/Not run:/.test(text)) problems.push("no 'Not run' paragraph");

const findings = section("Findings");
const STATUS = /^(fixed|accepted|deferred|clean)/;
for (const [id, source, severity, finding, status] of findings) {
  if (!finding) problems.push(id + ": empty finding");
  if (!STATUS.test(status || "")) problems.push(id + ": no valid status");
  if (/high|critical/i.test(severity) && !/^(fixed|accepted|deferred)/.test(status || "")) {
    problems.push(id + ": high or critical without a decision");
  }
}

console.log(scanners.length + " scanners, " + findings.length + " findings");
if (problems.length) {
  console.error(problems.join(String.fromCharCode(10)));
  process.exit(1);
}
console.log("security-audit.md is complete");
