import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const captures = path.join(root, "recon", "captures");
const outFile = path.join(root, "recon", "Button-Action-Inventory.html");

const esc = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const buttonMap = JSON.parse(await fs.readFile(path.join(captures, "button-map.json"), "utf8"));
const rows = buttonMap.flatMap((page) => (page.controls || []).map((control) => ({ page, control })));

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FarmKit Button Action Inventory</title>
  <style>
    body { margin: 0; background: #f6f7f4; color: #172019; font-family: "Segoe UI", Tahoma, Arial, sans-serif; line-height: 1.55; }
    header { padding: 26px 34px; background: #fff; border-bottom: 1px solid #d9dfd5; position: sticky; top: 0; z-index: 2; }
    h1 { margin: 0 0 8px; font-size: 28px; }
    p { margin: 0; color: #667066; }
    input { width: min(720px, 100%); margin-top: 14px; padding: 10px 12px; border: 1px solid #b8c2b4; border-radius: 8px; font-size: 15px; }
    main { padding: 22px 34px; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #d9dfd5; }
    th, td { border-bottom: 1px solid #e2e7de; padding: 8px 10px; text-align: right; vertical-align: top; font-size: 12px; }
    th { position: sticky; top: 118px; background: #e8ede5; z-index: 1; }
    tr:nth-child(even) td { background: #fafbf9; }
    code, .ltr { direction: ltr; unicode-bidi: isolate; text-align: left; }
    code { background: #eef1ec; border: 1px solid #d9dfd5; border-radius: 5px; padding: 1px 5px; }
    .tag { display: inline-block; border-radius: 999px; padding: 2px 8px; font-size: 11px; }
    .write { background: #fee8e2; color: #9c321f; }
    .read { background: #e7f3e5; color: #2f7d44; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header>
    <h1>FarmKit Button / Action Inventory</h1>
    <p>كل controls المستخرجة من HTML. ده static map آمن: لا يثبت DB write إلا لما يكون معه workflow trace أو DB evidence.</p>
    <input id="search" placeholder="Search page, text, event target, kind..." />
  </header>
  <main>
    <table id="tbl">
      <thead>
        <tr>
          <th>#</th><th>Page</th><th>Title</th><th>Element</th><th>Text</th><th>Kind</th><th>DB impact</th><th>Event target / name</th><th>Href / onclick</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(({ page, control }, index) => `<tr>
          <td>${index + 1}</td>
          <td><code>${esc(page.path)}</code></td>
          <td>${esc(page.title)}</td>
          <td>${esc(control.element)} ${esc(control.type || "")}</td>
          <td>${esc(control.text || control.id || control.name)}</td>
          <td>${esc(control.kind)}</td>
          <td><span class="tag ${control.dbImpact === "possible_write" ? "write" : "read"}">${esc(control.dbImpact)}</span></td>
          <td class="ltr"><code>${esc(control.eventTarget || control.name || control.id)}</code></td>
          <td class="ltr">${esc(control.href || control.onclick || "")}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  </main>
  <script>
    const search = document.getElementById('search');
    const rows = [...document.querySelectorAll('#tbl tbody tr')];
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      for (const row of rows) row.classList.toggle('hidden', q && !row.innerText.toLowerCase().includes(q));
    });
  </script>
</body>
</html>`;

await fs.writeFile(outFile, html, "utf8");
console.log(JSON.stringify({ outFile: path.relative(root, outFile), rows: rows.length }, null, 2));
