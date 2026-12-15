// Builds ONE self-contained, interactive HTML file of the whole prototype: the review hub, the design system
// preview and every page under pages/. Open it offline in any browser and click through as on the real site.
//
//   node tools/build-bundle.mjs [out.html]      (default: portal-bundle.html in the repo root)
//
// How it works: every CSS file (with its @imports, fonts and images as data URIs) and every JS file is stored
// once. Each page is stored as a template. The outer page shows one page at a time in an iframe (srcdoc) and
// swaps it when a link is clicked. The page CSP meta is dropped in this preview copy only, because inline
// code is the only way to run from one file; the real pages keep it.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'portal-bundle.html'));
const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const MIME = { '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const dataUri = (p) => `data:${MIME[path.extname(p)]};base64,${fs.readFileSync(path.join(ROOT, p)).toString('base64')}`;
const join = (fromFile, ref) => rel(path.resolve(ROOT, path.dirname(fromFile), ref));

// Pages: hub, design system, every page.
const PAGES = ['index.html', 'design-system/preview/index.html',
  ...fs.readdirSync(path.join(ROOT, 'pages')).filter((f) => f.endsWith('.html')).sort().map((f) => `pages/${f}`)];

// Images under pages/assets: replaced in JS and HTML text wherever their path appears.
const ASSET_FILES = [];
(function walk(dir) {
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    const p = `${dir}/${f}`;
    if (fs.statSync(path.join(ROOT, p)).isDirectory()) walk(p);
    else if (MIME[path.extname(f)]) ASSET_FILES.push(p);
  }
})('pages/assets');
const IMG = Object.fromEntries(ASSET_FILES.map((p) => [p.replace(/^pages\//, ''), dataUri(p)]));
const IMG_RE = new RegExp(`(?:\\.\\./)*(?:pages/)?(${Object.keys(IMG).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
const inlineImages = (text) => text.replace(IMG_RE, (_, key) => IMG[key]);

// CSS: follow @import, turn url() into data URIs.
function css(file, seen = new Set()) {
  if (seen.has(file)) return '';
  seen.add(file);
  return read(file)
    .replace(/@import\s+url\(["']?([^"')]+)["']?\)\s*;/g, (_, ref) => css(join(file, ref), seen))
    .replace(/url\(["']?(?!data:|#)([^"')]+)["']?\)/g, (_, ref) => `url("${dataUri(join(file, ref))}")`);
}

// JS: point navigation and query reads at the bundle's own router.
function js(file) {
  return inlineImages(read(file))
    .replace(/window\.location\.href = link\.href/g, '__nav(link.getAttribute("href"))')
    .replace(/window\.open\(link\.href, '_blank', 'noopener'\)/g, '__nav(link.getAttribute("href"))')
    .replace(/(?:window\.)?location\.href\s*=(?!=)\s*([^;]+);/g, '__nav($1);')
    .replace(/(?:window\.)?location\.assign\(/g, '__nav(')
    .replace(/(?:window\.)?location\.search\b/g, '__search')
    .replace(/`assets\/avatars\/\$\{([^}]+)\}\.svg`/g, '__img(`assets/avatars/${$1}.svg`)')
    .replace(/<\/script/gi, '<\\/script');
}

const assets = {};
const pages = {};
for (const page of PAGES) {
  let html = read(page).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\s*/i, '')
    .replace(/url\(["']?(?!data:|#|https?:)([^"')]+\.(?:woff2|png|svg|jpg|webp))["']?\)/g, (_, ref) => `url("${dataUri(join(page, ref))}")`);
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, ref) => {
    const p = join(page, ref);
    assets[p] ??= css(p);
    return `<style data-a="${p}"></style>`;
  });
  const deferred = [];
  html = html.replace(/<script src="([^"]+)"( defer)?><\/script>\s*/g, (_, ref, defer) => {
    const p = join(page, ref);
    assets[p] ??= js(p);
    const tag = `<script data-a="${p}"></script>`;
    if (defer) { deferred.push(tag); return ''; }
    return tag;
  });
  // Deferred scripts run after the document is parsed, so they go at the end of the body, in order.
  html = html.replace(/<\/body>/i, `${deferred.join('\n')}\n</body>`);
  pages[page] = inlineImages(html);
}

assets.__img = JSON.stringify(IMG).replace(/<\/script/gi, '<\\/script');
const payload = JSON.stringify({ pages, assets }).replace(/</g, '\\u003c');
const built = new Date().toISOString().slice(0, 10);

const outer = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Portal interactive preview</title>
<style>html,body{margin:0;height:100%;background:#fff}iframe{display:block;border:0;width:100%;height:100%}</style>
</head><body>
<iframe id="view" title="Portal"></iframe>
<script type="application/json" id="bundle">${payload}</script>
<script>
(function () {
  'use strict';
  // Built ${built} from the Portal prototype. Pages: ${PAGES.length}.
  var B = JSON.parse(document.getElementById('bundle').textContent);
  var view = document.getElementById('view');
  var START = 'index.html';

  // Runs first inside every page: link clicks and location changes go to the router below.
  function shim(page, search, hash) {
    return '<script>(function(){' +
      'var PAGE=' + JSON.stringify(page) + ';window.__search=' + JSON.stringify(search) + ';' +
      'if(' + JSON.stringify(hash) + ')history.replaceState(null,"",' + JSON.stringify(hash) + ');' +
      'var IMG=' + B.assets.__img + ';window.__img=function(p){return IMG[p]||p;};' +
      'window.__nav=function(raw){parent.postMessage({bundleNav:String(raw),from:PAGE},"*");};' +
      'document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");' +
      'if(!a||e.defaultPrevented||a.hasAttribute("download"))return;var raw=a.getAttribute("href");' +
      'if(/^(blob:|data:|mailto:|tel:|javascript:)/i.test(raw))return;e.preventDefault();' +
      'if(raw.charAt(0)==="#"){location.hash=raw;return;}window.__nav(raw);});' +
      '})();<\\/script>';
  }

  function render(page, search, hash) {
    var html = B.pages[page]
      .replace(/<style data-a="([^"]+)"><\\/style>/g, function (_, p) { return '<style>' + B.assets[p] + '</style>'; })
      .replace(/<script data-a="([^"]+)"><\\/script>/g, function (_, p) { return '<script>' + B.assets[p] + '<\\/script>'; })
      .replace(/<head>/i, '<head>' + shim(page, search, hash));
    view.srcdoc = html;
  }

  function fromHash() {
    var h = decodeURIComponent(location.hash.slice(1)) || START;
    var u = new URL(h, 'https://bundle.local/');
    var page = u.pathname.slice(1);
    if (!B.pages[page]) page = START;
    render(page, u.search, u.hash);
    var t = B.pages[page].match(/<title>([^<]*)<\\/title>/i);
    document.title = t ? t[1] : 'Portal';
  }

  window.addEventListener('message', function (e) {
    if (!e.data || typeof e.data.bundleNav !== 'string') return;
    var u = new URL(e.data.bundleNav, 'https://bundle.local/' + e.data.from);
    if (u.host !== 'bundle.local') { window.open(u.href, '_blank', 'noopener'); return; }
    var page = u.pathname.slice(1);
    if (!B.pages[page]) { alert('This link is not part of the preview file: ' + page); return; }
    var next = '#' + page + u.search + u.hash;
    if (location.hash === next) fromHash(); else location.hash = next;
  });
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
</script>
</body></html>`;

fs.writeFileSync(OUT, outer);
console.log(`${rel(OUT) || OUT}: ${(outer.length / 1e6).toFixed(1)} MB, ${PAGES.length} pages, ${Object.keys(assets).length} CSS/JS files`);
