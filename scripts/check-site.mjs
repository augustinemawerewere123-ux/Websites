#!/usr/bin/env node
// Pre-publish site checker. Usage: node scripts/check-site.mjs [dir] [--external] [--no-browser]
// Exit code 1 if any error is found. Warnings never fail the run.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const root = path.resolve(args.find(a => !a.startsWith("--")) || ".");
const flags = new Set(args.filter(a => a.startsWith("--")));
const IGNORE = new Set([".git", "node_modules", "scripts"]);
const findings = [];
const add = (level, page, msg) => findings.push({ level, page, msg });

// ---------- collect files ----------
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p) : files.push(p);
  }
})(root);
const rel = p => path.relative(root, p).split(path.sep).join("/");
const htmlFiles = files.filter(f => f.endsWith(".html"));
const urlOf = f => { const r = rel(f); return "/" + (r === "index.html" ? "" : r.replace(/index\.html$/, "")); };

function resolveLocal(fromFile, ref) {
  let u = ref.split("#")[0].split("?")[0];
  if (!u) return fromFile;
  const base = u.startsWith("/") ? path.join(root, u) : path.resolve(path.dirname(fromFile), u);
  for (const c of [base, path.join(base, "index.html"), base + ".html"]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

// ---------- static checks ----------
const titles = new Map();
const idsByFile = new Map();
const pageInfo = new Map();
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, "utf8");
  idsByFile.set(f, new Set([...html.matchAll(/\sid=["']([^"']+)["']/g)].map(m => m[1])));
}
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i")) || [])[2] ?? (tag.match(new RegExp(`\\s${name}\\s*=\\s*'([^']*)'`, "i")) || [])[1];
const externals = new Map();

for (const f of htmlFiles) {
  const page = rel(f);
  const html = fs.readFileSync(f, "utf8");
  const noScript = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, "");
  const is404 = /(^|\/)404\.html$/.test(page);

  if (!/^\s*<!doctype html>/i.test(html)) add("error", page, "Missing <!doctype html>");
  if (!/<html[^>]*\slang=/i.test(html)) add("error", page, "<html> has no lang attribute");
  if (!/<meta[^>]+charset/i.test(html)) add("error", page, "Missing <meta charset>");
  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) add("error", page, "Missing viewport meta tag (breaks mobile layout)");

  const title = (noScript.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim();
  if (!title) add("error", page, "Missing <title>");
  else {
    if (title.length > 65) add("warn", page, `Title is ${title.length} characters; search results cut it off near 60`);
    if (titles.has(title)) add("warn", page, `Same title as ${titles.get(title)}: "${title}"`);
    else titles.set(title, page);
  }
  const desc = (noScript.match(/<meta[^>]+name=["']description["'][^>]*>/i) || [])[0];
  const descText = desc && attr(desc, "content");
  if (!descText) add(is404 ? "warn" : "error", page, "Missing meta description");
  else if (descText.length > 170) add("warn", page, `Meta description is ${descText.length} characters; keep it under 160`);
  if (!is404 && !/<link[^>]+rel=["']canonical["']/i.test(html)) add("warn", page, "No canonical link");
  if (!/property=["']og:title["']/i.test(html)) add("warn", page, "No Open Graph tags (link previews will be plain)");

  const h1s = (noScript.match(/<h1[\s>]/gi) || []).length;
  if (h1s !== 1) add(h1s ? "warn" : "error", page, `Found ${h1s} <h1> elements; use exactly one`);

  // duplicate ids
  const seen = new Set();
  for (const m of noScript.matchAll(/\sid=["']([^"']+)["']/g)) {
    if (seen.has(m[1])) add("error", page, `Duplicate id "${m[1]}"`);
    seen.add(m[1]);
  }

  // images
  for (const m of noScript.matchAll(/<img\b[^>]*>/gi)) {
    if (attr(m[0], "alt") === undefined) add("error", page, `Image without alt text: ${attr(m[0], "src") || m[0].slice(0, 60)}`);
    if (attr(m[0], "width") === undefined && attr(m[0], "height") === undefined && !/aspect-ratio/.test(m[0]))
      add("warn", page, `Image has no width/height, so the page can jump while loading: ${attr(m[0], "src")}`);
  }

  // links and assets
  const refs = [];
  for (const m of noScript.matchAll(/<(a|link|script|img|source|iframe|video|audio)\b[^>]*>/gi)) {
    const tag = m[0], name = m[1].toLowerCase();
    const ref = attr(tag, name === "a" || name === "link" ? "href" : "src");
    if (ref) refs.push({ tag, name, ref });
    if (name === "a" && /target=["']_blank["']/i.test(tag) && !/rel=["'][^"']*noopener/i.test(tag))
      add("warn", page, `Link opens a new tab without rel="noopener": ${ref}`);
    if (name === "a" && !ref && !/\sname=/.test(tag)) add("error", page, "<a> without href");
    if (name === "a" && (ref === "#" || ref === "")) add("warn", page, "Link goes nowhere (href=\"#\")");
  }
  for (const { name, ref, tag } of refs) {
    if (/^(mailto:|tel:|javascript:|data:|sms:)/i.test(ref)) {
      if (/^javascript:/i.test(ref)) add("warn", page, "javascript: link");
      continue;
    }
    if (/^(https?:)?\/\//i.test(ref)) {
      const url = ref.startsWith("//") ? "https:" + ref : ref;
      if (/^http:\/\//i.test(url) && name !== "a") add("error", page, `Insecure http:// resource (blocked on https sites): ${ref}`);
      if (/\b(example\.(com|org|net)|localhost|127\.0\.0\.1|yourdomain|yoursite)\b|\.example(\/|$)/i.test(url)) add("warn", page, `Placeholder or local address: ${ref}`);
      if (name === "a" && !externals.has(url)) externals.set(url, page);
      continue;
    }
    if (ref.startsWith("#")) {
      const id = decodeURIComponent(ref.slice(1));
      if (id && id !== "top" && !idsByFile.get(f).has(id)) add("error", page, `Anchor ${ref} has no matching id on this page`);
      continue;
    }
    const target = resolveLocal(f, ref);
    if (!target) { add("error", page, `Broken ${name === "a" ? "link" : "file reference"}: ${ref}`); continue; }
    const frag = ref.split("#")[1];
    if (frag && target.endsWith(".html") && idsByFile.has(target) && !idsByFile.get(target).has(frag))
      add("error", page, `Link ${ref} points to a missing anchor #${frag}`);
  }

  // leftover draft text
  const text = noScript.replace(/<[^>]+>/g, " ");
  for (const re of [/lorem ipsum/i, /\bTODO\b/, /\bFIXME\b/, /\bTBD\b/, /coming soon/i, /\[(your|company|name|insert)[^\]]*\]/i])
    if (re.test(text)) add("warn", page, `Draft text found (${re.source})`);
  if (/<!--[\s\S]*?(TODO|FIXME)[\s\S]*?-->/i.test(html)) add("warn", page, "TODO comment left in HTML");

  pageInfo.set(f, { page });
}

// ---------- site-level checks ----------
const sitemapPath = path.join(root, "sitemap.xml");
const robotsPath = path.join(root, "robots.txt");
if (!fs.existsSync(path.join(root, "index.html"))) add("error", "(site)", "No index.html at the site root");
if (!fs.existsSync(path.join(root, "404.html"))) add("warn", "(site)", "No 404.html");
if (!files.some(f => /favicon\.(svg|ico|png)$/.test(f))) add("warn", "(site)", "No favicon");
if (!fs.existsSync(robotsPath)) add("warn", "(site)", "No robots.txt");
else {
  const robots = fs.readFileSync(robotsPath, "utf8");
  if (/^\s*Disallow:\s*\/\s*$/im.test(robots) && /User-agent:\s*\*/i.test(robots)) add("error", "robots.txt", "Disallow: / blocks all search engines");
  if (!/^sitemap:/im.test(robots)) add("warn", "robots.txt", "No Sitemap: line");
}
if (!fs.existsSync(sitemapPath)) add("warn", "(site)", "No sitemap.xml");
else {
  const xml = fs.readFileSync(sitemapPath, "utf8");
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1]);
  const mapped = new Set();
  let placeholderLocs = 0, placeholderHost = "";
  for (const loc of locs) {
    let u; try { u = new URL(loc); } catch { add("error", "sitemap.xml", `Not a valid URL: ${loc}`); continue; }
    if (/(^|\.)(example|test|invalid|localhost)(\.[a-z]+)?$/i.test(u.hostname)) { placeholderLocs++; placeholderHost = u.hostname; }
    const target = resolveLocal(path.join(root, "x"), u.pathname);
    if (!target) add("error", "sitemap.xml", `Lists a page that does not exist: ${u.pathname}`);
    else mapped.add(target);
  }
  if (placeholderLocs) add("error", "sitemap.xml", `${placeholderLocs} URLs use the placeholder domain ${placeholderHost}; replace it with your real domain before publishing`);
  for (const f of htmlFiles) if (!mapped.has(f) && !/404\.html$/.test(f)) add("warn", "sitemap.xml", `Page missing from sitemap: ${urlOf(f)}`);
}
// canonical / og URLs using placeholder domains
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, "utf8");
  let bad = 0, first = "";
  for (const m of html.matchAll(/<(?:link[^>]+rel=["']canonical["']|meta[^>]+property=["']og:(?:url|image)["'])[^>]*>/gi)) {
    const u = attr(m[0], "href") || attr(m[0], "content");
    if (u && /\/\/([^/]*\.)?(example|invalid)(\.[a-z]+)?(\/|$)/i.test(u)) { if (!bad++) first = u; }
  }
  if (bad) add("error", rel(f), `${bad} canonical/social URLs use a placeholder domain (e.g. ${first}); set your real domain`);
}
// big files
for (const f of files) {
  const kb = fs.statSync(f).size / 1024;
  if (/\.(png|jpe?g|gif|webp)$/i.test(f) && kb > 300) add("warn", rel(f), `Image is ${Math.round(kb)} KB; compress it for faster loads`);
  if (/\.(js|css)$/i.test(f) && kb > 500 && !/vendor/.test(f)) add("warn", rel(f), `File is ${Math.round(kb)} KB`);
}

// ---------- external links (opt-in) ----------
if (flags.has("--external")) {
  console.log(`Checking ${externals.size} external links…`);
  for (const [url, page] of externals) {
    try {
      let r = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(10000) });
      if (r.status === 405 || r.status === 403) r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10000) });
      if (r.status >= 400) add("error", page, `External link returns ${r.status}: ${url}`);
    } catch (e) { add("warn", page, `External link unreachable (${e.cause?.code || e.name}): ${url}`); }
  }
} else if (externals.size) {
  add("info", "(site)", `${externals.size} external links were not checked; add --external to test them`);
}

// ---------- browser checks ----------
async function browserChecks() {
  let chromium;
  for (const p of [process.cwd(), root, "/opt/node-tools"]) {
    try { chromium = createRequire(path.join(p, "x.js"))("playwright").chromium; break; } catch {}
  }
  if (!chromium) { add("info", "(site)", "Playwright not found, so browser checks were skipped (npm i -D playwright)"); return; }
  const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".xml": "application/xml" };
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split("?")[0]);
    const f = resolveLocal(path.join(root, "x"), u);
    if (!f) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "content-type": mime[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  }).listen(0);
  await new Promise(r => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const f of htmlFiles) {
      if (/404\.html$/.test(f)) continue;
      for (const [label, vp] of [["desktop", { width: 1280, height: 800 }], ["mobile", { width: 375, height: 700 }]]) {
        const ctx = await browser.newContext({ viewport: vp });
        const pg = await ctx.newPage();
        const page = rel(f) + ` (${label})`;
        pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) add("error", page, `Console error: ${m.text().slice(0, 160)}`); });
        pg.on("pageerror", e => add("error", page, `JavaScript error: ${e.message.slice(0, 160)}`));
        pg.on("requestfailed", r => { if (r.url().startsWith(base)) add("error", page, `Request failed: ${r.url().replace(base, "")}`); });
        pg.on("response", r => { if (r.status() >= 400 && r.url().startsWith(base)) add("error", page, `HTTP ${r.status()}: ${r.url().replace(base, "")}`); });
        await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); // offline: external hosts aren't judged here
        try { await pg.goto(base + urlOf(f), { waitUntil: "load", timeout: 15000 }); } catch (e) { add("error", page, `Page did not load: ${e.message.slice(0, 100)}`); await ctx.close(); continue; }
        const r = await pg.evaluate(() => {
          const out = { overflow: document.documentElement.scrollWidth - innerWidth, noName: [], small: [], brokenImgs: [], unlabelled: [] };
          document.querySelectorAll("input,select,textarea").forEach(el => {
            if (["hidden", "submit", "button", "reset", "image"].includes(el.type)) return;
            if (!el.labels?.length && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby") && !el.title)
              out.unlabelled.push(`<${el.localName} ${el.id ? "id=" + el.id : "name=" + el.name}>`);
          });
          const nameOf = el => (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || el.querySelector("img[alt]")?.alt || "").trim();
          document.querySelectorAll("button,a[href]").forEach(el => {
            if (!nameOf(el)) out.noName.push(el.outerHTML.slice(0, 70));
            const b = el.getBoundingClientRect();
            if (innerWidth < 500 && b.width && b.height && (b.width < 24 || b.height < 24) && getComputedStyle(el).display !== "inline") out.small.push(el.outerHTML.slice(0, 80));
          });
          document.querySelectorAll("img").forEach(i => { if (i.complete && !i.naturalWidth) out.brokenImgs.push(i.getAttribute("src")); });
          return out;
        });
        if (r.overflow > 1) add("error", page, `Page scrolls sideways by ${r.overflow}px`);
        r.noName.slice(0, 5).forEach(h => add("error", page, `Button or link with no readable name: ${h}`));
        if (label === "desktop") r.unlabelled.forEach(h => add("warn", rel(f), `Form field has no label: ${h}`));
        r.brokenImgs.forEach(s => add("error", page, `Image failed to render: ${s}`));
        r.small.slice(0, 5).forEach(h => add("warn", page, `Tap target smaller than 24px: ${h}`));
        await ctx.close();
      }
    }
  } finally { await browser.close(); server.close(); }
}
if (!flags.has("--no-browser")) await browserChecks();

// ---------- report ----------
const order = { error: 0, warn: 1, info: 2 };
const icon = { error: "ERROR", warn: "warn ", info: "info " };
const byPage = new Map();
for (const f of findings.sort((a, b) => order[a.level] - order[b.level])) {
  if (!byPage.has(f.page)) byPage.set(f.page, []);
  byPage.get(f.page).push(f);
}
const counts = { error: 0, warn: 0, info: 0 };
findings.forEach(f => counts[f.level]++);
console.log(`\nChecked ${htmlFiles.length} pages in ${root}\n`);
for (const [page, list] of [...byPage].sort()) {
  console.log(page);
  for (const f of list) console.log(`  ${icon[f.level]} ${f.msg}`);
}
console.log(`\n${counts.error} errors, ${counts.warn} warnings, ${counts.info} notes`);
console.log(counts.error ? "NOT READY: fix the errors above before publishing." : "READY: no blocking problems found.");
process.exit(counts.error ? 1 : 0);
