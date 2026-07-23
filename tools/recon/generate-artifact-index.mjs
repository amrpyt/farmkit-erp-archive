import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const recon = path.join(root, "recon");
const outJson = path.join(recon, "artifact-index.json");
const outHtml = path.join(recon, "Artifact-Index.html");

const artifacts = [
  ["Main dossier", "United-Agri-ERP-Rebuild-Dossier.html", "Main human-facing reverse-engineering dossier."],
  ["Button/action inventory", "Button-Action-Inventory.html", "Searchable map of every extracted button/control/action."],
  ["Field/data inventory", "Field-Data-Inventory.html", "Searchable map of every extracted field and inferred data role."],
  ["Safe E2E trace pack", "Safe-E2E-Trace-Pack.html", "42 read-only cross-module E2E traces with screenshots and network summaries."],
  ["Workflow matrix", "E2E-Workflow-Matrix.html", "Per-module workflow coverage and DB proof gaps."],
  ["Rebuild roadmap", "Rebuild-Roadmap.html", "Future rebuild phases, dependencies, and acceptance criteria."],
  ["Module dependency map", "Module-Dependency-Map.html", "Recommended module build order and dependency reasoning."],
  ["Menu inventory JSON", "captures/menu.flat.json", "643 menu items across 11 modules."],
  ["Page inventory JSON", "captures/page-map.http.json", "641 authenticated page captures."],
  ["Button map JSON", "captures/button-map.json", "6,757 controls/actions."],
  ["Field map JSON", "captures/field-map.json", "10,729 fields."],
  ["Workflow traces JSON", "captures/workflow-traces.json", "DevTools workflow traces."],
  ["Safe E2E traces JSON", "e2e-safe-traces/safe-e2e-traces.json", "42 safe E2E traces."],
  ["State file", "../states.yaml", "Resume/progress state for future continuation."],
];

async function exists(relPath) {
  const file = path.normalize(path.join(recon, relPath));
  try {
    const stat = await fs.stat(file);
    return { exists: true, bytes: stat.size, path: relPath.replaceAll("\\", "/") };
  } catch {
    return { exists: false, bytes: 0, path: relPath.replaceAll("\\", "/") };
  }
}

const rows = [];
for (const [title, relPath, purpose] of artifacts) {
  rows.push({ title, purpose, ...(await exists(relPath)) });
}

const pngCount = (await fs.readdir(path.join(recon, "screenshots")).catch(() => []))
  .filter((x) => x.toLowerCase().endsWith(".png")).length;
const e2ePngCount = (await fs.readdir(path.join(recon, "e2e-safe-traces", "screenshots")).catch(() => []))
  .filter((x) => x.toLowerCase().endsWith(".png")).length;

const index = {
  generatedAt: new Date().toISOString(),
  root,
  artifacts: rows,
  screenshotCounts: {
    generalScreenshots: pngCount,
    safeE2eScreenshots: e2ePngCount,
    total: pngCount + e2ePngCount,
  },
};

await fs.writeFile(outJson, JSON.stringify(index, null, 2), "utf8");

const esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FarmKit Recon Artifact Index</title>
  <style>
    body{margin:0;background:#f6f7f4;color:#172019;font-family:"Segoe UI",Tahoma,Arial,sans-serif;line-height:1.6}
    header{padding:30px 38px;background:#fff;border-bottom:1px solid #d9dfd5}
    main{padding:24px 38px;max-width:1300px;margin:auto}
    h1{margin:0 0 8px;font-size:32px}p{color:#667066}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:18px}
    .card{background:#fff;border:1px solid #d9dfd5;border-radius:8px;padding:16px;box-shadow:0 10px 28px rgba(25,35,25,.07)}
    .stat{font-size:28px;font-weight:750;color:#2f7d44}.label{color:#667066}
    table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d9dfd5}th,td{border-bottom:1px solid #e2e7de;padding:10px;text-align:right;vertical-align:top;font-size:13px}th{background:#e8ede5}
    code{direction:ltr;unicode-bidi:isolate;background:#eef1ec;border:1px solid #d9dfd5;border-radius:5px;padding:1px 5px}
    .ok{color:#2f7d44}.bad{color:#a33a2b}@media(max-width:900px){.grid{grid-template-columns:1fr}main,header{padding:20px}}
  </style>
</head>
<body>
  <header><h1>FarmKit Recon Artifact Index</h1><p>مدخل واحد لكل ملفات التخطيط والـ reverse engineering.</p></header>
  <main>
    <section class="grid">
      <div class="card"><div class="stat">${rows.length}</div><div class="label">Tracked artifacts</div></div>
      <div class="card"><div class="stat">${pngCount + e2ePngCount}</div><div class="label">Screenshots</div></div>
      <div class="card"><div class="stat">${rows.filter((x) => x.exists).length}/${rows.length}</div><div class="label">Files present</div></div>
    </section>
    <table>
      <thead><tr><th>Status</th><th>Artifact</th><th>Purpose</th><th>Path</th><th>Bytes</th></tr></thead>
      <tbody>
        ${rows.map((row) => `<tr><td class="${row.exists ? "ok" : "bad"}">${row.exists ? "OK" : "MISSING"}</td><td>${esc(row.title)}</td><td>${esc(row.purpose)}</td><td><a href="${esc(row.path)}"><code>${esc(row.path)}</code></a></td><td>${row.bytes}</td></tr>`).join("")}
      </tbody>
    </table>
  </main>
</body>
</html>`;

await fs.writeFile(outHtml, html, "utf8");
console.log(JSON.stringify({ outJson: path.relative(root, outJson), outHtml: path.relative(root, outHtml), artifacts: rows.length, screenshots: pngCount + e2ePngCount }, null, 2));
