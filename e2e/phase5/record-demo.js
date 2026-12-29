// Records the Phase 5 demo as a .webm: low-stock list, check-off books stock, uncheck
// reverses it, an archived list rejects edits. Same stack and seed as verify-flow.sh.
// Usage: node record-demo.js [outputDir]   (default ./demo-video)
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

// The library may expect a newer browser revision than the installed one; CHROMIUM_PATH overrides.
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

const BASE = process.env.APP_URL || "http://localhost:8080";
const outDir = path.resolve(process.argv[2] || path.join(__dirname, "demo-video"));

(async () => {
  const { chromium } = loadPlaywright();
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: findChromium(), slowMo: 350 });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: outDir, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();

  // A caption bar injected into every page, so the video explains itself.
  let caption = "";
  const showCaption = async text => {
    caption = text;
    await page.evaluate(t => {
      let el = document.getElementById("demo-caption");
      if (!el) {
        el = document.createElement("div");
        el.id = "demo-caption";
        el.style.cssText =
          "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:14px 24px;" +
          "background:rgba(20,20,20,.88);color:#fff;font:600 20px/1.3 system-ui,sans-serif;text-align:center";
        document.body.appendChild(el);
      }
      el.textContent = t;
    }, text);
  };
  page.on("load", () => showCaption(caption).catch(() => {}));
  const step = async (text, ms = 1800) => {
    await showCaption(text);
    await page.waitForTimeout(ms);
  };

  const quantity = async () => {
    await page.goto(BASE + "/inventory");
    await page.getByText("Milk").first().waitFor();
    const text = await page.evaluate(() => document.body.innerText);
    return Number((text.match(/Milk\s+Dairy\s+(-?\d+(?:\.\d+)?)\s+L/) || [])[1]);
  };
  const quantityBecomes = async expected => {
    for (let i = 0; i < 10; i += 1) {
      const q = await quantity();
      if (q === expected) return q;
      await page.waitForTimeout(500);
    }
    throw new Error("stock never became " + expected);
  };

  try {
    await page.goto(BASE + "/login");
    await step("Phase 5: inventory and shopping lists", 2500);
    await page.getByPlaceholder("Enter your email").fill("demo.owner@example.com");
    await page.getByPlaceholder("Enter password").fill("DemoPass123!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL("**/add");

    const before = await quantity();
    await step(`Inventory: Milk is at ${before} L, below its minimum of 5 L`, 3000);

    await page.goto(BASE + "/shopping-lists");
    await step("Create a shopping list");
    await page.getByRole("button", { name: "New list" }).click();
    await page.getByPlaceholder("e.g. Weekly groceries").fill("Demo " + new Date().toISOString().slice(0, 10));
    await page.getByRole("button", { name: "Create" }).click();
    await page.waitForURL(/shopping-lists\/[a-f0-9]{24}$/);
    const listUrl = page.url();
    const listId = listUrl.split("/").pop();

    await step("Fill the list from low-stock items");
    await page.getByRole("button", { name: "Fill from low stock" }).click();
    await page.getByRole("button", { name: "Populate" }).click();
    await page.getByText("Milk").first().waitFor();
    await step("Milk is added with the quantity needed to reach the minimum", 2500);
    const lineText = await page.locator("label", { hasText: "Milk" }).first().innerText();
    const lineQty = Number((lineText.match(/·\s*(\d+(?:\.\d+)?)\s*L/) || [])[1]);

    await step("Tick Milk as bought", 1500);
    await page.locator("label", { hasText: "Milk" }).first().click();
    await step("Stock is booked automatically...", 1200);
    const afterCheck = await quantityBecomes(before + lineQty);
    await step(`...Milk is now ${afterCheck} L (+${lineQty})`, 3000);

    await page.goto(listUrl);
    await step("Untick the line by mistake? The booking is reversed", 1800);
    await page.locator("label", { hasText: "Milk" }).first().click();
    const afterUncheck = await quantityBecomes(before);
    await step(`Milk is back to ${afterUncheck} L, no double counting`, 3000);

    await page.goto(listUrl);
    await step("Archive the list", 1500);
    await page.evaluate(async id => {
      await fetch("http://localhost:8000/graphql", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + localStorage.getItem("accessToken"),
        },
        body: JSON.stringify({
          query: "mutation($i: UpdateShoppingListInput!){ updateShoppingList(input:$i){ isArchived } }",
          variables: { i: { id, isArchived: true } },
        }),
      });
    }, listId);
    await page.goto(listUrl);
    await step("An archived list is read-only: try to tick Milk", 1500);
    await page.locator("label", { hasText: "Milk" }).first().click();
    await page.getByText("Shopping list is archived").first().waitFor({ timeout: 10000 });
    await step("Rejected: Shopping list is archived", 2500);
    const final = await quantityBecomes(before);
    await step(`Stock unchanged at ${final} L`, 3000);
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    if (video) {
      const target = path.join(outDir, "phase5-demo.webm");
      fs.renameSync(await video.path(), target);
      console.log(target);
    }
  }
})().catch(error => {
  console.error(error.message);
  process.exit(1);
});
