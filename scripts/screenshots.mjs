// Screenshots of the console for the README; run against `next start` (CI uploads them as an artifact).
import { chromium } from "playwright";
const base = process.env.BASE_URL ?? "http://localhost:3000";
const out = process.argv[2] ?? "docs/screens";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
await page.goto(base, { waitUntil: "networkidle" });
await page.getByRole("heading", { level: 1 }).waitFor();
await page.screenshot({ path: `${out}/results.png`, fullPage: false });
await page.getByRole("button", { name: /^Retired/ }).click();
await page.locator("ul li button[aria-expanded]").first().click();
await page.locator("#h-ledger").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${out}/ledger.png`, clip: { x: 0, y: (await page.locator("#h-ledger").boundingBox()).y - 20, width: 1280, height: 640 } });
await page.goto(`${base}/console`, { waitUntil: "networkidle" });
for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: /^Run week/ }).first().click(); await page.waitForResponse((r) => r.url().endsWith("/api/demo") && r.request().method() === "POST"); }
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/console.png`, fullPage: false });
await browser.close();
