#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const indexPath = path.resolve(process.argv[2] || "web/index.html");
const webRoot = path.resolve(process.argv[3] || path.dirname(indexPath));
let html = fs.readFileSync(indexPath, "utf8");

function resolveLocalAsset(reference) {
  if (!reference.startsWith("./")) return null;
  const pathname = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
  const target = path.resolve(webRoot, pathname.slice(2));
  if (target !== webRoot && !target.startsWith(`${webRoot}${path.sep}`)) {
    throw new Error(`Asset escapes web root: ${reference}`);
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    throw new Error(`Referenced addon asset is missing: ${reference}`);
  }
  return target;
}

html = html.replace(/<link\b[^>]*>/gi, (tag) => {
  if (!/\brel\s*=\s*["']stylesheet["']/i.test(tag)) return tag;
  const match = tag.match(/\bhref\s*=\s*(["'])([^"']+)\1/i);
  if (!match) return tag;
  const target = resolveLocalAsset(match[2]);
  if (!target || path.extname(target).toLowerCase() !== ".css") return tag;
  let css = fs.readFileSync(target, "utf8");
  css = css.replace(/url\(\s*(?:(["'])(.*?)\1|([^)]*?))\s*\)/gi, (url, _quote, quoted, bare) => {
    const reference = (quoted ?? bare ?? "").trim();
    const imagePath = resolveLocalAsset(reference);
    if (!imagePath) return url;
    const extension = path.extname(imagePath).toLowerCase();
    const mime = extension === ".png" ? "image/png" : extension === ".jpg" || extension === ".jpeg" ? "image/jpeg" : null;
    if (!mime) return url;
    return `url("data:${mime};base64,${fs.readFileSync(imagePath).toString("base64")}")`;
  });
  if (/<\/style/i.test(css)) throw new Error(`Cannot safely inline ${target}: contains a closing style tag.`);
  return `<style>\n${css}\n</style>`;
});

html = html.replace(/<script\b[^>]*\bsrc\s*=\s*(["'])([^"']+)\1[^>]*>\s*<\/script\s*>/gi, (tag, _quote, reference) => {
  const target = resolveLocalAsset(reference);
  if (!target || path.extname(target).toLowerCase() !== ".js") return tag;
  const js = fs.readFileSync(target, "utf8");
  if (/<\/script/i.test(js)) throw new Error(`Cannot safely inline ${target}: contains a closing script tag.`);
  return `<script>\n${js}\n</script>`;
});

html = html.replace(/\b(src|href)\s*=\s*(["'])([^"']+)\2/gi, (attribute, name, quote, reference) => {
  if (!/^\.\//.test(reference)) return attribute;
  const target = resolveLocalAsset(reference);
  if (!target) return attribute;
  const extension = path.extname(target).toLowerCase();
  const mime = extension === ".png" ? "image/png" : extension === ".ico" ? "image/x-icon" : null;
  if (!mime) return attribute;
  const data = fs.readFileSync(target).toString("base64");
  return `${name}=${quote}data:${mime};base64,${data}${quote}`;
});

fs.writeFileSync(indexPath, html);
console.log(`Bundled local CSS, JavaScript, and image elements into ${indexPath}`);
