#!/usr/bin/env node
// Static site builder. No dependencies, Node built-ins only.
//
//   node build.mjs                   build the site into dist/
//   node build.mjs --serve           build, serve on :4000, rebuild on change (drafts shown)
//   node build.mjs new "Title" [--topic ai]   create a new draft post
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync, cpSync, watch } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { renderMarkdown, parseFrontMatter, escapeHtml, escapeAttr, slugify, textOf } from './lib/markdown.mjs';
import { glyph, heroArt } from './lib/glyph.mjs';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));
const p = (...a) => join(ROOT_DIR, ...a);
const DIST = p('dist');

// ---------- helpers ----------

const templateCache = new Map();
function render(name, vars) {
  let tpl = templateCache.get(name);
  if (!tpl) templateCache.set(name, (tpl = readFileSync(p('templates', `${name}.html`), 'utf8')));
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in vars)) throw new Error(`Template "${name}" needs {{${k}}}`);
    return vars[k];
  });
}

const fmt = (iso, opts) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const dateLong = (d) => fmt(d, { month: 'long', day: 'numeric', year: 'numeric' });
const dateShort = (d) => fmt(d, { month: 'short', day: 'numeric', year: 'numeric' });
const countLabel = (n) => `${n} ${n === 1 ? 'note' : 'notes'}`;

function write(rel, contents) {
  const file = join(DIST, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, contents);
}

// ---------- load ----------

function loadSite() {
  const site = JSON.parse(readFileSync(p('site.json'), 'utf8'));
  site.url = site.url.replace(/\/+$/, '');
  site.basePath = new URL(site.url).pathname.replace(/\/?$/, '/');
  return site;
}

function loadPosts(site, { drafts }) {
  const dir = p('content');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')) : [];
  const errors = [];
  const posts = [];
  for (const file of files) {
    const slug = file.replace(/\.md$/, '');
    try {
      const { data, body } = parseFrontMatter(readFileSync(join(dir, file), 'utf8'));
      if (!data.title) throw new Error('missing "title:"');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date || ''))) throw new Error('"date:" must look like 2026-11-24');
      if (!site.topics[data.topic]) throw new Error(`"topic:" must be one of: ${Object.keys(site.topics).join(', ')}`);
      if (data.draft === true && !drafts) continue;
      const html = renderMarkdown(body, { root: '' });
      posts.push({
        slug, body, html,
        title: data.title,
        dek: data.dek || '',
        description: data.description || data.dek || site.description,
        date: String(data.date),
        topic: data.topic,
        draft: data.draft === true,
        minutes: Math.max(1, Math.ceil(textOf(html).split(/\s+/).filter(Boolean).length / 220)),
        path: `posts/${slug}.html`,
      });
    } catch (e) {
      errors.push(`content/${file}: ${e.message}`);
    }
  }
  if (errors.length) throw new Error(`Fix these posts:\n  ${errors.join('\n  ')}`);
  posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  return posts;
}

// ---------- build ----------

export function build({ drafts = false } = {}) {
  const site = loadSite();
  const posts = loadPosts(site, { drafts });
  const topicKeys = Object.keys(site.topics);
  const year = new Date().getFullYear();

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  if (existsSync(p('static'))) cpSync(p('static'), DIST, { recursive: true });

  const nav = (root, current) => {
    const link = (href, label, key) => `<a href="${href}"${current === key ? ' aria-current="page"' : ''}>${label}</a>`;
    return [
      link(root || './', 'Writing', 'home'),
      ...topicKeys.map((k) => link(`${root}${k}/`, escapeHtml(site.topics[k].name), k)),
    ].join('');
  };

  const page = ({ rel, root, title, description, content, topic = '', bodyClass = '', current = '', ogType = 'website', absRoot }) => {
    const r = absRoot ?? root;
    write(rel, render('base', {
      pageTitle: escapeHtml(title ? `${title} — ${site.title}` : `${site.title} — ${site.description.replace(/\.$/, '')}`),
      description: escapeAttr(description || site.description),
      canonical: `${site.url}/${rel === 'index.html' ? '' : rel.replace(/index\.html$/, '')}`,
      ogType, siteTitle: escapeHtml(site.title), root: r, home: r || './',
      nav: nav(r, current), content, topic, bodyClass, year, email: escapeAttr(site.email),
    }));
  };

  const draftFlag = (post) => (post.draft ? ' <span class="draft-flag">Draft</span>' : '');
  const item = (post, root) => render('post-item', {
    topicKey: post.topic, href: `${root}${post.path}`, glyph: glyph(post.slug, post.topic),
    topicName: escapeHtml(site.topics[post.topic].name), date: post.date, dateShort: dateShort(post.date),
    minutes: post.minutes, title: escapeHtml(post.title), dek: escapeHtml(post.dek), draftFlag: draftFlag(post),
  });
  const list = (ps, root) => (ps.length ? ps.map((x) => item(x, root)).join('') : '        <li class="empty">First notes coming soon.</li>\n');

  // Homepage
  page({
    rel: 'index.html', root: '', current: 'home', bodyClass: 'is-home',
    description: site.description,
    content: render('index', {
      location: escapeHtml(site.location), heroTitle: escapeHtml(site.hero.title), heroLede: escapeHtml(site.hero.lede),
      heroArt: heroArt(),
      topicCards: topicKeys.map((k) => render('topic-card', {
        topicKey: k, href: `${k}/`, art: glyph(`topic-${k}`, k, 360, 140),
        topicName: escapeHtml(site.topics[k].name), blurb: escapeHtml(site.topics[k].blurb),
        count: countLabel(posts.filter((x) => x.topic === k).length),
      })).join(''),
      count: countLabel(posts.length), items: list(posts, ''),
    }),
  });

  // Topic pages
  for (const k of topicKeys) {
    const ps = posts.filter((x) => x.topic === k);
    page({
      rel: `${k}/index.html`, root: '../', current: k, topic: k, bodyClass: 'is-topic',
      title: site.topics[k].name, description: site.topics[k].blurb,
      content: render('topic', {
        topicKey: k, topicName: escapeHtml(site.topics[k].name), blurb: escapeHtml(site.topics[k].blurb),
        banner: glyph(`topic-${k}`, k, 900, 120), count: countLabel(ps.length), items: list(ps, '../'),
      }),
    });
  }

  // Posts
  posts.forEach((post, i) => {
    const newer = posts[i - 1], older = posts[i + 1];
    const navLink = (x, label, cls) => (x
      ? `<a class="${cls}" href="../${x.path}"><span>${label}</span><strong>${escapeHtml(x.title)}</strong></a>`
      : '<span></span>');
    const siblings = posts.filter((x) => x.topic === post.topic && x !== post && x !== newer && x !== older).slice(0, 2);
    const more = siblings.length
      ? `      <section class="more" aria-labelledby="more"><div class="section-title"><h2 id="more">More in ${escapeHtml(site.topics[post.topic].name)}</h2><span></span></div><ol class="post-list">\n${siblings.map((x) => item(x, '../')).join('')}      </ol></section>\n`
      : '';
    page({
      rel: post.path, root: '../', topic: post.topic, bodyClass: 'is-post', ogType: 'article',
      title: post.title, description: post.description,
      content: render('post', {
        topicKey: post.topic, topicName: escapeHtml(site.topics[post.topic].name), title: escapeHtml(post.title),
        dek: escapeHtml(post.dek), date: post.date, dateLong: dateLong(post.date), minutes: post.minutes,
        draftFlag: draftFlag(post), banner: glyph(post.slug, post.topic, 900, 120),
        body: renderMarkdown(post.body, { root: '../' }),
        postNav: navLink(older, '← Older', 'prev') + navLink(newer, 'Newer →', 'next'), more,
        home: '../', siteTitle: escapeHtml(site.title), root: '../',
      }),
    });
  });

  // 404 (needs absolute paths: it can be served from any URL depth)
  page({
    rel: '404.html', root: site.basePath, absRoot: site.basePath, title: 'Not found',
    content: render('404', { home: site.basePath }),
  });

  // RSS, sitemap
  const abs = (rel) => `${site.url}/${rel}`;
  const rfc822 = (d) => new Date(`${d}T12:00:00Z`).toUTCString();
  write('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeHtml(site.title)}</title>
  <link>${site.url}/</link>
  <description>${escapeHtml(site.description)}</description>
  <language>en</language>
  <atom:link href="${abs('rss.xml')}" rel="self" type="application/rss+xml"/>
${posts.filter((x) => !x.draft).map((x) => `  <item>
    <title>${escapeHtml(x.title)}</title>
    <link>${abs(x.path)}</link>
    <guid isPermaLink="true">${abs(x.path)}</guid>
    <pubDate>${rfc822(x.date)}</pubDate>
    <category>${escapeHtml(site.topics[x.topic].name)}</category>
    <description>${escapeHtml(x.description)}</description>
    <content:encoded><![CDATA[${renderMarkdown(x.body, { root: `${site.url}/` }).replace(/\]\]>/g, ']]]]><![CDATA[>')}]]></content:encoded>
  </item>`).join('\n')}
</channel>
</rss>
`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...topicKeys.map((k) => `${k}/`), ...posts.filter((x) => !x.draft).map((x) => x.path)].map((rel) => `  <url><loc>${abs(rel)}</loc></url>`).join('\n')}
</urlset>
`);
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\n`);

  return { posts: posts.length };
}

// ---------- new post ----------

function newPost(args) {
  const site = loadSite();
  const words = [...args];
  const ti = words.indexOf('--topic');
  const topic = ti >= 0 ? words.splice(ti, 2)[1] : Object.keys(site.topics)[0];
  const title = words.join(' ').trim();
  if (!site.topics[topic]) throw new Error(`Unknown topic "${topic}". Use one of: ${Object.keys(site.topics).join(', ')}`);
  if (!title) throw new Error('Usage: node build.mjs new "Post title" [--topic ai]');
  const file = p('content', `${slugify(title)}.md`);
  if (existsSync(file)) throw new Error(`${file} already exists`);
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `---\ntitle: ${title}\ndek: \ndate: ${date}\ntopic: ${topic}\ndraft: true\n---\n\nStart writing here.\n`);
  console.log(`Created ${file.replace(ROOT_DIR + '/', '')}\nIt's a draft: delete the "draft: true" line when you're ready to publish.`);
}

// ---------- dev server ----------

function serve() {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.txt': 'text/plain', '.js': 'text/javascript', '.json': 'application/json' };
  const rebuild = () => {
    try { const r = build({ drafts: true }); console.log(`Built ${r.posts} posts (drafts included)`); }
    catch (e) { console.error(`\nBuild failed: ${e.message}`); }
  };
  rebuild();
  let timer;
  for (const target of ['content', 'templates', 'static', 'lib', 'site.json']) {
    if (!existsSync(p(target))) continue;
    watch(p(target), { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(rebuild, 80); });
  }
  http.createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(DIST, path);
    if (!file.startsWith(DIST) || !existsSync(file)) {
      res.writeHead(404, { 'content-type': 'text/html' });
      return res.end(existsSync(join(DIST, '404.html')) ? readFileSync(join(DIST, '404.html')) : 'Not found');
    }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  }).listen(4000, () => console.log('Preview: http://localhost:4000   (Ctrl+C to stop)'));
}

// ---------- cli ----------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === 'new') newPost(rest);
    else if (cmd === '--serve') serve();
    else {
      const r = build({ drafts: cmd === '--drafts' });
      console.log(`Built ${r.posts} posts into dist/`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
