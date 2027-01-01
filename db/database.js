const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'gestalt_mind.sqlite');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS topics (
    slug TEXT PRIMARY KEY,
    name_zh TEXT NOT NULL,
    name_en TEXT NOT NULL,
    description TEXT NOT NULL,
    accent TEXT NOT NULL DEFAULT '#67e8f9',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK(type IN ('newsletter', 'episode', 'protocol')),
    issue_code TEXT NOT NULL,
    title_zh TEXT NOT NULL,
    title_en TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL,
    personal_note TEXT NOT NULL DEFAULT '',
    body_html TEXT NOT NULL,
    takeaways_json TEXT NOT NULL DEFAULT '[]',
    topic_slug TEXT NOT NULL,
    reading_minutes INTEGER NOT NULL DEFAULT 5,
    published_at TEXT NOT NULL,
    featured INTEGER NOT NULL DEFAULT 0,
    art_motif TEXT NOT NULL DEFAULT 'gestalt_ring',
    art_seed INTEGER NOT NULL DEFAULT 1024,
    video_platform TEXT NOT NULL DEFAULT 'demo',
    video_url TEXT NOT NULL DEFAULT '',
    video_duration TEXT NOT NULL DEFAULT '',
    chapters_json TEXT NOT NULL DEFAULT '[]',
    related_slug TEXT NOT NULL DEFAULT '',
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (topic_slug) REFERENCES topics(slug)
  );

  CREATE INDEX IF NOT EXISTS idx_posts_type_date ON posts(type, published_at DESC);
  CREATE INDEX IF NOT EXISTS idx_posts_topic ON posts(topic_slug);

  CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL DEFAULT 'hero',
    topics_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active',
    token TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_slug TEXT NOT NULL,
    author_name TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (post_slug) REFERENCES posts(slug) ON DELETE CASCADE
  );
`);

function estimateReadingMinutes(htmlOrText) {
  const plain = String(htmlOrText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const cjkChars = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinWords = plain.replace(/[\u4e00-\u9fff]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.ceil((cjkChars / 380) + (latinWords / 200));
  return Math.max(3, Math.min(45, minutes));
}

function slugify(input) {
  const base = String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || ('post-' + Date.now());
}

function parsePostRow(row) {
  if (!row) return null;
  let takeaways = [];
  let chapters = [];
  try { takeaways = JSON.parse(row.takeaways_json || '[]'); } catch (_) {}
  try { chapters = JSON.parse(row.chapters_json || '[]'); } catch (_) {}
  return {
    id: row.id,
    slug: row.slug,
    type: row.type,
    issueCode: row.issue_code,
    titleZh: row.title_zh,
    titleEn: row.title_en,
    summary: row.summary,
    personalNote: row.personal_note,
    bodyHtml: row.body_html,
    takeaways,
    topicSlug: row.topic_slug,
    topicNameZh: row.topic_name_zh || '',
    topicNameEn: row.topic_name_en || '',
    topicAccent: row.topic_accent || '#67e8f9',
    readingMinutes: row.reading_minutes,
    publishedAt: row.published_at,
    featured: Boolean(row.featured),
    artMotif: row.art_motif,
    artSeed: row.art_seed,
    videoPlatform: row.video_platform,
    videoUrl: row.video_url,
    videoDuration: row.video_duration,
    chapters,
    relatedSlug: row.related_slug,
    views: row.views
  };
}

function getSettings() {
  const rows = db.prepare('SELECT key, value FROM site_settings').all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

const ALLOWED_SETTING_KEYS = new Set([
  'creator_email',
  'bilibili_url',
  'xiaohongshu_url',
  'douyin_url',
  'twitter_url',
  'wechat_url',
  'wechat_account',
  'company_name_zh',
  'company_name_en',
  'announcement_text'
]);

function updateSettings(partial = {}) {
  const stmt = db.prepare('INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)');
  for (const [k, rawVal] of Object.entries(partial)) {
    if (!ALLOWED_SETTING_KEYS.has(k)) continue;
    stmt.run(k, String(rawVal ?? '').trim().slice(0, 500));
  }
  return getSettings();
}

function getTopicsWithCounts() {
  return db.prepare(`
    SELECT
      t.slug,
      t.name_zh AS nameZh,
      t.name_en AS nameEn,
      t.description,
      t.accent,
      COUNT(p.id) AS postCount
    FROM topics t
    LEFT JOIN posts p ON p.topic_slug = t.slug
    GROUP BY t.slug
    ORDER BY t.sort_order ASC
  `).all();
}

function getSubscriberCount() {
  const row = db.prepare(`SELECT COUNT(*) AS cnt FROM subscribers WHERE status = 'active'`).get();
  const baseSeedCount = 1280; // baseline community + real SQLite signups
  return {
    realCount: row.cnt,
    displayCount: baseSeedCount + row.cnt
  };
}

function listPosts({ type = 'all', topic = 'all', sort = 'newest', page = 1, pageSize = 8, featuredOnly = false } = {}) {
  const where = [];
  const params = [];

  if (type && type !== 'all') {
    where.push('p.type = ?');
    params.push(type);
  }
  if (topic && topic !== 'all') {
    where.push('p.topic_slug = ?');
    params.push(topic);
  }
  if (featuredOnly) {
    where.push('p.featured = 1');
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  let orderSql = 'ORDER BY p.published_at DESC, p.id DESC';
  if (sort === 'oldest') orderSql = 'ORDER BY p.published_at ASC, p.id ASC';
  if (sort === 'popular') orderSql = 'ORDER BY p.views DESC, p.published_at DESC';

  const countRow = db.prepare(`SELECT COUNT(*) AS total FROM posts p ${whereSql}`).get(...params);
  const total = countRow ? countRow.total : 0;

  const safePageSize = Math.max(1, Math.min(50, Number(pageSize) || 8));
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const offset = (safePage - 1) * safePageSize;

  const rows = db.prepare(`
    SELECT
      p.*,
      t.name_zh AS topic_name_zh,
      t.name_en AS topic_name_en,
      t.accent AS topic_accent
    FROM posts p
    LEFT JOIN topics t ON t.slug = p.topic_slug
    ${whereSql}
    ${orderSql}
    LIMIT ? OFFSET ?
  `).all(...params, safePageSize, offset);

  const items = rows.map(r => {
    const parsed = parsePostRow(r);
    delete parsed.bodyHtml; // Keep list payload snappy
    return parsed;
  });

  return {
    items,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages
  };
}

function getPostBySlug(slug, { incrementView = false } = {}) {
  if (incrementView) {
    db.prepare('UPDATE posts SET views = views + 1 WHERE slug = ?').run(slug);
  }
  const row = db.prepare(`
    SELECT
      p.*,
      t.name_zh AS topic_name_zh,
      t.name_en AS topic_name_en,
      t.accent AS topic_accent
    FROM posts p
    LEFT JOIN topics t ON t.slug = p.topic_slug
    WHERE p.slug = ?
  `).get(slug);

  if (!row) return null;
  const post = parsePostRow(row);

  // Resolve companion / related post
  let relatedPost = null;
  if (post.relatedSlug) {
    const rel = db.prepare(`
      SELECT p.*, t.name_zh AS topic_name_zh, t.name_en AS topic_name_en, t.accent AS topic_accent
      FROM posts p LEFT JOIN topics t ON t.slug = p.topic_slug
      WHERE p.slug = ?
    `).get(post.relatedSlug);
    if (rel) {
      relatedPost = parsePostRow(rel);
      delete relatedPost.bodyHtml;
    }
  }

  // Resolve neighbors of same type
  const prevRow = db.prepare(`
    SELECT slug, title_zh AS titleZh, issue_code AS issueCode
    FROM posts
    WHERE type = ? AND published_at < ?
    ORDER BY published_at DESC LIMIT 1
  `).get(post.type, post.publishedAt);

  const nextRow = db.prepare(`
    SELECT slug, title_zh AS titleZh, issue_code AS issueCode
    FROM posts
    WHERE type = ? AND published_at > ?
    ORDER BY published_at ASC LIMIT 1
  `).get(post.type, post.publishedAt);

  // Related recommendations in same topic
  const moreInTopic = db.prepare(`
    SELECT p.*, t.name_zh AS topic_name_zh, t.name_en AS topic_name_en, t.accent AS topic_accent
    FROM posts p LEFT JOIN topics t ON t.slug = p.topic_slug
    WHERE p.topic_slug = ? AND p.slug != ?
    ORDER BY p.published_at DESC LIMIT 3
  `).all(post.topicSlug, post.slug).map(r => {
    const item = parsePostRow(r);
    delete item.bodyHtml;
    return item;
  });

  const comments = db.prepare(`
    SELECT id, author_name AS authorName, content, created_at AS createdAt
    FROM comments
    WHERE post_slug = ?
    ORDER BY id DESC
    LIMIT 30
  `).all(slug);

  return {
    ...post,
    relatedPost,
    prevPost: prevRow || null,
    nextPost: nextRow || null,
    moreInTopic,
    comments
  };
}

function searchPosts(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const pattern = `%${q}%`;
  const rows = db.prepare(`
    SELECT
      p.*,
      t.name_zh AS topic_name_zh,
      t.name_en AS topic_name_en,
      t.accent AS topic_accent
    FROM posts p
    LEFT JOIN topics t ON t.slug = p.topic_slug
    WHERE p.title_zh LIKE ?
       OR p.title_en LIKE ?
       OR p.summary LIKE ?
       OR p.personal_note LIKE ?
       OR p.body_html LIKE ?
       OR p.issue_code LIKE ?
       OR t.name_zh LIKE ?
    ORDER BY p.featured DESC, p.published_at DESC
    LIMIT 18
  `).all(pattern, pattern, pattern, pattern, pattern, pattern, pattern);

  return rows.map(r => {
    const item = parsePostRow(r);
    delete item.bodyHtml;
    return item;
  });
}

function upsertPost(payload, existingSlug = null) {
  const type = ['newsletter', 'episode', 'protocol'].includes(payload.type) ? payload.type : 'newsletter';
  const titleZh = String(payload.titleZh || '').trim();
  if (!titleZh) throw new Error('标题不能为空');

  const slug = existingSlug || slugify(payload.slug || payload.titleEn || titleZh);
  const bodyHtml = String(payload.bodyHtml || '<p>暂无正文</p>');
  const readingMinutes = Number(payload.readingMinutes) || estimateReadingMinutes(bodyHtml);
  const publishedAt = String(payload.publishedAt || new Date().toISOString().slice(0, 10));
  const issueCode = String(payload.issueCode || (type === 'episode' ? 'EP.NEW' : type === 'protocol' ? 'TOOL.NEW' : 'VOL.NEW')).trim();
  const titleEn = String(payload.titleEn || '').trim();
  const summary = String(payload.summary || titleZh).trim();
  const personalNote = String(payload.personalNote || '').trim();
  const takeawaysJson = JSON.stringify(Array.isArray(payload.takeaways) ? payload.takeaways : []);
  const topicSlug = String(payload.topicSlug || 'attention');
  const featured = payload.featured ? 1 : 0;
  const artMotif = String(payload.artMotif || 'gestalt_ring');
  const artSeed = Number(payload.artSeed) || Math.floor(Math.random() * 90000 + 1000);
  const videoPlatform = String(payload.videoPlatform || 'demo');
  const videoUrl = String(payload.videoUrl || '').trim();
  const videoDuration = String(payload.videoDuration || '').trim();
  const chaptersJson = JSON.stringify(Array.isArray(payload.chapters) ? payload.chapters : []);
  const relatedSlug = String(payload.relatedSlug || '').trim();

  if (existingSlug) {
    db.prepare(`
      UPDATE posts SET
        type = ?, issue_code = ?, title_zh = ?, title_en = ?, summary = ?, personal_note = ?,
        body_html = ?, takeaways_json = ?, topic_slug = ?, reading_minutes = ?, published_at = ?,
        featured = ?, art_motif = ?, video_platform = ?, video_url = ?, video_duration = ?,
        chapters_json = ?, related_slug = ?
      WHERE slug = ?
    `).run(
      type, issueCode, titleZh, titleEn, summary, personalNote,
      bodyHtml, takeawaysJson, topicSlug, readingMinutes, publishedAt,
      featured, artMotif, videoPlatform, videoUrl, videoDuration,
      chaptersJson, relatedSlug, existingSlug
    );
    return getPostBySlug(existingSlug);
  }

  db.prepare(`
    INSERT INTO posts (
      slug, type, issue_code, title_zh, title_en, summary, personal_note,
      body_html, takeaways_json, topic_slug, reading_minutes, published_at,
      featured, art_motif, art_seed, video_platform, video_url, video_duration,
      chapters_json, related_slug
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug, type, issueCode, titleZh, titleEn, summary, personalNote,
    bodyHtml, takeawaysJson, topicSlug, readingMinutes, publishedAt,
    featured, artMotif, artSeed, videoPlatform, videoUrl, videoDuration,
    chaptersJson, relatedSlug
  );
  return getPostBySlug(slug);
}

function deletePost(slug) {
  const info = db.prepare('DELETE FROM posts WHERE slug = ?').run(slug);
  return info.changes > 0;
}

function subscribeEmail({ email, source = 'hero', topics = [] }) {
  const clean = String(email || '').trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(clean) || clean.length > 254) {
    const err = new Error('请输入有效的电子邮箱地址');
    err.statusCode = 400;
    throw err;
  }

  const existing = db.prepare('SELECT id, status, token FROM subscribers WHERE email = ?').get(clean);
  if (existing) {
    if (existing.status !== 'active') {
      db.prepare(`UPDATE subscribers SET status = 'active', source = ? WHERE id = ?`).run(source, existing.id);
      return { status: 'reactivated', email: clean, subscriberCount: getSubscriberCount().displayCount };
    }
    return { status: 'already_subscribed', email: clean, subscriberCount: getSubscriberCount().displayCount };
  }

  const token = crypto.randomBytes(16).toString('hex');
  db.prepare(`
    INSERT INTO subscribers (email, source, topics_json, status, token)
    VALUES (?, ?, ?, 'active', ?)
  `).run(clean, String(source).slice(0, 40), JSON.stringify(topics), token);

  return {
    status: 'newly_subscribed',
    email: clean,
    subscriberCount: getSubscriberCount().displayCount
  };
}

function listSubscribers() {
  return db.prepare(`
    SELECT id, email, source, status, created_at AS createdAt
    FROM subscribers
    ORDER BY id DESC
    LIMIT 200
  `).all();
}

function addComment(postSlug, { authorName, content }) {
  const author = String(authorName || '匿名读者').trim().slice(0, 32) || '匿名读者';
  const body = String(content || '').trim().slice(0, 600);
  if (!body) {
    const err = new Error('留言内容不能为空');
    err.statusCode = 400;
    throw err;
  }
  const exists = db.prepare('SELECT id FROM posts WHERE slug = ?').get(postSlug);
  if (!exists) {
    const err = new Error('未找到对应文章或视频');
    err.statusCode = 404;
    throw err;
  }
  db.prepare(`INSERT INTO comments (post_slug, author_name, content) VALUES (?, ?, ?)`).run(postSlug, author, body);
  return db.prepare(`
    SELECT id, author_name AS authorName, content, created_at AS createdAt
    FROM comments WHERE post_slug = ? ORDER BY id DESC LIMIT 30
  `).all(postSlug);
}

module.exports = {
  db,
  estimateReadingMinutes,
  getSettings,
  updateSettings,
  getTopicsWithCounts,
  getSubscriberCount,
  listPosts,
  getPostBySlug,
  searchPosts,
  upsertPost,
  deletePost,
  subscribeEmail,
  listSubscribers,
  addComment
};
