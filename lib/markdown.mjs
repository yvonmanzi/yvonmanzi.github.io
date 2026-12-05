// A small, dependency-free Markdown converter, covering what a blog needs:
// headings, paragraphs, lists (nested), quotes, code, tables, images, links,
// emphasis, plus `::: name` blocks for the site's special layouts.

let ROOT = ''; // prefix for links/images that start with "/" (set per render)

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, '&quot;');
}
export function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&#?\w+;/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseFrontMatter(src) {
  const m = src.replace(/\r\n?/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  const data = {};
  for (const line of m[1].split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    if (/^(".*"|'.*')$/.test(v)) v = v.slice(1, -1);
    else if (v === 'true') v = true;
    else if (v === 'false') v = false;
    data[line.slice(0, i).trim()] = v;
  }
  return { data, body: m[2] };
}

const url = (u) => (u.startsWith('/') && !u.startsWith('//') ? ROOT + u.slice(1) : u);

// ---------- inline ----------

function typography(t) {
  return t
    .replace(/(^|[\s(\[{\u2014*_])"/g, '$1\u201C')
    .replace(/"/g, '\u201D')
    .replace(/(^|[\s(\[{\u2014*_])'/g, '$1\u2018')
    .replace(/'/g, '\u2019')
    .replace(/ -- /g, ' \u2014 ');
}

export function inline(text) {
  const stash = [];
  const hold = (h) => `\u0000${stash.push(h) - 1}\u0000`;

  text = text.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, c) => hold(`<code>${escapeHtml(c.trim())}</code>`));
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!~|>"'])/g, (_, c) => hold(escapeHtml(c)));
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, src, title) =>
    hold(`<img src="${escapeAttr(url(src))}" alt="${escapeAttr(alt)}" loading="lazy"${title ? ` title="${escapeAttr(title)}"` : ''}>`));
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, label, href) =>
    hold(`<a href="${escapeAttr(url(href))}">`) + label + hold('</a>'));
  text = text.replace(/<(https?:\/\/[^>\s]+)>/g, (_, u) => hold(`<a href="${escapeAttr(u)}">${escapeHtml(u)}</a>`));
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, (tag) => hold(tag));

  text = text.replace(/&(?!#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  text = typography(text);

  text = text
    .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(?=\S)([^*]*?\S)\*/g, '<em>$1</em>')
    .replace(/(^|\W)_(?=\S)([^_]*?\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/(?: {2,}|\\)\n/g, '<br>\n');

  return text.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[+i]);
}

// ---------- blocks ----------

const RE = {
  fence: /^(`{3,}|~{3,})\s*([\w+-]*)\s*$/,
  container: /^:::\s*([\w-]+)(?:\s+(.*?))?\s*$/,
  containerEnd: /^:::\s*$/,
  heading: /^(#{1,6})\s+(.+?)\s*#*\s*$/,
  hr: /^(?:-{3,}|\*{3,}|_{3,})\s*$/,
  quote: /^\s{0,3}>/,
  item: /^(\s*)([-*+]|\d+[.)])\s+(.*)$/,
  tableSep: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/,
  htmlBlock: /^<(?!\/?(?:a|em|strong|code|span|sup|sub|br|b|i|mark|kbd|del)\b)[a-zA-Z!\/]/,
};

const indentOf = (l) => l.match(/^ */)[0].length;
const isBlank = (l) => !l.trim();

function startsBlock(line, next) {
  if (RE.fence.test(line) || RE.container.test(line) || RE.heading.test(line)) return true;
  if (RE.hr.test(line) || RE.quote.test(line) || RE.htmlBlock.test(line)) return true;
  const m = line.match(RE.item);
  if (m && (/^[-*+]$/.test(m[2]) || m[2].startsWith('1'))) return true;
  if (next !== undefined && line.includes('|') && RE.tableSep.test(next)) return true;
  return false;
}

function renderBlocks(lines, ctx) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }
    let m;

    if ((m = line.match(RE.fence))) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith(m[1])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code${m[2] ? ` class="language-${m[2]}"` : ''}>${escapeHtml(buf.join('\n'))}</code></pre>`);
      continue;
    }

    if ((m = line.match(RE.container))) {
      const [, name, arg] = m;
      const buf = [];
      i++;
      while (i < lines.length && !RE.containerEnd.test(lines[i])) buf.push(lines[i++]);
      if (i >= lines.length) throw new Error(`Block "::: ${name}" is never closed (add a line with just ":::")`);
      i++;
      out.push(name === 'diagram' ? diagram(buf, arg) : `<div class="block block-${name}">\n${renderBlocks(buf, ctx)}\n</div>`);
      continue;
    }

    if ((m = line.match(RE.heading))) {
      const level = Math.max(2, m[1].length); // the post title is the only h1
      const html = inline(m[2]);
      let id = slugify(html) || 'section';
      for (let n = 2; ctx.ids.has(id); n++) id = `${slugify(html) || 'section'}-${n}`;
      ctx.ids.add(id);
      out.push(`<h${level} id="${id}">${html}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>`);
      i++;
      continue;
    }

    if (RE.hr.test(line)) { out.push('<hr>'); i++; continue; }

    if (RE.quote.test(line)) {
      const buf = [];
      while (i < lines.length && RE.quote.test(lines[i])) buf.push(lines[i++].replace(/^\s{0,3}> ?/, ''));
      out.push(`<blockquote>\n${renderBlocks(buf, ctx)}\n</blockquote>`);
      continue;
    }

    if (RE.htmlBlock.test(line)) {
      const buf = [];
      while (i < lines.length && !isBlank(lines[i])) buf.push(lines[i++]);
      out.push(buf.join('\n'));
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
      const rows = [];
      const head = line, sep = lines[i + 1];
      i += 2;
      while (i < lines.length && !isBlank(lines[i]) && lines[i].includes('|')) rows.push(lines[i++]);
      out.push(table(head, sep, rows));
      continue;
    }

    if (RE.item.test(line)) {
      const r = list(lines, i, ctx);
      out.push(r.html);
      i = r.next;
      continue;
    }

    // paragraph
    const buf = [line];
    i++;
    while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i], lines[i + 1])) buf.push(lines[i++]);
    const text = buf.join('\n').trim();
    const img = text.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (img) {
      const [, alt, src, caption] = img;
      out.push(`<figure><img src="${escapeAttr(url(src))}" alt="${escapeAttr(alt)}" loading="lazy">${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`);
    } else {
      out.push(`<p>${inline(text)}</p>`);
    }
  }
  return out.join('\n');
}

function list(lines, start, ctx) {
  const first = lines[start].match(RE.item);
  const base = first[1].length;
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let loose = false;
  let i = start;

  while (i < lines.length) {
    const m = lines[i].match(RE.item);
    if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered) break;
    const contentIndent = base + m[2].length + 1;
    const buf = [m[3]];
    i++;
    while (i < lines.length) {
      const l = lines[i];
      if (isBlank(l)) {
        let j = i;
        while (j < lines.length && isBlank(lines[j])) j++;
        if (j >= lines.length) { i = j; break; }
        const nm = lines[j].match(RE.item);
        if (nm && nm[1].length === base) { if (/\d/.test(nm[2]) === ordered) loose = true; i = j; break; }
        if (indentOf(lines[j]) > base) { buf.push(''); i++; continue; }
        i = j; break;
      }
      const nm = l.match(RE.item);
      if (nm && nm[1].length <= base) break;
      if (indentOf(l) <= base && startsBlock(l)) break;
      buf.push(l.slice(Math.min(indentOf(l), contentIndent)));
      i++;
    }
    items.push(buf);
  }

  const tag = ordered ? 'ol' : 'ul';
  const attr = ordered && startNum !== 1 ? ` start="${startNum}"` : '';
  const body = items.map((buf) => {
    let html = renderBlocks(buf, ctx);
    if (!loose) html = html.replace(/^<p>([\s\S]*?)<\/p>/, '$1');
    return `<li>${html}</li>`;
  }).join('\n');
  return { html: `<${tag}${attr}>\n${body}\n</${tag}>`, next: i };
}

function splitRow(row) {
  let r = row.trim();
  if (r.startsWith('|')) r = r.slice(1);
  if (r.endsWith('|') && !r.endsWith('\\|')) r = r.slice(0, -1);
  return r.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

function table(head, sep, rows) {
  const align = splitRow(sep).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
  const cell = (tag, c, n) => `<${tag}${align[n] ? ` style="text-align:${align[n]}"` : ''}>${inline(c)}</${tag}>`;
  const th = splitRow(head).map((c, n) => cell('th', c, n)).join('');
  const tb = rows.map((r) => `<tr>${splitRow(r).map((c, n) => cell('td', c, n)).join('')}</tr>`).join('\n');
  return `<div class="table-wrap"><table>\n<thead><tr>${th}</tr></thead>\n<tbody>\n${tb}\n</tbody>\n</table></div>`;
}

// Diagram syntax: plain lines are boxes, "-> text" lines are arrows between
// boxes, and a line with just --- starts a new chain.
function diagram(lines, label) {
  const groups = lines.join('\n').split(/\n\s*---\s*\n/);
  const html = groups.map((g) => g.split('\n').filter((l) => l.trim()).map((l) => {
    const t = l.trim();
    return t.startsWith('->')
      ? `<span class="join">\u2193 ${inline(t.slice(2).trim())}</span>`
      : `<span class="node">${inline(t)}</span>`;
  }).join('')).join('<br><br>');
  return `<div class="diagram" role="group" aria-label="${escapeAttr(label || 'Diagram')}">${html}</div>`;
}

export function renderMarkdown(src, { root = '' } = {}) {
  ROOT = root;
  return renderBlocks(src.replace(/\r\n?/g, '\n').split('\n'), { ids: new Set() });
}

export function textOf(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ');
}
