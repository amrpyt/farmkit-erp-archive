import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const cap = path.join(root, "recon", "captures");
const outJson = path.join(cap, "module-report-trace-matrix.json");
const outHtml = path.join(root, "recon", "Module-Report-Trace-Matrix.html");

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
};

const esc = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const selected = [
  { moduleKey: "accounting", path: "/Accounting/Reports/BankStatement.aspx", fallbackPath: "/Accounting/Reports/AcconuntDetailedTransactionsReport.aspx" },
  { moduleKey: "agriculture", path: "/Agriculture/Reports/FarmInfo.aspx", fallbackPath: "/Agriculture/Reports/AgriVSInventory.aspx" },
  { moduleKey: "inventory", path: "/POS/Reports/ItemsBalance.aspx" },
  { moduleKey: "packing", path: "/Packing/Reports/PackhouseVendorStatement.aspx" },
  { moduleKey: "export", path: "/Export/Reports/ShipmentsDetails.aspx" },
  { moduleKey: "sales", path: "/POS/Reports/CustomerStatement.aspx" },
  { moduleKey: "purchases", path: "/POS/Reports/VendorStatement.aspx" },
  { moduleKey: "hr", path: "/Payroll/Reports/PayrollSheetBank.aspx", fallbackPath: "/Payroll/Reports/EmployeesPerPosition.aspx" },
  { moduleKey: "assets", path: "/Assets/Reports/AssetCard.aspx", fallbackPath: "/Assets/Reports/FixedAssetsList.aspx" },
  { moduleKey: "budgets", path: "/Budget/Reports/BudgetVariations.aspx" },
  { moduleKey: "administration", path: "/Administration/Company/ScheduledReports.aspx" },
];

const menu = await readJson(path.join(cap, "menu.flat.json"), []);
const pages = await readJson(path.join(cap, "page-map.http.json"), []);
const fields = await readJson(path.join(cap, "field-map.json"), []);
const safeTraces = await readJson(path.join(root, "recon", "e2e-safe-traces", "safe-e2e-traces.json"), []);

const menuByPath = new Map(menu.map((x) => [x.path, x]));
const pageByPath = new Map(pages.map((x) => [x.path, x]));
const fieldByPath = new Map(fields.map((x) => [x.path, x]));

const safeReportByModule = new Map();
for (const trace of safeTraces) {
  if (trace.pageType === "report" && trace.module && !safeReportByModule.has(trace.module)) {
    safeReportByModule.set(trace.module, trace);
  }
}

const knownLive = new Map([
  ["/POS/Reports/CustomerStatement.aspx", {
    liveValidated: true,
    screenshots: [
      "recon/screenshots/079-customer-statement-page.png",
      "recon/screenshots/080-customer-statement-reportviewer.png",
    ],
    note: "Live agent-browser trace confirmed current redirect to ReportViewer.aspx and current report viewer resource loading.",
  }],
  ["/Accounting/Documents/JournalEntries.aspx", {
    liveValidated: true,
    screenshots: [
      "recon/screenshots/078-journalentries-toolbar.png",
    ],
    note: "Live agent-browser trace confirmed toolbar postback wiring on representative accounting create page.",
  }],
]);

function pickRecord(candidate) {
  const record = pageByPath.get(candidate.path) || (candidate.fallbackPath ? pageByPath.get(candidate.fallbackPath) : null);
  if (!record) return null;
  const pathValue = record.path;
  return {
    sourcePath: candidate.path,
    path: pathValue,
    menu: menuByPath.get(pathValue) || null,
    page: record,
    field: fieldByPath.get(pathValue) || null,
  };
}

function extractShowReport(page) {
  const input = (page?.inputs || []).find((item) =>
    item.id === "cContent_btnShowReport" ||
    item.name === "ctl00$cContent$btnShowReport" ||
    item.value === "عرض التقرير"
  );
  return input ? {
    id: input.id || "",
    name: input.name || "",
    value: input.value || "",
  } : null;
}

function filterHints(page) {
  return (page?.inputs || [])
    .filter((item) => ["text", "submit", ""].includes(item.type) || item.tag === "SELECT")
    .filter((item) => item.id || item.name || item.placeholder || item.value)
    .slice(0, 8)
    .map((item) => ({
      tag: item.tag,
      type: item.type,
      id: item.id,
      name: item.name,
      value: item.value,
      placeholder: item.placeholder,
    }));
}

const rows = selected.map((candidate) => {
  const record = pickRecord(candidate);
  if (!record) {
    return {
      moduleKey: candidate.moduleKey,
      moduleLabel: candidate.moduleKey,
      status: "missing",
      path: candidate.path,
      note: "Selected page not found in authenticated capture.",
    };
  }

  const moduleLabel = record.menu?.module || candidate.moduleKey;
  const pageName = record.menu?.name || record.page?.title || record.path;
  const finalUrl = record.page?.finalUrl || "";
  const reportIdMatch = finalUrl.match(/RID=([0-9a-fA-F-]+)/);
  const reportId = reportIdMatch ? reportIdMatch[1] : null;
  const showReport = extractShowReport(record.page);
  const safeTrace = safeReportByModule.get(moduleLabel);
  const live = knownLive.get(record.path) || null;
  const bodyText = record.page?.bodyText || "";
  const reportViewerConfigErrorSeen = bodyText.includes("Report Viewer Configuration Error");
  const reportViewerRedirect = finalUrl.includes("/ReportViewer.aspx");

  return {
    moduleKey: candidate.moduleKey,
    moduleLabel,
    pageName,
    path: record.path,
    sourcePath: candidate.path,
    title: record.page?.title || "",
    finalUrl,
    status: record.page?.status || null,
    pageType: record.field?.pageType || "unknown",
    reportViewerRedirect,
    reportId,
    showReport,
    reportViewerConfigErrorSeen,
    filterHints: filterHints(record.page),
    safeTraceScreenshot: safeTrace?.screenshot?.replaceAll("\\", "/") || null,
    safeTracePath: safeTrace?.path || null,
    safeTraceTitle: safeTrace?.title || null,
    liveValidated: !!live,
    liveScreenshots: live?.screenshots || [],
    liveNote: live?.note || null,
    evidenceLevel: live ? "live_plus_http_capture" : "authenticated_http_capture",
    note: reportViewerRedirect
      ? "Authenticated capture shows report-style handoff into ReportViewer.aspx with RID."
      : "Authenticated capture shows direct page render without ReportViewer redirect.",
  };
});

await fs.writeFile(outJson, JSON.stringify(rows, null, 2), "utf8");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>United Agri Module Report Trace Matrix</title>
  <style>
    :root{--bg:#f3f5ef;--card:#fff;--ink:#162018;--muted:#647165;--line:#d8ded4;--ok:#2e7d32;--warn:#966b20;--accent:#114b5f}
    *{box-sizing:border-box} body{margin:0;font-family:Segoe UI,Tahoma,Arial,sans-serif;background:var(--bg);color:var(--ink);line-height:1.5}
    header{padding:28px 36px;background:#fff;border-bottom:1px solid var(--line)}
    h1{margin:0 0 8px;font-size:30px} p{margin:0;color:var(--muted)}
    main{max-width:1400px;margin:0 auto;padding:24px 36px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
    .card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;box-shadow:0 8px 28px rgba(18,28,18,.06)}
    .meta{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px}
    .pill{font-size:12px;border-radius:999px;padding:4px 9px;border:1px solid var(--line);background:#edf2ea}
    .ok{background:#e7f4e8;color:var(--ok);border-color:#cce5cf}
    .warn{background:#fbf1dc;color:var(--warn);border-color:#ecd7a4}
    code{background:#eef2eb;border:1px solid var(--line);padding:2px 5px;border-radius:5px}
    img{width:100%;height:180px;object-fit:cover;border-radius:8px;border:1px solid var(--line);background:#e8ece5}
    ul{padding-left:18px;margin:10px 0 0}
    li{margin:4px 0}
    .small{font-size:13px;color:var(--muted)}
  </style>
</head>
<body>
  <header>
    <h1>Module Report Trace Matrix</h1>
    <p>Per-module read-only trace summary built from authenticated full-page capture, tied to saved report screenshots and live browser validation where available.</p>
  </header>
  <main>
    <div class="grid">
      ${rows.map((row) => {
        const image = row.liveScreenshots?.[0] || row.safeTraceScreenshot;
        return `<section class="card">
          <h2>${esc(row.moduleLabel)}</h2>
          <div class="small">${esc(row.pageName || row.path)}</div>
          <div class="meta">
            <span class="pill">${esc(row.moduleKey)}</span>
            <span class="pill">${esc(row.pageType || "unknown")}</span>
            <span class="pill ${row.liveValidated ? "ok" : "warn"}">${row.liveValidated ? "live validated" : "http capture"}</span>
            <span class="pill ${row.reportViewerRedirect ? "ok" : "warn"}">${row.reportViewerRedirect ? "report viewer redirect" : "direct render"}</span>
          </div>
          ${image ? `<img src="${esc(image)}" alt="${esc(row.pageName || row.moduleLabel)}" />` : ""}
          <p><strong>Path:</strong> <code>${esc(row.path)}</code></p>
          <p><strong>Final URL:</strong> <code>${esc(row.finalUrl || "n/a")}</code></p>
          ${row.reportId ? `<p><strong>RID:</strong> <code>${esc(row.reportId)}</code></p>` : ""}
          ${row.showReport ? `<p><strong>Show Report:</strong> <code>${esc(row.showReport.name || row.showReport.id || row.showReport.value)}</code></p>` : ""}
          <p><strong>Config Error Text Seen:</strong> ${row.reportViewerConfigErrorSeen ? "yes" : "no"}</p>
          <p class="small">${esc(row.note || "")}</p>
          ${row.liveNote ? `<p class="small"><strong>Live note:</strong> ${esc(row.liveNote)}</p>` : ""}
          ${row.filterHints?.length ? `<ul>${row.filterHints.slice(0, 6).map((hint) => `<li><code>${esc(hint.id || hint.name || hint.value || hint.tag)}</code></li>`).join("")}</ul>` : ""}
        </section>`;
      }).join("")}
    </div>
  </main>
</body>
</html>`;

await fs.writeFile(outHtml, html, "utf8");
console.log(JSON.stringify({
  outJson: path.relative(root, outJson),
  outHtml: path.relative(root, outHtml),
  modules: rows.length,
  liveValidated: rows.filter((row) => row.liveValidated).length,
  reportViewerRedirect: rows.filter((row) => row.reportViewerRedirect).length,
}, null, 2));
