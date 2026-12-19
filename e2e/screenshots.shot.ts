import { test, expect, devices } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Captures the README screenshots from the REAL app: two browsers pair, verify and transfer files.
 * Needs the website (5173) and the pairing Worker (8787), which playwright.config.ts starts for you.
 */
const OUT = "docs/screenshots";
const VIEWPORT = { width: 1440, height: 900 };
const noPickers = () => {
  delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
  delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
};

async function open(page: Page) {
  await page.addInitScript(noPickers); // use the in-memory download fallback so no native dialog blocks the run
  await page.goto("/");
  await page.waitForSelector("#workspace", { state: "attached" });
  await page.waitForTimeout(3500); // loader and entrance animations
}
async function shotSection(page: Page, selector: string, file: string) {
  const el = page.locator(selector);
  await el.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await el.screenshot({ path: `${OUT}/${file}` });
}

test("capture desktop screenshots", async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), "flux-shots-"));
  const big = join(dir, "Holiday-photos.zip");
  const pdf = join(dir, "Presentation.pdf");
  const txt = join(dir, "notes.txt");
  writeFileSync(big, Buffer.alloc(250 * 1024 * 1024, 7));
  writeFileSync(pdf, Buffer.alloc(1_800_000, 3));
  writeFileSync(txt, "Flux demo file\n".repeat(150));

  const a = await (await browser.newContext({ viewport: VIEWPORT })).newPage();
  const b = await (await browser.newContext({ viewport: VIEWPORT, acceptDownloads: true })).newPage();
  await open(a);
  await open(b);

  await a.screenshot({ path: `${OUT}/01-hero.png` });
  await shotSection(a, "#how", "02-how-it-works.png");

  await a.locator('input[type="file"]').setInputFiles([big, pdf, txt]);
  await expect(a.getByText("Holiday-photos.zip")).toBeVisible();
  await shotSection(a, "#workspace", "02b-send.png");

  await a.getByRole("button", { name: "Create session" }).click();
  const codeEl = a.locator('[aria-label^="Pairing code"]');
  await expect(codeEl).toBeVisible();
  const code = (await codeEl.innerText()).trim();
  await shotSection(a, "#workspace", "03-pairing.png");

  await b.getByRole("tab", { name: "Receive" }).click();
  await b.getByLabel("Pairing code").fill(code);
  await b.getByRole("button", { name: "Connect" }).click();
  await expect(a.locator('[aria-label^="Verification number"]')).toBeVisible();
  await expect(b.locator('[aria-label^="Verification number"]')).toBeVisible();
  await shotSection(a, "#workspace", "04-verify.png");

  await a.getByRole("button", { name: "It matches" }).click();
  await b.getByRole("button", { name: "It matches" }).click();
  await expect(b.getByText("Incoming files")).toBeVisible();
  await shotSection(b, "#workspace", "05-incoming.png");

  b.waitForEvent("download").catch(() => {});
  await b.getByRole("button", { name: /Accept/ }).click();

  // Poll until the progress bar is part-way, then capture it.
  const bar = a.locator('[role="progressbar"]');
  let captured = false;
  for (let i = 0; i < 600 && !captured; i++) {
    const v = Number((await bar.getAttribute("aria-valuenow", { timeout: 500 }).catch(() => null)) ?? -1);
    if (v >= 20 && v <= 80) {
      await a.locator("#workspace").screenshot({ path: `${OUT}/06-progress.png` });
      captured = true;
    } else await a.waitForTimeout(100);
  }
  expect(captured, "transfer finished before progress could be captured; use a larger file").toBe(true);

  await expect(a.getByText("Files sent")).toBeVisible({ timeout: 120_000 });
  await a.waitForTimeout(1800); // let the session-ended animation settle
  await a.locator("#workspace").screenshot({ path: `${OUT}/07-complete.png` });
});

test("capture mobile screenshot", async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  await open(page);
  await shotSection(page, "#workspace", "08-mobile.png");
});
