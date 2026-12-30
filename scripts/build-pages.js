/**
 * Builds a self-contained static preview bundle into ./dist-pages/ for GitHub Pages
 * so friends/visitors can browse the full interactive site online without a Node server,
 * while strictly omitting private subscriber emails and admin passcodes.
 */
const fs = require('node:fs');
const path = require('node:path');

const {
  getSettings,
  getTopicsWithCounts,
  listPosts,
  getPostBySlug
} = require('../db/database');
const { seedIfEmpty } = require('../db/seed');

seedIfEmpty();

const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const OUT_DIR = path.join(ROOT, 'dist-pages');
const rawBase = process.env.PAGES_BASE !== undefined ? process.env.PAGES_BASE : '/jerrywonder-blog';
const BASE = rawBase === '/' ? '' : rawBase.replace(/\/+$/, '');

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (fs.existsSync(OUT_DIR)) {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
}
copyDirSync(PUBLIC_DIR, OUT_DIR);

// 1. Export sanitized public content snapshot (NO admin_key, NO subscriber emails)
const settings = { ...getSettings() };
delete settings.admin_key;

const topics = getTopicsWithCounts();
const allList = listPosts({ type: 'all', sort: 'newest', page: 1, pageSize: 200 }).items;
const postsFull = {};
for (const item of allList) {
  postsFull[item.slug] = getPostBySlug(item.slug, { incrementView: false });
}

const snapshot = {
  bootstrap: {
    settings,
    topics,
    subscriberCount: 1280,
    realSubscriberCount: 0,
    featuredEpisodes: listPosts({ type: 'episode', sort: 'newest', page: 1, pageSize: 6 }).items,
    latestNewsletters: listPosts({ type: 'newsletter', sort: 'newest', page: 1, pageSize: 5 }).items,
    protocols: listPosts({ type: 'protocol', sort: 'newest', page: 1, pageSize: 6 }).items
  },
  postsList: allList,
  postsMap: postsFull
};

const dataOut = path.join(OUT_DIR, 'data');
fs.mkdirSync(dataOut, { recursive: true });
fs.writeFileSync(path.join(dataOut, 'snapshot.json'), JSON.stringify(snapshot, null, 2), 'utf8');

// 2. Rewrite index.html for GitHub Pages subpath & create 404.html SPA fallback + .nojekyll
let indexHtml = fs.readFileSync(path.join(OUT_DIR, 'index.html'), 'utf8');
const injectScript = `<script>window.__STATIC_MODE__=true;window.__STATIC_BASE__=${JSON.stringify(BASE)};</script>`;

indexHtml = indexHtml
  .replace('href="/favicon.svg"', `href="${BASE}/favicon.svg"`)
  .replace('href="/styles.css"', `href="${BASE}/styles.css"`)
  .replace(/href="\/rss\.xml"/g, `href="${BASE}/rss.xml"`)
  .replace('src="/js/art.js"', `src="${BASE}/js/art.js"`)
  .replace('src="/js/app.js"', `src="${BASE}/js/app.js"`)
  .replace(/href="\/(newsletter|episodes|protocols|about|studio)"/g, `href="${BASE}/$1"`)
  .replace(/href="\/"/g, `href="${BASE || '/'}/"`.replace('//', '/'))
  .replace('</head>', `  ${injectScript}\n</head>`);

fs.writeFileSync(path.join(OUT_DIR, 'index.html'), indexHtml, 'utf8');
fs.writeFileSync(path.join(OUT_DIR, '404.html'), indexHtml, 'utf8');
fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '', 'utf8');

console.log(`[build:pages] Static preview built in dist-pages/ with base "${BASE}" (${allList.length} posts)`);
