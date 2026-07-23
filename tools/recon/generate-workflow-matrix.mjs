import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const cap = path.join(root, "recon", "captures");
const outJson = path.join(cap, "workflow-matrix.json");
const outHtml = path.join(root, "recon", "E2E-Workflow-Matrix.html");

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

const menu = await readJson(path.join(cap, "menu.flat.json"), []);
const pages = await readJson(path.join(cap, "page-map.http.json"), []);
const buttons = await readJson(path.join(cap, "button-map.json"), []);
const fields = await readJson(path.join(cap, "field-map.json"), []);
const traces = await readJson(path.join(cap, "workflow-traces.json"), []);

const pageByPath = new Map(pages.map((x) => [x.path, x]));
const buttonByPath = new Map(buttons.map((x) => [x.path, x]));
const fieldByPath = new Map(fields.map((x) => [x.path, x]));
const modules = [...new Set(menu.map((x) => x.module).filter(Boolean))];

function pagesFor(module, predicate) {
  return menu.filter((x) => x.module === module && x.path && predicate(x, pageByPath.get(x.path), fieldByPath.get(x.path), buttonByPath.get(x.path)));
}

function sampleNames(rows, count = 6) {
  return rows.slice(0, count).map((x) => x.name || x.pageName || x.title || x.path);
}

const matrix = modules.map((module) => {
  const moduleMenu = menu.filter((x) => x.module === module);
  const modulePaths = [...new Set(moduleMenu.map((x) => x.path).filter(Boolean))];
  const moduleFields = modulePaths.map((p) => fieldByPath.get(p)).filter(Boolean);
  const moduleButtons = modulePaths.map((p) => buttonByPath.get(p)).filter(Boolean);
  const createPages = pagesFor(module, (_, __, field) => field?.pageType === "create_document" || field?.pageType === "document");
  const listPages = pagesFor(module, (_, __, field) => field?.pageType === "review_or_list");
  const reportPages = pagesFor(module, (_, __, field) => field?.pageType === "report");
  const settingsPages = pagesFor(module, (_, __, field) => field?.pageType === "master_data_or_settings");
  const writeControls = moduleButtons.flatMap((page) => (page.controls || []).filter((c) => c.dbImpact === "possible_write").map((control) => ({ page: page.path, control })));
  const readControls = moduleButtons.flatMap((page) => (page.controls || []).filter((c) => c.dbImpact !== "possible_write").map((control) => ({ page: page.path, control })));

  const workflowNeeds = [
    {
      workflow: "Create document / master record",
      evidence: createPages.length ? "static_form_captured" : "missing_or_not_applicable",
      status: createPages.length ? "needs_safe_transaction_trace" : "not_found",
      samplePages: sampleNames(createPages),
      dbProofNeeded: "Create sample record in controlled data, capture POST, verify created row/list/report effect.",
    },
    {
      workflow: "Review/list existing documents",
      evidence: listPages.length ? "static_list_captured" : "missing_or_not_applicable",
      status: listPages.length ? "mostly_read_trace_needed" : "not_found",
      samplePages: sampleNames(listPages),
      dbProofNeeded: "Open list, filter/search, open row detail, compare request params and rendered rows.",
    },
    {
      workflow: "Report/filter/export/print",
      evidence: reportPages.length ? "static_report_captured" : "missing_or_not_applicable",
      status: reportPages.length ? "read_trace_needed" : "not_found",
      samplePages: sampleNames(reportPages),
      dbProofNeeded: "Run filter and export/print where safe; record POST/query and output behavior.",
    },
    {
      workflow: "Settings/master data",
      evidence: settingsPages.length ? "static_form_captured" : "missing_or_not_applicable",
      status: settingsPages.length ? "needs_controlled_write_trace" : "not_found",
      samplePages: sampleNames(settingsPages),
      dbProofNeeded: "Use disposable test value if allowed; otherwise document fields only.",
    },
    {
      workflow: "Delete/cancel/post/approve",
      evidence: writeControls.length ? "static_button_captured" : "missing_or_not_applicable",
      status: writeControls.length ? "danger_needs_explicit_approval_or_db_snapshot" : "not_found",
      samplePages: sampleNames(writeControls.map((x) => ({ name: `${x.control.text || x.control.kind} @ ${x.page}` })), 8),
      dbProofNeeded: "Requires explicit permission, backup/sandbox, or direct DB snapshot before/after.",
    },
  ];

  return {
    module,
    pages: modulePaths.length,
    menuItems: moduleMenu.length,
    fieldCount: moduleFields.reduce((n, page) => n + (page.fieldCount || 0), 0),
    writeControls: writeControls.length,
    readControls: readControls.length,
    pageTypes: moduleFields.reduce((acc, page) => {
      acc[page.pageType || "unknown"] = (acc[page.pageType || "unknown"] || 0) + 1;
      return acc;
    }, {}),
    entityHints: [...new Set(moduleFields.map((x) => x.entityHint).filter(Boolean))].slice(0, 40),
    workflowNeeds,
  };
});

await fs.writeFile(outJson, JSON.stringify(matrix, null, 2), "utf8");

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FarmKit E2E Workflow Matrix</title>
  <style>
    body{margin:0;background:#f6f7f4;color:#172019;font-family:"Segoe UI",Tahoma,Arial,sans-serif;line-height:1.6}
    header{padding:28px 36px;background:#fff;border-bottom:1px solid #d9dfd5}
    h1{margin:0 0 8px;font-size:30px} h2{margin:28px 0 12px}
    p{margin:0;color:#667066}.wrap{padding:24px 36px;max-width:1420px;margin:auto}
    .card{background:#fff;border:1px solid #d9dfd5;border-radius:8px;padding:16px;margin-bottom:16px;box-shadow:0 10px 28px rgba(25,35,25,.07)}
    .meta{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.pill{border-radius:999px;padding:4px 9px;background:#e8f3e8;color:#2f7d44;border:1px solid #c9e2c7;font-size:12px}
    table{width:100%;border-collapse:collapse;margin-top:10px} th,td{border-bottom:1px solid #e2e7de;padding:8px 10px;text-align:right;vertical-align:top;font-size:13px}
    th{background:#e8ede5}.danger{color:#a33a2b}.warn{color:#966b20}.ok{color:#2f7d44}
    code{direction:ltr;unicode-bidi:isolate;background:#eef1ec;border:1px solid #d9dfd5;border-radius:5px;padding:1px 5px}
  </style>
</head>
<body>
  <header>
    <h1>FarmKit E2E Workflow Matrix</h1>
    <p>مصفوفة ما نعرفه وما يحتاج trace فعلي. لا تعتبر DB mutations مثبتة إلا بوجود workflow trace أو DB snapshot.</p>
  </header>
  <main class="wrap">
    ${matrix.map((mod) => `<section class="card">
      <h2>${esc(mod.module)}</h2>
      <div class="meta">
        <span class="pill">${mod.pages} pages</span>
        <span class="pill">${mod.fieldCount} fields</span>
        <span class="pill">${mod.writeControls} possible writes</span>
      </div>
      <p><strong>Entity hints:</strong> ${esc(mod.entityHints.slice(0, 18).join(", "))}</p>
      <table>
        <thead><tr><th>Workflow</th><th>Evidence now</th><th>Status</th><th>Sample pages/actions</th><th>DB proof needed</th></tr></thead>
        <tbody>
          ${mod.workflowNeeds.map((w) => `<tr>
            <td>${esc(w.workflow)}</td>
            <td>${esc(w.evidence)}</td>
            <td class="${w.status.includes("danger") ? "danger" : w.status.includes("needed") ? "warn" : "ok"}">${esc(w.status)}</td>
            <td>${esc((w.samplePages || []).join(" | "))}</td>
            <td>${esc(w.dbProofNeeded)}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </section>`).join("")}
  </main>
</body>
</html>`;

await fs.writeFile(outHtml, html, "utf8");
console.log(JSON.stringify({ outJson: path.relative(root, outJson), outHtml: path.relative(root, outHtml), modules: matrix.length }, null, 2));
