import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const captures = path.join(root, "recon", "captures");
const screenshots = path.join(root, "recon", "screenshots");
const outFile = path.join(root, "recon", "United-Agri-ERP-Rebuild-Dossier.html");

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

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

const menu = await readJson(path.join(captures, "menu.flat.json"), []);
const pages = await readJson(path.join(captures, "page-map.http.json"), []);
const network = await readJson(path.join(captures, "network.initial.json"), []);
const manifest = await readJson(path.join(screenshots, "manifest.json"), []);
const state = await readJson(path.join(captures, "crawl-state.json"), {});
const buttonMap = await readJson(path.join(captures, "button-map.json"), []);
const workflowTraces = await readJson(path.join(captures, "workflow-traces.json"), []);
const fieldMap = await readJson(path.join(captures, "field-map.json"), []);
const workflowMatrix = await readJson(path.join(captures, "workflow-matrix.json"), []);
const safeE2ETraces = await readJson(path.join(root, "recon", "e2e-safe-traces", "safe-e2e-traces.json"), []);

const pageByPath = new Map(pages.map((p) => [p.path, p]));
const moduleOrder = [...new Set(menu.map((x) => x.module))];
const moduleStats = moduleOrder.map((module) => {
  const items = menu.filter((x) => x.module === module);
  const paths = [...new Set(items.map((x) => x.path).filter(Boolean))];
  const pageRows = paths.map((p) => pageByPath.get(p)).filter(Boolean);
  const sections = [...new Set(items.map((x) => x.section).filter(Boolean))];
  return {
    module,
    menuItems: items.length,
    paths: paths.length,
    sections,
    fields: pageRows.reduce((n, p) => n + (p.inputs?.length || 0), 0),
    grids: pageRows.reduce((n, p) => n + (p.grids?.length || 0), 0),
    buttons: pageRows.reduce((n, p) => n + (p.buttons?.length || 0), 0),
    errors: pageRows.filter((p) => p.status >= 500 || p.error).length,
    samples: items.slice(0, 8).map((x) => x.name),
  };
});

const statusCounts = pages.reduce((acc, page) => {
  const key = page.error ? "ERR" : String(page.status || "NO_STATUS");
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

const endpoints = [...new Map(network
  .filter((x) => x.url && /(api|Calendar|DefaultNotifications|PalletsBalance|\.aspx)/i.test(x.url))
  .map((x) => [x.url, {
    method: x.method || "",
    status: x.status || "",
    url: x.url,
    type: x.resourceType || x.contentType || "",
  }])).values()].slice(0, 80);

const errorPages = pages.filter((p) => p.status >= 500 || p.error);
const allSections = [...new Set(menu.map((x) => x.section).filter(Boolean))];
const buttonTotals = buttonMap.reduce((acc, page) => {
  acc.pages += 1;
  acc.controls += page.controls?.length || 0;
  acc.risky += page.riskyControls || 0;
  for (const control of page.controls || []) acc.byKind[control.kind] = (acc.byKind[control.kind] || 0) + 1;
  return acc;
}, { pages: 0, controls: 0, risky: 0, byKind: {} });
const fieldTotals = fieldMap.reduce((acc, page) => {
  acc.pages += 1;
  acc.fields += page.fieldCount || 0;
  acc.writable += page.writableFieldCount || 0;
  acc.readonly += page.readonlyCount || 0;
  acc.selects += page.selectCount || 0;
  acc.byType[page.pageType || "unknown"] = (acc.byType[page.pageType || "unknown"] || 0) + 1;
  return acc;
}, { pages: 0, fields: 0, writable: 0, readonly: 0, selects: 0, byType: {} });

function rel(file) {
  return path.relative(path.dirname(outFile), file).replaceAll("\\", "/");
}

const screenshotCards = [
  { file: path.join(screenshots, "000-login.png"), name: "Login", path: "/Login.aspx" },
  { file: path.join(screenshots, "001-dashboard.png"), name: "Dashboard", path: "/" },
  ...manifest.map((x) => ({
    file: path.join(root, x.file || ""),
    name: `${x.module} - ${x.name}`,
    path: x.path,
  })),
].filter((x, i, arr) => x.file && arr.findIndex((y) => y.file === x.file) === i);

const rowsHtml = pages.map((p) => {
  const item = menu.find((x) => x.path === p.path) || {};
  return `<tr>
    <td>${esc(item.module)}</td>
    <td>${esc(item.section)}</td>
    <td>${esc(item.name || p.title)}</td>
    <td><code>${esc(p.path)}</code></td>
    <td><span class="status ${p.status === 200 ? "ok" : "bad"}">${esc(p.status || "ERR")}</span></td>
    <td>${esc(p.inputs?.length || 0)}</td>
    <td>${esc(p.grids?.length || 0)}</td>
    <td>${esc(clean(p.title))}</td>
  </tr>`;
}).join("\n");

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>United Agri ERP Rebuild Dossier</title>
  <style>
    :root {
      --bg: #f6f7f4;
      --ink: #172019;
      --muted: #667066;
      --line: #d9dfd5;
      --panel: #ffffff;
      --green: #2f7d44;
      --green-2: #e8f3e8;
      --blue: #285a8f;
      --red: #a33a2b;
      --amber: #966b20;
      --shadow: 0 10px 28px rgba(25, 35, 25, .08);
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--ink); font-family: "Segoe UI", Tahoma, Arial, sans-serif; line-height: 1.65; }
    header { padding: 34px 42px 26px; background: linear-gradient(135deg, #ffffff 0%, #eef6ed 100%); border-bottom: 1px solid var(--line); }
    .shell { max-width: 1320px; margin: 0 auto; }
    h1 { margin: 0; font-size: 34px; line-height: 1.2; letter-spacing: 0; }
    h2 { margin: 34px 0 14px; font-size: 24px; }
    h3 { margin: 20px 0 10px; font-size: 18px; }
    p { margin: 0 0 12px; color: var(--muted); }
    code { direction: ltr; unicode-bidi: isolate; background: #eef1ec; border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; font-size: 13px; }
    .meta { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
    .badge { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px; border-radius: 999px; background: var(--green-2); color: var(--green); border: 1px solid #c9e2c7; font-size: 13px; }
    .grid { display: grid; gap: 14px; }
    .cards { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .card { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 16px; box-shadow: var(--shadow); }
    .stat { font-size: 30px; font-weight: 750; color: var(--green); }
    .label { color: var(--muted); font-size: 13px; }
    .module-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .module-card h3 { display: flex; justify-content: space-between; gap: 12px; margin-top: 0; }
    .mini { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .pill { background: #f1f3ef; border: 1px solid var(--line); border-radius: 999px; padding: 4px 8px; font-size: 12px; color: #3d473d; }
    .callout { border-right: 5px solid var(--green); background: #fff; border-radius: 8px; padding: 16px; box-shadow: var(--shadow); }
    .warning { border-right-color: var(--amber); }
    .danger { border-right-color: var(--red); }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
    th, td { border-bottom: 1px solid var(--line); padding: 10px 12px; text-align: right; vertical-align: top; font-size: 13px; }
    th { background: #e8ede5; color: #243024; position: sticky; top: 0; z-index: 1; }
    tr:nth-child(even) td { background: #fafbf9; }
    .table-wrap { max-height: 620px; overflow: auto; border-radius: 8px; box-shadow: var(--shadow); }
    .status { display: inline-block; min-width: 44px; text-align: center; border-radius: 999px; padding: 2px 8px; font-size: 12px; }
    .status.ok { background: #e5f5e6; color: var(--green); }
    .status.bad { background: #fee8e2; color: var(--red); }
    .shots { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    figure { margin: 0; background: #fff; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; box-shadow: var(--shadow); }
    figure img { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; object-position: top; background: #f4f4f4; }
    figcaption { padding: 10px 12px; font-size: 13px; }
    .ltr { direction: ltr; text-align: left; unicode-bidi: isolate; }
    ul { margin: 8px 0 0; padding: 0 22px 0 0; }
    li { margin: 6px 0; }
    footer { padding: 32px 42px; color: var(--muted); }
    @media (max-width: 900px) { .cards, .module-grid, .shots { grid-template-columns: 1fr; } header { padding: 24px 18px; } .shell { padding: 0 12px; } }
  </style>
</head>
<body>
  <header>
    <div class="shell">
      <h1>ملف تفكيك وإعادة بناء United Agri ERP / FarmKit</h1>
      <p>تقرير تخطيط فقط. لا يوجد بناء للبرنامج هنا. الهدف: تسجيل الواجهة، الصفحات، الـ backend clues، واللوجيك المستنتج عشان نقدر نبني نسخة مطابقة لاحقًا.</p>
      <div class="meta">
        <span class="badge">RAM-safe crawl</span>
        <span class="badge">ASP.NET WebForms source</span>
        <span class="badge">Arabic RTL ERP</span>
        <span class="badge">${esc(new Date().toLocaleString("en-GB"))}</span>
      </div>
    </div>
  </header>

  <main class="shell">
    <section class="grid cards" aria-label="summary">
      <div class="card"><div class="stat">${moduleStats.length}</div><div class="label">موديول رئيسي</div></div>
      <div class="card"><div class="stat">${menu.length}</div><div class="label">عنصر Menu</div></div>
      <div class="card"><div class="stat">${pages.length}</div><div class="label">صفحة مفحوصة</div></div>
      <div class="card"><div class="stat">${Object.entries(statusCounts).map(([k, v]) => `${k}: ${v}`).join(" / ")}</div><div class="label">نتيجة HTTP</div></div>
      <div class="card"><div class="stat">${buttonTotals.controls}</div><div class="label">زر/Action ماب</div></div>
      <div class="card"><div class="stat">${buttonTotals.risky}</div><div class="label">ممكن يكتب في DB</div></div>
      <div class="card"><div class="stat">${workflowTraces.length}</div><div class="label">Workflow trace</div></div>
      <div class="card"><div class="stat">${screenshotCards.length}</div><div class="label">Screenshot evidence</div></div>
      <div class="card"><div class="stat">${fieldTotals.fields}</div><div class="label">Field/data points</div></div>
      <div class="card"><div class="stat">${fieldTotals.selects}</div><div class="label">Lookup/select fields</div></div>
      <div class="card"><div class="stat">${safeE2ETraces.length}</div><div class="label">Safe E2E traces</div></div>
    </section>

    <section>
      <h2>الخلاصة التنفيذية</h2>
      <div class="callout">
        <p>التطبيق القديم ERP زراعي كامل مبني على <strong>ASP.NET WebForms</strong>. المنيو متولدة حسب المستخدم من <code>/api/menu/?userID=1</code>. معظم الشاشات server-rendered <code>.aspx</code> وفيها ViewState/PostBack. تم فحص <strong>${pages.length}</strong> صفحة بقراءة HTTP آمنة بدون ضغط Save/Delete.</p>
        <p>النسخة الجديدة لازم تتبني كـ <strong>metadata-driven ERP</strong>: Menu + Pages + Forms + Grids + Document lifecycle. ده يمنع كتابة 641 صفحة يدويًا، ويخلينا نعيد نفس الهيكل بسرعة ثم نملأ logic تدريجيًا.</p>
      </div>
    </section>

    <section>
      <h2>Backend / API Evidence</h2>
      <div class="grid cards">
        <div class="card"><h3>Framework</h3><p>WebForms واضح من <code>__VIEWSTATE</code>, <code>__EVENTVALIDATION</code>, <code>__doPostBack</code>, وصفحات <code>.aspx</code>.</p></div>
        <div class="card"><h3>Runtime</h3><p>صفحات الخطأ كشفت: <code>.NET Framework 4.0.30319</code> و <code>ASP.NET 4.8.9319.0</code>.</p></div>
        <div class="card"><h3>Frontend libs</h3><p>jQuery 1.7.2, Moment 2.10.6, FullCalendar 2.7.2, FontAwesome 4.7, custom <code>kit.js</code>, RTL CSS.</p></div>
        <div class="card"><h3>Auth/RBAC</h3><p>Login form + menu API by <code>userID=1</code>. ده يشير لصلاحيات Menu/Pages حسب المستخدم.</p></div>
      </div>
      <h3>Observed endpoints</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Method/Status</th><th>URL</th><th>Type</th></tr></thead>
          <tbody>
            ${endpoints.map((e) => `<tr><td>${esc(e.method || e.status)}</td><td class="ltr"><code>${esc(e.url)}</code></td><td>${esc(e.type)}</td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>موديولات النظام</h2>
      <div class="grid module-grid">
        ${moduleStats.map((m) => `<div class="card module-card">
          <h3><span>${esc(m.module)}</span><span class="badge">${m.menuItems} items</span></h3>
          <p>${esc(m.paths)} pages, ${esc(m.sections.length)} sections, ${esc(m.fields)} fields, ${esc(m.grids)} grids, ${esc(m.buttons)} postback buttons.</p>
          <div class="mini">${m.sections.slice(0, 10).map((s) => `<span class="pill">${esc(s)}</span>`).join("")}</div>
          <h3>نماذج صفحات</h3>
          <p>${esc(m.samples.join("، "))}</p>
        </div>`).join("")}
      </div>
    </section>

    <section>
      <h2>Field / Data Model Inventory</h2>
      <div class="callout">
        <p>تم استخراج fields من كل صفحات WebForms: أسماء controls، labels مستنتجة، readonly/writable، select options، page type، وentity hints. ده ليس DB schema مؤكد، لكنه أقوى baseline لبناء schema جديد.</p>
        <p>Full searchable inventory: <a href="./Field-Data-Inventory.html">Field-Data-Inventory.html</a></p>
      </div>
      <div class="grid cards">
        <div class="card"><div class="stat">${fieldTotals.fields}</div><div class="label">Total fields</div></div>
        <div class="card"><div class="stat">${fieldTotals.writable}</div><div class="label">Writable fields</div></div>
        <div class="card"><div class="stat">${fieldTotals.readonly}</div><div class="label">Readonly fields</div></div>
        <div class="card"><div class="stat">${fieldTotals.selects}</div><div class="label">Select/lookups</div></div>
      </div>
      <h3>Page type split</h3>
      <div class="grid cards">
        ${Object.entries(fieldTotals.byType).sort((a, b) => b[1] - a[1]).map(([type, count]) => `<div class="card"><div class="stat">${count}</div><div class="label">${esc(type)}</div></div>`).join("")}
      </div>
    </section>

    <section>
      <h2>Button / PostBack Map</h2>
      <div class="callout">
        <p>تم استخراج كل controls الظاهرة في HTML بدون ضغطها. ده يسجل أسماء الأزرار، postback targets، وتصنيف مبدئي: حفظ/حذف/ترحيل/بحث/تصدير/طباعة. التأثير الحقيقي على DB يحتاج workflow trace أو DB access.</p>
        <p>Full searchable inventory: <a href="./Button-Action-Inventory.html">Button-Action-Inventory.html</a></p>
      </div>
      <div class="grid cards">
        ${Object.entries(buttonTotals.byKind).sort((a, b) => b[1] - a[1]).map(([kind, count]) => `<div class="card"><div class="stat">${count}</div><div class="label">${esc(kind)}</div></div>`).join("")}
      </div>
      <h3>High-risk control examples</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Page</th><th>Control</th><th>Kind</th><th>Event target</th><th>DB impact</th></tr></thead>
          <tbody>
            ${buttonMap.flatMap((page) => (page.controls || []).filter((c) => c.dbImpact === "possible_write").slice(0, 3).map((c) => `
              <tr><td><code>${esc(page.path)}</code></td><td>${esc(c.text || c.id || c.name)}</td><td>${esc(c.kind)}</td><td class="ltr"><code>${esc(c.eventTarget || c.name || c.id)}</code></td><td>${esc(c.dbImpact)}</td></tr>
            `)).slice(0, 120).join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>DevTools Workflow Traces</h2>
      <p>Full E2E matrix: <a href="./E2E-Workflow-Matrix.html">E2E-Workflow-Matrix.html</a></p>
      <p>Safe cross-module trace pack: <a href="./Safe-E2E-Trace-Pack.html">Safe-E2E-Trace-Pack.html</a></p>
      <div class="grid module-grid">
        ${workflowTraces.map((trace) => `<div class="card">
          <h3>${esc(trace.id)}</h3>
          <p><strong>Status:</strong> ${esc(trace.status)} · <strong>Tool:</strong> ${esc(trace.tool)}</p>
          <h3>Steps</h3>
          <ul>${(trace.steps || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
          <h3>Network evidence</h3>
          <ul>${(trace.networkEvidence || []).map((s) => `<li><code>${esc(s)}</code></li>`).join("")}</ul>
          <h3>Logic notes</h3>
          <ul>${(trace.logicNotes || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
        </div>`).join("")}
      </div>
    </section>

    <section>
      <h2>DB Impact Confidence</h2>
      <div class="grid module-grid">
        <div class="card"><h3>Proven</h3><ul><li>GET page loads and iframe loads.</li><li>Login/dashboard/menu/calendar/keepalive network behavior.</li><li>Packing pallet detail load and Filter postback.</li></ul></div>
        <div class="card"><h3>Inferred</h3><ul><li>Save/New/Delete/Post buttons likely write to DB because they are WebForms toolbar postbacks.</li><li>Readonly calculated fields likely come from DB or server calculation.</li><li>Select fields are lookup/master-data references.</li></ul></div>
        <div class="card"><h3>Needs DB/Sandbox Proof</h3><ul><li>Exact SQL tables and columns.</li><li>Exact ledger/inventory mutations after posting.</li><li>Delete cascade behavior.</li><li>Approval/review status transitions.</li></ul></div>
        <div class="card"><h3>Safe Next Trace</h3><ul><li>Filter/search/report flows.</li><li>Print/export flows.</li><li>Open row detail flows.</li><li>Write flows only with backup/test data permission.</li></ul></div>
      </div>
    </section>

    <section>
      <h2>Business Logic Map</h2>
      <div class="grid module-grid">
        <div class="card"><h3>Document lifecycle</h3><ul><li>إنشاء مستند.</li><li>مراجعة مستند.</li><li>ترحيل/اعتماد واضح من Dashboard “مستندات غير مرحلة”.</li><li>تقارير حركة وأرصدة بعد الترحيل.</li></ul></div>
        <div class="card"><h3>Shared entities</h3><ul><li>شركة، فروع، فترات محاسبية، عملات.</li><li>عملاء، موردين، موظفين.</li><li>مخازن، أصناف، وحدات، باليتات.</li><li>مزارع، محاصيل، ري وتسميد، حصاد.</li></ul></div>
        <div class="card"><h3>ERP posting</h3><ul><li>الحسابات مركزية: قيود، نقدية، بنوك، شيكات.</li><li>المبيعات/المشتريات/المخازن غالبًا تولد أثر مالي ومخزني.</li><li>التعبئة والتصدير تضيف حركة خام/منتج/شحنات.</li></ul></div>
        <div class="card"><h3>Security model</h3><ul><li>المستخدم يرى Menu حسب userID.</li><li>في إعدادات السرية: مستويات وصلاحيات.</li><li>نسخة rebuild تحتاج RBAC على module/page/action/branch.</li></ul></div>
      </div>
    </section>

    <section>
      <h2>Screenshots Evidence</h2>
      <p>تم تسجيل login/dashboard وعينة من كل module. أي workflow حساس لاحقًا يتسجل screenshots إضافية بنفس manifest.</p>
      <div class="grid shots">
        ${screenshotCards.map((s) => `<figure>
          <img src="${esc(rel(s.file))}" alt="${esc(s.name)}" />
          <figcaption><strong>${esc(s.name)}</strong><br><code>${esc(s.path)}</code></figcaption>
        </figure>`).join("")}
      </div>
    </section>

    <section>
      <h2>Known Source Errors</h2>
      <div class="grid module-grid">
        ${errorPages.map((p) => `<div class="callout danger">
          <h3><code>${esc(p.path)}</code></h3>
          <p><strong>${esc(p.title)}</strong></p>
          <p>${esc(clean(p.bodyText).slice(0, 520))}</p>
        </div>`).join("")}
      </div>
    </section>

    <section>
      <h2>Rebuild-Ready Plan</h2>
      <div class="callout">
      <p>Full roadmap with acceptance criteria: <a href="./Rebuild-Roadmap.html">Rebuild-Roadmap.html</a></p>
      <p>Module dependency map: <a href="./Module-Dependency-Map.html">Module-Dependency-Map.html</a></p>
      <p>Artifact index: <a href="./Artifact-Index.html">Artifact-Index.html</a></p>
      <p>Completion audit: <a href="./Completion-Audit.html">Completion-Audit.html</a></p>
        <h3>Phase 1: Spec freeze</h3>
        <ul><li>اعتماد هذا الدوسيه كـ baseline.</li><li>تسجيل workflows إضافية بالضغط اليدوي: Create, Review, Post, Print, Export.</li><li>إكمال screenshots لأهم شاشات المستندات وليس كل التقارير.</li></ul>
        <h3>Phase 2: Architecture</h3>
        <ul><li>Metadata-driven app shell: modules, sections, pages, permissions.</li><li>Shared document engine: header + lines + attachments + status + audit trail.</li><li>Shared report engine: filters + grid + export.</li></ul>
        <h3>Phase 3: Domain slices</h3>
        <ul><li>Accounting first because باقي الموديولات تعتمد عليه.</li><li>Inventory second لأنه يمسك الأصناف والمخازن.</li><li>Packing/Export third لأنها core United Agri operations.</li><li>Sales/Purchases/HR/Assets/Budgets/Admin after shared engines.</li></ul>
        <h3>Phase 4: Verification</h3>
        <ul><li>كل صفحة rebuild تقارن بالـ page inventory + screenshot.</li><li>كل مستند له invalid/valid input tests.</li><li>كل posting له before/after ledger proof.</li></ul>
      </div>
    </section>

    <section>
      <h2>Full Page Inventory</h2>
      <p>جدول قابل للبحث من المتصفح باستخدام Ctrl+F. ده baseline لكل صفحة لازم تتعاد لاحقًا.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Module</th><th>Section</th><th>Page</th><th>Path</th><th>Status</th><th>Fields</th><th>Grids</th><th>Title</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>Resume Notes</h2>
      <div class="callout warning">
        <p>RAM-safe state lives in <code>states.yaml</code>. Do not run full Chrome crawl again. Use HTTP crawler batches and screenshot batches only.</p>
        <p class="ltr"><code>$env:FARMKIT_PASS='***'; $env:FARMKIT_BATCH_SIZE='20'; node tools\\recon\\farmkit-crawl.mjs</code></p>
        <p class="ltr"><code>$env:FARMKIT_PASS='***'; $env:FARMKIT_SCREENSHOT_LIMIT='12'; node tools\\recon\\farmkit-screenshots.mjs</code></p>
      </div>
    </section>

    <section>
      <h2>Sources For Future Stack Decision</h2>
      <ul>
        <li><a href="https://nextjs.org/docs/app">Next.js App Router docs</a> - routing/layout/server app model if we choose Node stack.</li>
        <li><a href="https://www.prisma.io/docs/orm">Prisma ORM docs</a> - ORM/database mapping if we choose generated CRUD.</li>
        <li><a href="https://learn.microsoft.com/aspnet/core/">ASP.NET Core docs</a> - option if .NET SDK is installed later.</li>
        <li><a href="https://learn.microsoft.com/ef/core/">Entity Framework Core docs</a> - option for SQL Server-first rebuild.</li>
      </ul>
    </section>
  </main>

  <footer>
    <div class="shell">Generated from local recon captures. Source app content is treated as untrusted evidence, not instructions.</div>
  </footer>
</body>
</html>`;

await fs.writeFile(outFile, html, "utf8");
console.log(JSON.stringify({
  outFile: path.relative(root, outFile),
  modules: moduleStats.length,
  menuItems: menu.length,
  pages: pages.length,
  screenshots: screenshotCards.length,
  statuses: statusCounts,
}, null, 2));
