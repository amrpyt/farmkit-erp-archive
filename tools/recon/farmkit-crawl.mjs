import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const baseUrl = process.env.FARMKIT_URL || "http://194.163.172.42:7007/";
const username = process.env.FARMKIT_USER || "admin";
const password = process.env.FARMKIT_PASS;
const batchSize = Number(process.env.FARMKIT_BATCH_SIZE || "20");
const outDir = path.join(root, "recon", "captures");
const outFile = path.join(outDir, "page-map.http.json");
const stateFile = path.join(outDir, "crawl-state.json");

if (!password) {
  throw new Error("Set FARMKIT_PASS for this process only. Do not store password in files.");
}

await fs.mkdir(outDir, { recursive: true });

const jar = new Map();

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

function splitSetCookie(line) {
  if (!line) return [];
  return line.split(/,(?=\s*[^;,=]+=[^;,]+)/g).map((s) => s.trim()).filter(Boolean);
}

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (jar.size) headers.set("cookie", cookieHeader());
  const res = await fetch(new URL(url, baseUrl), {
    ...options,
    headers,
    redirect: "manual",
  });
  collectCookies(res.headers);

  if ([301, 302, 303, 307, 308].includes(res.status)) {
    const location = res.headers.get("location");
    if (!location) return res;
    return request(new URL(location, res.url), {
      method: "GET",
      headers: { referer: res.url },
    });
  }

  return res;
}

function attrs(tag) {
  const result = {};
  const rx = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match;
  while ((match = rx.exec(tag))) result[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  return result;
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

function cleanText(html) {
  return decode(String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim());
}

function firstMatch(html, rx) {
  const match = rx.exec(html);
  return match ? decode(match[1]).trim() : "";
}

function hiddenValue(html, name) {
  for (const match of html.matchAll(/<input\b[^>]*>/gi)) {
    const a = attrs(match[0]);
    if (a.name === name || a.id === name) return a.value || "";
  }
  return "";
}

function parsePage(html, pagePath, finalUrl, status, contentType, ms) {
  const skip = new Set([
    "__VIEWSTATE",
    "__EVENTVALIDATION",
    "__VIEWSTATEGENERATOR",
    "__EVENTTARGET",
    "__EVENTARGUMENT",
    "__LASTFOCUS",
    "__SCROLLPOSITIONX",
    "__SCROLLPOSITIONY",
  ]);

  const inputs = [];
  for (const match of html.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
    const a = attrs(match[0]);
    if (skip.has(a.name) || skip.has(a.id)) continue;
    inputs.push({
      tag: match[1].toUpperCase(),
      type: a.type || "",
      id: a.id || "",
      name: a.name || "",
      placeholder: a.placeholder || "",
      value: ["password", "hidden"].includes(a.type) ? "" : (a.value || ""),
    });
    if (inputs.length >= 250) break;
  }

  const buttons = [];
  for (const match of html.matchAll(/<(button|input|a)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi)) {
    const raw = match[0];
    const a = attrs(raw);
    const isButton = match[1].toLowerCase() === "button"
      || ["submit", "button"].includes(a.type)
      || (match[1].toLowerCase() === "a" && (a.href || "").startsWith("javascript:__doPostBack"));
    if (!isButton) continue;
    buttons.push({
      tag: match[1].toUpperCase(),
      type: a.type || "",
      id: a.id || "",
      name: a.name || "",
      text: cleanText(raw) || a.value || "",
      href: a.href || "",
    });
    if (buttons.length >= 180) break;
  }

  const links = [];
  for (const match of html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)) {
    const a = attrs(match[0]);
    if (!a.href) continue;
    links.push({ text: cleanText(match[0]), href: a.href, id: a.id || "" });
    if (links.length >= 160) break;
  }

  const grids = [];
  let tableIndex = 0;
  for (const match of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    const table = match[0];
    const a = attrs(table);
    const headers = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)]
      .map((m) => cleanText(m[1]))
      .filter(Boolean)
      .slice(0, 60);
    const rowCount = [...table.matchAll(/<tr\b/gi)].length;
    if (headers.length || rowCount > 1) {
      grids.push({ index: tableIndex, id: a.id || "", cls: a.class || "", headers, rowCount });
    }
    tableIndex += 1;
    if (grids.length >= 40) break;
  }

  return {
    path: pagePath,
    finalUrl,
    status,
    contentType,
    ms,
    title: firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i),
    bodyText: cleanText(html).slice(0, 2500),
    inputs,
    buttons,
    links,
    grids,
  };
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
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "referer": loginRes.url,
    },
    body,
  });
  const html = await res.text();
  if (/txtUserName|txtPassword|Login/i.test(html) && !/api\/menu/i.test(html)) {
    throw new Error("Login appears to have failed.");
  }
}

async function getMenu() {
  const res = await request("api/menu/?userID=1");
  const text = await res.text();
  await fs.writeFile(path.join(outDir, "menu.raw.json"), text, "utf8");
  const menu = JSON.parse(text);
  const flat = [];
  const walk = (mod, section, item, parent = "") => {
    flat.push({
      moduleId: mod.id,
      module: mod.name,
      sectionId: section.id,
      section: section.name,
      itemId: item.id,
      name: item.name,
      path: item.path,
      title: item.title || "",
      parent,
    });
    for (const child of item.children || []) walk(mod, section, child, item.name);
  };
  for (const mod of menu) {
    for (const col of mod.columns || []) {
      for (const section of col.titles || []) {
        for (const item of section.items || []) walk(mod, section, item);
      }
    }
  }
  await fs.writeFile(path.join(outDir, "menu.flat.json"), JSON.stringify(flat, null, 2), "utf8");
  return flat;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(file, value) {
  const temp = `${file}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const text = JSON.stringify(value, null, 2);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await fs.writeFile(temp, text, "utf8");
      await fs.rename(temp, file);
      return;
    } catch (error) {
      if (attempt === 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
    }
  }
}

await login();
const flat = await getMenu();
const paths = [...new Set(flat.map((x) => x.path).filter(Boolean))];
const existing = await readJson(outFile, []);
const done = new Set(existing.map((x) => x.path));
const remaining = paths.filter((p) => !done.has(p));
const batch = remaining.slice(0, batchSize);

let processedSinceSave = 0;
for (const pagePath of batch) {
  const started = Date.now();
  try {
    const res = await request(pagePath);
    const html = await res.text();
    existing.push(parsePage(html, pagePath, res.url, res.status, res.headers.get("content-type") || "", Date.now() - started));
  } catch (error) {
    existing.push({ path: pagePath, error: String(error.message || error), ms: Date.now() - started });
  }
  processedSinceSave += 1;
  if (processedSinceSave >= 10) {
    await writeJsonAtomic(outFile, existing);
    await writeJsonAtomic(stateFile, {
      updatedAt: new Date().toISOString(),
      totalPaths: paths.length,
      completed: existing.length,
      remaining: Math.max(paths.length - existing.length, 0),
      batchSize,
      lastPath: pagePath,
    });
    processedSinceSave = 0;
  }
}

await writeJsonAtomic(outFile, existing);
await writeJsonAtomic(stateFile, {
  updatedAt: new Date().toISOString(),
  totalPaths: paths.length,
  completed: existing.length,
  remaining: Math.max(paths.length - existing.length, 0),
  batchSize,
  lastPath: batch.at(-1) || existing.at(-1)?.path || "",
});

const statuses = {};
for (const row of existing) {
  const key = row.error ? "ERR" : String(row.status || "NO_STATUS");
  statuses[key] = (statuses[key] || 0) + 1;
}

console.log(JSON.stringify({
  totalPaths: paths.length,
  completed: existing.length,
  processedThisRun: batch.length,
  remaining: Math.max(paths.length - existing.length, 0),
  statuses,
  outFile: path.relative(root, outFile),
  stateFile: path.relative(root, stateFile),
}, null, 2));
