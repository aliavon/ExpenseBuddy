async page => {
  // The session cookie is Strict, so the app must be opened through the nginx proxy, which
  // serves the client and /graphql from one origin.
  const base = (typeof process !== "undefined" && process.env.APP_URL) || "http://localhost:8080";
  const assert = (cond, msg) => {
    if (!cond) throw new Error("ASSERT FAILED: " + msg);
  };

  await page.goto(base + "/login");
  await page.getByPlaceholder("Enter your email").fill("demo.owner@example.com");
  await page.getByPlaceholder("Enter password").fill("DemoPass123!");
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL("**/add");

  // Milk quantity as the inventory page shows it: columns Item, Category, Qty, Unit.
  const quantity = async () => {
    await page.goto(base + "/inventory");
    await page.getByText("Milk").first().waitFor();
    const text = await page.evaluate(() => document.body.innerText);
    const m = text.match(/Milk\s+Dairy\s+(-?\d+(?:\.\d+)?)\s+L/);
    assert(m, "Milk row not found on the inventory page");
    return Number(m[1]);
  };
  const quantityBecomes = async expected => {
    let last;
    for (let i = 0; i < 10; i += 1) {
      last = await quantity();
      if (last === expected) return last;
      await page.waitForTimeout(500);
    }
    throw new Error(`ASSERT FAILED: quantity is ${last}, expected ${expected}`);
  };

  // Navigating right after a click would cancel the mutation the click started, so wait for its answer.
  const tickLine = async () => {
    await Promise.all([
      page.waitForResponse(
        res => res.url().includes("/graphql") && (res.request().postData() || "").includes("UpdateShoppingListItems")
      ),
      page.locator("label", { hasText: "Milk" }).first().click(),
    ]);
  };

  const before = await quantity();
  assert(before < 5, `Milk must be below its min threshold 5, is ${before}`);

  await page.goto(base + "/shopping-lists");
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByPlaceholder("e.g. Weekly groceries").fill("Replay " + Date.now());
  await page.getByRole("button", { name: "Create" }).click();
  await page.waitForURL(/shopping-lists\/[a-f0-9]{24}$/);
  const listUrl = page.url();

  await page.getByRole("button", { name: "Fill from low stock" }).click();
  await page.getByRole("button", { name: "Populate" }).click();
  await page.getByText("Milk").first().waitFor();
  const lineText = await page.locator("label", { hasText: "Milk" }).first().innerText();
  const lineQty = Number((lineText.match(/·\s*(\d+(?:\.\d+)?)\s*L/) || [])[1]);
  assert(lineQty > 0, "populated line has no quantity: " + lineText);

  await tickLine();
  const afterCheck = await quantityBecomes(before + lineQty);

  await page.goto(listUrl);
  await tickLine();
  const afterUncheck = await quantityBecomes(before);

  // The access token lives in memory only, so the list is archived with the page's own button.
  await page.goto(listUrl);
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: "Restore" }).waitFor({ timeout: 10000 });

  // An archived list is read-only in the page: it shows the notice and its line cannot be ticked.
  await page.goto(listUrl);
  await page.getByText("This list is archived and read-only").first().waitFor({ timeout: 10000 });
  const lineDisabled = await page.locator('input[type="checkbox"]').first().isDisabled();
  assert(lineDisabled, "the line of an archived list can still be ticked");
  const afterArchivedAttempt = await quantityBecomes(before);

  return JSON.stringify({
    before,
    lineQty,
    afterCheck,
    afterUncheck,
    archivedLineDisabled: true,
    afterArchivedAttempt,
  });
}
