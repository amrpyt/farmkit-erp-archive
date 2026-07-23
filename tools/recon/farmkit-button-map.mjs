import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const baseUrl = process.env.FARMKIT_URL || "http://194.163.172.42:7007/";
const username = process.env.FARMKIT_USER || "admin";
const password = process.env.FARMKIT_PASS;
const batchSize = Number(process.env.FARMKIT_BUTTON_BATCH_SIZE || "80");
const outDir = path.join(root, "recon", "captures");
const outFile = path.join(outDir, "button-map.json");
const stateFile = path.join(outDir, "button-map-state.json");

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

function postbackOf(text) {
  const match = /__doPostBack\(['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]\)/.exec(text || "");
  return match ? { eventTarget: match[1], eventArgument: match[2] } : {};
}

function classify(control) {
  const hay = `${control.text} ${control.id} ${control.name} ${control.href} ${control.onclick}`.toLowerCase();
  const rules = [
    ["delete", /delete|remove|حذف|مسح/],
    ["post_or_approve", /post|approve|review|ترحيل|اعتماد|مراجعة/],
    ["save_or_create", /save|insert|add|create|حفظ|اضافة|إضافة|انشاء|إنشاء|جديد/],
    ["update", /update|edit|تعديل/],
    ["search_or_filter", /search|filter|find|بحث|تصفية|عرض/],
    ["print", /print|طباعة/],
    ["export", /excel|export|تصدير/],
    ["cancel_or_back", /cancel|back|رجوع|الغاء|إلغاء/],
    ["navigate", /location|window\.open|href=/],
  ];
  const found = rules.find(([, rx]) => rx.test(hay));
  return found ? found[0] : "unknown";
}

function mutatesDatabase(kind) {
  return ["delete", "post_or_approve", "save_or_create", "update"].includes(kind);
}

function parseControls(html, pagePath, status, finalUrl) {
  const controls = [];

  for (const match of html.matchAll(/<input\b[^>]*>/gi)) {
    const a = attrs(match[0]);
    const type = (a.type || "text").toLowerCase();
    if (!["submit", "button", "image", "reset"].includes(type)) continue;
    const control = {
      element: "input",
      type,
      id: a.id || "",
      name: a.name || "",
      text: a.value || "",
      onclick: a.onclick || "",
      href: "",
      ...postbackOf(a.onclick || ""),
    };
    control.kind = classify(control);
    control.dbImpact = mutatesDatabase(control.kind) ? "possible_write" : "likely_read_or_navigation";
    controls.push(control);
  }

  for (const match of html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/gi)) {
    const a = attrs(match[0]);
    const control = {
      element: "button",
      type: a.type || "",
      id: a.id || "",
      name: a.name || "",
      text: cleanText(match[0]) || a.value || "",
      onclick: a.onclick || "",
      href: "",
      ...postbackOf(a.onclick || ""),
    };
    control.kind = classify(control);
    control.dbImpact = mutatesDatabase(control.kind) ? "possible_write" : "likely_read_or_navigation";
    controls.push(control);
  }

  for (const match of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)) {
    const a = attrs(match[0]);
    const href = a.href || "";
    const onclick = a.onclick || "";
    if (!href.startsWith("javascript:__doPostBack") && !onclick && !/print|excel|export|طباعة|تصدير/i.test(cleanText(match[0]))) continue;
    const control = {
      element: "a",
      type: "",
      id: a.id || "",
      name: a.name || "",
      text: cleanText(match[0]),
      onclick,
      href,
      ...postbackOf(`${href} ${onclick}`),
    };
    control.kind = classify(control);
    control.dbImpact = mutatesDatabase(control.kind) ? "possible_write" : "likely_read_or_navigation";
    controls.push(control);
  }

  return {
    path: pagePath,
    finalUrl,
    status,
    title: titleOf(html),
    formAction: (/<form\b[^>]*>/i.exec(html) || [""])[0] ? (attrs((/<form\b[^>]*>/i.exec(html) || [""])[0]).action || "") : "",
    controls,
    riskyControls: controls.filter((x) => x.dbImpact === "possible_write").length,
  };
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

await login();
const menu = await readJson(path.join(outDir, "menu.flat.json"), []);
const paths = [...new Set(menu.map((x) => x.path).filter(Boolean))];
const existing = await readJson(outFile, []);
const done = new Set(existing.map((x) => x.path));
const batch = paths.filter((p) => !done.has(p)).slice(0, batchSize);

for (const pagePath of batch) {
  try {
    const res = await request(pagePath);
    const html = await res.text();
    existing.push(parseControls(html, pagePath, res.status, res.url));
  } catch (error) {
    existing.push({ path: pagePath, error: String(error.message || error), controls: [] });
  }
  if (existing.length % 10 === 0) {
    await writeJson(outFile, existing);
    await writeJson(stateFile, { totalPaths: paths.length, completed: existing.length, remaining: paths.length - existing.length, updatedAt: new Date().toISOString() });
  }
}

await writeJson(outFile, existing);
await writeJson(stateFile, { totalPaths: paths.length, completed: existing.length, remaining: paths.length - existing.length, updatedAt: new Date().toISOString() });

const totals = existing.reduce((acc, page) => {
  acc.controls += page.controls?.length || 0;
  acc.risky += page.riskyControls || 0;
  for (const c of page.controls || []) acc.byKind[c.kind] = (acc.byKind[c.kind] || 0) + 1;
  return acc;
}, { controls: 0, risky: 0, byKind: {} });

console.log(JSON.stringify({
  totalPaths: paths.length,
  completed: existing.length,
  processedThisRun: batch.length,
  remaining: Math.max(paths.length - existing.length, 0),
  ...totals,
  outFile: path.relative(root, outFile),
}, null, 2));
