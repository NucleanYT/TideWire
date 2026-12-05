// Static checks for a website folder (HTML + CSS + JS), no dependencies.
// Catches the mistakes weak models make: broken tags, HTML/CSS/JS that don't match, missing files, JS syntax errors.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'use', 'stop']);
// tags whose end tag is optional: an unmatched close can implicitly end them
const OPTIONAL_END = new Set(['p', 'li', 'td', 'th', 'tr', 'option', 'dt', 'dd', 'thead', 'tbody', 'tfoot', 'colgroup', 'caption', 'optgroup', 'rt', 'rp']);
const BOOLEAN_OK = /^(async|defer|hidden|disabled|checked|selected|required|readonly|multiple|autofocus|autoplay|controls|loop|muted|novalidate|open|playsinline|inert|itemscope|allowfullscreen|nomodule|reversed|default|formnovalidate|crossorigin)$/i;

const lineAt = (text, idx) => text.slice(0, idx).split('\n').length;

/** Remove comments, and the inside of <script>/<style>, keeping line numbers. */
function blankOut(html) {
  const keepLines = (m) => m.replace(/[^\n]/g, ' ');
  return html
    .replace(/<!--[\s\S]*?-->/g, keepLines)
    .replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, a, b, c) => a + keepLines(b) + c)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, a, b, c) => a + keepLines(b) + c);
}

export function checkHtml(html, file = 'index.html') {
  const issues = [];
  const src = blankOut(html);
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  const stack = [];
  const ids = new Map();
  const classes = new Set();
  const refs = []; // ids referenced by href="#x", for=, aria-controls/labelledby/describedby
  const local = []; // local files referenced by src/href
  let m;
  while ((m = tagRe.exec(src))) {
    const full = m[0];
    const name = m[1].toLowerCase();
    const line = lineAt(src, m.index);
    if (name === '!doctype') continue;
    if (full.startsWith('</')) {
      if (VOID.has(name)) continue;
      // find the matching open tag; tags left open in between were never closed
      let k = stack.length - 1;
      while (k >= 0 && stack[k].name !== name) k--;
      if (k < 0) {
        const top = stack[stack.length - 1];
        issues.push(
          top && !OPTIONAL_END.has(top.name)
            ? `${file}:${line} </${name}> should probably be </${top.name}> (the <${top.name}> opened on line ${top.line})`
            : `${file}:${line} stray </${name}> with no opening tag`
        );
        if (top && !OPTIONAL_END.has(top.name) && !top.reported) top.reported = true; // don't report it again as "never closed"
        continue;
      }
      for (const left of stack.slice(k + 1)) {
        if (!OPTIONAL_END.has(left.name) && !left.reported) issues.push(`${file}:${left.line} <${left.name}> is never closed`);
      }
      stack.length = k;
      continue;
    }
    // attributes
    const attrs = {};
    const attrRe = /([^\s=/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|[^\s"'>]+))?/g;
    let a;
    while ((a = attrRe.exec(m[2]))) {
      const an = a[1].toLowerCase();
      if (an === '/') continue;
      if (an in attrs) issues.push(`${file}:${line} <${name}> has "${an}" twice — broken attribute`);
      const val = a[3] ?? a[4] ?? (a[2] && !a[2].startsWith('"') && !a[2].startsWith("'") ? a[2] : undefined);
      attrs[an] = val;
      const repeated = new RegExp(`(?<=^|\\s)${an.replace(/[^\w-]/g, '')}(?=\\s|=|$)`, 'gi');
      if (val === undefined && (an === 'class' || an === 'id' || an === 'href' || an === 'src') && (m[2].match(repeated) || []).length < 2) issues.push(`${file}:${line} <${name}> has ${an} without a value`);
    }
    if (attrs.id) {
      if (ids.has(attrs.id)) issues.push(`${file}:${line} id="${attrs.id}" is used twice (first on line ${ids.get(attrs.id)})`);
      else ids.set(attrs.id, line);
    }
    for (const cl of String(attrs.class || '').split(/\s+/).filter(Boolean)) classes.add(cl);
    if (attrs.href?.startsWith('#') && attrs.href.length > 1) refs.push({ id: attrs.href.slice(1), line, what: `href="${attrs.href}"` });
    for (const k of ['for', 'aria-controls', 'aria-labelledby', 'aria-describedby']) {
      if (attrs[k]) for (const id of attrs[k].split(/\s+/)) refs.push({ id, line, what: `${k}="${id}"` });
    }
    for (const k of ['src', 'href']) {
      const v = attrs[k];
      if (v && !/^(https?:|\/\/|#|mailto:|tel:|data:|javascript:)/i.test(v) && !(name === 'a' && k === 'href' && !/\.(css|js|html?|png|jpe?g|gif|svg|webp|ico|json|mp4|webm|woff2?)$/i.test(v))) {
        local.push({ file: v.split(/[?#]/)[0], line, tag: name });
      }
    }
    if (!VOID.has(name) && !full.endsWith('/>')) stack.push({ name, line });
  }
  for (const open of stack) {
    if (!OPTIONAL_END.has(open.name) && !open.reported && !['html', 'head', 'body'].includes(open.name)) {
      issues.push(`${file}:${open.line} <${open.name}> is never closed`);
    }
  }
  for (const r of refs) if (!ids.has(r.id)) issues.push(`${file}:${r.line} ${r.what} points to an id that doesn't exist`);
  // leftovers from a template: example text that was never replaced, or "put X here" notes
  for (const [re, what] of [
    [/<!--[^>]*\b(?:put|add|insert|replace)\b[^>]*\bhere\b[^>]*-->|<!--\s*(?:TODO|FIXME|placeholder)\b[^>]*-->/i, 'a "put something here" comment was left in'],
    [/Build something people remember|A short, clear sentence about what this is|Say what makes it fast|Say how it protects people|Say what it costs and why|One line that sums up why|©\s*Your name/, 'example text from the site-starter skill was never replaced with real content'],
    [/Lorem ipsum/i, 'it still has "Lorem ipsum" filler text'],
  ]) {
    const hit = html.match(re);
    if (hit) issues.push(`${file}:${lineAt(html, hit.index)} ${what}: "${hit[0].slice(0, 60)}"`);
  }
  return { issues, ids, classes, local };
}

/** Class names defined in a stylesheet (.name in selectors). */
export function cssClasses(css) {
  const out = new Set();
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // only look at selectors, not property values (e.g. "0.5rem")
  for (const block of noComments.split('{')) {
    const sel = block.slice(block.lastIndexOf('}') + 1);
    for (const m of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) out.add(m[1]);
  }
  return out;
}

export function checkCss(css, file = 'styles.css') {
  const issues = [];
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"|'[^']*'/g, '""');
  let depth = 0;
  for (let i = 0; i < noComments.length; i++) {
    if (noComments[i] === '{') depth++;
    if (noComments[i] === '}') {
      depth--;
      if (depth < 0) {
        issues.push(`${file}:${lineAt(noComments, i)} extra "}"`);
        depth = 0;
      }
    }
  }
  if (depth > 0) issues.push(`${file}: ${depth} "{" never closed`);
  return issues;
}

/** ids and classes a script looks up. */
function jsLookups(js) {
  const ids = new Set();
  const classes = new Set();
  for (const m of js.matchAll(/getElementById\(\s*['"`]([^'"`$]+)['"`]\s*\)/g)) ids.add(m[1]);
  for (const m of js.matchAll(/querySelector(?:All)?\(\s*['"`]([^'"`$]+)['"`]\s*\)/g)) {
    // only simple selectors are checked: #id, .class, tag.class
    const sel = m[1].trim();
    if (/^#[\w-]+$/.test(sel)) ids.add(sel.slice(1));
    else if (/^[a-z]*\.[\w-]+$/i.test(sel)) classes.add(sel.split('.')[1]);
  }
  return { ids, classes };
}

function jsSyntax(file) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', timeout: 15000 });
  if (r.status === 0) return null;
  const msg = (r.stderr || '').split('\n').filter((l) => l.trim() && !l.includes('node:internal')).slice(0, 4).join(' | ');
  return msg || 'syntax error';
}

/**
 * Check a website folder. Returns a list of human-readable problems (empty when it looks fine).
 * Only looks at index.html-style pages and the CSS/JS they link to.
 */
export function checkSite(dir) {
  const issues = [];
  if (!fs.existsSync(dir)) return [`${dir} doesn't exist`];
  const pages = fs.readdirSync(dir).filter((f) => /\.html?$/i.test(f));
  if (!pages.length) return issues;
  const allClassesHtml = new Set();
  const allIds = new Set();
  const cssFiles = new Set();
  const jsFiles = new Set();
  let inlineCss = '';
  let inlineJs = '';
  for (const page of pages) {
    const html = fs.readFileSync(path.join(dir, page), 'utf8');
    const r = checkHtml(html, page);
    issues.push(...r.issues);
    r.classes.forEach((c) => allClassesHtml.add(c));
    r.ids.forEach((_, id) => allIds.add(id));
    for (const l of r.local) {
      const p = path.join(dir, l.file);
      if (!fs.existsSync(p)) issues.push(`${page}:${l.line} <${l.tag}> links to ${l.file}, which doesn't exist`);
      else if (/\.css$/i.test(l.file)) cssFiles.add(p);
      else if (/\.m?js$/i.test(l.file)) jsFiles.add(p);
    }
    for (const s of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) inlineCss += s[1] + '\n';
    for (const s of html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) inlineJs += s[1] + '\n';
  }

  let css = inlineCss;
  for (const f of cssFiles) {
    const text = fs.readFileSync(f, 'utf8');
    issues.push(...checkCss(text, path.basename(f)));
    css += text + '\n';
  }
  let js = inlineJs;
  for (const f of jsFiles) {
    const err = jsSyntax(f);
    if (err) issues.push(`${path.basename(f)}: JavaScript error: ${err}`);
    js += fs.readFileSync(f, 'utf8') + '\n';
  }

  // HTML ↔ JS
  const look = jsLookups(js);
  for (const id of look.ids) if (!allIds.has(id)) issues.push(`script looks up id "${id}" but no element has that id`);
  for (const cl of look.classes) if (!allClassesHtml.has(cl) && !new RegExp(`classList\\.(add|toggle)\\(\\s*['"\`]${cl}['"\`]`).test(js) && !new RegExp(`class(Name)?\\s*=.*${cl}`).test(js)) {
    issues.push(`script looks for class "${cl}" but nothing in the HTML has it`);
  }

  // HTML ↔ CSS: classes used but never styled, and styled but never used (usually a naming mismatch)
  if (css.trim()) {
    const styled = cssClasses(css);
    const jsText = js;
    const unstyled = [...allClassesHtml].filter((c) => !styled.has(c) && !jsText.includes(c));
    const unused = [...styled].filter((c) => !allClassesHtml.has(c) && !jsText.includes(c));
    if (unstyled.length && unused.length) {
      issues.push(`the HTML and CSS use different class names, so parts of the page get no styling. In the HTML but not styled: ${unstyled.slice(0, 12).join(', ')}. Styled but not in the HTML: ${unused.slice(0, 12).join(', ')}`);
    } else if (unstyled.length > 2) {
      issues.push(`classes in the HTML that the CSS never styles: ${unstyled.slice(0, 12).join(', ')}`);
    }
  }
  return issues;
}

/** Folders that contain a web page, from a list of written file paths. */
export function siteFolders(paths) {
  return [...new Set(paths.filter((p) => /\.(html?|css|m?js)$/i.test(p)).map((p) => path.dirname(p)))].filter((d) => {
    try {
      return fs.readdirSync(d).some((f) => /\.html?$/i.test(f));
    } catch {
      return false;
    }
  });
}
