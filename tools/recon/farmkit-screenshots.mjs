import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const playwrightRoot = process.env.PLAYWRIGHT_PACKAGE || "C:/Users/Amrem/AppData/Local/Temp/codex-playwright-tools/node_modules/playwright";
const { chromium } = require(playwrightRoot);

const root = process.cwd();
const baseUrl = process.env.FARMKIT_URL || "http://194.163.172.42:7007/";
const username = process.env.FARMKIT_USER || "admin";
const password = process.env.FARMKIT_PASS;
const limit = Number(process.env.FARMKIT_SCREENSHOT_LIMIT || "15");
const mode = process.env.FARMKIT_SCREENSHOT_MODE || "module-samples";
const outDir = path.join(root, "recon", "screenshots");
const manifestFile = path.join(outDir, "manifest.json");
const menuFile = path.join(root, "recon", "captures", "menu.flat.json");
const fieldMapFile = path.join(root, "recon", "captures", "field-map.json");

if (!password) {
  throw new Error("Set FARMKIT_PASS for this process only. Do not store password in files.");
}

await fs.mkdir(outDir, { recursive: true });

function safeName(value) {
  return String(value || "page")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "page";
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

function pickTargets(flat) {
  if (mode === "all-batch") {
    return flat.filter((x) => x.path).slice(0, limit);
  }

  if (mode === "type-samples") {
    return pickTypeSamples(flat);
  }

  const seenModules = new Set();
  const targets = [];
  for (const item of flat) {
    if (!item.path || seenModules.has(item.module)) continue;
    seenModules.add(item.module);
    targets.push(item);
  }
  return targets.slice(0, limit);
}

async function pickTypeSamples(flat) {
  const fieldRows = await readJson(fieldMapFile, []);
  const menuByPath = new Map(flat.map((x) => [x.path, x]));
  const types = ["create_document", "review_or_list", "report", "master_data_or_settings"];
  const modules = [...new Set(flat.map((x) => x.module).filter(Boolean))];
  const targets = [];
  for (const module of modules) {
    for (const type of types) {
      const found = fieldRows.find((row) => row.module === module && row.pageType === type && row.status === 200 && row.fieldCount > 0);
      if (found) {
        const menuItem = menuByPath.get(found.path) || {};
        targets.push({
          module,
          section: found.section || menuItem.section || type,
          name: found.pageName || menuItem.name || found.title || found.entityHint,
          path: found.path,
        });
      }
    }
  }
  return targets.slice(0, limit);
}

const flat = await readJson(menuFile, []);
if (!flat.length) throw new Error("Missing menu.flat.json. Run farmkit-crawl.mjs first.");

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  ignoreHTTPSErrors: true,
});
const page = await context.newPage();

const manifest = await readJson(manifestFile, []);
const savedPaths = new Set(manifest.map((x) => x.path));

await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
if (await page.locator("#txtUserName").count()) {
  await page.screenshot({ path: path.join(outDir, "000-login.png"), fullPage: true });
  await page.fill("#txtUserName", username);
  await page.fill("#txtPassword", password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {}),
    page.click("#btnLogin"),
  ]);
}
await page.waitForLoadState("domcontentloaded", { timeout: 60000 });
await page.screenshot({ path: path.join(outDir, "001-dashboard.png"), fullPage: true });

const targets = (await pickTargets(flat)).filter((x) => !savedPaths.has(x.path));
let captured = 0;

for (const target of targets) {
  const url = new URL(target.path, baseUrl).toString();
  const fileName = `${String(manifest.length + captured + 2).padStart(3, "0")}-${safeName(target.module)}-${safeName(target.name)}.png`;
  const filePath = path.join(outDir, fileName);
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.screenshot({ path: filePath, fullPage: true });
    manifest.push({
      module: target.module,
      section: target.section,
      name: target.name,
      path: target.path,
      file: path.relative(root, filePath),
      capturedAt: new Date().toISOString(),
      title: await page.title(),
      url: page.url(),
    });
    captured += 1;
    await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2), "utf8");
  } catch (error) {
    manifest.push({
      module: target.module,
      section: target.section,
      name: target.name,
      path: target.path,
      error: String(error.message || error),
      capturedAt: new Date().toISOString(),
    });
    await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2), "utf8");
  }
}

await browser.close();

console.log(JSON.stringify({
  mode,
  requested: targets.length,
  captured,
  manifest: path.relative(root, manifestFile),
  folder: path.relative(root, outDir),
}, null, 2));
