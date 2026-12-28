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

  const before = await quantity();
  assert(before < 5, `Milk must be below its min threshold 5, is ${before}`);

  await page.goto(base + "/shopping-lists");
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByPlaceholder("e.g. Weekly groceries").fill("Replay " + Date.now());
  await page.getByRole("button", { name: "Create" }).click();
  await page.waitForURL(/shopping-lists\/[a-f0-9]{24}$/);
  const listUrl = page.url();
  const listId = listUrl.split("/").pop();

  await page.getByRole("button", { name: "Fill from low stock" }).click();
  await page.getByRole("button", { name: "Populate" }).click();
  await page.getByText("Milk").first().waitFor();
  const lineText = await page.locator("label", { hasText: "Milk" }).first().innerText();
  const lineQty = Number((lineText.match(/·\s*(\d+(?:\.\d+)?)\s*L/) || [])[1]);
  assert(lineQty > 0, "populated line has no quantity: " + lineText);

  await page.locator("label", { hasText: "Milk" }).first().click();
  const afterCheck = await quantityBecomes(before + lineQty);

  await page.goto(listUrl);
  await page.locator("label", { hasText: "Milk" }).first().click();
  const afterUncheck = await quantityBecomes(before);

  const archived = await page.evaluate(async id => {
    const res = await fetch("http://localhost:8000/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + localStorage.getItem("accessToken"),
      },
      body: JSON.stringify({
        query:
          "mutation($i: UpdateShoppingListInput!){ updateShoppingList(input:$i){ isArchived } }",
        variables: { i: { id, isArchived: true } },
      }),
    });
    return (await res.json()).data.updateShoppingList.isArchived;
  }, listId);
  assert(archived === true, "list was not archived");

  await page.goto(listUrl);
  await page.locator("label", { hasText: "Milk" }).first().click();
  await page.getByText("Shopping list is archived").first().waitFor({ timeout: 10000 });
  const afterArchivedAttempt = await quantityBecomes(before);

  return JSON.stringify({
    before,
    lineQty,
    afterCheck,
    afterUncheck,
    archivedErrorShown: true,
    afterArchivedAttempt,
  });
}
