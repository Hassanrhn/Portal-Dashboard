#!/usr/bin/env node
/*
 * Builds the team documents into dashboard pages. No dependencies.
 *
 *   node tools/build-docs.mjs
 *
 *   docs/DESIGN-PROCESS.md  →  pages/doc-product.html
 *   docs/FRONTEND.md        →  pages/doc-frontend.html
 *   docs/API.md             →  pages/doc-backend.html
 *
 * The generated pages are committed, so they open straight from the file system.
 * Re-running gives identical output apart from the "Last updated" time.
 * Set SOURCE_DATE_EPOCH (seconds) to pin that time as well.
 *
 * Markdown supported: ATX headings (GitHub-style ids), paragraphs, **bold**, *italic*, `code`,
 * [links](…), ordered, unordered and nested lists, tables, blockquotes, horizontal rules,
 * fenced code (with a copy button) and ```flow diagrams (syntax in docs/FRONTEND.md, section 8.13).
 * Every piece of text is HTML-escaped. The output has no inline script or style, so it passes the CSP.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const DOCS = [
  { id: 'doc-product', label: 'Product', icon: 'edit', source: 'docs/DESIGN-PROCESS.md', sub: 'How the design was reached: principles, references, feedback rounds, information architecture and key user journeys.' },
  { id: 'doc-frontend', label: 'Frontend', icon: 'code', source: 'docs/FRONTEND.md', sub: 'Architecture, tokens, components, the window.Portal API, page template, patterns, responsive and security rules.' },
  { id: 'doc-backend', label: 'Backend', icon: 'terminal', source: 'docs/API.md', sub: 'The API behind every page: auth, conventions, errors, endpoints, webhooks, state machines and security requirements.' },
];
const PAGE_OF = Object.fromEntries(DOCS.map((d) => [posix.basename(d.source), `${d.id}.html`]));

/* Text helpers ---------------------------------------------------------------------- */
const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const indentOf = (line) => line.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length;
const stripInline = (s) => s
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/`+/g, '')
  .replace(/\*\*|__/g, '')
  .replace(/(^|\W)[*_](?=\S)|(?<=\S)[*_](?=\W|$)/g, '$1')
  .replace(/\\(.)/g, '$1');

/** GitHub-compatible heading slugs, de-duplicated with -1, -2… */
function slugger() {
  const seen = new Map();
  return (text) => {
    const base = stripInline(text).toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count ? `${base}-${count}` : base;
  };
}

/* Inline Markdown ------------------------------------------------------------------- */
function inline(src, ctx) {
  const stash = [];
  const put = (html) => `\u0000${stash.push(html) - 1}\u0000`;
  let s = src
    .replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, ticks, code) => put(`<code>${escapeHtml(code.replace(/^ (.*) $/, '$1'))}</code>`))
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, (_, ch) => put(escapeHtml(ch)));
  s = escapeHtml(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => put(link(href, emphasis(text), ctx)));
  s = emphasis(s);
  while (s.includes('\u0000')) s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => stash[Number(n)]);
  return s;
}

function emphasis(s) {
  return s
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?![\w*])/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, '$1<em>$2</em>');
}

function link(rawHref, textHtml, ctx) {
  const href = rawHref.replace(/&amp;/g, '&');
  if (/^https?:\/\//i.test(href)) return `<a class="inline-link" href="${escapeHtml(href)}" rel="noopener noreferrer">${textHtml}</a>`;
  if (href.startsWith('#')) {
    ctx.anchors.push(href.slice(1));
    return `<a class="inline-link" href="${escapeHtml(href)}">${textHtml}</a>`;
  }
  const [path, hash] = href.split('#');
  const page = PAGE_OF[posix.basename(path)];
  const target = page || posix.relative('pages', posix.join(posix.dirname(ctx.source), path));
  return `<a class="inline-link" href="${escapeHtml(target + (hash ? `#${hash}` : ''))}">${textHtml}</a>`;
}

/* Block Markdown -------------------------------------------------------------------- */
const RE = {
  fence: /^ {0,3}(`{3,}|~{3,})\s*([\w-]*)\s*$/,
  heading: /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
  hr: /^ {0,3}([-*_])( *\1){2,} *$/,
  quote: /^ {0,3}> ?/,
  item: /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)(.*)$/,
  tableSep: /^ *\|? *:?-+:? *(\| *:?-+:? *)*\|? *$/,
};
const isTableStart = (lines, i) => /^\s*\|/.test(lines[i]) && i + 1 < lines.length && RE.tableSep.test(lines[i + 1]);
const startsBlock = (lines, i) => RE.fence.test(lines[i]) || RE.heading.test(lines[i]) || RE.hr.test(lines[i]) || RE.quote.test(lines[i]) || RE.item.test(lines[i]) || isTableStart(lines, i);

function parseBlocks(lines) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    let m;
    if ((m = line.match(RE.fence))) {
      const indent = indentOf(line);
      const fence = m[1];
      const body = [];
      i += 1;
      while (i < lines.length && !(lines[i].trim().startsWith(fence[0].repeat(fence.length)) && !lines[i].trim().slice(fence.length).trim())) {
        body.push(lines[i].slice(Math.min(indent, indentOf(lines[i]))));
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', lang: m[2].toLowerCase(), text: body.join('\n') });
    } else if ((m = line.match(RE.heading))) {
      blocks.push({ type: 'heading', level: m[1].length, text: m[2] });
      i += 1;
    } else if (RE.hr.test(line)) {
      blocks.push({ type: 'hr' });
      i += 1;
    } else if (isTableStart(lines, i)) {
      const cells = (row) => row.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
      const align = cells(lines[i + 1]).map((c) => (c.endsWith(':') ? (c.startsWith(':') ? 'center' : 'right') : null));
      const head = cells(lines[i]);
      const rows = [];
      i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i += 1; }
      blocks.push({ type: 'table', head, align, rows });
    } else if (RE.quote.test(line)) {
      const body = [];
      while (i < lines.length && lines[i].trim() && RE.quote.test(lines[i])) { body.push(lines[i].replace(RE.quote, '')); i += 1; }
      blocks.push({ type: 'quote', blocks: parseBlocks(body) });
    } else if ((m = line.match(RE.item))) {
      const list = parseList(lines, i);
      blocks.push(list.block);
      i = list.next;
    } else {
      const body = [line.trim()];
      i += 1;
      while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) { body.push(lines[i].trim()); i += 1; }
      blocks.push({ type: 'paragraph', text: body.join('\n') });
    }
  }
  return blocks;
}

function parseList(lines, start) {
  const first = lines[start].match(RE.item);
  const ordered = /\d/.test(first[2]);
  const baseIndent = first[1].length;
  const items = [];
  let loose = false;
  let i = start;
  while (i < lines.length) {
    const m = lines[i].match(RE.item);
    if (!m || m[1].length !== baseIndent || /\d/.test(m[2]) !== ordered) break;
    const spaces = m[3].length;
    const contentIndent = baseIndent + m[2].length + (spaces > 4 || !m[4] ? 1 : spaces);
    const body = [m[4]];
    let blankInside = false;
    i += 1;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) {
        let j = i;
        while (j < lines.length && !lines[j].trim()) j += 1;
        if (j < lines.length && indentOf(lines[j]) >= Math.min(contentIndent, baseIndent + 2)) { body.push(''); blankInside = true; i += 1; continue; }
        break;
      }
      const indent = indentOf(l);
      if (indent >= contentIndent) { body.push(l.slice(contentIndent)); i += 1; continue; }
      if (RE.item.test(l) && indent > baseIndent) { body.push(l.slice(indent > contentIndent ? contentIndent : Math.min(indent, contentIndent))); i += 1; continue; }
      if (RE.item.test(l) || blankInside || startsBlock(lines, i)) break;
      body.push(l.trim());
      i += 1;
    }
    const blocks = parseBlocks(body);
    if (blankInside && blocks.filter((b) => b.type !== 'list').length > 1) loose = true;
    items.push(blocks);
    // A blank line between items makes the list loose, as on GitHub.
    let j = i;
    while (j < lines.length && !lines[j].trim()) j += 1;
    const next = j < lines.length && lines[j].match(RE.item);
    if (j > i && next && next[1].length === baseIndent && /\d/.test(next[2]) === ordered) { loose = true; i = j; }
  }
  return { block: { type: 'list', ordered, start: ordered ? parseInt(first[2], 10) : 1, loose, items }, next: i };
}

/* Flow diagrams ---------------------------------------------------------------------- */
/*
 * Syntax (one step per line; see docs/FRONTEND.md 8.13):
 *   title: Summary used as the caption and accessible name
 *   (Start)                 start or end (accent)
 *   A step                  a step
 *   A -> B -> C             several steps on one line
 *   [Question?]             a decision; its branches follow, indented, one per line
 *     |yes| Step -> Step    a branch; |label| names the edge into the step after it
 *     |no| @A step          @ jumps back (or forward) to a step named elsewhere in the flow
 *   {One; Two; Three}       a group of parallel items in one box
 */
function parseFlow(src, where) {
  let title = '';
  const root = [];
  const stack = [];
  const names = new Set();
  const jumps = [];
  src.split('\n').forEach((raw, n) => {
    const text = raw.trim();
    if (!text || text.startsWith('//')) return;
    const titleMatch = text.match(/^title:\s*(.+)$/i);
    if (titleMatch) { title = titleMatch[1]; return; }
    const indent = indentOf(raw);
    let target = root;
    if (indent === 0) stack.length = 0;
    else {
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack[stack.length - 1];
      if (!parent) throw new Error(`${where}: flow line ${n + 1} is indented but follows no [decision?]`);
      if (/^\|[^|]+\|/.test(text)) parent.node.branches.push([]);
      else if (!parent.node.branches.length) throw new Error(`${where}: flow line ${n + 1}: the first branch line needs a |label|`);
      target = parent.node.branches[parent.node.branches.length - 1];
    }
    text.split(/\s+->\s+/).forEach((segment) => {
      const node = parseNode(segment.trim());
      target.push(node);
      if (node.type === 'jump') jumps.push(node.text);
      else if (node.type !== 'group') names.add(node.text);
      if (node.type === 'decision') stack.push({ indent, node });
    });
  });
  jumps.filter((j) => !names.has(j)).forEach((j) => console.warn(`  warning: ${where}: flow jump @${j} matches no step`));
  if (!root.length) throw new Error(`${where}: empty flow`);
  return { title, items: root };
}

function parseNode(segment) {
  let label = null;
  let s = segment;
  const m = s.match(/^\|([^|]+)\|\s*(.*)$/);
  if (m) { label = m[1].trim(); s = m[2].trim(); }
  if (!s) throw new Error(`Flow edge label |${label}| has no step after it`);
  if (/^\(.*\)$/.test(s)) return { type: 'terminal', text: s.slice(1, -1).trim(), label };
  if (/^\[.*\]$/.test(s)) return { type: 'decision', text: s.slice(1, -1).trim(), label, branches: [] };
  if (/^\{.*\}$/.test(s)) return { type: 'group', items: s.slice(1, -1).split(';').map((x) => x.trim()).filter(Boolean), label };
  if (s.startsWith('@')) return { type: 'jump', text: s.slice(1).trim(), label };
  return { type: 'step', text: s, label };
}

const SVG_ARROW = '<svg class="flow__arrow" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10h15M12 5l5 5-5 5"/></svg>';
const SVG_DIAMOND = '<svg class="flow__icon" viewBox="0 0 12 12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 1 11 6 6 11 1 6Z"/></svg>';
const SVG_RETURN = '<svg class="flow__icon" viewBox="0 0 12 12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2 2 4.5 4.5 7M2 4.5h5.5a2.5 2.5 0 0 1 0 5H6"/></svg>';
const SVG_FLOW = '<svg class="flow__title-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2" width="5" height="4" rx="1"/><rect x="9.5" y="10" width="5" height="4" rx="1"/><path d="M4 6v4.5a1.5 1.5 0 0 0 1.5 1.5h4"/></svg>';

function flowNode(node) {
  const text = escapeHtml(node.text || '');
  switch (node.type) {
    case 'terminal': return `<div class="flow__node flow__node--terminal">${text}</div>`;
    case 'decision': return `<div class="flow__node flow__node--decision">${SVG_DIAMOND}<span><span class="u-sr-only">Decision: </span>${text}</span></div>`;
    case 'jump': return `<div class="flow__node flow__node--jump">${SVG_RETURN}<span><span class="u-sr-only">Go to </span>${text}</span></div>`;
    case 'group': return `<div class="flow__node flow__node--group"><ul class="flow__group">${node.items.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul></div>`;
    default: return `<div class="flow__node">${text}</div>`;
  }
}

function flowSeq(items, { branch = false } = {}) {
  const lis = items.map((node, index) => {
    const edge = index > 0 || branch
      ? `<span class="flow__edge">${node.label ? `<span class="flow__label">${escapeHtml(node.label)}<span class="u-sr-only">: </span></span>` : ''}${SVG_ARROW}</span>`
      : '';
    const fork = node.type === 'decision' && node.branches.length;
    const branches = fork ? `<ol class="flow__branches">${node.branches.map((b) => `<li class="flow__branch">${flowSeq(b, { branch: true })}</li>`).join('')}</ol>` : '';
    return `<li class="flow__item${fork ? ' flow__item--fork' : ''}">${edge}${flowNode(node)}${branches}</li>`;
  });
  return `<ol class="flow__seq">${lis.join('')}</ol>`;
}

function renderFlow(src, ctx) {
  const flow = parseFlow(src, ctx.source);
  ctx.flows += 1;
  const id = `flow-${ctx.flows}`;
  const title = flow.title || `Flow ${ctx.flows}`;
  return `<figure class="flow" aria-labelledby="${id}"><figcaption class="flow__title" id="${id}">${SVG_FLOW}${escapeHtml(title)}</figcaption><div class="flow__body" tabindex="0" role="group" aria-label="${escapeHtml(title)} steps">${flowSeq(flow.items)}</div></figure>`;
}

/* Rendering ------------------------------------------------------------------------- */
const LANG = { json: 'JSON', js: 'JavaScript', javascript: 'JavaScript', http: 'HTTP', bash: 'Shell', sh: 'Shell', html: 'HTML', css: 'CSS', text: 'Text', '': 'Text' };

function renderBlocks(blocks, ctx, { tight = false } = {}) {
  return blocks.map((b) => {
    switch (b.type) {
      case 'paragraph': return tight ? inline(b.text, ctx) : `<p>${inline(b.text, ctx)}</p>`;
      case 'hr': return '<hr>';
      case 'quote': return `<blockquote>${renderBlocks(b.blocks, ctx)}</blockquote>`;
      case 'heading': {
        const id = ctx.slug(b.text);
        ctx.ids.add(id);
        const level = Math.min(b.level, 6);
        return `<h${level} id="${id}">${inline(b.text, ctx)}<a class="prose__anchor" href="#${id}" aria-label="Link to this section"><i data-icon="link"></i></a></h${level}>`;
      }
      case 'code': {
        if (b.lang === 'flow') return renderFlow(b.text, ctx);
        const label = LANG[b.lang] || b.lang.charAt(0).toUpperCase() + b.lang.slice(1);
        return `<div class="code prose__code"><div class="code__head"><span>${escapeHtml(label)}</span><button class="btn btn--ghost btn--sm" type="button" data-copy="${escapeHtml(b.text)}" data-copy-toast="Copied to clipboard" aria-label="Copy ${escapeHtml(label)} example"><i data-icon="copy"></i>Copy</button></div><pre><code>${escapeHtml(b.text)}</code></pre></div>`;
      }
      case 'table': {
        const cell = (tag, text, i) => `<${tag}${b.align[i] ? ` class="is-${b.align[i]}"` : ''}>${inline(text, ctx)}</${tag}>`;
        return `<div class="prose__table" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${b.head.map((c, i) => cell('th', c, i)).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${b.head.map((_, i) => cell('td', r[i] || '', i)).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
      case 'list': {
        const tag = b.ordered ? 'ol' : 'ul';
        const start = b.ordered && b.start !== 1 ? ` start="${b.start}"` : '';
        return `<${tag}${start}>${b.items.map((item) => `<li>${renderBlocks(item, ctx, { tight: !b.loose })}</li>`).join('')}</${tag}>`;
      }
      default: return '';
    }
  }).join(tight ? '' : '\n');
}

/** Splits a document into its title, intro and h2 sections. The "Contents" section is dropped: the sticky TOC replaces it. */
function renderDoc(doc) {
  const md = readFileSync(join(ROOT, doc.source), 'utf8').replace(/\r\n?/g, '\n');
  const blocks = parseBlocks(md.split('\n'));
  const ctx = { source: doc.source, slug: slugger(), ids: new Set(), anchors: [], flows: 0 };
  const titleBlock = blocks.find((b) => b.type === 'heading' && b.level === 1);
  const title = titleBlock ? stripInline(titleBlock.text) : doc.label;
  const groups = [{ heading: null, blocks: [] }];
  blocks.forEach((b) => {
    if (b === titleBlock) return;
    if (b.type === 'heading' && b.level === 2) groups.push({ heading: b, blocks: [] });
    else groups[groups.length - 1].blocks.push(b);
  });
  const toc = [];
  const sections = groups.map((g) => {
    if (!g.heading) return g.blocks.length ? `<div class="prose__intro">${renderBlocks(g.blocks.filter((b) => b.type !== 'hr'), ctx)}</div>` : '';
    if (/^contents$/i.test(stripInline(g.heading.text))) { ctx.slug(g.heading.text); return ''; }
    const headingHtml = renderBlocks([g.heading], ctx);
    const id = headingHtml.match(/id="([^"]+)"/)[1];
    toc.push({ id, text: stripInline(g.heading.text) });
    const body = g.blocks.filter((b, i, all) => !(b.type === 'hr' && i === all.length - 1));
    return `<section class="prose__section" aria-labelledby="${id}">\n${headingHtml}\n${renderBlocks(body, ctx)}\n</section>`;
  }).filter(Boolean);
  const broken = [...new Set(ctx.anchors)].filter((a) => !ctx.ids.has(a));
  broken.forEach((a) => console.warn(`  warning: ${doc.source}: link #${a} matches no heading`));
  return { title, toc, html: sections.join('\n'), flows: ctx.flows, broken: broken.length };
}

/* Page template (same head and script order as pages/docs.html) ---------------------- */
function page(doc, rendered, built) {
  const when = built.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const human = `${built.getUTCDate()} ${built.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })} ${built.getUTCFullYear()}, ${String(built.getUTCHours()).padStart(2, '0')}:${String(built.getUTCMinutes()).padStart(2, '0')} UTC`;
  const switcher = DOCS.map((d) => `<a class="segmented__option" href="${d.id}.html"${d.id === doc.id ? ' aria-current="page"' : ''}><i data-icon="${d.icon}"></i>${d.label}</a>`).join('\n          ');
  const toc = rendered.toc.map((t) => `<li><a class="docs__toc-link" href="#${t.id}">${escapeHtml(t.text)}</a></li>`).join('\n              ');
  return `<!doctype html>
<!-- GENERATED by tools/build-docs.mjs from ${doc.source}. Do not edit; edit the Markdown and run: node tools/build-docs.mjs -->
<html lang="en" data-theme="light" data-env="live">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(doc.label)} docs · Portal</title>
  <link rel="stylesheet" href="../design-system/css/portal.css">
  <link rel="stylesheet" href="css/doc-reader.css">
  <script src="../design-system/js/theme.js"></script>
  <script src="../design-system/js/icons.js" defer></script>
  <script src="../design-system/js/dom.js" defer></script>
  <script src="../design-system/js/components.js" defer></script>
  <script src="js/doc-reader.js" defer></script>
</head>
<body data-page="${doc.id}">
<!-- Standalone: team documents live on the review hub, outside the dashboard (no sidebar or app bar). -->
<header class="doc-top">
  <a class="doc-top__brand" href="../index.html" aria-label="Digital Assets Center, back to the review hub">
    <span class="logo" aria-hidden="true"><span class="logo__top">DIGITAL</span><span class="logo__word"><span class="logo__bold">ASSETS</span><span class="logo__light">CENTER</span></span></span>
    <span class="doc-top__label">Documentation</span>
  </a>
  <a class="doc-top__back" href="../index.html"><i data-icon="chevron-left"></i>Review hub</a>
  <button class="theme-switch" type="button" role="switch" aria-checked="false" aria-label="Dark mode" data-theme-toggle>
    <span class="theme-switch__knob" aria-hidden="true"></span>
    <span class="theme-switch__icon theme-switch__icon--sun" aria-hidden="true"><i data-icon="sun"></i></span>
    <span class="theme-switch__icon theme-switch__icon--moon" aria-hidden="true"><i data-icon="moon"></i></span>
  </button>
</header>
<div class="doc-shell">
  <div>
    <main class="page" id="main">
      <div class="page__head">
        <div>
          <h1 class="t-title">${escapeHtml(rendered.title)}</h1>
          <p class="page__sub">${escapeHtml(doc.sub)}</p>
        </div>
      </div>

      <div class="doc-bar">
        <nav class="segmented doc-switch" aria-label="Documents">
          ${switcher}
        </nav>
        <p class="doc-bar__meta t-meta"><i data-icon="file"></i><span>Markdown source <a class="inline-link u-mono" href="../${doc.source}">${doc.source}</a></span><span class="doc-bar__dot" aria-hidden="true">·</span><span>Last updated <time datetime="${when}">${human}</time></span></p>
      </div>

      <div class="docs">
        <aside class="docs__toc" aria-label="On this page">
          <label class="u-sr-only" for="toc-select">Jump to section</label>
          <select class="select select--block docs__toc-select" id="toc-select" data-toc-select></select>
          <p class="docs__toc-title">On this page</p>
          <nav aria-label="Sections">
            <ol class="docs__toc-list" data-toc>
              ${toc}
            </ol>
          </nav>
        </aside>

        <article class="docs__content prose">
${rendered.html}
        </article>
      </div>
    </main>
  </div>
</div>
</body>
</html>
`;
}

/* Main -------------------------------------------------------------------------------- */
const built = process.env.SOURCE_DATE_EPOCH ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000) : new Date();
let problems = 0;
for (const doc of DOCS) {
  const rendered = renderDoc(doc);
  problems += rendered.broken;
  const out = join(ROOT, 'pages', `${doc.id}.html`);
  writeFileSync(out, page(doc, rendered, built));
  console.log(`${doc.source.padEnd(22)} → pages/${doc.id}.html  (${rendered.toc.length} sections, ${rendered.flows} flows)`);
}
if (problems) console.warn(`${problems} broken anchor link(s).`);
