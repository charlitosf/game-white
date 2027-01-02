import { expect, test, type Browser, type Page } from "@playwright/test";

/** Opens the app as another person, in a browser session of their own. */
async function join(browser: Browser, name: string, path = "/") {
  const page = await (await browser.newContext()).newPage();
  await page.goto(path);
  await page.getByPlaceholder("Name").fill(name);
  await page.getByRole("button", { name: "Submit" }).click();
  return page;
}

/** The greeting in the navigation bar, whoever it is for. */
const greeting = (page: Page) => page.locator(".navbar").getByText("Hello,");

/** Keeps a screenshot in test-results/, to look at how the page is. */
async function capture(page: Page, name: string) {
  await page.screenshot({
    path: test.info().outputPath(`${name}.png`),
    animations: "disabled",
    scale: "css",
  });
}

/** Checks that these texts, and nothing else on the page, are kept from being translated. */
async function expectUntranslatable(page: Page, texts: string[]) {
  const marked = () =>
    page.locator("[translate], .notranslate").evaluateAll((elements) =>
      elements
        .map((element) => ({
          text:
            element.getAttribute("placeholder") ?? element.textContent?.trim(),
          translate: element.getAttribute("translate"),
          notranslate: element.classList.contains("notranslate"),
        }))
        .sort((a, b) => (a.text ?? "").localeCompare(b.text ?? "")),
    );
  await expect
    .poll(marked)
    .toEqual(
      [...texts]
        .sort((a, b) => a.localeCompare(b))
        .map((text) => ({ text, translate: "no", notranslate: true })),
    );
}

test("a game with a white player, from the lobby to the end", async ({
  browser,
}) => {
  const admin = await join(browser, "Ana");
  await expect(admin.getByText("Welcome to the game")).toBeVisible();
  await expect(greeting(admin)).toHaveText("Hello, Ana");
  await expectUntranslatable(admin, ["Ana"]);
  await capture(admin, "home");
  await admin.getByRole("button", { name: "Start new game" }).click();
  await expect(admin).toHaveURL(/\/game\/\d+$/);

  const gamePath = new URL(admin.url()).pathname;
  const player = await join(browser, "Bea", gamePath);
  const white = await join(browser, "Carl", gamePath);
  const whiteRow = admin.locator(".background-container", { hasText: "Carl" });
  await expect(admin.getByText("Bea")).toBeVisible();
  await whiteRow.locator(".slider").click();
  await expect(whiteRow.getByRole("checkbox")).toBeChecked();
  // Ana is in the navbar, and the admin isn't among the participants.
  await expectUntranslatable(admin, ["Ana", "Bea", "Carl", "Hidden word"]);
  await expect(greeting(player)).toHaveText("Hello, Bea");
  await expect(greeting(white)).toHaveText("Hello, Carl");
  // Each player is in their own navbar and among the participants.
  await expectUntranslatable(player, ["Bea", "Bea", "Carl"]);
  await capture(admin, "lobby-admin");
  await capture(player, "lobby-player");

  await admin.getByPlaceholder("Hidden word").fill("banana");
  await admin.getByRole("button", { name: "Start Game" }).click();
  for (const page of [player, white]) {
    await page.getByText("Tap to reveal").click();
  }
  await expect(player.locator(".flip-card-back")).toHaveText("banana");
  await expect(white.locator(".flip-card-back")).toHaveText("White :)");
  await expectUntranslatable(player, ["Bea", "banana"]);
  await expectUntranslatable(white, ["Carl", "White :)"]);
  await capture(player, "card-player");
  await capture(white, "card-white");

  await admin.getByRole("button", { name: "End Game" }).click();
  await expect(player.getByText("wait for the game to start")).toBeVisible();
});

test("someone who registers from a game link, with the name slow to save", async ({
  browser,
}) => {
  const admin = await join(browser, "Ana");
  await admin.getByRole("button", { name: "Start new game" }).click();
  await expect(admin).toHaveURL(/\/game\/\d+$/);

  const page = await (await browser.newContext()).newPage();
  await page.route("**/accounts:update*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto(new URL(admin.url()).pathname);
  await page.getByRole("link", { name: "Register here" }).click();
  // The form before this one has a name too.
  await expect(page).toHaveURL(/\/auth\/register/);
  await page.getByPlaceholder("Name").fill("Dora");
  await page.getByPlaceholder("Email").fill(`dora-${Date.now()}@example.com`);
  await page.getByPlaceholder("Password", { exact: true }).fill("password");
  await page.getByPlaceholder("Confirm Password").fill("password");
  await page.getByRole("button", { name: "Submit" }).click();

  await expect(greeting(page)).toHaveText("Hello, Dora");
  await expect(page).toHaveURL(admin.url());
  await expect(admin.getByText("Dora")).toBeVisible();

  await page.getByRole("link", { name: "Logout" }).click();
  await expect(page.getByRole("link", { name: "Login" })).toBeVisible();
  await expect(greeting(page)).toHaveCount(0);
});

test("the greeting of an anonymous user disappears after logging out", async ({
  browser,
}) => {
  const page = await join(browser, "Ana");
  await expect(greeting(page)).toHaveText("Hello, Ana");
  await page.getByRole("link", { name: "Logout" }).click();
  await expect(page.getByRole("link", { name: "Login" })).toBeVisible();
  await expect(greeting(page)).toHaveCount(0);
});
