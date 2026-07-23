import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const traceFile = path.join(root, "recon", "e2e-safe-traces", "safe-e2e-traces.json");
const outFile = path.join(root, "recon", "Safe-E2E-Trace-Pack.html");

const traces = JSON.parse(await fs.readFile(traceFile, "utf8"));

const esc = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const rel = (file) => path.relative(path.dirname(outFile), path.join(root, file)).replaceAll("\\", "/");
const modules = [...new Set(traces.map((x) => x.module))];
const pageTypes = [...new Set(traces.map((x) => x.pageType))];

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FarmKit Safe E2E Trace Pack</title>
  <style>
    body{margin:0;background:#f6f7f4;color:#172019;font-family:"Segoe UI",Tahoma,Arial,sans-serif;line-height:1.6}
    header{padding:30px 38px;background:#fff;border-bottom:1px solid #d9dfd5}
    h1{margin:0 0 8px;font-size:32px} p{color:#667066}.wrap{padding:24px 38px;max-width:1500px;margin:auto}
    .summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:20px}
    .card{background:#fff;border:1px solid #d9dfd5;border-radius:8px;padding:16px;box-shadow:0 10px 28px rgba(25,35,25,.07);margin-bottom:14px}
    .stat{font-size:28px;font-weight:750;color:#2f7d44}.label{color:#667066;font-size:13px}
    .trace{display:grid;grid-template-columns:320px 1fr;gap:14px}.trace img{width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border:1px solid #d9dfd5;border-radius:8px}
    code,.ltr{direction:ltr;unicode-bidi:isolate;text-align:left} code{background:#eef1ec;border:1px solid #d9dfd5;border-radius:5px;padding:1px 5px}
    table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border-bottom:1px solid #e2e7de;padding:7px 9px;text-align:right;vertical-align:top;font-size:12px}th{background:#e8ede5}
    @media(max-width:900px){.summary,.trace{grid-template-columns:1fr}.wrap,header{padding:20px}}
  </style>
</head>
<body>
  <header>
    <h1>Safe E2E Trace Pack</h1>
    <p>تتبع آمن غير مغير للبيانات: فتح صفحات ممثلة لكل موديول ونوع صفحة، مع screenshot وnetwork summary. لم يتم الضغط على Save/Delete/Post/Approve.</p>
  </header>
  <main class="wrap">
    <section class="summary">
      <div class="card"><div class="stat">${traces.length}</div><div class="label">Traces</div></div>
      <div class="card"><div class="stat">${modules.length}</div><div class="label">Modules</div></div>
      <div class="card"><div class="stat">${pageTypes.length}</div><div class="label">Page types</div></div>
      <div class="card"><div class="stat">${traces.filter((x) => x.status === "captured").length}</div><div class="label">Captured OK</div></div>
    </section>
    ${traces.map((trace) => `<section class="card trace">
      <div>
        ${trace.screenshot ? `<img src="${esc(rel(trace.screenshot))}" alt="${esc(trace.pageName)}" />` : ""}
      </div>
      <div>
        <h2>${esc(trace.module)} - ${esc(trace.pageName)}</h2>
        <p><strong>Type:</strong> ${esc(trace.pageType)} · <strong>Status:</strong> ${esc(trace.status)} · <strong>Fields:</strong> ${esc(trace.fieldCount)} · <strong>Writable:</strong> ${esc(trace.writableFieldCount)}</p>
        <p><code>${esc(trace.path)}</code></p>
        <p><strong>Safety:</strong> ${esc(trace.mutationSafety || trace.dbImpactConfidence)}</p>
        <p>${esc(trace.domSummary?.visibleTextPreview || trace.error || "")}</p>
        <table>
          <thead><tr><th>Phase</th><th>Status/Method</th><th>URL</th><th>Type</th></tr></thead>
          <tbody>
            ${(trace.network || []).filter((n) => /document|xhr|fetch|html|json|aspx|ashx|api/i.test(`${n.resourceType} ${n.contentType} ${n.url}`)).slice(0, 12).map((n) => `<tr><td>${esc(n.phase)}</td><td>${esc(n.method || n.status)}</td><td class="ltr"><code>${esc(n.url)}</code></td><td>${esc(n.resourceType || n.contentType)}</td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    </section>`).join("")}
  </main>
</body>
</html>`;

await fs.writeFile(outFile, html, "utf8");
console.log(JSON.stringify({ outFile: path.relative(root, outFile), traces: traces.length, modules: modules.length }, null, 2));
