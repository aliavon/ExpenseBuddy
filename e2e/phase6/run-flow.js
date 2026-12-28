// Runs language-flow.js in a headless Chromium started as a child of this process,
// so a wrapper such as `ai-kit run-check` can observe the browser and its network use.
// Screenshots go to SHOT_DIR (default ./screenshots). BASE_URL defaults to http://localhost:8080 (the nginx proxy: the session cookie is Strict, so the app and /graphql must share an origin).
// playwright-core comes from the project, or from the global @playwright/cli install.
const fs = require("fs");
const path = require("path");

function loadPlaywright() {
  try {
    return require("playwright-core");
  } catch (e) {
    const globalCore = path.join(
      process.env.APPDATA || "",
      "npm/node_modules/@playwright/cli/node_modules/playwright-core"
    );
    return require(process.env.PLAYWRIGHT_CORE || globalCore);
  }
}

// The library may expect a newer browser revision than the one installed; use the
// newest installed Chromium instead of downloading one. CHROMIUM_PATH overrides it.
function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const root = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
  if (!fs.existsSync(root)) return undefined;
  return fs
    .readdirSync(root)
    .filter(d => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    .map(d => path.join(root, d, "chrome-win64", "chrome.exe"))
    .find(fs.existsSync);
}

(async () => {
  const { chromium } = loadPlaywright();
  const source = fs.readFileSync(path.join(__dirname, "language-flow.js"), "utf8");
  // The flow file is a single function expression, the form playwright-cli run-code takes.
  const flow = new Function(`return (${source});`)();
  const shotDir = path.resolve(process.env.SHOT_DIR || path.join(__dirname, "screenshots"));
  fs.mkdirSync(shotDir, { recursive: true });

  const browser = await chromium.launch({ executablePath: findChromium() });
  try {
    const page = await (await browser.newContext()).newPage();
    const env = {
      base: process.env.BASE_URL || "http://localhost:8080",
      saveShot: (name, p) => p.screenshot({ path: path.join(shotDir, `${name}.png`), fullPage: true }),
    };
    console.log(await flow(page, env));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.message);
  process.exit(1);
});
