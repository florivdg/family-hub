import { test, expect, type Browser, type TestInfo, type Page } from "@playwright/test";
async function fits(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    )
    .toBeLessThanOrEqual(1);
}
test("login, shared task, private history and a revocable wall link", async ({
  page,
  browser,
}, info) => {
  const person = info.project.name === "phone" ? 1 : 0;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && msg.text().includes("Content Security Policy"))
      errors.push(msg.text().slice(0, 100));
  });
  if (!person) await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Willkommen zurück" })).toBeVisible();
  if (person) await expect(page.locator(".auth-brand img")).toBeVisible();
  else
    await expect(
      page.locator(".auth-brand canvas, .auth-brand img").first(),
    ).toBeVisible();
  await page.screenshot({ path: info.outputPath("login.png") });
  await fits(page);
  await page.getByLabel("E-Mail").fill("test" + person + "@example.test");
  await page.getByLabel("Passwort", { exact: true }).fill("offline-fixture-" + person);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page.locator(".welcome")).toBeVisible();
  await fits(page);
  await tasks(page, person);
  await calendar(page, person);
  await chat(page, person, info);
  await wallDisplay(page, browser);
  expect(errors).toEqual([]);
});
async function tasks(page: Page, person: number) {
  await page.goto("/aufgaben");
  const title = "Turnbeutel " + person;
  await page.getByPlaceholder("Aufgabe hinzufügen").fill(title);
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/household/tasks") && r.ok(),
  );
  await page.getByPlaceholder("Aufgabe hinzufügen").press("Enter");
  await saved;
  await page.reload();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await fits(page);
  await page.getByRole("button", { name: "Bis heute" }).click();
  await expect(page.getByText("Heute ist nichts mehr fällig.")).toBeVisible();
  await page.getByRole("button", { name: "Für mich" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.context().setOffline(true);
  await page.getByPlaceholder("Aufgabe hinzufügen").fill("Nicht verlieren");
  await page.getByPlaceholder("Aufgabe hinzufügen").press("Enter");
  await expect(page.getByLabel("Ungesicherte Änderungen")).toHaveValue(/Nicht verlieren/);
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Verwerfen" }).click();
}

async function calendar(page: Page, person: number) {
  await page.goto("/kalender");
  await expect(
    page.getByRole("heading", { name: "Kalender", exact: true }),
  ).toBeVisible();
  await fits(page);
  await page.goto("/kalender/termin/neu");
  await page.getByLabel("Titel", { exact: true }).fill("Schwimmen " + person);
  await page.getByLabel("Uhrzeit").fill("15:00");
  const created = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/events") && r.ok(),
  );
  await page.locator("form.editor button.primary:visible").first().click();
  const event = await (await created).json();
  await page.goto("/kalender/termin/" + event.id);
  await expect(page.getByLabel("Titel", { exact: true })).toHaveValue(
    "Schwimmen " + person,
  );
}

async function chat(page: Page, person: number, info: TestInfo) {
  await page.goto("/pip");
  const picker = page.getByLabel("Unterhaltung wählen");
  await expect(picker).toBeEnabled();
  await picker.selectOption({ label: "Morgen planen" });
  await expect(page.locator(".pip-reply strong")).toHaveText("Heute");
  await expect(page.locator(".pip-reply li")).toHaveCount(2);
  await page.screenshot({ path: info.outputPath("chat.png") });
  await fits(page);
  if (!person) {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByLabel("Antwort kopieren").click();
    await expect(page.getByLabel("Kopiert")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Äpfel");
  }
  const menu = page.getByRole("button", { name: "Chat verwalten" });
  await menu.click();
  await page.getByRole("button", { name: "Umbenennen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Chatname").fill("Frühstück");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(picker.locator("option:checked")).toHaveText("Frühstück");
  await menu.click();
  await page.getByRole("button", { name: "Chat löschen" }).click();
  await dialog.getByRole("button", { name: "Löschen", exact: true }).click();
  await expect(picker).toBeDisabled();
}

async function wallDisplay(page: Page, browser: Browser) {
  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "Dunkelmodus" }).click();
  await page.goto("/kinder");
  await expect(page.locator(".kids-week")).toHaveCSS("color-scheme", "dark");
  await fits(page);
  await page.goto("/einstellungen");
  await expect(page.getByRole("heading", { name: "Pip-Nutzung" })).toBeVisible();
  await page.getByRole("button", { name: "Link erstellen" }).click();
  const url = await page.getByLabel("Privater Display-Link").inputValue();
  await fits(page);
  const wall = await browser.newPage({
    colorScheme: "dark",
    viewport: page.viewportSize(),
  });
  await wall.goto(url);
  await expect(wall.locator(".day")).toHaveCount(7);
  await wallTheme(wall);
  await wall.getByLabel("Nächste Woche").click();
  await expect(wall.locator(".day[aria-current]")).toHaveCount(0);
  page.once("dialog", (d) => void d.accept());
  const revoked = page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.ok(),
  );
  await page.getByRole("button", { name: "Sperren" }).first().click();
  await revoked;
  await wall.reload();
  await expect(wall.getByText(/ungültig oder gesperrt/)).toBeVisible();
  await wall.close();
}

async function wallTheme(wall: Page) {
  const toggle = wall.getByRole("button", { name: "Dunkelmodus" });
  const week = wall.locator(".kids-week");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(week).toHaveCSS("color-scheme", "dark");
  const today = wall.locator(".day[aria-current]");
  const fill = await today.evaluate((el) => getComputedStyle(el).backgroundColor);
  await fits(wall);
  await wall.emulateMedia({ colorScheme: "light" });
  await expect(week).toHaveCSS("color-scheme", "light");
  await expect(today).not.toHaveCSS("background-color", fill);
  await toggle.click();
  await expect(today).toHaveCSS("background-color", fill);
  await wall.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(today).toHaveCSS("background-color", fill);
}
