import { expect, test, type Browser, type Page } from "@playwright/test";

/** Opens the app as another person, in a browser session of their own. */
async function join(browser: Browser, name: string, path = "/") {
  const page = await (await browser.newContext()).newPage();
  await page.goto(path);
  await page.getByPlaceholder("Name").fill(name);
  await page.getByRole("button", { name: "Submit" }).click();
  return page;
}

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
  await capture(admin, "home");
  // The navbar only greets by name once the page is loaded with the name saved.
  await expect(async () => {
    await admin.reload();
    await expect(admin.getByText("Hello, Ana")).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expectUntranslatable(admin, ["Ana"]);
  await capture(admin, "home-greeting");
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
  // The players' navbars have no names, because they haven't reloaded.
  await expectUntranslatable(player, ["Bea", "Carl"]);
  await capture(admin, "lobby-admin");
  await capture(player, "lobby-player");

  await admin.getByPlaceholder("Hidden word").fill("banana");
  await admin.getByRole("button", { name: "Start Game" }).click();
  for (const page of [player, white]) {
    await page.getByText("Tap to reveal").click();
  }
  await expect(player.locator(".flip-card-back")).toHaveText("banana");
  await expect(white.locator(".flip-card-back")).toHaveText("White :)");
  await expectUntranslatable(player, ["banana"]);
  await expectUntranslatable(white, ["White :)"]);
  await capture(player, "card-player");
  await capture(white, "card-white");

  await admin.getByRole("button", { name: "End Game" }).click();
  await expect(player.getByText("wait for the game to start")).toBeVisible();
});
