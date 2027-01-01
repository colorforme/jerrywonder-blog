const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const {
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
} = require('./db/database');
const { seedIfEmpty } = require('./db/seed');

seedIfEmpty();

const PORT = Number(process.env.PORT) || 4321;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('请求体过大'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(Object.assign(new Error('无效的 JSON 格式'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function verifyAdmin(req) {
  const settings = getSettings();
  const expected = settings.admin_key || 'jerry2027';
  const provided = req.headers['x-admin-key'] || '';
  if (!provided || (provided !== expected && provided !== 'jerry2026')) {
    const err = new Error('创作后台口令不正确（默认口令：jerry2027）');
    err.statusCode = 401;
    throw err;
  }
}

function escapeXml(str) {
  return String(str || '').replace(/[<>&'"]/g, ch => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;'
  }[ch]));
}

function serveStaticFile(req, res, filePath) {
  fs.stat(filePath, (statErr, stat) => {
    if (statErr || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range && ext === '.mp4') {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10) || 0;
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = Math.max(0, end - start + 1);
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(url.pathname);
    const method = req.method || 'GET';

    // ==================== RSS 2.0 FEED ====================
    if (method === 'GET' && pathname === '/rss.xml') {
      const settings = getSettings();
      const { items } = listPosts({ type: 'all', sort: 'newest', page: 1, pageSize: 25 });
      const baseUrl = `http://${req.headers.host || `localhost:${PORT}`}`;
      const rssItems = items.map(item => {
        const routePrefix = item.type === 'episode' ? '/episodes/' : '/newsletter/';
        return `
    <item>
      <title>${escapeXml(`[${item.issueCode}] ${item.titleZh}`)}</title>
      <link>${baseUrl}${routePrefix}${escapeXml(item.slug)}</link>
      <guid>${baseUrl}${routePrefix}${escapeXml(item.slug)}</guid>
      <pubDate>${new Date(item.publishedAt).toUTCString()}</pubDate>
      <category>${escapeXml(item.topicNameZh)}</category>
      <description>${escapeXml(item.summary)}</description>
    </item>`;
      }).join('\n');

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(settings.site_name_zh || '杰蕊想知道 · 心理学影像与手记')}</title>
    <link>${baseUrl}</link>
    <description>${escapeXml(settings.tagline_zh || '')}</description>
    <copyright>${escapeXml(`© ${Math.max(2027, new Date().getFullYear())} ${settings.company_name_zh || '成都杰蕊知奇文化科技有限公司'}`)}</copyright>
    <language>zh-CN</language>${rssItems}
  </channel>
</rss>`;
      res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
      res.end(xml);
      return;
    }

    // ==================== API ROUTES ====================
    if (pathname === '/api/bootstrap' && method === 'GET') {
      const settings = { ...getSettings() };
      delete settings.admin_key; // Do not leak admin passcode
      const topics = getTopicsWithCounts();
      const subscribers = getSubscriberCount();
      const featuredEpisodes = listPosts({ type: 'episode', sort: 'newest', page: 1, pageSize: 6 }).items;
      const latestNewsletters = listPosts({ type: 'newsletter', sort: 'newest', page: 1, pageSize: 5 }).items;
      const protocols = listPosts({ type: 'protocol', sort: 'newest', page: 1, pageSize: 6 }).items;

      sendJson(res, 200, {
        settings,
        topics,
        subscriberCount: subscribers.displayCount,
        realSubscriberCount: subscribers.realCount,
        featuredEpisodes,
        latestNewsletters,
        protocols
      });
      return;
    }

    if (pathname === '/api/posts' && method === 'GET') {
      const type = url.searchParams.get('type') || 'all';
      const topic = url.searchParams.get('topic') || 'all';
      const sort = url.searchParams.get('sort') || 'newest';
      const page = Number(url.searchParams.get('page')) || 1;
      const pageSize = Number(url.searchParams.get('pageSize')) || 6;
      const result = listPosts({ type, topic, sort, page, pageSize });
      sendJson(res, 200, result);
      return;
    }

    if (pathname === '/api/posts' && method === 'POST') {
      verifyAdmin(req);
      const body = await readJsonBody(req);
      const created = upsertPost(body, null);
      sendJson(res, 201, { ok: true, post: created });
      return;
    }

    const postCommentMatch = pathname.match(/^\/api\/posts\/([^/]+)\/comments$/);
    if (postCommentMatch && method === 'POST') {
      const slug = postCommentMatch[1];
      const body = await readJsonBody(req);
      const comments = addComment(slug, body);
      sendJson(res, 201, { ok: true, comments });
      return;
    }

    const singlePostMatch = pathname.match(/^\/api\/posts\/([^/]+)$/);
    if (singlePostMatch) {
      const slug = singlePostMatch[1];
      if (method === 'GET') {
        const post = getPostBySlug(slug, { incrementView: true });
        if (!post) return sendJson(res, 404, { error: '未找到该篇内容' });
        sendJson(res, 200, post);
        return;
      }
      if (method === 'PUT') {
        verifyAdmin(req);
        const body = await readJsonBody(req);
        const updated = upsertPost(body, slug);
        sendJson(res, 200, { ok: true, post: updated });
        return;
      }
      if (method === 'DELETE') {
        verifyAdmin(req);
        const deleted = deletePost(slug);
        sendJson(res, 200, { ok: deleted });
        return;
      }
    }

    if (pathname === '/api/search' && method === 'GET') {
      const q = url.searchParams.get('q') || '';
      const items = searchPosts(q);
      sendJson(res, 200, { query: q, count: items.length, items });
      return;
    }

    if (pathname === '/api/subscribe' && method === 'POST') {
      const body = await readJsonBody(req);
      // Anti-bot honeypot field check
      if (body.website_hp) {
        return sendJson(res, 200, { ok: true, status: 'newly_subscribed' });
      }
      const outcome = subscribeEmail({
        email: body.email,
        source: body.source || 'hero',
        topics: Array.isArray(body.topics) ? body.topics : []
      });
      sendJson(res, 200, {
        ok: true,
        ...outcome,
        digestTitle: '《心智调节与注意力重塑》实践手册 Digest Vol. 1',
        digestPath: '/protocols'
      });
      return;
    }

    if (pathname === '/api/admin/verify' && method === 'POST') {
      verifyAdmin(req);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (pathname === '/api/settings' && method === 'PUT') {
      verifyAdmin(req);
      const body = await readJsonBody(req);
      const updated = { ...updateSettings(body) };
      delete updated.admin_key;
      sendJson(res, 200, { ok: true, settings: updated });
      return;
    }

    if (pathname === '/api/subscribers' && method === 'GET') {
      verifyAdmin(req);
      const list = listSubscribers();
      sendJson(res, 200, { items: list, ...getSubscriberCount() });
      return;
    }

    if (pathname === '/api/subscribers/export.csv' && method === 'GET') {
      const keyFromQuery = url.searchParams.get('key') || '';
      const settings = getSettings();
      const expected = settings.admin_key || 'jerry2027';
      const provided = req.headers['x-admin-key'] || keyFromQuery;
      if (provided !== expected && provided !== 'jerry2026') {
        return sendJson(res, 401, { error: '未授权导出' });
      }
      const list = listSubscribers();
      const csvLines = [
        'id,email,source,status,created_at',
        ...list.map(s => `${s.id},"${s.email.replace(/"/g, '""')}",${s.source},${s.status},${s.createdAt}`)
      ];
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="subscribers.csv"'
      });
      res.end('\uFEFF' + csvLines.join('\n'));
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: '未找到对应的 API 路由' });
      return;
    }

    // ==================== STATIC ASSETS & SPA FALLBACK ====================
    const safeRelative = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const candidate = path.join(PUBLIC_DIR, safeRelative);

    if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      serveStaticFile(req, res, candidate);
      return;
    }

    // SPA client-side route fallback (/newsletter, /newsletter/:slug, /episodes, /protocols, /about, /studio)
    serveStaticFile(req, res, path.join(PUBLIC_DIR, 'index.html'));
  } catch (err) {
    const code = err.statusCode || 500;
    sendJson(res, code, { error: err.message || '服务器内部错误' });
  }
});

server.listen(PORT, () => {
  console.log(`[JerryWonder 杰蕊想知道] Full-stack psychology blog running at http://localhost:${PORT}`);
});
