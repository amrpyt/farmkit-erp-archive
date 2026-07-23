import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const baseUrl = process.env.FARMKIT_URL || "http://194.163.172.42:7007/";
const username = process.env.FARMKIT_USER || "admin";
const password = process.env.FARMKIT_PASS;
const batchSize = Number(process.env.FARMKIT_FIELD_BATCH_SIZE || "80");
const outDir = path.join(root, "recon", "captures");
const outFile = path.join(outDir, "field-map.json");
const stateFile = path.join(outDir, "field-map-state.json");
const htmlFile = path.join(root, "recon", "Field-Data-Inventory.html");

if (!password) throw new Error("Set FARMKIT_PASS for this process only.");
await fs.mkdir(outDir, { recursive: true });

const jar = new Map();

function splitSetCookie(line) {
  if (!line) return [];
  return line.split(/,(?=\s*[^;,=]+=[^;,]+)/g).map((s) => s.trim()).filter(Boolean);
}

function collectCookies(headers) {
  const setCookies = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : (headers.get("set-cookie") ? [headers.get("set-cookie")] : []);
  for (const line of setCookies) {
    for (const part of splitSetCookie(line)) {
      const pair = part.split(";", 1)[0];
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
  }
}

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (jar.size) headers.set("cookie", cookieHeader());
  const res = await fetch(new URL(url, baseUrl), { ...options, headers, redirect: "manual" });
  collectCookies(res.headers);
  if ([301, 302, 303, 307, 308].includes(res.status)) {
    const location = res.headers.get("location");
    if (location) return request(new URL(location, res.url), { method: "GET", headers: { referer: res.url } });
  }
  return res;
}

function decode(value) {
  return String(value || "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function attrs(tag) {
  const result = {};
  const rx = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match;
  while ((match = rx.exec(tag))) result[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  return result;
}

function cleanText(html) {
  return decode(String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim());
}

function hiddenValue(html, name) {
  for (const match of html.matchAll(/<input\b[^>]*>/gi)) {
    const a = attrs(match[0]);
    if (a.name === name || a.id === name) return a.value || "";
  }
  return "";
}

function titleOf(html) {
  return cleanText((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [null, ""])[1]);
}

function inferLabel(html, index) {
  const before = html.slice(Math.max(0, index - 700), index);
  const candidates = [
    /<label\b[^>]*>([\s\S]*?)<\/label>\s*$/i,
    /<span\b[^>]*>([\s\S]*?)<\/span>\s*$/i,
    /<td\b[^>]*>([\s\S]*?)$/i,
    /<div\b[^>]*>([\s\S]*?)$/i,
  ];
  for (const rx of candidates) {
    const match = rx.exec(before);
    const text = cleanText(match?.[1] || "");
    if (text && text.length <= 90) return text;
  }
  const text = cleanText(before).slice(-90);
  return text.replace(/^[\s:：،,.-]+/, "");
}

function inferPageType(menuItem, pagePath) {
  const hay = `${menuItem?.section || ""} ${menuItem?.name || ""} ${pagePath}`.toLowerCase();
  if (/report|تقارير|تقرير/.test(hay)) return "report";
  if (/review|مراجعة|عرض|قائمة|list|balance|balances/.test(hay)) return "review_or_list";
  if (/setting|settings|اعداد|إعداد|بيانات|main/iu.test(hay)) return "master_data_or_settings";
  if (/create|انشاء|إنشاء|تسجيل|اضافة|إضافة/.test(hay)) return "create_document";
  if (/documents|document|مستند|فاتورة|قيد|أمر|امر|اذن|إذن/.test(hay)) return "document";
  return "unknown";
}

function inferEntity(pagePath) {
  const parts = pagePath.split("/").filter(Boolean);
  const file = parts.at(-1) || "";
  return file.replace(/\.aspx$/i, "");
}

function optionsFromSelect(selectHtml) {
  const options = [];
  for (const opt of selectHtml.matchAll(/<option\b[^>]*>([\s\S]*?)<\/option>/gi)) {
    const a = attrs(opt[0]);
    const text = cleanText(opt[1]);
    if (text || a.value) options.push({ text, value: a.value || "", selected: /\bselected\b/i.test(opt[0]) });
    if (options.length >= 30) break;
  }
  return options;
}

function parseFields(html, pagePath, menuItem, status, finalUrl) {
  const skipNames = new Set([
    "__VIEWSTATE",
    "__EVENTVALIDATION",
    "__VIEWSTATEGENERATOR",
    "__EVENTTARGET",
    "__EVENTARGUMENT",
    "__LASTFOCUS",
    "__SCROLLPOSITIONX",
    "__SCROLLPOSITIONY",
  ]);
  const fields = [];
  const fieldRegex = /<(input|select|textarea)\b[^>]*(?:>[\s\S]*?<\/\1>|\/?>)/gi;
  let match;
  while ((match = fieldRegex.exec(html))) {
    const tag = match[1].toLowerCase();
    const raw = match[0];
    const a = attrs(raw);
    const name = a.name || a.id || "";
    const type = (a.type || tag).toLowerCase();
    if (skipNames.has(name) || skipNames.has(a.id) || type === "hidden") continue;
    const label = inferLabel(html, match.index);
    fields.push({
      tag,
      type,
      id: a.id || "",
      name,
      label,
      placeholder: a.placeholder || "",
      valueSample: ["password"].includes(type) ? "" : (a.value || ""),
      readonly: /\breadonly\b/i.test(raw) || a.readonly !== undefined,
      disabled: /\bdisabled\b/i.test(raw) || a.disabled !== undefined,
      requiredHint: /required|validator|RequiredFieldValidator/i.test(raw),
      options: tag === "select" ? optionsFromSelect(raw) : [],
      likelyRole: inferFieldRole(name, label, type),
    });
    if (fields.length >= 500) break;
  }
  return {
    path: pagePath,
    finalUrl,
    status,
    title: titleOf(html),
    module: menuItem?.module || "",
    section: menuItem?.section || "",
    pageName: menuItem?.name || "",
    pageType: inferPageType(menuItem, pagePath),
    entityHint: inferEntity(pagePath),
    fields,
    fieldCount: fields.length,
    writableFieldCount: fields.filter((f) => !f.readonly && !f.disabled).length,
    selectCount: fields.filter((f) => f.tag === "select").length,
    readonlyCount: fields.filter((f) => f.readonly || f.disabled).length,
  };
}

function inferFieldRole(name, label, type) {
  const hay = `${name} ${label}`.toLowerCase();
  if (/date|تاريخ/.test(hay)) return "date";
  if (/time|وقت/.test(hay)) return "time";
  if (/amount|total|price|value|debit|credit|balance|weight|qty|quantity|عدد|كمية|وزن|رصيد|مبلغ|سعر|اجمال|إجمال/.test(hay)) return "numeric";
  if (/id$|id_|_id|code|no|number|رقم|كود/.test(hay)) return "identifier";
  if (/customer|client|عميل/.test(hay)) return "customer_reference";
  if (/supplier|vendor|مورد/.test(hay)) return "supplier_reference";
  if (/employee|عامل|موظف|مشرف/.test(hay)) return "employee_reference";
  if (/branch|فرع/.test(hay)) return "branch_reference";
  if (/store|warehouse|مخزن|ثلاجة/.test(hay)) return "warehouse_reference";
  if (/item|product|صنف|منتج/.test(hay)) return "item_reference";
  if (type === "checkbox") return "boolean";
  if (type === "textarea") return "notes";
  return "text_or_lookup";
}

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

async function login() {
  const loginRes = await request("Login.aspx?ReturnUrl=%2f");
  const loginHtml = await loginRes.text();
  const body = new URLSearchParams();
  for (const name of ["__VIEWSTATE", "__VIEWSTATEGENERATOR", "__EVENTTARGET", "__EVENTARGUMENT", "__EVENTVALIDATION"]) {
    body.set(name, hiddenValue(loginHtml, name));
  }
  body.set("txtUserName", username);
  body.set("txtPassword", password);
  body.set("btnLogin", "Login");
  const res = await request(loginRes.url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", referer: loginRes.url },
    body,
  });
  const html = await res.text();
  if (/txtUserName|txtPassword/i.test(html)) throw new Error("Login failed.");
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function writeHtmlInventory(rows) {
  const flat = rows.flatMap((page) => (page.fields || []).map((field) => ({ page, field })));
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FarmKit Field / Data Inventory</title>
  <style>
    body{margin:0;background:#f6f7f4;color:#172019;font-family:"Segoe UI",Tahoma,Arial,sans-serif;line-height:1.55}
    header{padding:26px 34px;background:#fff;border-bottom:1px solid #d9dfd5;position:sticky;top:0;z-index:2}
    h1{margin:0 0 8px;font-size:28px} p{margin:0;color:#667066}
    input{width:min(760px,100%);margin-top:14px;padding:10px 12px;border:1px solid #b8c2b4;border-radius:8px;font-size:15px}
    main{padding:22px 34px}.summary{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px}.pill{background:#e8f3e8;color:#2f7d44;border:1px solid #c9e2c7;border-radius:999px;padding:6px 10px}
    table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d9dfd5}
    th,td{border-bottom:1px solid #e2e7de;padding:8px 10px;text-align:right;vertical-align:top;font-size:12px}
    th{position:sticky;top:118px;background:#e8ede5;z-index:1} tr:nth-child(even) td{background:#fafbf9}
    code,.ltr{direction:ltr;unicode-bidi:isolate;text-align:left} code{background:#eef1ec;border:1px solid #d9dfd5;border-radius:5px;padding:1px 5px}
    .hidden{display:none}.ro{color:#966b20}.wr{color:#2f7d44}
  </style>
</head>
<body>
  <header>
    <h1>FarmKit Field / Data Inventory</h1>
    <p>كل fields المستخرجة من صفحات WebForms. ده inferred model، مش DB schema مؤكد.</p>
    <input id="search" placeholder="Search module, page, field, label, role..." />
  </header>
  <main>
    <div class="summary">
      <span class="pill">${rows.length} pages</span>
      <span class="pill">${flat.length} fields</span>
      <span class="pill">${flat.filter((x) => x.field.readonly || x.field.disabled).length} readonly/disabled</span>
      <span class="pill">${flat.filter((x) => x.field.tag === "select").length} selects/lookups</span>
    </div>
    <table id="tbl">
      <thead><tr><th>#</th><th>Module</th><th>Page</th><th>Page type</th><th>Entity</th><th>Path</th><th>Label</th><th>Name/ID</th><th>Type</th><th>Role</th><th>Options sample</th><th>Write?</th></tr></thead>
      <tbody>
        ${flat.map(({ page, field }, index) => `<tr>
          <td>${index + 1}</td>
          <td>${esc(page.module)}</td>
          <td>${esc(page.pageName || page.title)}</td>
          <td>${esc(page.pageType)}</td>
          <td><code>${esc(page.entityHint)}</code></td>
          <td><code>${esc(page.path)}</code></td>
          <td>${esc(field.label || field.placeholder)}</td>
          <td class="ltr"><code>${esc(field.name || field.id)}</code></td>
          <td>${esc(field.tag)} / ${esc(field.type)}</td>
          <td>${esc(field.likelyRole)}</td>
          <td>${esc((field.options || []).map((o) => o.text || o.value).filter(Boolean).slice(0, 6).join(" | "))}</td>
          <td class="${field.readonly || field.disabled ? "ro" : "wr"}">${field.readonly || field.disabled ? "read-only" : "writable"}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  </main>
  <script>
    const search=document.getElementById('search');const rows=[...document.querySelectorAll('#tbl tbody tr')];
    search.addEventListener('input',()=>{const q=search.value.trim().toLowerCase();for(const row of rows)row.classList.toggle('hidden',q&&!row.innerText.toLowerCase().includes(q));});
  </script>
</body>
</html>`;
  await fs.writeFile(htmlFile, html, "utf8");
}

await login();
const menu = await readJson(path.join(outDir, "menu.flat.json"), []);
const menuByPath = new Map(menu.map((item) => [item.path, item]));
const paths = [...new Set(menu.map((x) => x.path).filter(Boolean))];
const existing = await readJson(outFile, []);
const done = new Set(existing.map((x) => x.path));
const batch = paths.filter((p) => !done.has(p)).slice(0, batchSize);

for (const pagePath of batch) {
  try {
    const res = await request(pagePath);
    const html = await res.text();
    existing.push(parseFields(html, pagePath, menuByPath.get(pagePath), res.status, res.url));
  } catch (error) {
    existing.push({ path: pagePath, error: String(error.message || error), fields: [] });
  }
  if (existing.length % 10 === 0) {
    await writeJson(outFile, existing);
    await writeJson(stateFile, { totalPaths: paths.length, completed: existing.length, remaining: paths.length - existing.length, updatedAt: new Date().toISOString() });
  }
}

await writeJson(outFile, existing);
await writeJson(stateFile, { totalPaths: paths.length, completed: existing.length, remaining: paths.length - existing.length, updatedAt: new Date().toISOString() });
await writeHtmlInventory(existing);

const totals = existing.reduce((acc, page) => {
  acc.fields += page.fields?.length || 0;
  acc.writable += page.writableFieldCount || 0;
  acc.selects += page.selectCount || 0;
  acc.readonly += page.readonlyCount || 0;
  acc.byType[page.pageType || "unknown"] = (acc.byType[page.pageType || "unknown"] || 0) + 1;
  return acc;
}, { fields: 0, writable: 0, selects: 0, readonly: 0, byType: {} });

console.log(JSON.stringify({
  totalPaths: paths.length,
  completed: existing.length,
  processedThisRun: batch.length,
  remaining: Math.max(paths.length - existing.length, 0),
  ...totals,
  outFile: path.relative(root, outFile),
  htmlFile: path.relative(root, htmlFile),
}, null, 2));
