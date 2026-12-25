async (page, { base, saveShot }) => {
  const assert = (cond, msg) => {
    if (!cond) throw new Error("ASSERT FAILED: " + msg);
  };
  const PHONE = 375;
  const WIDTHS = [375, 768, 1280];
  const PAGES = ["add", "view", "income", "inventory", "shopping-lists"];
  const result = { overflow: [], missingRows: [], badPickers: [], shots: 0 };
  // Text of a seeded record that is only rendered when the page gives its table or card list a height.
  const SEEDED_ROW = { view: "Milk", income: "Salary", inventory: "Milk", "shopping-lists": "Weekly shopping" };
  const RANGE_FORMAT = {
    pl: /^\d{2}\.\d{2}\.\d{4} – \d{2}\.\d{2}\.\d{4}$/,
    en: /^\d{2}\/\d{2}\/\d{4} – \d{2}\/\d{2}\/\d{4}$/,
  };

  const text = () => page.evaluate(() => document.body.innerText);
  const lang = () => page.evaluate(() => document.documentElement.lang);

  // Opens the profile drawer (through the hamburger on narrow screens) and picks a language.
  const chooseLanguage = async (optionName, menuLabel) => {
    if (menuLabel) await page.getByLabel(menuLabel).click();
    await page.getByText("Demo Owner").first().click();
    await page.locator('[data-baseweb="drawer"] [data-baseweb="select"]').first().click();
    await page.getByRole("option", { name: optionName }).click();
    await page.waitForTimeout(800);
  };

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + "/login");
  await page.getByPlaceholder("Enter your email").fill("demo.owner@example.com");
  await page.getByPlaceholder("Enter password").fill("DemoPass123!");
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL("**/add");
  assert((await lang()) === "en", "UI starts in English");

  // 1. Switch to Polish from the profile, then drop the local copy so a reload can only get it from the server.
  await chooseLanguage("Polski");
  await page.getByText("Dodaj zakupy").first().waitFor();
  assert((await lang()) === "pl", "document language is pl after the switch");
  await page.evaluate(() => localStorage.removeItem("language"));
  await page.reload();
  await page.getByText("Dodaj zakupy").first().waitFor({ timeout: 15000 });
  assert((await lang()) === "pl", "Polish survives a reload from the server");

  // 2. Localized number formatting on the purchases page.
  await page.goto(base + "/view");
  await page.getByText(/Suma:/).first().waitFor();
  assert(/Suma:\s*12[\s ]345,50\s*zł/.test(await text()), "Polish amount format 12 345,50");

  const matrix = async language => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      for (const name of PAGES) {
        await page.goto(`${base}/${name}`);
        await page.waitForTimeout(1500);
        if (SEEDED_ROW[name]) {
          const row = page.getByText(SEEDED_ROW[name], { exact: true }).first();
          const shown = await row.waitFor({ timeout: 5000 }).then(() => true, () => false);
          if (!shown) result.missingRows.push(`${language} ${width} ${name}`);
        }
        if (/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(await text())) result.badPickers.push(`${language} ${width} ${name}: raw ISO timestamp on the page`);
        if (name === "view" || name === "income") {
          const range = await page.evaluate(() =>
            [...document.querySelectorAll("input")].map(i => i.value).find(v => /\d{2}\D\d{2}\D\d{4}/.test(v))
          );
          if (!RANGE_FORMAT[language].test(range || "")) {
            result.badPickers.push(`${language} ${width} ${name}: ${range}`);
          }
        }
        // The global stylesheet hides overflow on html/body; measure without it.
        await page.addStyleTag({ content: "html,body{overflow-x:visible !important}" });
        const m = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
        }));
        if (m.sw !== m.cw) result.overflow.push(`${language} ${width} ${name}: ${m.sw} > ${m.cw}`);
        await saveShot(`${language}-${width}-${name}`, page);
        result.shots += 1;
      }
    }
  };
  await matrix("pl");

  // 3. Navigation drawer on the phone width.
  await page.setViewportSize({ width: PHONE, height: 800 });
  await page.goto(base + "/add");
  assert((await page.getByText("Zapasy").count()) === 0, "navigation is hidden behind the hamburger on a phone");
  await page.getByLabel("Otwórz menu").click();
  await page.getByText("Zapasy").first().click();
  await page.waitForURL("**/inventory");
  assert((await page.getByLabel("Otwórz menu").count()) === 1, "drawer closed after choosing an item");

  // 4. Back to English from the profile.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + "/view");
  await chooseLanguage("English");
  await page.getByText("Add Purchases").first().waitFor();
  assert((await lang()) === "en", "document language is en after switching back");
  await page.goto(base + "/view");
  await page.getByText(/Sum:/).first().waitFor();
  assert(/Sum:\s*12,345\.50\s*zł/.test(await text()), "English amount format 12,345.50");
  await matrix("en");

  assert(result.overflow.length === 0, "horizontal page scroll: " + result.overflow.join("; "));
  assert(result.missingRows.length === 0, "no data row visible: " + result.missingRows.join("; "));
  assert(result.badPickers.length === 0, "date range not in the language format: " + result.badPickers.join("; "));
  return JSON.stringify({ shots: result.shots, overflow: result.overflow, missingRows: result.missingRows, badPickers: result.badPickers, language: "pl persisted, en restored" });
}
