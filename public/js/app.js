/* ==========================================================================
   GESTALT MIND — Full-Stack Client Router & Interactive Controller
   Implements Huberman Lab Newsletter/Archive/TOC/Search UX + Gestala Art UI
   ========================================================================== */

(function () {
  const BASE_PATH = (window.__STATIC_BASE__ || '').replace(/\/+$/, '');
  const IS_STATIC = Boolean(window.__STATIC_MODE__);
  let staticSnapshotPromise = null;

  function assetUrl(p) {
    if (!p || /^https?:\/\//i.test(p)) return p;
    return `${BASE_PATH}${p.startsWith('/') ? p : '/' + p}`;
  }

  function getLogicalPathname() {
    let p = window.location.pathname || '/';
    if (BASE_PATH && p.startsWith(BASE_PATH)) {
      p = p.slice(BASE_PATH.length) || '/';
    }
    return p.replace(/\/+$/, '') || '/';
  }

  const state = {
    boot: null,
    heroController: null,
    cosmosController: null,
    tocObserver: null,
    demoPlayerTimer: null,
    adminKey: localStorage.getItem('gestalt_admin_key') || '',
    newsletterQuery: {
      topic: 'all',
      sort: 'newest',
      page: 1
    },
    episodeTopic: 'all'
  };

  const mainEl = document.getElementById('appMain');

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function formatDateZh(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}年${String(d.getMonth() + 1).padStart(2, '0')}月${String(d.getDate()).padStart(2, '0')}日`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
  }

  async function staticApi(url, options = {}) {
    if (!staticSnapshotPromise) {
      staticSnapshotPromise = fetch(assetUrl('/data/snapshot.json')).then(r => r.json());
    }
    const snap = await staticSnapshotPromise;
    const u = new URL(url, window.location.origin);
    const p = u.pathname;
    const method = (options.method || 'GET').toUpperCase();

    if (p === '/api/bootstrap') return snap.bootstrap;

    if (p === '/api/posts' && method === 'GET') {
      const type = u.searchParams.get('type') || 'all';
      const topic = u.searchParams.get('topic') || 'all';
      const sort = u.searchParams.get('sort') || 'newest';
      const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
      const pageSize = Math.max(1, Number(u.searchParams.get('pageSize')) || 6);

      let list = snap.postsList.slice();
      if (type !== 'all') list = list.filter(x => x.type === type);
      if (topic !== 'all') list = list.filter(x => x.topicSlug === topic);
      if (sort === 'oldest') list.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
      else if (sort === 'popular') list.sort((a, b) => (b.views || 0) - (a.views || 0));
      else list.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

      const total = list.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(totalPages, page);
      const items = list.slice((safePage - 1) * pageSize, safePage * pageSize);
      return { items, total, page: safePage, pageSize, totalPages };
    }

    const commentMatch = p.match(/^\/api\/posts\/([^/]+)\/comments$/);
    if (commentMatch && method === 'POST') {
      const slug = decodeURIComponent(commentMatch[1]);
      const body = JSON.parse(options.body || '{}');
      const key = `jw_static_comments_${slug}`;
      const extra = JSON.parse(localStorage.getItem(key) || '[]');
      extra.unshift({
        id: Date.now(),
        authorName: (body.authorName || '访客读者').slice(0, 32),
        content: String(body.content || '').slice(0, 600),
        createdAt: new Date().toISOString().slice(0, 10)
      });
      localStorage.setItem(key, JSON.stringify(extra));
      const baseComments = (snap.postsMap[slug] && snap.postsMap[slug].comments) || [];
      return { ok: true, comments: [...extra, ...baseComments] };
    }

    const singleMatch = p.match(/^\/api\/posts\/([^/]+)$/);
    if (singleMatch && method === 'GET') {
      const slug = decodeURIComponent(singleMatch[1]);
      const found = snap.postsMap[slug];
      if (!found) throw new Error('未找到该篇内容');
      const extra = JSON.parse(localStorage.getItem(`jw_static_comments_${slug}`) || '[]');
      return { ...found, comments: [...extra, ...(found.comments || [])] };
    }

    if (p === '/api/search') {
      const q = (u.searchParams.get('q') || '').trim().toLowerCase();
      const items = !q ? [] : snap.postsList.filter(x =>
        [x.titleZh, x.titleEn, x.summary, x.personalNote, x.topicNameZh, x.issueCode]
          .some(v => String(v || '').toLowerCase().includes(q))
      );
      return { query: q, count: items.length, items };
    }

    if (p === '/api/subscribe' && method === 'POST') {
      const body = JSON.parse(options.body || '{}');
      return {
        ok: true,
        status: 'newly_subscribed',
        email: body.email || '',
        subscriberCount: (snap.bootstrap.subscriberCount || 1280) + 1,
        digestTitle: '《心智调节与注意力重塑》实践手册 Vol. 1（在线预览）'
      };
    }

    throw new Error('在线静态预览模式下请克隆仓库在本地运行 npm start 使用创作后台');
  }

  async function api(url, options = {}) {
    if (IS_STATIC) return staticApi(url, options);
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.adminKey) headers['x-admin-key'] = state.adminKey;
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
    return data;
  }

  /* ==================== NAVIGATION & ROUTER ==================== */
  function navigate(path, { replace = false } = {}) {
    const fullPath = `${BASE_PATH}${path.startsWith('/') ? path : '/' + path}`;
    if (replace) history.replaceState(null, '', fullPath);
    else history.pushState(null, '', fullPath);
    renderRoute().then(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }

  function cleanupViewEffects() {
    if (state.heroController) {
      state.heroController.destroy();
      state.heroController = null;
    }
    if (state.cosmosController) {
      state.cosmosController.destroy();
      state.cosmosController = null;
    }
    if (state.tocObserver) {
      state.tocObserver.disconnect();
      state.tocObserver = null;
    }
    if (state.demoPlayerTimer) {
      clearInterval(state.demoPlayerTimer);
      state.demoPlayerTimer = null;
    }
  }

  function updateActiveNav(pathname) {
    document.querySelectorAll('.nav-links .nav-item').forEach(link => {
      const target = link.getAttribute('data-nav');
      const isActive =
        (target === '/' && pathname === '/') ||
        (target !== '/' && pathname.startsWith(target));
      link.classList.toggle('active', isActive);
    });
  }

  function paintAllMotifCanvases(root = document) {
    root.querySelectorAll('canvas[data-motif]').forEach(cv => {
      const motif = cv.getAttribute('data-motif') || 'gestalt_ring';
      const seed = Number(cv.getAttribute('data-seed')) || 1024;
      window.GestaltArt.renderMotifCanvas(cv, motif, seed);
    });
  }

  /* ==================== MONOCHROME SOCIAL & VIDEO CHANNEL ICON BAR ==================== */
  function renderSocialIconBarHtml(settings = {}, extraClass = '') {
    const bili = esc(settings.bilibili_url || 'https://space.bilibili.com/');
    const xhs = esc(settings.xiaohongshu_url || 'https://www.xiaohongshu.com/');
    const douyin = esc(settings.douyin_url || 'https://www.douyin.com/');
    const twitter = esc(settings.twitter_url || 'https://x.com/');
    const wxUrl = esc(settings.wechat_url || '#wechat');
    const wxAccount = esc(settings.wechat_account || '杰蕊想知道');

    return `
      <div class="social-icon-bar ${extraClass}" aria-label="全网视频与社交频道">
        <a data-social="bilibili" class="social-icon-link" href="${bili}" target="_blank" rel="noopener" title="Bilibili 哔哩哔哩" aria-label="Bilibili 哔哩哔哩">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor">
            <path d="M17.813 4.653h.854c1.51.054 2.769.578 3.773 1.574 1.004.995 1.524 2.249 1.56 3.76v7.36c-.036 1.51-.556 2.769-1.56 3.773s-2.262 1.524-3.773 1.56H5.333c-1.51-.036-2.769-.556-3.773-1.56S.036 18.858 0 17.347v-7.36c.036-1.511.556-2.765 1.56-3.76 1.004-.996 2.262-1.52 3.773-1.574h.774l-1.174-1.12a1.234 1.234 0 0 1-.373-.906c0-.356.124-.658.373-.907l.027-.027c.267-.249.573-.373.92-.373.347 0 .653.124.92.373L9.653 4.44c.071.071.134.142.187.213h4.267a.836.836 0 0 1 .16-.213l2.853-2.747c.267-.249.573-.373.92-.373.347 0 .662.151.929.4.267.249.391.551.391.907 0 .355-.124.657-.373.906zM5.333 7.24c-.746.018-1.373.276-1.88.773-.506.498-.769 1.13-.786 1.894v7.52c.017.764.28 1.395.786 1.893.507.498 1.134.756 1.88.773h13.334c.746-.017 1.373-.275 1.88-.773.506-.498.769-1.129.786-1.893v-7.52c-.017-.765-.28-1.396-.786-1.894-.507-.497-1.134-.755-1.88-.773zM8 11.107c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c0-.373.129-.689.386-.947.258-.257.574-.386.947-.386zm8 0c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c.017-.391.15-.711.4-.96.249-.249.56-.373.933-.373z"/>
          </svg>
        </a>
        <a data-social="xiaohongshu" class="social-icon-link" href="${xhs}" target="_blank" rel="noopener" title="小红书 RED" aria-label="小红书">
          <svg viewBox="0 0 24 24" width="19" height="19">
            <rect x="1.5" y="2.8" width="21" height="18.4" rx="4.6" fill="currentColor"/>
            <text x="12" y="14.7" text-anchor="middle" fill="#060606" font-size="6.8" font-weight="900" font-family="PingFang SC, Hiragino Sans GB, Microsoft YaHei, sans-serif" letter-spacing="-0.3">小红书</text>
          </svg>
        </a>
        <a data-social="douyin" class="social-icon-link" href="${douyin}" target="_blank" rel="noopener" title="抖音 Douyin" aria-label="抖音">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/>
          </svg>
        </a>
        <a data-social="twitter" class="social-icon-link" href="${twitter}" target="_blank" rel="noopener" title="推特 X (Twitter)" aria-label="X Twitter">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
          </svg>
        </a>
        <a data-social="wechat" class="social-icon-link" href="${wxUrl}" title="微信公众号：${wxAccount}" aria-label="微信公众号">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
            <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.032zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"/>
          </svg>
        </a>
      </div>
    `;
  }

  function syncSocialLinks(root = document, settings = (state.boot && state.boot.settings) || {}) {
    const map = {
      bilibili: settings.bilibili_url || 'https://space.bilibili.com/',
      xiaohongshu: settings.xiaohongshu_url || 'https://www.xiaohongshu.com/',
      douyin: settings.douyin_url || 'https://www.douyin.com/',
      twitter: settings.twitter_url || 'https://x.com/'
    };
    Object.entries(map).forEach(([key, url]) => {
      root.querySelectorAll(`[data-social="${key}"]`).forEach(el => {
        el.href = url;
      });
    });

    const wxUrl = String(settings.wechat_url || '#wechat').trim();
    const wxName = String(settings.wechat_account || '杰蕊想知道').trim();
    root.querySelectorAll('[data-social="wechat"]').forEach(el => {
      el.title = `微信公众号：${wxName}`;
      if (wxUrl && wxUrl !== '#wechat' && /^https?:\/\//i.test(wxUrl)) {
        el.href = wxUrl;
        el.target = '_blank';
        el.rel = 'noopener';
        el.onclick = null;
      } else {
        el.href = '#wechat';
        el.removeAttribute('target');
        el.onclick = e => {
          e.preventDefault();
          showToast(`✦ 微信公众号：微信搜索「${wxName}」即可关注`);
        };
      }
    });
  }

  /* ==================== SUBSCRIBE FORM HANDLER (Huberman Kit Logic) ==================== */
  function renderKitSubscribeForm(source, buttonText = '立即订阅 · Get Access', placeholder = '输入常用邮箱，订阅每期心理学长文手记') {
    return `
      <form class="kit-form js-subscribe-form" data-source="${esc(source)}" autocomplete="on">
        <input type="text" name="website_hp" class="hp-field" tabindex="-1" autocomplete="off" />
        <input type="email" name="email" required maxlength="254" placeholder="${esc(placeholder)}" />
        <button type="submit" class="btn-primary">${esc(buttonText)}</button>
      </form>
    `;
  }

  function bindSubscribeForms(root = document) {
    root.querySelectorAll('.js-subscribe-form').forEach(form => {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const emailInput = form.querySelector('input[name="email"]');
        const hpInput = form.querySelector('input[name="website_hp"]');
        const btn = form.querySelector('button[type="submit"]');
        const source = form.getAttribute('data-source') || 'hero';
        const origLabel = btn.textContent;

        try {
          btn.disabled = true;
          btn.textContent = '提交中...';
          const result = await api('/api/subscribe', {
            method: 'POST',
            body: JSON.stringify({
              email: emailInput.value.trim(),
              source,
              website_hp: hpInput ? hpInput.value : ''
            })
          });

          if (state.boot) state.boot.subscriberCount = result.subscriberCount;
          document.querySelectorAll('.js-sub-count').forEach(el => {
            el.textContent = result.subscriberCount.toLocaleString();
          });

          emailInput.value = '';
          if (result.status === 'already_subscribed') {
            showToast(`✓ ${result.email} 已在订阅列表中，可直接前往「实践工具」查看手册 Vol.1`);
          } else {
            showToast(`✦ 订阅成功！已为你解锁 ${result.digestTitle}`);
          }
        } catch (err) {
          showToast(`⚠ ${err.message}`);
        } finally {
          btn.disabled = false;
          btn.textContent = origLabel;
        }
      });
    });
  }

  /* ==================== VIDEO STAGE RENDERER (Real Embed or Interactive Demo) ==================== */
  function buildVideoEmbedHtml(post) {
    const platform = post.videoPlatform || 'demo';
    const rawUrl = (post.videoUrl || '').trim();

    if (platform === 'bilibili' && rawUrl) {
      const bvMatch = rawUrl.match(/(BV[0-9A-Za-z]+)/);
      const src = bvMatch
        ? `https://player.bilibili.com/player.html?bvid=${bvMatch[1]}&high_quality=1&danmaku=0&autoplay=0`
        : rawUrl;
      return `<iframe src="${esc(src)}" allowfullscreen sandbox="allow-scripts allow-same-origin allow-presentation"></iframe>`;
    }

    if (platform === 'youtube' && rawUrl) {
      const ytMatch = rawUrl.match(/(?:v=|youtu\.be\/|embed\/)([0-9A-Za-z_-]{11})/);
      const src = ytMatch ? `https://www.youtube.com/embed/${ytMatch[1]}` : rawUrl;
      return `<iframe src="${esc(src)}" allowfullscreen></iframe>`;
    }

    if (platform === 'mp4' && rawUrl) {
      return `<video src="${esc(rawUrl)}" controls playsinline></video>`;
    }

    // Interactive Generative Neuro-Cinema Preview Player (when no external BV/YouTube URL is set yet)
    return `
      <canvas id="theaterCanvas" data-motif="${esc(post.artMotif)}" data-seed="${Number(post.artSeed)}"></canvas>
      <div class="demo-player-overlay">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
          <span class="eyebrow">${esc(post.issueCode)} · ${esc(post.topicNameZh || '心理学影像')}</span>
          <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-muted)">可在「后台」填入 B站 BV号 / YouTube 链接无缝切换真机播放器</span>
        </div>

        <button id="demoPlayToggle" type="button" class="demo-play-btn" aria-label="播放演示">▶</button>

        <div style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px">
            <span id="demoChapterLabel" style="color:#fff;font-weight:500">${esc((post.chapters && post.chapters[0] && post.chapters[0].label) || post.titleZh)}</span>
            <span id="demoClock" style="font-family:var(--font-mono);font-size:12px;color:var(--cyan)">00:00 / ${esc(post.videoDuration || '15:00')}</span>
          </div>
          <div style="height:4px;border-radius:999px;background:rgba(255,255,255,0.16);overflow:hidden">
            <div id="demoProgress" style="width:8%;height:100%;background:linear-gradient(90deg,var(--cyan),var(--indigo));transition:width 0.25s ease"></div>
          </div>
        </div>
      </div>
    `;
  }

  function bindInteractiveTheater(post) {
    const cv = document.getElementById('theaterCanvas');
    const playBtn = document.getElementById('demoPlayToggle');
    const clockEl = document.getElementById('demoClock');
    const progEl = document.getElementById('demoProgress');
    const chapLabelEl = document.getElementById('demoChapterLabel');
    const chips = document.querySelectorAll('.js-chapter-chip');

    const totalParts = (post.videoDuration || '15:00').split(':').map(Number);
    const totalSec = (totalParts[0] || 15) * 60 + (totalParts[1] || 0);
    let currentSec = 0;
    let playing = false;
    let phase = 0;

    function fmtSec(s) {
      const m = Math.floor(s / 60);
      const r = Math.floor(s % 60);
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function syncUi() {
      if (clockEl) clockEl.textContent = `${fmtSec(currentSec)} / ${post.videoDuration || '15:00'}`;
      if (progEl) progEl.style.width = `${Math.min(100, Math.max(3, (currentSec / totalSec) * 100))}%`;
      if (Array.isArray(post.chapters) && post.chapters.length) {
        let activeIdx = 0;
        post.chapters.forEach((c, idx) => {
          if (currentSec >= (c.sec || 0)) activeIdx = idx;
        });
        if (chapLabelEl && post.chapters[activeIdx]) {
          chapLabelEl.textContent = post.chapters[activeIdx].label;
        }
        chips.forEach((chip, idx) => chip.classList.toggle('active', idx === activeIdx));
      }
    }

    if (playBtn && cv) {
      playBtn.addEventListener('click', () => {
        playing = !playing;
        playBtn.textContent = playing ? '❚❚' : '▶';
        if (playing) {
          state.demoPlayerTimer = setInterval(() => {
            currentSec = (currentSec + 1) % totalSec;
            phase += 0.14;
            window.GestaltArt.renderMotifCanvas(cv, post.artMotif, post.artSeed, phase);
            syncUi();
          }, 260);
        } else if (state.demoPlayerTimer) {
          clearInterval(state.demoPlayerTimer);
          state.demoPlayerTimer = null;
        }
      });
    }

    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        currentSec = Number(chip.getAttribute('data-sec')) || 0;
        phase += 0.6;
        if (cv) window.GestaltArt.renderMotifCanvas(cv, post.artMotif, post.artSeed, phase);
        syncUi();
      });
    });

    syncUi();
  }

  /* ==================== VIEW 1: HOME (Gestala Art × Huberman Structure) ==================== */
  function renderHomeView() {
    const { settings, subscriberCount, featuredEpisodes, latestNewsletters, topics } = state.boot;
    const leadEpisode = featuredEpisodes[0];

    mainEl.innerHTML = `
      <div class="page-stack">
        <!-- 1. Gestala Pure Obsidian Hero + Iridescent Plasma / Cool-Silver ASCII Cortex -->
        <section class="hero-frame">
          <div>
            <span class="eyebrow">JERRYWONDER · 杰蕊想知道 · PSYCHOLOGY &amp; NEUROSCIENCE</span>
            <h1 class="gradient-h1">${esc(settings.tagline_en || 'JerryWonder')}</h1>
            <div class="hero-sub-zh">${esc(settings.tagline_zh || '杰蕊想知道 · 在神经科学与自我觉察的交界处，重建内心的秩序')}</div>
            <p class="hero-desc">
              欢迎来到 <strong>「杰蕊想知道」（JerryWonder）</strong>。我是 <strong>${esc(settings.creator_name || '杰蕊 · Jerry')}</strong>，这里汇集了我的<strong>心理学深度视频专栏</strong>与<strong>深夜个人感悟手记</strong>——把神经科学、格式塔知觉与真实的内心独白放在同一个空间里。
            </p>
            ${renderKitSubscribeForm('home_hero')}
            <div class="hero-footnote">
              加入 <strong class="js-sub-count" style="color:#fff">${subscriberCount.toLocaleString()}</strong>+ 位心智探索者 · 订阅即免费解锁《杰蕊想知道 · 心智实践手册 Vol. 1》
            </div>
            <div style="display:flex;gap:12px;margin-top:20px;flex-wrap:wrap;align-items:center">
              <button type="button" class="btn-ghost" data-goto="/episodes">观看影像专栏 ↗</button>
              <button type="button" class="btn-ghost" data-goto="/newsletter">浏览全部手记归档 (${latestNewsletters.length}+)</button>
              <div class="channel-strip-pill">
                <span class="channel-strip-label">视频频道</span>
                ${renderSocialIconBarHtml(settings, 'inline')}
              </div>
            </div>
          </div>

          <div class="hero-art-box" title="移动鼠标激活大脑皮层点描神经元波动">
            <canvas id="heroPlasmaCanvas"></canvas>
            <video id="heroIntroVideo" src="${assetUrl('/media/jerry-intro.mp4')}" loop muted playsinline preload="none" hidden></video>
            <div class="art-mode-bar">
              <button type="button" class="art-mode-btn active" data-artmode="trajectory">点描脑皮层</button>
              <button type="button" class="art-mode-btn" data-artmode="gestalt">格式塔脑环</button>
              <button type="button" class="art-mode-btn" data-artmode="ascii">字符脑图</button>
              <button type="button" class="art-mode-btn" data-artmode="intro_video">▶ 6s片头</button>
            </div>
          </div>
        </section>

        <!-- 2. Gestala Asymmetric Bilingual Mission Split -->
        <section class="mission-split">
          <div>
            <h2 class="section-title-light">
              Our Philosophy
              <span class="section-title-sub">为什么做这个心理学角落</span>
            </h2>
          </div>
          <div class="mission-copy">
            <p>
              短视频平台擅长制造三秒钟的情绪刺激，但真正的心理理解与自我接纳，需要更安静的上下文：一段完整的机制推演、一份可随时复用的神经调节清单，以及创作者褪去外壳后的真实感悟。
            </p>
            <p class="en-para">
              Combining rigorous behavioral neuroscience protocols with intimate personal essays—bridging objective brain mechanisms and subjective lived experience, without algorithm noise.
            </p>
          </div>
        </section>

        <!-- 3. Featured Psychology Video Showreel Theater -->
        ${leadEpisode ? `
        <section>
          <div class="section-bar">
            <div>
              <span class="eyebrow">FEATURED EPISODE · 主打心理学影像</span>
              <h2 class="section-title-light" style="margin-top:6px">${esc(leadEpisode.titleZh)}</h2>
            </div>
            <button type="button" class="btn-ghost" data-goto="/episodes/${esc(leadEpisode.slug)}">进入单集详情与手记 ↗</button>
          </div>

          <div class="glass-card theater-shell">
            <div class="video-stage">
              ${buildVideoEmbedHtml(leadEpisode)}
            </div>
            ${leadEpisode.chapters && leadEpisode.chapters.length ? `
              <div class="chapter-strip">
                ${leadEpisode.chapters.map((ch, idx) => `
                  <button type="button" class="chapter-chip js-chapter-chip ${idx === 0 ? 'active' : ''}" data-sec="${Number(ch.sec) || 0}">
                    <span class="t">${esc(ch.time)}</span>
                    <span>${esc(ch.label)}</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </section>
        ` : ''}

        <!-- 4. Gestala 3-Card Horizontal Scroll-Snap Video Carousel -->
        <section>
          <div class="section-bar">
            <div>
              <h2 class="section-title-light">
                Episodes & Visual Essays
                <span class="section-title-sub">心理学影像专栏 · 左右滑动浏览</span>
              </h2>
            </div>
            <div class="carousel-controls">
              <button type="button" id="carouselPrev" class="orb-nav-btn" aria-label="上一组"><span class="orb-nav-inner">←</span></button>
              <button type="button" id="carouselNext" class="orb-nav-btn" aria-label="下一组"><span class="orb-nav-inner">→</span></button>
            </div>
          </div>

          <div id="episodeCarousel" class="carousel-track">
            ${featuredEpisodes.map(ep => `
              <article class="glass-card interactive episode-card" data-goto="/episodes/${esc(ep.slug)}">
                <div>
                  <div class="card-thumb">
                    <canvas data-motif="${esc(ep.artMotif)}" data-seed="${Number(ep.artSeed)}"></canvas>
                    <span class="thumb-badge">${esc(ep.issueCode)}</span>
                    <span class="thumb-dur">${esc(ep.videoDuration || '14:00')}</span>
                  </div>
                  <div class="card-meta-row" style="margin-top:12px">
                    <span>${esc(ep.publishedAt)}</span>
                    <span style="color:var(--cyan)">${esc(ep.topicNameZh)}</span>
                  </div>
                  <h3 class="card-title-zh" style="margin-top:8px">${esc(ep.titleZh)}</h3>
                  <div class="card-title-en">${esc(ep.titleEn)}</div>
                </div>
                <p class="card-summary">${esc(ep.summary)}</p>
              </article>
            `).join('')}
          </div>
        </section>

        <!-- 5. Huberman-Style Latest Newsletter & Personal Reflections Archive Preview -->
        <section>
          <div class="section-bar">
            <div>
              <h2 class="section-title-light">
                JerryWonder Newsletter
                <span class="section-title-sub">杰蕊想知道 · 近期心理通讯与个人感悟手记</span>
              </h2>
            </div>
            <button type="button" class="btn-ghost" data-goto="/newsletter">查看全部归档与课题筛选 →</button>
          </div>

          <div class="archive-list" style="border-top:1px solid var(--border-hairline)">
            ${latestNewsletters.map(item => renderArchiveRowHtml(item)).join('')}
          </div>
        </section>

        <!-- 6. Topic Matrix -->
        <section>
          <div class="section-bar">
            <h2 class="section-title-light">
              Core Topics
              <span class="section-title-sub">按心理学课题探索</span>
            </h2>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:16px">
            ${topics.map(t => `
              <div class="glass-card interactive" style="padding:20px;cursor:pointer" data-topic-jump="${esc(t.slug)}">
                <div style="font-family:var(--font-mono);font-size:11px;color:${esc(t.accent)}">${esc(t.nameEn)} · ${t.postCount} 篇</div>
                <h3 style="font-size:18px;font-weight:500;margin:8px 0;color:#fff">${esc(t.nameZh)}</h3>
                <p style="font-size:13px;color:var(--text-muted);line-height:1.6">${esc(t.description)}</p>
              </div>
            `).join('')}
          </div>
        </section>

        <!-- 7. Huberman Bottom Subscribe CTA -->
        ${renderBottomCtaHtml('home_footer')}
      </div>
    `;

    // Mount Hero Interactive ASCII Cortex Sculpture & 6s Original Intro Video Switcher
    const heroCanvas = document.getElementById('heroPlasmaCanvas');
    const heroVideo = document.getElementById('heroIntroVideo');
    state.heroController = window.GestaltArt.mountHeroSculpture(heroCanvas);
    document.querySelectorAll('[data-artmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-artmode]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const nextMode = btn.getAttribute('data-artmode');
        if (nextMode === 'intro_video') {
          if (heroCanvas) heroCanvas.hidden = true;
          if (heroVideo) {
            heroVideo.hidden = false;
            heroVideo.currentTime = 0;
            heroVideo.play().catch(() => {});
          }
        } else {
          if (heroVideo) {
            heroVideo.pause();
            heroVideo.hidden = true;
          }
          if (heroCanvas) heroCanvas.hidden = false;
          state.heroController.setMode(nextMode);
        }
      });
    });

    // Carousel scroll controls
    const track = document.getElementById('episodeCarousel');
    const prevBtn = document.getElementById('carouselPrev');
    const nextBtn = document.getElementById('carouselNext');
    if (track && prevBtn && nextBtn) {
      prevBtn.addEventListener('click', () => track.scrollBy({ left: -380, behavior: 'smooth' }));
      nextBtn.addEventListener('click', () => track.scrollBy({ left: 380, behavior: 'smooth' }));
    }

    if (leadEpisode) bindInteractiveTheater(leadEpisode);
    paintAllMotifCanvases(mainEl);
    syncSocialLinks(mainEl, settings);
    bindSubscribeForms(mainEl);
    bindInternalJumps(mainEl);
  }

  function renderArchiveRowHtml(item) {
    const targetPath = item.type === 'episode'
      ? `/episodes/${item.slug}`
      : item.type === 'protocol'
        ? `/protocols/${item.slug}`
        : `/newsletter/${item.slug}`;

    return `
      <div class="archive-row" data-goto="${esc(targetPath)}">
        <div class="archive-date">${esc(formatDateZh(item.publishedAt))}</div>
        <div class="archive-main">
          <h3>${esc(item.titleZh)}</h3>
          <p>${esc(item.personalNote || item.summary)}</p>
        </div>
        <div class="archive-badges">
          <span class="topic-tag-mini">${esc(item.topicNameZh || item.issueCode)}</span>
          <span>${Number(item.readingMinutes) || 5} min read</span>
        </div>
        <div class="archive-arrow">→</div>
      </div>
    `;
  }

  function renderBottomCtaHtml(source) {
    const count = state.boot ? state.boot.subscriberCount : 1280;
    return `
      <section class="cta-banner">
        <div style="max-width:500px">
          <span class="eyebrow">JERRYWONDER DIGEST · 杰蕊想知道心理通讯</span>
          <h2 style="font-size:26px;font-weight:400;margin-top:8px;color:#fff">订阅「杰蕊想知道 · JerryWonder」每期深度手记</h2>
          <p style="font-size:14px;color:var(--text-secondary);margin-top:8px">
            加入 <strong class="js-sub-count">${count.toLocaleString()}</strong>+ 位读者。无广告噪音，每月 2–4 封浓缩神经科学工具与个人深度感悟的信件。
          </p>
        </div>
        <div style="flex:1;min-width:280px;max-width:460px">
          ${renderKitSubscribeForm(source, '免费订阅 Subscribe', '输入你的电子邮箱 Email Address')}
        </div>
      </section>
    `;
  }

  /* ==================== VIEW 2: NEWSLETTER ARCHIVE (Exact Huberman /newsletter Logic) ==================== */
  async function renderNewsletterArchiveView() {
    const urlParams = new URLSearchParams(window.location.search);
    state.newsletterQuery.topic = urlParams.get('topic') || state.newsletterQuery.topic || 'all';
    state.newsletterQuery.sort = urlParams.get('sort') || state.newsletterQuery.sort || 'newest';
    state.newsletterQuery.page = Number(urlParams.get('page')) || 1;

    const { topics, subscriberCount } = state.boot;
    const data = await api(`/api/posts?type=newsletter&topic=${encodeURIComponent(state.newsletterQuery.topic)}&sort=${encodeURIComponent(state.newsletterQuery.sort)}&page=${state.newsletterQuery.page}&pageSize=4`);

    mainEl.innerHTML = `
      <div class="page-stack">
        <!-- Huberman-Style Dedicated Dark Hero -->
        <section class="hero-frame" style="grid-template-columns:1fr;text-align:left;padding:44px 42px">
          <div style="max-width:720px">
            <span class="eyebrow">MIND NETWORK NEWSLETTER · 心理通讯专栏</span>
            <h1 class="gradient-h1" style="margin-top:12px">订阅《杰蕊想知道 · 心智通讯》</h1>
            <p class="hero-desc" style="margin:16px 0 24px">
              加入 <strong class="js-sub-count" style="color:#fff">${subscriberCount.toLocaleString()}</strong>+ 位订阅者，定期获取关于注意力、情绪神经调节、依恋关系与真实内心手记的深度长文。
            </p>
            ${renderKitSubscribeForm('newsletter_hero', '立即订阅 · Get Access')}
            <p class="hero-footnote" style="font-style:italic;margin-top:12px">
              * 订阅后还可随时查阅《心智实践手册 Digest Vol. 1》——包含 15 分钟 NSDR、生理性叹息与认知重评四步卡。
            </p>
          </div>
        </section>

        <!-- Huberman Archive List + Topic Filter + Date Sort + Pagination -->
        <section>
          <div class="section-bar">
            <div>
              <h2 class="section-title-light">
                Newsletter Archive
                <span class="section-title-sub">全部手记归档 · 共 ${data.total} 期</span>
              </h2>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:12.5px;color:var(--text-muted)">排序方式 Sort by</span>
              <select id="archiveSortSelect" class="sort-select">
                <option value="newest" ${state.newsletterQuery.sort === 'newest' ? 'selected' : ''}>发布日期：最新优先 (Newest first)</option>
                <option value="oldest" ${state.newsletterQuery.sort === 'oldest' ? 'selected' : ''}>发布日期：最早优先 (Oldest first)</option>
                <option value="popular" ${state.newsletterQuery.sort === 'popular' ? 'selected' : ''}>阅读热度优先 (Most viewed)</option>
              </select>
            </div>
          </div>

          <div class="filter-toolbar">
            <div class="topic-pills">
              <button type="button" class="topic-pill ${state.newsletterQuery.topic === 'all' ? 'active' : ''}" data-filter-topic="all">全部课题</button>
              ${topics.map(t => `
                <button type="button" class="topic-pill ${state.newsletterQuery.topic === t.slug ? 'active' : ''}" data-filter-topic="${esc(t.slug)}">
                  ${esc(t.nameZh)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="archive-list">
            ${data.items.length
              ? data.items.map(item => renderArchiveRowHtml(item)).join('')
              : `<div style="padding:48px 12px;text-align:center;color:var(--text-muted)">该课题下暂无手记，可在右上角「后台」新增发布。</div>`
            }
          </div>

          <!-- Numbered Pagination -->
          ${data.totalPages > 1 ? `
            <div class="pagination-bar">
              <button type="button" class="page-btn" data-page="${data.page - 1}" ${data.page <= 1 ? 'disabled' : ''}>← 上一页</button>
              ${Array.from({ length: data.totalPages }, (_, idx) => idx + 1).map(p => `
                <button type="button" class="page-btn ${p === data.page ? 'active' : ''}" data-page="${p}">${p}</button>
              `).join('')}
              <button type="button" class="page-btn" data-page="${data.page + 1}" ${data.page >= data.totalPages ? 'disabled' : ''}>下一页 →</button>
            </div>
          ` : ''}
        </section>

        ${renderBottomCtaHtml('newsletter_footer')}
      </div>
    `;

    function syncNewsletterUrlAndReload() {
      const qs = new URLSearchParams();
      if (state.newsletterQuery.topic !== 'all') qs.set('topic', state.newsletterQuery.topic);
      if (state.newsletterQuery.sort !== 'newest') qs.set('sort', state.newsletterQuery.sort);
      if (state.newsletterQuery.page > 1) qs.set('page', String(state.newsletterQuery.page));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      navigate(`/newsletter${suffix}`, { replace: true });
    }

    document.getElementById('archiveSortSelect').addEventListener('change', e => {
      state.newsletterQuery.sort = e.target.value;
      state.newsletterQuery.page = 1;
      syncNewsletterUrlAndReload();
    });

    mainEl.querySelectorAll('[data-filter-topic]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.newsletterQuery.topic = btn.getAttribute('data-filter-topic');
        state.newsletterQuery.page = 1;
        syncNewsletterUrlAndReload();
      });
    });

    mainEl.querySelectorAll('[data-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextP = Number(btn.getAttribute('data-page'));
        if (nextP >= 1 && nextP <= data.totalPages) {
          state.newsletterQuery.page = nextP;
          syncNewsletterUrlAndReload();
        }
      });
    });

    bindSubscribeForms(mainEl);
    bindInternalJumps(mainEl);
  }

  /* ==================== VIEW 3: ARTICLE / PROTOCOL DETAIL (Huberman 2-Col Sticky TOC) ==================== */
  async function renderArticleDetailView(slug, categoryLabel = '心理通讯 Newsletter', backPath = '/newsletter') {
    let post;
    try {
      post = await api(`/api/posts/${encodeURIComponent(slug)}`);
    } catch (_) {
      mainEl.innerHTML = `<div class="page-stack"><div class="glass-card" style="padding:40px;text-align:center">未找到该篇手记。<br/><br/><button class="btn-primary" data-goto="${backPath}">返回列表</button></div></div>`;
      bindInternalJumps(mainEl);
      return;
    }

    mainEl.innerHTML = `
      <div class="page-stack" style="gap:44px">
        <article>
          <!-- Semantic Breadcrumb -->
          <nav class="breadcrumb" aria-label="面包屑导航">
            <a href="${esc(backPath)}" data-goto="${esc(backPath)}">${esc(categoryLabel)}</a>
            <span>›</span>
            <span style="color:var(--text-secondary)">${esc(post.issueCode)}</span>
          </nav>

          <header class="article-header">
            <span class="eyebrow">${esc(post.issueCode)} · ${esc(post.topicNameZh || '心智探索')}</span>
            <h1 class="article-title">${esc(post.titleZh)}</h1>
            ${post.titleEn ? `<div class="article-title-en">${esc(post.titleEn)}</div>` : ''}

            <div class="article-meta-bar">
              <span>${esc(formatDateZh(post.publishedAt))}</span>
              <span class="meta-sep">|</span>
              <span>⏱ ${Number(post.readingMinutes) || 5} min read</span>
              <span class="meta-sep">|</span>
              <span style="color:var(--cyan)">#${esc(post.topicNameZh || post.topicSlug)}</span>
              <span class="meta-sep">|</span>
              <span>👁 ${Number(post.views).toLocaleString()} 次阅读</span>
            </div>
          </header>

          <!-- Huberman 2-Column Reading Layout: Left Sticky Subscribe + Auto H2 TOC | Right Rich Body -->
          <div class="reading-grid">
            <aside class="reading-sidebar">
              <!-- 1. Compact Inline Subscribe Card -->
              <div class="glass-card sidebar-box">
                <h4>订阅定期心理手记</h4>
                <p>每当新长文或实践清单发布时直接发送至你的邮箱。</p>
                <form class="sidebar-form js-subscribe-form" data-source="article_sidebar">
                  <input type="text" name="website_hp" class="hp-field" tabindex="-1" autocomplete="off" />
                  <input type="email" name="email" required placeholder="输入你的邮箱 Email" />
                  <button type="submit" class="btn-cyan" style="height:36px;width:100%">订阅 Subscribe</button>
                </form>
              </div>

              <!-- 2. Auto-Generated H2 Table of Contents -->
              <div id="tocContainer" class="glass-card sidebar-box">
                <div class="toc-title">目录导览 · CONTENTS</div>
                <ul id="tocList" class="toc-list"></ul>
              </div>

              <!-- 3. Companion Video / Related Entry -->
              ${post.relatedPost ? `
                <div class="glass-card interactive sidebar-box" style="cursor:pointer" data-goto="${post.relatedPost.type === 'episode' ? '/episodes/' + esc(post.relatedPost.slug) : '/newsletter/' + esc(post.relatedPost.slug)}">
                  <div class="toc-title" style="color:var(--cyan)">${post.relatedPost.type === 'episode' ? '▶ 配套心理学影像' : '✦ 关联延伸阅读'}</div>
                  <div class="card-thumb" style="margin-bottom:10px">
                    <canvas data-motif="${esc(post.relatedPost.artMotif)}" data-seed="${Number(post.relatedPost.artSeed)}"></canvas>
                    <span class="thumb-badge">${esc(post.relatedPost.issueCode)}</span>
                  </div>
                  <div style="font-size:13.5px;font-weight:500;color:#fff;line-height:1.45">${esc(post.relatedPost.titleZh)}</div>
                </div>
              ` : ''}
            </aside>

            <div>
              <!-- Key Takeaways Interactive Checklist -->
              ${post.takeaways && post.takeaways.length ? `
                <div class="glass-card takeaways-card">
                  <h3>Key Takeaways · 核心洞察与可勾选要点</h3>
                  <ul class="takeaways-list">
                    ${post.takeaways.map(tk => `
                      <li>
                        <input type="checkbox" />
                        <span>${esc(tk)}</span>
                      </li>
                    `).join('')}
                  </ul>
                </div>
              ` : ''}

              <!-- Personal Reflection Callout -->
              ${post.personalNote ? `
                <div class="personal-note-banner">
                  <span class="label">PERSONAL REFLECTION · 创作者手记</span>
                  “${esc(post.personalNote)}”
                </div>
              ` : ''}

              <!-- Main Rich Article HTML -->
              <div id="articleBody" class="rich-prose">
                ${post.bodyHtml}
              </div>

              <!-- Prev / Next Navigation -->
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:44px;padding-top:24px;border-top:1px solid var(--border-hairline)">
                <div>
                  ${post.prevPost ? `
                    <div class="glass-card interactive" style="padding:16px;cursor:pointer" data-goto="${backPath}/${esc(post.prevPost.slug)}">
                      <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">← 上一期 · ${esc(post.prevPost.issueCode)}</div>
                      <div style="font-size:14px;color:#fff;margin-top:4px">${esc(post.prevPost.titleZh)}</div>
                    </div>
                  ` : ''}
                </div>
                <div>
                  ${post.nextPost ? `
                    <div class="glass-card interactive" style="padding:16px;cursor:pointer;text-align:right" data-goto="${backPath}/${esc(post.nextPost.slug)}">
                      <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">${esc(post.nextPost.issueCode)} · 下一期 →</div>
                      <div style="font-size:14px;color:#fff;margin-top:4px">${esc(post.nextPost.titleZh)}</div>
                    </div>
                  ` : ''}
                </div>
              </div>

              <!-- Reader Reflections / Comments -->
              ${renderCommentsSectionHtml(post)}
            </div>
          </div>
        </article>

        ${renderBottomCtaHtml('article_footer')}

        <!-- Huberman-inspired Social Proof / Reader Resonance Band -->
        <section>
          <div style="text-align:center;margin-bottom:22px">
            <span class="eyebrow">READER RESONANCE</span>
            <h3 style="font-size:22px;font-weight:300;margin-top:6px">感谢你对内心秩序与心理科学的探索</h3>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">
            <div class="glass-card" style="padding:18px">
              <div style="color:var(--cyan);font-size:13px;margin-bottom:8px">★★★★★ · 订阅读者回信</div>
              <p style="font-size:13.5px;color:var(--text-secondary)">“既有神经科学论文级别的清晰推演，又保留了深夜散步聊天般的真诚个人感悟，每次读完心都会静下来。”</p>
            </div>
            <div class="glass-card" style="padding:18px">
              <div style="color:var(--cyan);font-size:13px;margin-bottom:8px">★★★★★ · 影像观众反馈</div>
              <p style="font-size:13.5px;color:var(--text-secondary)">“左侧目录导览和可勾选的行动清单太实用了，看完视频直接来博客照着做一遍 2 分钟纸面挂起。”</p>
            </div>
            <div class="glass-card" style="padding:18px">
              <div style="color:var(--cyan);font-size:13px;margin-bottom:8px">★★★★★ · 心理学从业者</div>
              <p style="font-size:13.5px;color:var(--text-secondary)">“格式塔与现代认知神经科学的结合非常克制且有审美质感，没有制造焦虑，只有温和而锋利的觉察。”</p>
            </div>
          </div>
        </section>
      </div>
    `;

    // Build Auto-TOC from H2 headings (Huberman Finsweet TOC equivalent)
    buildStickyToc();
    paintAllMotifCanvases(mainEl);
    bindSubscribeForms(mainEl);
    bindCommentForm(post.slug);
    bindInternalJumps(mainEl);
  }

  function buildStickyToc() {
    const bodyEl = document.getElementById('articleBody');
    const tocList = document.getElementById('tocList');
    const tocContainer = document.getElementById('tocContainer');
    if (!bodyEl || !tocList) return;

    const headings = Array.from(bodyEl.querySelectorAll('h2'));
    if (!headings.length) {
      if (tocContainer) tocContainer.hidden = true;
      return;
    }

    tocList.innerHTML = headings.map((h, idx) => {
      const id = `sec-h2-${idx}`;
      h.id = id;
      return `<li><a class="toc-link ${idx === 0 ? 'active' : ''}" data-toc-target="${id}">${esc(h.textContent)}</a></li>`;
    }).join('');

    tocList.querySelectorAll('[data-toc-target]').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        const target = document.getElementById(link.getAttribute('data-toc-target'));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    state.tocObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          tocList.querySelectorAll('.toc-link').forEach(a => {
            a.classList.toggle('active', a.getAttribute('data-toc-target') === id);
          });
        }
      });
    }, { rootMargin: '-95px 0px -68% 0px', threshold: 0.1 });

    headings.forEach(h => state.tocObserver.observe(h));
  }

  function renderCommentsSectionHtml(post) {
    const list = post.comments || [];
    return `
      <section style="margin-top:44px;padding-top:28px;border-top:1px solid var(--border-hairline)">
        <h3 style="font-size:19px;font-weight:400;margin-bottom:16px">读者共鸣与感悟记录 (<span id="commentCount">${list.length}</span>)</h3>
        <form id="commentForm" class="glass-card" style="padding:18px;display:flex;flex-direction:column;gap:10px;margin-bottom:20px">
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <input id="commentAuthor" class="field-input" style="max-width:220px" placeholder="你的称呼（选填）" maxlength="32" />
            <span style="font-size:12px;color:var(--text-muted);align-self:center">写下读完这篇后的个人投射或当下感受</span>
          </div>
          <textarea id="commentContent" class="field-textarea" style="min-height:82px" required maxlength="600" placeholder="此刻我想到的是……"></textarea>
          <div style="display:flex;justify-content:flex-end">
            <button type="submit" class="btn-primary" style="height:36px">留下感悟回响</button>
          </div>
        </form>

        <div id="commentsList" style="display:flex;flex-direction:column;gap:12px">
          ${renderCommentCardsHtml(list)}
        </div>
      </section>
    `;
  }

  function renderCommentCardsHtml(list) {
    if (!list.length) {
      return `<div style="font-size:13.5px;color:var(--text-muted)">还没有留言，来写下第一条共鸣吧。</div>`;
    }
    return list.map(c => `
      <div class="glass-card" style="padding:14px 18px">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:6px">
          <strong style="color:var(--cyan)">${esc(c.authorName)}</strong>
          <span style="font-family:var(--font-mono)">${esc(c.createdAt)}</span>
        </div>
        <p style="font-size:14px;color:var(--text-secondary);line-height:1.65">${esc(c.content)}</p>
      </div>
    `).join('');
  }

  function bindCommentForm(slug) {
    const form = document.getElementById('commentForm');
    if (!form) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const authorEl = document.getElementById('commentAuthor');
      const contentEl = document.getElementById('commentContent');
      try {
        const res = await api(`/api/posts/${encodeURIComponent(slug)}/comments`, {
          method: 'POST',
          body: JSON.stringify({
            authorName: authorEl.value.trim(),
            content: contentEl.value.trim()
          })
        });
        contentEl.value = '';
        document.getElementById('commentsList').innerHTML = renderCommentCardsHtml(res.comments);
        document.getElementById('commentCount').textContent = String(res.comments.length);
        showToast('✦ 你的感悟已记录');
      } catch (err) {
        showToast(`⚠ ${err.message}`);
      }
    });
  }

  /* ==================== VIEW 4 & 5: EPISODES LIBRARY & VIDEO THEATER ==================== */
  async function renderEpisodesListView() {
    const { topics } = state.boot;
    const data = await api(`/api/posts?type=episode&topic=${encodeURIComponent(state.episodeTopic)}&sort=newest&page=1&pageSize=24`);

    mainEl.innerHTML = `
      <div class="page-stack">
        <section>
          <span class="eyebrow">PSYCHOLOGY VIDEO SERIES · 心理学影像库</span>
          <h1 class="gradient-h1" style="margin-top:10px">影像专栏 · Episodes</h1>
          <p class="hero-desc" style="margin-bottom:22px">
            每期视频均配有<strong>关键时间点导览</strong>、<strong>可勾选核心要点</strong>与<strong>配套深度文字手记</strong>。支持 B站 / YouTube / 原生高清播放。
          </p>

          <div class="filter-toolbar" style="margin-bottom:24px">
            <div class="topic-pills">
              <button type="button" class="topic-pill ${state.episodeTopic === 'all' ? 'active' : ''}" data-ep-topic="all">全部影像</button>
              ${topics.map(t => `
                <button type="button" class="topic-pill ${state.episodeTopic === t.slug ? 'active' : ''}" data-ep-topic="${esc(t.slug)}">${esc(t.nameZh)}</button>
              `).join('')}
            </div>
            <div class="channel-strip-pill">
              <span class="channel-strip-label">全网视频频道</span>
              ${renderSocialIconBarHtml(state.boot.settings, 'inline')}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:22px">
            ${data.items.map(ep => `
              <article class="glass-card interactive episode-card" data-goto="/episodes/${esc(ep.slug)}">
                <div>
                  <div class="card-thumb">
                    <canvas data-motif="${esc(ep.artMotif)}" data-seed="${Number(ep.artSeed)}"></canvas>
                    <span class="thumb-badge">${esc(ep.issueCode)}</span>
                    <span class="thumb-dur">▶ ${esc(ep.videoDuration || '15:00')}</span>
                  </div>
                  <div class="card-meta-row" style="margin-top:12px">
                    <span>${esc(ep.publishedAt)}</span>
                    <span style="color:var(--cyan)">${esc(ep.topicNameZh)}</span>
                  </div>
                  <h3 class="card-title-zh" style="margin-top:8px">${esc(ep.titleZh)}</h3>
                  <div class="card-title-en">${esc(ep.titleEn)}</div>
                </div>
                <p class="card-summary">${esc(ep.summary)}</p>
              </article>
            `).join('')}
          </div>
        </section>

        ${renderBottomCtaHtml('episodes_footer')}
      </div>
    `;

    mainEl.querySelectorAll('[data-ep-topic]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.episodeTopic = btn.getAttribute('data-ep-topic');
        renderEpisodesListView();
      });
    });

    paintAllMotifCanvases(mainEl);
    syncSocialLinks(mainEl, state.boot.settings);
    bindSubscribeForms(mainEl);
    bindInternalJumps(mainEl);
  }

  async function renderEpisodeDetailView(slug) {
    let post;
    try {
      post = await api(`/api/posts/${encodeURIComponent(slug)}`);
    } catch (_) {
      mainEl.innerHTML = `<div class="page-stack"><div class="glass-card" style="padding:40px;text-align:center">未找到该期视频。<br/><br/><button class="btn-primary" data-goto="/episodes">返回影像专栏</button></div></div>`;
      bindInternalJumps(mainEl);
      return;
    }

    mainEl.innerHTML = `
      <div class="page-stack" style="gap:40px">
        <div>
          <nav class="breadcrumb">
            <a href="/episodes" data-goto="/episodes">影像专栏 Episodes</a>
            <span>›</span>
            <span>${esc(post.issueCode)}</span>
          </nav>

          <h1 class="article-title">${esc(post.titleZh)}</h1>
          <div class="article-title-en">${esc(post.titleEn)}</div>
          <div class="article-meta-bar" style="margin-bottom:22px">
            <span>${esc(formatDateZh(post.publishedAt))}</span>
            <span class="meta-sep">|</span>
            <span>▶ 时长 ${esc(post.videoDuration || '15:00')}</span>
            <span class="meta-sep">|</span>
            <span style="color:var(--cyan)">#${esc(post.topicNameZh)}</span>
            <span class="meta-sep">|</span>
            <span>👁 ${Number(post.views).toLocaleString()} 次观看</span>
          </div>

          <div class="glass-card theater-shell">
            <div class="video-stage">
              ${buildVideoEmbedHtml(post)}
            </div>
            ${post.chapters && post.chapters.length ? `
              <div class="chapter-strip">
                ${post.chapters.map((ch, idx) => `
                  <button type="button" class="chapter-chip js-chapter-chip ${idx === 0 ? 'active' : ''}" data-sec="${Number(ch.sec) || 0}">
                    <span class="t">${esc(ch.time)}</span>
                    <span>${esc(ch.label)}</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="reading-grid">
          <aside class="reading-sidebar">
            ${post.relatedPost ? `
              <div class="glass-card interactive sidebar-box" style="cursor:pointer;border-color:rgba(103,232,249,0.35)" data-goto="/newsletter/${esc(post.relatedPost.slug)}">
                <div class="toc-title" style="color:var(--cyan)">✦ 配套深度文字手记</div>
                <div style="font-size:15px;font-weight:500;color:#fff;line-height:1.45;margin-bottom:8px">${esc(post.relatedPost.titleZh)}</div>
                <p style="margin-bottom:0">点击阅读完整文献推演与文字版操作步骤 →</p>
              </div>
            ` : ''}

            <div class="glass-card sidebar-box">
              <h4>订阅更新提醒</h4>
              <p>新视频与配套文字协议发布时第一时间通知你。</p>
              <form class="sidebar-form js-subscribe-form" data-source="episode_sidebar">
                <input type="text" name="website_hp" class="hp-field" tabindex="-1" autocomplete="off" />
                <input type="email" name="email" required placeholder="输入你的邮箱 Email" />
                <button type="submit" class="btn-cyan" style="height:36px;width:100%">订阅 Subscribe</button>
              </form>
            </div>
          </aside>

          <div>
            ${post.takeaways && post.takeaways.length ? `
              <div class="glass-card takeaways-card">
                <h3>Episode Highlights · 本期核心要点</h3>
                <ul class="takeaways-list">
                  ${post.takeaways.map(tk => `<li><input type="checkbox" /><span>${esc(tk)}</span></li>`).join('')}
                </ul>
              </div>
            ` : ''}

            ${post.personalNote ? `
              <div class="personal-note-banner">
                <span class="label">CREATOR'S NOTE · 幕后个人感悟</span>
                “${esc(post.personalNote)}”
              </div>
            ` : ''}

            <div class="rich-prose">${post.bodyHtml}</div>

            ${renderCommentsSectionHtml(post)}
          </div>
        </div>
      </div>
    `;

    paintAllMotifCanvases(mainEl);
    bindInteractiveTheater(post);
    bindSubscribeForms(mainEl);
    bindCommentForm(post.slug);
    bindInternalJumps(mainEl);
  }

  /* ==================== VIEW 6: PROTOCOLS DIGEST VOL. 1 ==================== */
  async function renderProtocolsView() {
    const data = await api('/api/posts?type=protocol&sort=newest&page=1&pageSize=20');
    mainEl.innerHTML = `
      <div class="page-stack">
        <section>
          <span class="eyebrow">MIND NETWORK DIGEST VOL. 1 · 核心实践手册</span>
          <h1 class="gradient-h1" style="margin-top:10px">心理学与神经调节工具箱</h1>
          <p class="hero-desc" style="margin-bottom:28px">
            对标 Huberman Lab 的 <em>Neural Network Digest</em>：把散落在各期视频与长文里的可操作练习，提炼成随时可查阅、可跟练的标准化步骤卡。
          </p>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:22px">
            ${data.items.map(item => `
              <article class="glass-card interactive" style="padding:22px;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:16px" data-goto="/protocols/${esc(item.slug)}">
                <div>
                  <div class="card-thumb" style="margin-bottom:14px">
                    <canvas data-motif="${esc(item.artMotif)}" data-seed="${Number(item.artSeed)}"></canvas>
                    <span class="thumb-badge">${esc(item.issueCode)}</span>
                  </div>
                  <h3 style="font-size:19px;font-weight:500;color:#fff;line-height:1.4">${esc(item.titleZh)}</h3>
                  <div class="card-title-en">${esc(item.titleEn)}</div>
                  <p style="font-size:14px;color:var(--text-secondary);margin-top:10px;line-height:1.65">${esc(item.summary)}</p>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:12px;color:var(--cyan)">
                  <span>⏱ ${item.readingMinutes} min 指南</span>
                  <span>打开步骤卡 →</span>
                </div>
              </article>
            `).join('')}
          </div>
        </section>

        ${renderBottomCtaHtml('protocols_footer')}
      </div>
    `;
    paintAllMotifCanvases(mainEl);
    bindSubscribeForms(mainEl);
    bindInternalJumps(mainEl);
  }

  /* ==================== VIEW 7: ABOUT PAGE ==================== */
  function renderAboutView() {
    const { settings } = state.boot;
    mainEl.innerHTML = `
      <div class="page-stack">
        <section class="hero-frame about-hero-grid">
          <div style="display:flex;flex-direction:column;gap:18px;justify-content:space-between">
            <div class="about-profile-top">
              <figure class="about-portrait-frame" title="杰蕊 · Jerry">
                <img src="${assetUrl('/media/jerry-portrait.jpg')}" alt="${esc(settings.creator_name || '杰蕊 · Jerry')}" loading="eager" />
              </figure>
              <div style="min-width:0;flex:1">
                <span class="eyebrow">JERRYWONDER · 杰蕊想知道 · ABOUT ME</span>
                <h1 class="gradient-h1" style="margin-top:10px">${esc(settings.creator_name || '杰蕊 · Jerry')}</h1>
                <div class="hero-sub-zh" style="font-size:17px;margin-top:8px">${esc(settings.creator_role || '「杰蕊想知道 · JerryWonder」主理人 / 心理学视频创作者')}</div>
                <p class="hero-desc" style="margin:14px 0 0">
                  <strong>「杰蕊想知道」（JerryWonder）</strong>是我持续深耕的心理学自媒体频道与个人精神角落。我着迷于两件事的交汇点：一边是<strong>现代认知神经科学与格式塔知觉理论</strong>的精密秩序，另一边是作为一个普通人在深夜剪辑台前、在亲密关系与自我怀疑里经历的<strong>真实褶皱</strong>。
                </p>
              </div>
            </div>

            <p class="hero-desc" style="margin:0;padding-top:14px;border-top:1px solid var(--border-subtle)">
              建立这个独立网站，是为了给那些不适合被压缩成短视频快餐的深度心理机制推演、完整的文献索引、以及只写给同频读者的个人感悟，留一个纯粹、沉静且长久生长的空间。
            </p>
          </div>

          <div class="about-cosmos-col">
            <figure class="about-cosmos-frame" title="移动鼠标感受视界引力透镜与暗海涌动">
              <img src="${assetUrl('/media/jerry-cosmos.jpg')}" alt="Inner Horizon · 潜意识与心智宇宙" loading="eager" />
              <canvas id="aboutCosmosCanvas" aria-hidden="true"></canvas>
              <figcaption class="about-cosmos-caption">
                <span>EVENT HORIZON · 内心视界</span>
                <span style="opacity:0.75">向内探索心智的引力场</span>
              </figcaption>
            </figure>

            <div class="glass-card" style="padding:18px 20px;display:flex;flex-direction:column;gap:5px">
              <div class="eyebrow" style="font-size:10.5px;margin-bottom:2px">CHANNEL &amp; OPERATING ENTITY · 频道与出品主体</div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
                <div style="font-size:14px;font-weight:500;color:#ffffff">杰蕊想知道 · JerryWonder</div>
                <a href="mailto:${esc(settings.creator_email || 'jerrywonderyou@gmail.com')}" style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary)">${esc(settings.creator_email || 'jerrywonderyou@gmail.com')}</a>
              </div>
              <div style="font-size:13.5px;color:var(--text-secondary)">${esc(settings.company_name_zh || '成都杰蕊知奇文化科技有限公司')}</div>
              <div style="font-size:12px;color:var(--text-muted)">
                ${esc(settings.company_name_en || 'Chengdu JerryWonder Cultural Technology Co., Ltd.')}
              </div>
              ${renderSocialIconBarHtml(settings)}
            </div>
          </div>
        </section>

        ${renderBottomCtaHtml('about_footer')}
      </div>
    `;
    const cosmosCv = document.getElementById('aboutCosmosCanvas');
    if (cosmosCv && window.GestaltArt && window.GestaltArt.mountCosmosFlowCanvas) {
      state.cosmosController = window.GestaltArt.mountCosmosFlowCanvas(
        cosmosCv,
        assetUrl('/media/jerry-cosmos.jpg')
      );
    }
    syncSocialLinks(mainEl, settings);
    bindSubscribeForms(mainEl);
  }

  /* ==================== VIEW 8: CREATOR STUDIO (Real Backend CMS) ==================== */
  async function renderStudioView() {
    if (!state.adminKey) {
      mainEl.innerHTML = `
        <div class="page-stack">
          <section class="glass-card" style="max-width:480px;margin:40px auto;padding:32px">
            <span class="eyebrow">CREATOR STUDIO · 创作后台认证</span>
            <h2 style="font-size:24px;font-weight:400;margin:10px 0 8px">解锁内容发布与订阅管理</h2>
            <p style="font-size:13.5px;color:var(--text-muted);margin-bottom:18px">
              默认初始口令为 <code style="color:var(--cyan)">jerry2027</code>（可在数据库 site_settings 中修改）。
            </p>
            <form id="adminLoginForm" style="display:flex;flex-direction:column;gap:12px">
              <input id="adminKeyInput" type="password" class="field-input" value="jerry2027" placeholder="输入后台口令" required />
              <button type="submit" class="btn-primary">进入创作后台 →</button>
            </form>
          </section>
        </div>
      `;
      document.getElementById('adminLoginForm').addEventListener('submit', async e => {
        e.preventDefault();
        const candidate = document.getElementById('adminKeyInput').value.trim();
        state.adminKey = candidate;
        try {
          await api('/api/admin/verify', { method: 'POST' });
          localStorage.setItem('gestalt_admin_key', candidate);
          showToast('✦ 已进入创作后台');
          renderStudioView();
        } catch (err) {
          state.adminKey = '';
          showToast(`⚠ ${err.message}`);
        }
      });
      return;
    }

    let postsRes, subRes;
    try {
      [postsRes, subRes] = await Promise.all([
        api('/api/posts?type=all&sort=newest&page=1&pageSize=50'),
        api('/api/subscribers')
      ]);
    } catch (_) {
      state.adminKey = '';
      localStorage.removeItem('gestalt_admin_key');
      return renderStudioView();
    }
    const { topics, settings } = state.boot;

    mainEl.innerHTML = `
      <div class="page-stack" style="gap:36px">
        <div class="section-bar" style="margin-bottom:0">
          <div>
            <span class="eyebrow">CREATOR STUDIO · 内容与订阅者管理中心</span>
            <h1 class="section-title-light" style="margin-top:6px">发布新心理学手记 / 影像专栏</h1>
          </div>
          <div style="display:flex;gap:10px">
            <a class="btn-ghost" href="/api/subscribers/export.csv?key=${encodeURIComponent(state.adminKey)}" target="_blank">导出订阅邮箱 CSV (${subRes.realCount})</a>
            <button id="logoutAdminBtn" type="button" class="btn-ghost">锁定后台</button>
          </div>
        </div>

        <!-- Channel URLs & Contact Email Quick Config -->
        <form id="channelSettingsForm" class="glass-card" style="padding:22px 26px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
            <div>
              <span class="eyebrow">CHANNELS &amp; CONTACT · 全网视频频道图标跳转链接与真实邮箱</span>
              <div style="font-size:13px;color:var(--text-muted);margin-top:3px">在此粘贴各平台真实主页 URL 后保存，全站视频频道与页脚图标将立即同步生效</div>
            </div>
            <button type="submit" class="btn-ghost" style="height:36px">保存频道与邮箱配置</button>
          </div>
          <div class="form-grid">
            <div class="field-group">
              <label>联系邮箱 Email</label>
              <input name="creator_email" type="email" class="field-input" value="${esc(settings.creator_email || 'jerrywonderyou@gmail.com')}" required />
            </div>
            <div class="field-group">
              <label>微信公众号名称（点击图标弹出引导）或公众号主页链接</label>
              <input name="wechat_account" class="field-input" value="${esc(settings.wechat_account || '杰蕊想知道')}" placeholder="例如：杰蕊想知道" />
            </div>
            <div class="field-group">
              <label>B站主页链接 Bilibili URL</label>
              <input name="bilibili_url" class="field-input" value="${esc(settings.bilibili_url || 'https://space.bilibili.com/')}" placeholder="https://space.bilibili.com/你的UID" />
            </div>
            <div class="field-group">
              <label>小红书主页链接 Xiaohongshu URL</label>
              <input name="xiaohongshu_url" class="field-input" value="${esc(settings.xiaohongshu_url || 'https://www.xiaohongshu.com/')}" placeholder="https://www.xiaohongshu.com/user/profile/..." />
            </div>
            <div class="field-group">
              <label>抖音主页链接 Douyin URL</label>
              <input name="douyin_url" class="field-input" value="${esc(settings.douyin_url || 'https://www.douyin.com/')}" placeholder="https://www.douyin.com/user/..." />
            </div>
            <div class="field-group">
              <label>推特主页链接 X (Twitter) URL</label>
              <input name="twitter_url" class="field-input" value="${esc(settings.twitter_url || 'https://x.com/')}" placeholder="https://x.com/你的账号" />
            </div>
          </div>
        </form>

        <!-- Publish Form -->
        <form id="publishForm" class="glass-card" style="padding:26px">
          <div class="form-grid">
            <div class="field-group">
              <label>内容类型 Type</label>
              <select name="type" class="field-select">
                <option value="newsletter">心理通讯 / 个人感悟长文 (Newsletter)</option>
                <option value="episode">心理学视频专栏 (Video Episode)</option>
                <option value="protocol">实践工具步骤卡 (Protocol)</option>
              </select>
            </div>
            <div class="field-group">
              <label>所属课题 Topic</label>
              <select name="topicSlug" class="field-select">
                ${topics.map(t => `<option value="${esc(t.slug)}">${esc(t.nameZh)} (${esc(t.nameEn)})</option>`).join('')}
              </select>
            </div>
            <div class="field-group">
              <label>期刊/视频编号 Issue Code</label>
              <input name="issueCode" class="field-input" placeholder="例如 VOL.015 或 EP.019" value="VOL.015" required />
            </div>
            <div class="field-group">
              <label>生成艺术封面母题 Generative Motif</label>
              <select name="artMotif" class="field-select">
                <option value="gestalt_ring">格式塔闭合环 (Gestalt Ring)</option>
                <option value="acoustic">超声聚焦声波 (Neural Acoustic)</option>
                <option value="tractography">神经纤维束成像 (Tractography)</option>
                <option value="synapse">双侧突触镜像 (Bilateral Synapse)</option>
                <option value="phase">昼夜节律波相 (Circadian Phase)</option>
              </select>
            </div>
            <div class="field-group full">
              <label>中文主标题 Title (ZH)</label>
              <input name="titleZh" class="field-input" placeholder="输入文章或视频主标题" required />
            </div>
            <div class="field-group">
              <label>英文副标 Title (EN · Gestala 双语美学)</label>
              <input name="titleEn" class="field-input" placeholder="Optional English Subtitle" />
            </div>
            <div class="field-group">
              <label>自定义 URL 别名 Slug（选填）</label>
              <input name="slug" class="field-input" placeholder="例如 my-new-psychology-note" />
            </div>
            <div class="field-group full">
              <label>核心摘要 Summary</label>
              <input name="summary" class="field-input" placeholder="一句话概括本期心理学机制与看点" required />
            </div>
            <div class="field-group full">
              <label>创作者个人感悟手记 Personal Reflection（将在正文顶部以紫罗兰手记框高亮）</label>
              <input name="personalNote" class="field-input" placeholder="写下一段真诚的幕后独白或当下心绪……" />
            </div>
            <div class="field-group">
              <label>视频平台（仅影像专栏需要）</label>
              <select name="videoPlatform" class="field-select">
                <option value="demo">内置生成艺术交互演示播放器</option>
                <option value="bilibili">Bilibili 哔哩哔哩（填 BV号）</option>
                <option value="youtube">YouTube（填视频链接或 ID）</option>
                <option value="mp4">直链 MP4 视频文件</option>
              </select>
            </div>
            <div class="field-group">
              <label>B站 BV号 / YouTube / MP4 地址 & 时长（用 | 分隔，如 BV1xx411c7mD | 14:20）</label>
              <input name="videoMeta" class="field-input" placeholder="BV1xx411c7mD | 14:20" />
            </div>
            <div class="field-group full">
              <label>核心要点 Key Takeaways（每行一条，详情页自动生成可勾选清单）</label>
              <textarea name="takeawaysRaw" class="field-textarea" style="min-height:84px" placeholder="第一条核心洞察&#10;第二条可执行行动建议"></textarea>
            </div>
            <div class="field-group full">
              <label>正文内容（支持 &lt;h2&gt; 自动提取左侧悬浮目录、&lt;h3&gt;、&lt;p&gt;、&lt;blockquote&gt;、&lt;ul&gt;；若直接写纯文本段落也会自动分段）</label>
              <textarea name="bodyRaw" class="field-textarea" style="min-height:210px" required placeholder="<h2>一、从一个日常瞬间说起</h2>&#10;<p>在这里写下你的心理学观察与个人感悟……</p>&#10;<h2>二、背后的认知与神经机制</h2>&#10;<p>系统会自动提取所有 h2 标题生成左侧跟随目录，并自动测算阅读时长。</p>"></textarea>
            </div>
          </div>
          <div style="margin-top:18px;display:flex;justify-content:flex-end;gap:12px">
            <button type="submit" class="btn-cyan">立即发布到数据库 ✦</button>
          </div>
        </form>

        <!-- Existing Posts Table & Subscribers -->
        <div style="display:grid;grid-template-columns:1.35fr 0.65fr;gap:24px;align-items:start">
          <div class="glass-card" style="padding:22px">
            <h3 style="font-size:17px;font-weight:500;margin-bottom:14px">已发布内容库 (${postsRes.total})</h3>
            <div style="display:flex;flex-direction:column;gap:10px">
              ${postsRes.items.map(p => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid var(--border-subtle)">
                  <div style="min-width:0">
                    <div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">[${esc(p.type.toUpperCase())}] ${esc(p.issueCode)} · ${esc(p.publishedAt)}</div>
                    <div style="font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.titleZh)}</div>
                  </div>
                  <div style="display:flex;gap:8px;flex-shrink:0">
                    <button type="button" class="util-pill" data-goto="${p.type === 'episode' ? '/episodes/' + esc(p.slug) : p.type === 'protocol' ? '/protocols/' + esc(p.slug) : '/newsletter/' + esc(p.slug)}">查看</button>
                    <button type="button" class="util-pill js-del-post" data-del-slug="${esc(p.slug)}" style="color:var(--rose)">删除</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="glass-card" style="padding:22px">
            <h3 style="font-size:17px;font-weight:500;margin-bottom:6px">新增真实订阅邮箱 (${subRes.realCount})</h3>
            <p style="font-size:12px;color:var(--text-muted);margin-bottom:14px">通过站内各处表单实时写入 SQLite</p>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${subRes.items.length
                ? subRes.items.map(s => `
                    <div style="padding:8px 10px;border-radius:6px;background:rgba(255,255,255,0.03);font-size:12.5px">
                      <div style="color:#fff;font-family:var(--font-mono)">${esc(s.email)}</div>
                      <div style="color:var(--text-muted);font-size:11px">来源: ${esc(s.source)} · ${esc(s.createdAt)}</div>
                    </div>
                  `).join('')
                : `<div style="font-size:13px;color:var(--text-muted)">暂无新测试邮箱，可在首页或文章侧栏输入邮箱测试实时入库。</div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('logoutAdminBtn').addEventListener('click', () => {
      state.adminKey = '';
      localStorage.removeItem('gestalt_admin_key');
      renderStudioView();
    });

    const channelSettingsForm = document.getElementById('channelSettingsForm');
    if (channelSettingsForm) {
      channelSettingsForm.addEventListener('submit', async e => {
        e.preventDefault();
        const fd = new FormData(channelSettingsForm);
        const rawWx = String(fd.get('wechat_account') || '杰蕊想知道').trim();
        const isUrl = /^https?:\/\//i.test(rawWx);
        try {
          const res = await api('/api/settings', {
            method: 'PUT',
            body: JSON.stringify({
              creator_email: fd.get('creator_email'),
              bilibili_url: fd.get('bilibili_url'),
              xiaohongshu_url: fd.get('xiaohongshu_url'),
              douyin_url: fd.get('douyin_url'),
              twitter_url: fd.get('twitter_url'),
              wechat_account: isUrl ? '杰蕊想知道' : rawWx,
              wechat_url: isUrl ? rawWx : '#wechat'
            })
          });
          state.boot.settings = res.settings;
          if (res.settings.creator_email) {
            const em = document.getElementById('footerEmail');
            if (em) {
              em.textContent = res.settings.creator_email;
              em.href = `mailto:${res.settings.creator_email}`;
            }
          }
          syncSocialLinks(document, res.settings);
          showToast('✦ 频道链接与联系邮箱已保存并全局生效');
        } catch (err) {
          showToast(`⚠ ${err.message}`);
        }
      });
    }

    document.getElementById('publishForm').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rawBody = String(fd.get('bodyRaw') || '').trim();
      const bodyHtml = /<[a-z][\s\S]*>/i.test(rawBody)
        ? rawBody
        : rawBody.split(/\n{2,}/).map(p => `<p>${esc(p.trim())}</p>`).join('\n');

      const takeaways = String(fd.get('takeawaysRaw') || '')
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);

      const [videoUrl = '', videoDuration = '12:00'] = String(fd.get('videoMeta') || '').split('|').map(s => s.trim());

      try {
        const res = await api('/api/posts', {
          method: 'POST',
          body: JSON.stringify({
            type: fd.get('type'),
            topicSlug: fd.get('topicSlug'),
            issueCode: fd.get('issueCode'),
            artMotif: fd.get('artMotif'),
            titleZh: fd.get('titleZh'),
            titleEn: fd.get('titleEn'),
            slug: fd.get('slug'),
            summary: fd.get('summary'),
            personalNote: fd.get('personalNote'),
            videoPlatform: fd.get('videoPlatform'),
            videoUrl,
            videoDuration,
            takeaways,
            bodyHtml,
            featured: true
          })
        });
        state.boot = await api('/api/bootstrap');
        showToast('✦ 发布成功！即将跳转至详情页');
        const p = res.post;
        const route = p.type === 'episode' ? `/episodes/${p.slug}` : p.type === 'protocol' ? `/protocols/${p.slug}` : `/newsletter/${p.slug}`;
        navigate(route);
      } catch (err) {
        showToast(`⚠ ${err.message}`);
      }
    });

    mainEl.querySelectorAll('.js-del-post').forEach(btn => {
      btn.addEventListener('click', async () => {
        const slug = btn.getAttribute('data-del-slug');
        try {
          await api(`/api/posts/${encodeURIComponent(slug)}`, { method: 'DELETE' });
          state.boot = await api('/api/bootstrap');
          showToast('已删除该篇内容');
          renderStudioView();
        } catch (err) {
          showToast(`⚠ ${err.message}`);
        }
      });
    });

    bindInternalJumps(mainEl);
  }

  /* ==================== GLOBAL SEARCH MODAL (Huberman 3-Column Discovery) ==================== */
  function setupSearchModal() {
    const modal = document.getElementById('searchModal');
    const openBtn = document.getElementById('openSearchBtn');
    const closeBtn = document.getElementById('closeSearchBtn');
    const input = document.getElementById('searchInput');
    const area = document.getElementById('searchResultsArea');

    function renderDefaultDiscovery() {
      if (!state.boot) return;
      const { topics, featuredEpisodes, protocols } = state.boot;
      area.innerHTML = `
        <div class="discovery-columns">
          <div class="disc-col">
            <h4>Popular Topics · 热门心理课题</h4>
            ${topics.map(t => `
              <a class="disc-link" data-modal-topic="${esc(t.slug)}">
                ${esc(t.nameZh)}
                <small>${esc(t.nameEn)} · ${t.postCount} 篇内容</small>
              </a>
            `).join('')}
          </div>
          <div class="disc-col">
            <h4>Latest Episodes · 最新心理学影像</h4>
            ${featuredEpisodes.slice(0, 4).map(ep => `
              <a class="disc-link" data-modal-goto="/episodes/${esc(ep.slug)}">
                ${esc(ep.titleZh)}
                <small>${esc(ep.issueCode)} · ▶ ${esc(ep.videoDuration || '15:00')}</small>
              </a>
            `).join('')}
          </div>
          <div class="disc-col">
            <h4>Protocols & Toolkits · 实践工具卡</h4>
            ${protocols.map(pr => `
              <a class="disc-link" data-modal-goto="/protocols/${esc(pr.slug)}">
                ${esc(pr.titleZh)}
                <small>${esc(pr.issueCode)} · ${pr.readingMinutes} min read</small>
              </a>
            `).join('')}
            <a class="disc-link" data-modal-goto="/newsletter" style="color:var(--cyan);margin-top:8px">浏览全部手记归档 →</a>
          </div>
        </div>
      `;
      bindModalLinks();
    }

    function bindModalLinks() {
      area.querySelectorAll('[data-modal-goto]').forEach(el => {
        el.addEventListener('click', () => {
          const path = el.getAttribute('data-modal-goto');
          closeModal();
          navigate(path);
        });
      });
      area.querySelectorAll('[data-modal-topic]').forEach(el => {
        el.addEventListener('click', () => {
          const topic = el.getAttribute('data-modal-topic');
          state.newsletterQuery.topic = topic;
          state.newsletterQuery.page = 1;
          closeModal();
          navigate(`/newsletter?topic=${encodeURIComponent(topic)}`);
        });
      });
    }

    function openModal() {
      modal.hidden = false;
      input.value = '';
      renderDefaultDiscovery();
      setTimeout(() => input.focus(), 40);
    }

    function closeModal() {
      modal.hidden = true;
    }

    openBtn.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', e => {
      if (e.target === modal) closeModal();
    });

    window.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        modal.hidden ? openModal() : closeModal();
      } else if (e.key === 'Escape' && !modal.hidden) {
        closeModal();
      }
    });

    let debounceTimer = null;
    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const q = input.value.trim();
      if (!q) {
        renderDefaultDiscovery();
        return;
      }
      debounceTimer = setTimeout(async () => {
        try {
          const res = await api(`/api/search?q=${encodeURIComponent(q)}`);
          if (!res.items.length) {
            area.innerHTML = `<div style="padding:40px 10px;text-align:center;color:var(--text-muted)">未找到与 “${esc(q)}” 相关的心理学手记或视频</div>`;
            return;
          }
          area.innerHTML = `
            <div style="margin-top:22px;font-family:var(--font-mono);font-size:12px;color:var(--cyan)">检索到 ${res.count} 条结果</div>
            <div class="archive-list" style="margin-top:8px">
              ${res.items.map(item => {
                const path = item.type === 'episode' ? `/episodes/${item.slug}` : item.type === 'protocol' ? `/protocols/${item.slug}` : `/newsletter/${item.slug}`;
                const badge = item.type === 'episode' ? '影像' : item.type === 'protocol' ? '工具' : '手记';
                return `
                  <div class="archive-row" data-modal-goto="${esc(path)}">
                    <div class="archive-date">[${badge}] ${esc(item.issueCode)}</div>
                    <div class="archive-main">
                      <h3>${esc(item.titleZh)}</h3>
                      <p>${esc(item.summary)}</p>
                    </div>
                    <div class="archive-badges"><span class="topic-tag-mini">${esc(item.topicNameZh)}</span></div>
                    <div class="archive-arrow">→</div>
                  </div>
                `;
              }).join('')}
            </div>
          `;
          bindModalLinks();
        } catch (_) {}
      }, 160);
    });
  }

  /* ==================== CIRCADIAN LIGHT GUIDANCE & LIVE CLOCK ==================== */
  function setupCircadianAndClock() {
    const btn = document.getElementById('circadianBtn');
    const iconEl = document.getElementById('circadianIcon');
    const labelEl = document.getElementById('circadianLabel');
    const pop = document.getElementById('circadianPopover');
    const clockEl = document.getElementById('footerClock');

    function updateTimeState() {
      const now = new Date();
      const h = now.getHours();
      if (clockEl) {
        clockEl.textContent = now.toLocaleTimeString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' });
      }

      let phase = 'Night';
      let icon = '☾';
      let advice = '当前处于夜间褪黑素分泌窗口。「杰蕊想知道 · JerryWonder」采用深空黑曜石低眩光暗色画布，建议调低屏幕亮度并避免顶光直射，睡前可配合 15 分钟 NSDR 协议。';
      if (h >= 6 && h < 11) {
        phase = 'Morning';
        icon = '☀';
        advice = '晨间皮质醇唤醒窗口：建议阅读完本期手记后到户外接触自然天光 10 分钟，校准全天注意力节律与夜间睡眠定时器。';
      } else if (h >= 11 && h < 18) {
        phase = 'Daylight';
        icon = '◐';
        advice = '日间认知活跃期：适合以 90 分钟为单位进行深度阅读或创作；若午后出现脑雾，可前往「实践工具」执行 NSDR 恢复。';
      } else if (h >= 18 && h < 22) {
        phase = 'Dusk';
        icon = '◑';
        advice = '傍晚神经系统降速窗口：适合切换暖色环境低位光源，用自由书写清空白天的“未完成事件”。';
      }

      iconEl.textContent = icon;
      labelEl.textContent = phase;
      pop.innerHTML = `
        <div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);margin-bottom:6px">CIRCADIAN GUIDANCE · 昼夜节律提示 (${h}:00)</div>
        <p style="line-height:1.65">${advice}</p>
      `;
    }

    updateTimeState();
    setInterval(updateTimeState, 1000);

    btn.addEventListener('click', e => {
      e.stopPropagation();
      pop.hidden = !pop.hidden;
    });
    document.addEventListener('click', () => { pop.hidden = true; });
    pop.addEventListener('click', e => e.stopPropagation());
  }

  /* ==================== HELPER LINK BINDINGS ==================== */
  function bindInternalJumps(root = document) {
    root.querySelectorAll('[data-goto]').forEach(el => {
      el.addEventListener('click', e => {
        e.preventDefault();
        navigate(el.getAttribute('data-goto'));
      });
    });
    root.querySelectorAll('[data-topic-jump]').forEach(el => {
      el.addEventListener('click', () => {
        const topic = el.getAttribute('data-topic-jump');
        state.newsletterQuery.topic = topic;
        state.newsletterQuery.page = 1;
        navigate(`/newsletter?topic=${encodeURIComponent(topic)}`);
      });
    });
  }

  /* ==================== MAIN ROUTE DISPATCHER ==================== */
  async function renderRoute() {
    cleanupViewEffects();
    const pathname = getLogicalPathname();
    updateActiveNav(pathname);

    if (pathname === '/') {
      renderHomeView();
      return;
    }
    if (pathname === '/newsletter') {
      await renderNewsletterArchiveView();
      return;
    }
    const nlMatch = pathname.match(/^\/newsletter\/([^/]+)$/);
    if (nlMatch) {
      await renderArticleDetailView(decodeURIComponent(nlMatch[1]), '心理通讯 Newsletter', '/newsletter');
      return;
    }
    if (pathname === '/episodes') {
      await renderEpisodesListView();
      return;
    }
    const epMatch = pathname.match(/^\/episodes\/([^/]+)$/);
    if (epMatch) {
      await renderEpisodeDetailView(decodeURIComponent(epMatch[1]));
      return;
    }
    if (pathname === '/protocols') {
      await renderProtocolsView();
      return;
    }
    const prMatch = pathname.match(/^\/protocols\/([^/]+)$/);
    if (prMatch) {
      await renderArticleDetailView(decodeURIComponent(prMatch[1]), '实践工具 Protocols', '/protocols');
      return;
    }
    if (pathname === '/about') {
      renderAboutView();
      return;
    }
    if (pathname === '/studio') {
      await renderStudioView();
      return;
    }

    renderHomeView();
  }

  /* ==================== BOOTSTRAP ==================== */
  async function init() {
    // Bind header SPA links
    document.querySelectorAll('[data-nav]').forEach(a => {
      a.addEventListener('click', e => {
        e.preventDefault();
        navigate(a.getAttribute('data-nav'));
      });
    });

    window.addEventListener('popstate', renderRoute);
    setupCircadianAndClock();
    setupSearchModal();

    // Mount Full-Viewport Interactive TouchDesigner "Trajectory" Particle Field
    const globalCv = document.getElementById('globalTrajectoryCanvas');
    if (globalCv && window.GestaltArt && window.GestaltArt.mountGlobalTrajectoryField) {
      window.GestaltArt.mountGlobalTrajectoryField(globalCv);
    }

    try {
      state.boot = await api('/api/bootstrap');
      const { settings } = state.boot;

      // Populate header/footer brand & corporate entity settings
      if (settings.site_name_en) {
        const navEn = document.getElementById('navBrandEn');
        if (navEn) navEn.textContent = settings.site_name_en;
      }
      const currentYear = Math.max(2027, new Date().getFullYear());
      if (settings.company_name_zh) {
        const fz = document.getElementById('footerCompanyZh');
        if (fz) fz.textContent = settings.company_name_zh;
        const sl = document.getElementById('subFooterLeft');
        if (sl) sl.textContent = `杰蕊想知道 JerryWonder · ${settings.company_name_zh}`;
        const sr = document.getElementById('subFooterRight');
        if (sr) sr.textContent = `© ${currentYear} ${settings.company_name_zh} All Rights Reserved.`;
      }
      if (settings.company_name_en) {
        const fe = document.getElementById('footerCompanyEn');
        if (fe) fe.textContent = settings.company_name_en;
      }
      if (settings.creator_email) {
        const em = document.getElementById('footerEmail');
        em.textContent = settings.creator_email;
        em.href = `mailto:${settings.creator_email}`;
      }
      syncSocialLinks(document, settings);

      // Announcement banner
      if (settings.announcement_text && localStorage.getItem('gestalt_announce_closed') !== '1') {
        const bar = document.getElementById('announceBar');
        document.getElementById('announceText').textContent = settings.announcement_text;
        bar.hidden = false;
        document.getElementById('announceLink').addEventListener('click', () => {
          navigate(settings.announcement_target || '/protocols');
        });
        document.getElementById('announceClose').addEventListener('click', () => {
          bar.hidden = true;
          localStorage.setItem('gestalt_announce_closed', '1');
        });
      }

      await renderRoute();
    } catch (err) {
      mainEl.innerHTML = `<div class="page-stack"><div class="glass-card" style="padding:36px">初始化失败：${esc(err.message)}</div></div>`;
    }
  }

  init();
})();
