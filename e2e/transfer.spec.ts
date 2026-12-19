import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

// Headless browsers can't drive native save dialogs, so force the in-memory download fallback.
const noPickers = () => { delete (window as unknown as Record<string, unknown>).showSaveFilePicker; delete (window as unknown as Record<string, unknown>).showDirectoryPicker; };

async function open(page: Page) {
  await page.addInitScript(noPickers);
  await page.goto("/");
  await page.waitForSelector("#workspace", { state: "attached" });
}

test("sender and receiver pair, verify and transfer a file", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await open(a); await open(b);

  const content = Buffer.from("hello from flux ".repeat(5000));
  await a.locator('input[type="file"]').setInputFiles({ name: "hello.txt", mimeType: "text/plain", buffer: content });
  await a.getByRole("button", { name: "Create session" }).click();

  const codeEl = a.locator('[aria-label^="Pairing code"]');
  await expect(codeEl).toBeVisible();
  const code = (await codeEl.innerText()).trim();

  await b.getByRole("tab", { name: "Receive" }).click();
  await b.getByLabel("Pairing code").fill(code);
  await b.getByRole("button", { name: "Connect" }).click();

  const sasA = a.locator('[aria-label^="Verification number"]');
  const sasB = b.locator('[aria-label^="Verification number"]');
  await expect(sasA).toBeVisible(); await expect(sasB).toBeVisible();
  expect((await sasA.innerText()).trim()).toBe((await sasB.innerText()).trim());

  await a.getByRole("button", { name: "It matches" }).click();
  await b.getByRole("button", { name: "It matches" }).click();

  await expect(b.getByText("Incoming files")).toBeVisible();
  await expect(b.getByText("hello.txt")).toBeVisible();
  const download = b.waitForEvent("download");
  await b.getByRole("button", { name: /Accept/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("hello.txt");
  const path = await file.path();
  expect((await import("node:fs")).readFileSync(path!).equals(content)).toBe(true);

  await expect(a.getByText("Files sent")).toBeVisible();
  await expect(b.getByText("Files received")).toBeVisible();
});

test("a wrong pairing code is refused", async ({ browser }) => {
  const b = await (await browser.newContext()).newPage();
  await open(b);
  await b.getByRole("tab", { name: "Receive" }).click();
  await b.getByLabel("Pairing code").fill("ABCD-EFGH");
  await b.getByRole("button", { name: "Connect" }).click();
  await expect(b.getByText(/Couldn't reach that session|expired|Check the code/)).toBeVisible();
});

test("receiver can say the verification numbers don't match", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await open(a); await open(b);
  await a.locator('input[type="file"]').setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await a.getByRole("button", { name: "Create session" }).click();
  const code = (await a.locator('[aria-label^="Pairing code"]').innerText()).trim();
  await b.getByRole("tab", { name: "Receive" }).click();
  await b.getByLabel("Pairing code").fill(code);
  await b.getByRole("button", { name: "Connect" }).click();
  await expect(b.locator('[aria-label^="Verification number"]')).toBeVisible();
  await b.getByRole("button", { name: "Doesn't match" }).click();
  await expect(b.getByText("Session cancelled")).toBeVisible();
  await expect(a.getByText("Session cancelled")).toBeVisible();
});
