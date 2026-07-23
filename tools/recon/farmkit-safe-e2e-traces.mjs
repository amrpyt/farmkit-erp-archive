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
const limitModules = Number(process.env.FARMKIT_E2E_MODULE_LIMIT || "99");
const outDir = path.join(root, "recon", "e2e-safe-traces");
const screenshotDir = path.join(outDir, "screenshots");
const traceFile = path.join(outDir, "safe-e2e-traces.json");
const stateFile = path.join(outDir, "state.json");
const fieldMapFile = path.join(root, "recon", "captures", "field-map.json");

if (!password) throw new Error("Set FARMKIT_PASS for this process only.");

await fs.mkdir(screenshotDir, { recursive: true });

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  const temp = `${file}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(temp, file);
}

function safeName(value) {
  return String(value || "page")
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90) || "page";
}

function pickTargets(fieldRows) {
  const pageTypes = ["create_document", "review_or_list", "report", "master_data_or_settings"];
  const modules = [...new Set(fieldRows.map((x) => x.module).filter(Boolean))].slice(0, limitModules);
  const targets = [];
  for (const module of modules) {
    for (const pageType of pageTypes) {
      const candidates = fieldRows
        .filter((row) => row.module === module && row.pageType === pageType && row.status === 200)
        .sort((a, b) => (b.fieldCount || 0) - (a.fieldCount || 0));
      const selected = candidates[0];
      if (!selected) continue;
      targets.push({
        id: `${module}:${pageType}`,
        module,
        pageType,
        pageName: selected.pageName || selected.title || selected.entityHint,
        path: selected.path,
        fieldCount: selected.fieldCount || 0,
        writableFieldCount: selected.writableFieldCount || 0,
        selectCount: selected.selectCount || 0,
      });
    }
  }
  return targets;
}

const fieldRows = await readJson(fieldMapFile, []);
const targets = pickTargets(fieldRows);
const traces = await readJson(traceFile, []);
const done = new Set(traces.map((x) => x.id));
const pending = targets.filter((x) => !done.has(x.id));

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  ignoreHTTPSErrors: true,
});
const page = await context.newPage();

async function login() {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (await page.locator("#txtUserName").count()) {
    await page.fill("#txtUserName", username);
    await page.fill("#txtPassword", password);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {}),
      page.click("#btnLogin"),
    ]);
  }
  await page.waitForLoadState("domcontentloaded", { timeout: 60000 });
}

await login();

for (const target of pending) {
  const requests = [];
  const onRequest = (req) => {
    requests.push({
      phase: "request",
      method: req.method(),
      url: req.url(),
      resourceType: req.resourceType(),
      postDataPreview: req.method() === "POST"
        ? String(req.postData() || "").slice(0, 500).replace(/(__VIEWSTATE|__EVENTVALIDATION)=[^&]*/g, "$1=[redacted]")
        : "",
    });
  };
  const onResponse = (res) => {
    requests.push({
      phase: "response",
      status: res.status(),
      url: res.url(),
      contentType: res.headers()["content-type"] || "",
    });
  };

  page.on("request", onRequest);
  page.on("response", onResponse);

  const startedAt = new Date().toISOString();
  const screenshotPath = path.join(
    screenshotDir,
    `${String(traces.length + 1).padStart(3, "0")}-${safeName(target.module)}-${target.pageType}-${safeName(target.pageName)}.png`,
  );

  let record;
  try {
    await page.goto(new URL(target.path, baseUrl).toString(), { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.screenshot({ path: screenshotPath, fullPage: true });
    const domSummary = await page.evaluate(() => {
      const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
      return {
        title: document.title,
        url: location.href,
        h1: clean(document.querySelector("h1")?.innerText || ""),
        forms: document.forms.length,
        inputs: document.querySelectorAll("input, select, textarea").length,
        tables: document.querySelectorAll("table").length,
        visibleTextPreview: clean(document.body?.innerText || "").slice(0, 1200),
      };
    });

    record = {
      ...target,
      status: "captured",
      startedAt,
      finishedAt: new Date().toISOString(),
      url: page.url(),
      title: await page.title(),
      screenshot: path.relative(root, screenshotPath),
      network: requests
        .filter((x) => !/\.(css|js|png|jpg|gif|woff|woff2|svg)(\?|$)/i.test(x.url))
        .slice(0, 80),
      domSummary,
      dbImpactConfidence: "read_only_navigation_trace",
      mutationSafety: "No Save/Delete/Post/Approve clicked.",
    };
  } catch (error) {
    record = {
      ...target,
      status: "error",
      startedAt,
      finishedAt: new Date().toISOString(),
      error: String(error.message || error),
      network: requests.slice(0, 80),
    };
  } finally {
    page.off("request", onRequest);
    page.off("response", onResponse);
  }

  traces.push(record);
  await writeJson(traceFile, traces);
  await writeJson(stateFile, {
    updatedAt: new Date().toISOString(),
    totalTargets: targets.length,
    completed: traces.length,
    remaining: Math.max(targets.length - traces.length, 0),
    lastTarget: target,
  });
}

await browser.close();

const summary = traces.reduce((acc, trace) => {
  acc[trace.status] = (acc[trace.status] || 0) + 1;
  return acc;
}, {});

console.log(JSON.stringify({
  totalTargets: targets.length,
  completed: traces.length,
  processedThisRun: pending.length,
  remaining: Math.max(targets.length - traces.length, 0),
  summary,
  traceFile: path.relative(root, traceFile),
  screenshotDir: path.relative(root, screenshotDir),
}, null, 2));
