/* ==========================================================================
   JERRYWONDER — STIPPLED POINT-CLOUD NEUROSCIENCE ENGINE
   "这一版的黑白细沙点描粒子质感 × 上一版的脑科学视觉母题（零坐标、零折线框）"
   1. Global Full-Viewport Empty-Space Interactive Neural Stipple Veil
   2. Hero Stage: Stippled Cerebral Cortex / Gestalt Neural Loop / ASCII Brain
   3. Episode & Protocol Covers: Stippled Acoustic, DTI Tractography, Gestalt Ring,
      Synaptic Arbor & EEG Brainwave Harmonics
   ========================================================================== */

(function () {
  const INTRO_CHARS = ['B', '#', '%', '$', '&', '*', '8', 'W', 'M', '0', 'Q', 'Z', 'k', 'x', 'u', 'n', 'i', ':'];
  const GLYPH_RAMP = ' .,:;irsXA253hMHGS#9B&@';

  function seededRandom(seed) {
    let a = (seed >>> 0) || 1234567;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2d(ix, iy) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smoothNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2d(ix, iy);
    const b = hash2d(ix + 1, iy);
    const c = hash2d(ix, iy + 1);
    const d = hash2d(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(x, y) {
    return (
      smoothNoise(x, y) * 0.56 +
      smoothNoise(x * 2.13 + 7.1, y * 2.13 + 3.7) * 0.29 +
      smoothNoise(x * 4.3 + 13.3, y * 4.3 + 9.2) * 0.15
    );
  }

  // Filmic monochrome caustic LUT: sparse stipples -> #4A4A4A, dense ridges -> #FFFFFF
  const TONE_LUT = new Uint8Array(1024);
  for (let i = 0; i < 1024; i++) {
    const norm = i / 350;
    const mapped = 1 - Math.exp(-norm * 1.48);
    TONE_LUT[i] = Math.min(255, Math.round(Math.pow(mapped, 0.88) * 255));
  }

  /* Anatomical top-down two-hemisphere cerebral cortex density & gyri field */
  function sampleCortexDensity(nx, ny, t) {
    const ax = Math.abs(nx);
    const widthTaper = 1.0 - Math.max(0, -ny) * 0.14 + Math.max(0, ny) * 0.05;
    const hx = (ax - 0.35 * widthTaper) / (0.43 * widthTaper);
    const hy = ny / 0.86;
    const r2 = hx * hx + hy * hy;

    const outerDist = (nx * nx) / (0.78 * 0.78 * widthTaper * widthTaper) + (ny * ny) / (0.90 * 0.90);
    if (outerDist > 1.05 && r2 > 1.08) return 0;

    const lobe = Math.max(0, 1 - r2);
    const shell = Math.max(0, 1 - outerDist);
    let base = Math.max(lobe * 0.95, shell * 0.72);
    if (base <= 0.02) return 0;

    // Central longitudinal fissure separating left & right cerebral hemispheres
    const fissureWidth = 0.052 + Math.pow(Math.abs(ny), 2.2) * 0.055;
    const fissure = 1 - Math.exp(-(nx * nx) / (fissureWidth * fissureWidth));
    base *= fissure;
    if (base <= 0.04) return 0;

    const rim = Math.exp(-Math.pow(outerDist - 0.83, 2) / 0.042) * 0.52;
    const warp = fbm(nx * 2.9 + 4.2, ny * 2.9 - t * 0.08);
    const sulciWave = Math.sin((ax * 7.8 + ny * 5.4 + warp * 5.6) - t * 0.32);
    const gyri = 0.48 + 0.52 * sulciWave;

    const innerHollowDist = Math.pow((ax - 0.33) / 0.22, 2) + Math.pow((ny + 0.02) / 0.44, 2);
    const hollowMask = innerHollowDist < 1.0 ? (0.30 + 0.70 * Math.pow(innerHollowDist, 1.3)) : 1.0;

    return Math.min(1, (base * (0.42 + 0.65 * gyri) * hollowMask) + rim * fissure);
  }

  /* ==========================================================================
     1. FULL-VIEWPORT EMPTY-SPACE INTERACTIVE STIPPLE PARTICLE FIELD
        Pure organic particle caustics & curl-noise mouse wake (NO coordinates!)
     ========================================================================== */
  let globalFieldInstance = null;

  function mountGlobalTrajectoryField(canvas) {
    if (!canvas) return;
    if (globalFieldInstance) globalFieldInstance.destroy();

    const ctx = canvas.getContext('2d');
    let vw = window.innerWidth || 1440;
    let vh = window.innerHeight || 900;
    let dpr = Math.min(2, window.devicePixelRatio || 1);

    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d');
    let bw = 1;
    let bh = 1;
    let accum = new Uint16Array(1);
    let imgData = null;
    let pixels32 = null;

    function rebuildBuffers() {
      vw = Math.max(320, window.innerWidth || 1440);
      vh = Math.max(240, window.innerHeight || 900);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scale = vw > 1600 ? 0.58 : 0.68;
      bw = Math.max(240, Math.round(vw * scale));
      bh = Math.max(180, Math.round(vh * scale));
      offCanvas.width = bw;
      offCanvas.height = bh;
      accum = new Uint16Array(bw * bh);
      imgData = offCtx.createImageData(bw, bh);
      pixels32 = new Uint32Array(imgData.data.buffer);
    }

    rebuildBuffers();
    window.addEventListener('resize', rebuildBuffers);

    const rand = seededRandom(93548215);
    const SHEET_COLS = 120;
    const SHEET_ROWS = 45;
    const SHEET_COUNT = SHEET_COLS * SHEET_ROWS * 2;
    const sheetU = new Float32Array(SHEET_COUNT);
    const sheetV = new Float32Array(SHEET_COUNT);
    const sheetLayer = new Uint8Array(SHEET_COUNT);
    const sheetWeight = new Uint8Array(SHEET_COUNT);

    let idx = 0;
    for (let layer = 0; layer < 2; layer++) {
      for (let r = 0; r < SHEET_ROWS; r++) {
        for (let c = 0; c < SHEET_COLS; c++) {
          sheetU[idx] = (c + (rand() - 0.5) * 1.35) / SHEET_COLS;
          sheetV[idx] = (r + (rand() - 0.5) * 1.35) / SHEET_ROWS;
          sheetLayer[idx] = layer;
          sheetWeight[idx] = 20 + Math.floor(rand() * 24);
          idx++;
        }
      }
    }

    const WAKE_MAX = 3000;
    const wakeX = new Float32Array(WAKE_MAX);
    const wakeY = new Float32Array(WAKE_MAX);
    const wakeVx = new Float32Array(WAKE_MAX);
    const wakeVy = new Float32Array(WAKE_MAX);
    const wakeLife = new Float32Array(WAKE_MAX);
    let wakeCursor = 0;

    const mouse = {
      x: vw * 0.78,
      y: vh * 0.36,
      sx: vw * 0.78,
      sy: vh * 0.36,
      vx: 0,
      vy: 0,
      inEmptySpace: true,
      energy: 0
    };

    function spawnWakeBurst(nx, ny, nvx, nvy, count) {
      for (let i = 0; i < count; i++) {
        const slot = wakeCursor;
        wakeCursor = (wakeCursor + 1) % WAKE_MAX;
        const angle = rand() * Math.PI * 2;
        const spread = rand() * 0.028;
        wakeX[slot] = nx + Math.cos(angle) * spread;
        wakeY[slot] = ny + Math.sin(angle) * spread;
        wakeVx[slot] = nvx * (0.28 + rand() * 0.55) + Math.cos(angle + 1.57) * (0.0008 + rand() * 0.0022);
        wakeVy[slot] = nvy * (0.28 + rand() * 0.55) + Math.sin(angle + 1.57) * (0.0008 + rand() * 0.0022);
        wakeLife[slot] = 0.78 + rand() * 0.34;
      }
    }

    function onPointerMove(e) {
      const prevX = mouse.x;
      const prevY = mouse.y;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.vx = mouse.x - prevX;
      mouse.vy = mouse.y - prevY;
      const instSpeed = Math.hypot(mouse.vx, mouse.vy);

      const target = e.target;
      const overInteractiveCard = target && target.closest &&
        target.closest('a, button, input, textarea, select, .kit-form, .rich-prose, .archive-list, .sidebar-box, .episode-card, .theater-shell');
      mouse.inEmptySpace = !overInteractiveCard;

      const boost = mouse.inEmptySpace ? 1.0 : 0.25;
      mouse.energy = Math.min(1.45, mouse.energy + (instSpeed * 0.015 * boost));

      if (instSpeed > 1.0) {
        const emitCount = mouse.inEmptySpace
          ? Math.min(58, Math.ceil(instSpeed * 1.55))
          : Math.min(10, Math.ceil(instSpeed * 0.22));
        spawnWakeBurst(
          mouse.x / Math.max(1, vw),
          mouse.y / Math.max(1, vh),
          (mouse.vx / Math.max(1, vw)) * 0.65,
          (mouse.vy / Math.max(1, vh)) * 0.65,
          emitCount
        );
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let animId = null;
    const t0 = performance.now();

    function stepAndRender(now) {
      const t = (now - t0) * 0.001;

      mouse.sx += (mouse.x - mouse.sx) * 0.09;
      mouse.sy += (mouse.y - mouse.sy) * 0.09;
      mouse.energy *= 0.94;

      const mnx = mouse.sx / Math.max(1, vw);
      const mny = mouse.sy / Math.max(1, vh);
      const totalPixels = bw * bh;

      for (let i = 0; i < totalPixels; i++) {
        accum[i] = (accum[i] * 182) >> 8;
      }

      const s1 = Math.sin(t * 0.22);
      const c1 = Math.cos(t * 0.18);
      const swirlStrength = (0.045 + mouse.energy * 0.09) * (mouse.inEmptySpace ? 1.0 : 0.38);

      for (let i = 0; i < SHEET_COUNT; i++) {
        const u = sheetU[i];
        const v = sheetV[i];
        const layer = sheetLayer[i];

        let px, py;
        if (layer === 0) {
          const foldA = Math.sin(u * 4.4 + t * 0.34 + Math.cos(v * 3.8 - t * 0.26) * 1.45);
          const foldB = Math.cos(v * 4.1 - t * 0.29 + Math.sin(u * 3.5 + t * 0.22) * 1.35);
          px = -0.04 + u * 0.56 + foldA * 0.135 + foldB * 0.055 * s1;
          py = 0.04 + v * 0.92 + foldB * 0.145 - foldA * 0.065 * c1;
        } else {
          const foldA = Math.cos(u * 4.2 - t * 0.31 + Math.sin(v * 4.0 + t * 0.25) * 1.5);
          const foldB = Math.sin(v * 3.9 + t * 0.27 + Math.cos(u * 3.7 - t * 0.21) * 1.4);
          px = 0.48 + u * 0.56 + foldA * 0.14 - foldB * 0.055 * c1;
          py = 0.02 + v * 0.94 + foldB * 0.14 + foldA * 0.06 * s1;
        }

        const dx = px - mnx;
        const dy = py - mny;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < 0.12) {
          const falloff = Math.exp(-dist2 * 26) * swirlStrength;
          px += (-dy * 1.48 + dx * 0.44) * falloff;
          py += (dx * 1.48 + dy * 0.44) * falloff;
        }

        const ix = (px * bw) | 0;
        const iy = (py * bh) | 0;
        if (ix >= 0 && ix < bw && iy >= 0 && iy < bh) {
          const pIdx = iy * bw + ix;
          const nextVal = accum[pIdx] + sheetWeight[i];
          accum[pIdx] = nextVal > 1023 ? 1023 : nextVal;
        }
      }

      for (let i = 0; i < WAKE_MAX; i++) {
        let life = wakeLife[i];
        if (life <= 0.01) continue;

        let x = wakeX[i];
        let y = wakeY[i];

        const eps = 0.015;
        const n1 = smoothNoise(x * 4.5 + t * 0.35, (y + eps) * 4.5);
        const n2 = smoothNoise(x * 4.5 + t * 0.35, (y - eps) * 4.5);
        const n3 = smoothNoise((x + eps) * 4.5 + t * 0.35, y * 4.5);
        const n4 = smoothNoise((x - eps) * 4.5 + t * 0.35, y * 4.5);

        wakeVx[i] = wakeVx[i] * 0.94 + (n1 - n2) * 0.014;
        wakeVy[i] = wakeVy[i] * 0.94 - (n3 - n4) * 0.014;
        x += wakeVx[i];
        y += wakeVy[i];
        wakeX[i] = x;
        wakeY[i] = y;
        life *= 0.972;
        wakeLife[i] = life;

        const ix = (x * bw) | 0;
        const iy = (y * bh) | 0;
        if (ix >= 0 && ix < bw && iy >= 0 && iy < bh) {
          const pIdx = iy * bw + ix;
          const nextVal = accum[pIdx] + ((life * 70) | 0);
          accum[pIdx] = nextVal > 1023 ? 1023 : nextVal;
        }
      }

      for (let i = 0; i < totalPixels; i++) {
        const lum = TONE_LUT[accum[i]];
        const v = lum < 3 ? 3 : lum;
        pixels32[i] = 0xFF000000 | (v << 16) | (v << 8) | v;
      }
      offCtx.putImageData(imgData, 0, 0);

      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(offCanvas, 0, 0, vw, vh);

      animId = requestAnimationFrame(stepAndRender);
    }

    animId = requestAnimationFrame(stepAndRender);

    globalFieldInstance = {
      destroy() {
        if (animId) cancelAnimationFrame(animId);
        window.removeEventListener('resize', rebuildBuffers);
        window.removeEventListener('pointermove', onPointerMove);
      }
    };
    return globalFieldInstance;
  }

  /* ==========================================================================
     2. HERO FOCAL NEUROSCIENCE SCULPTURE IN STIPPLED POINT-CLOUD TEXTURE
        Modes:
        - 'trajectory' (点描脑皮层: 9,000 stippled sand particles sculpting two
                        cerebral hemispheres, central fissure & cortical gyri folds!)
        - 'gestalt'    (格式塔脑环: Gestala neural plasma ring in stippled silver-white!)
        - 'ascii'      (字符脑图: 6s intro ASCII cerebral cortex!)
     ========================================================================== */
  let heroAnimId = null;

  function mountHeroSculpture(canvas) {
    if (!canvas) return { setMode() {}, destroy() {} };
    if (heroAnimId) cancelAnimationFrame(heroAnimId);

    const ctx = canvas.getContext('2d');
    let width = 1;
    let height = 1;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let mode = 'trajectory'; // Default: Stippled Point-Cloud Cerebral Cortex
    let pointer = { x: 0.5, y: 0.5, active: false, sx: 0.5, sy: 0.5 };

    const hOff = document.createElement('canvas');
    const hOffCtx = hOff.getContext('2d');
    let hbw = 1;
    let hbh = 1;
    let hAccum = new Uint16Array(1);
    let hImg = null;
    let hPix32 = null;

    // Pre-sample 9,200 cortical neuron stipple agents inside the dual brain hemispheres!
    const rand = seededRandom(20270101);
    const BRAIN_PTS = 9200;
    const bx0 = new Float32Array(BRAIN_PTS);
    const by0 = new Float32Array(BRAIN_PTS);
    const bPhase = new Float32Array(BRAIN_PTS);
    const bWeight = new Uint8Array(BRAIN_PTS);

    let count = 0;
    let guard = 0;
    while (count < BRAIN_PTS && guard < 120000) {
      guard++;
      const rx = (rand() * 2 - 1) * 0.92;
      const ry = (rand() * 2 - 1) * 0.96;
      const d = sampleCortexDensity(rx, ry, 0);
      // Rejection sampling weighted by cortical gyri density so ridges gleam bright white!
      if (d > 0.12 && rand() < Math.pow(d, 0.85)) {
        bx0[count] = rx;
        by0[count] = ry;
        bPhase[count] = rand() * Math.PI * 2;
        bWeight[count] = Math.round(18 + d * 42);
        count++;
      }
    }
    const ACTUAL_BRAIN_PTS = count;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      hbw = Math.max(200, Math.round(width * 0.88));
      hbh = Math.max(160, Math.round(height * 0.88));
      hOff.width = hbw;
      hOff.height = hbh;
      hAccum = new Uint16Array(hbw * hbh);
      hImg = hOffCtx.createImageData(hbw, hbh);
      hPix32 = new Uint32Array(hImg.data.buffer);
    }

    resize();
    window.addEventListener('resize', resize);

    canvas.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      pointer.x = (e.clientX - r.left) / Math.max(1, r.width);
      pointer.y = (e.clientY - r.top) / Math.max(1, r.height);
      pointer.active = true;
    });
    canvas.addEventListener('pointerleave', () => {
      pointer.active = false;
    });

    const startTime = performance.now();

    function drawFrame(now) {
      const t = (now - startTime) * 0.001;
      const targetX = pointer.active ? pointer.x : 0.5 + Math.cos(t * 0.45) * 0.14;
      const targetY = pointer.active ? pointer.y : 0.5 + Math.sin(t * 0.38) * 0.14;
      pointer.sx += (targetX - pointer.sx) * 0.08;
      pointer.sy += (targetY - pointer.sy) * 0.08;

      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseR = Math.min(width, height) * 0.33;

      if (mode === 'trajectory') {
        // STIPPLED POINT-CLOUD CEREBRAL CORTEX & TRAVELLING SYNAPTIC WAVES (Zero Coordinates!)
        const tot = hbw * hbh;
        for (let i = 0; i < tot; i++) {
          hAccum[i] = (hAccum[i] * 172) >> 8;
        }

        const scale = Math.min(hbw, hbh) * 0.44;
        const hcx = hbw * 0.5;
        const hcy = hbh * 0.5;
        const mnx = (pointer.sx * hbw - hcx) / scale;
        const mny = (pointer.sy * hbh - hcy) / scale;

        for (let i = 0; i < ACTUAL_BRAIN_PTS; i++) {
          let nx = bx0[i];
          let ny = by0[i];
          const ph = bPhase[i];

          // Gentle organic neural breathing & gyri micro-flow along cortical folds
          const flowAng = Math.sin(nx * 5.2 + t * 0.55) * Math.cos(ny * 4.8 - t * 0.45) * Math.PI;
          const drift = 0.024 * Math.sin(t * 0.8 + ph);
          nx += Math.cos(flowAng) * drift;
          ny += Math.sin(flowAng) * drift;

          // Synaptic firing pulse & fluid curl around cursor proximity
          const dx = nx - mnx;
          const dy = ny - mny;
          const d2 = dx * dx + dy * dy;
          let extraGlow = 0;
          if (d2 < 0.28) {
            const f = Math.exp(-d2 * 9.5);
            nx += (-dy * 0.085 + dx * 0.03) * f;
            ny += (dx * 0.085 + dy * 0.03) * f;
            extraGlow = (f * 36) | 0;
          }

          // Travelling cortical activation wave across hemispheres
          const wavePulse = Math.sin(ny * 4.2 - t * 1.6 + Math.abs(nx) * 3.0);
          if (wavePulse > 0.72) {
            extraGlow += ((wavePulse - 0.72) * 85) | 0;
          }

          const ix = (hcx + nx * scale) | 0;
          const iy = (hcy + ny * scale) | 0;
          if (ix >= 0 && ix < hbw && iy >= 0 && iy < hbh) {
            const pIdx = iy * hbw + ix;
            const nv = hAccum[pIdx] + bWeight[i] + extraGlow;
            hAccum[pIdx] = nv > 1023 ? 1023 : nv;
          }
        }

        for (let i = 0; i < tot; i++) {
          const v = TONE_LUT[hAccum[i]];
          const b = v < 2 ? 2 : v;
          hPix32[i] = 0xFF000000 | (b << 16) | (b << 8) | b;
        }
        hOffCtx.putImageData(hImg, 0, 0);

        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(hOff, 0, 0, width, height);

        // Delicate corpus-callosum / axonal neural impulse arcs (pure neuroscience, zero coordinates!)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 7; k++) {
          const kf = (k / 6) - 0.5;
          const yOff = cy + kf * baseR * 1.15;
          const arch = Math.sin(t * 0.7 + k) * 14;
          ctx.strokeStyle = 'rgba(235, 235, 235, 0.11)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(cx - baseR * 0.62, yOff + arch * 0.4);
          ctx.quadraticCurveTo(cx, yOff - arch, cx + baseR * 0.62, yOff + arch * 0.4);
          ctx.stroke();
        }
        ctx.restore();
      } else if (mode === 'gestalt') {
        // GESTALA NEURAL PLASMA LOOP RENDERED IN STIPPLED POINT-CLOUD + MONOCHROME FILAMENTS
        const tot = hbw * hbh;
        for (let i = 0; i < tot; i++) {
          hAccum[i] = (hAccum[i] * 178) >> 8;
        }
        const hcx = hbw * 0.5;
        const hcy = hbh * 0.5;
        const hRad = Math.min(hbw, hbh) * 0.31;
        const closureSpan = pointer.active ? Math.PI * 1.98 : Math.PI * (1.78 + Math.sin(t * 0.5) * 0.08);

        for (let r = 0; r < 34; r++) {
          const frac = r / 34;
          const startAng = t * 0.24 + frac * 0.58;
          for (let s = 0; s < 140; s++) {
            const u = s / 140;
            const ang = startAng + u * closureSpan;
            const jitter = (hash2d(r * 13 + s, Math.floor(t * 12)) - 0.5) * 7;
            const w1 = Math.sin(ang * 3 + t * 1.35 + frac * 6.28) * (13 + (pointer.sx - 0.5) * 22);
            const w2 = Math.cos(ang * 5 - t * 1.05 + frac * 4.0) * (9 + (pointer.sy - 0.5) * 18);
            const rad = hRad + w1 + w2 + (frac - 0.5) * 26 + jitter;
            const ix = (hcx + Math.cos(ang) * rad) | 0;
            const iy = (hcy + Math.sin(ang) * rad * 0.85) | 0;
            if (ix >= 0 && ix < hbw && iy >= 0 && iy < hbh) {
              const pIdx = iy * hbw + ix;
              const nv = hAccum[pIdx] + 34;
              hAccum[pIdx] = nv > 1023 ? 1023 : nv;
            }
          }
        }

        for (let i = 0; i < tot; i++) {
          const v = TONE_LUT[hAccum[i]];
          const b = v < 2 ? 2 : v;
          hPix32[i] = 0xFF000000 | (b << 16) | (b << 8) | b;
        }
        hOffCtx.putImageData(hImg, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(hOff, 0, 0, width, height);
      } else {
        // ASCII Cerebral Cortex (6s Intro Homage in Pure Monochrome)
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#020202';
        ctx.fillRect(0, 0, width, height);

        const scale = Math.min(width, height) * 0.42;
        const cellW = 7.5;
        const cellH = 10.5;
        ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const cols = Math.floor((scale * 2.05) / cellW);
        const rows = Math.floor((scale * 2.12) / cellH);
        const startX = cx - (cols * cellW) * 0.5;
        const startY = cy - (rows * cellH) * 0.5;
        const morphBoundary = -0.60 + Math.sin(t * 0.55) * 0.20;
        const flareX = width * pointer.sx;
        const flareY = height * pointer.sy;

        for (let r = 0; r <= rows; r++) {
          const py = startY + r * cellH;
          const ny = (py - cy) / scale;
          for (let c = 0; c <= cols; c++) {
            const px = startX + c * cellW;
            const nx = (px - cx) / scale;
            const d = sampleCortexDensity(nx, ny, t);
            if (d < 0.14) continue;

            if (nx < morphBoundary) {
              if (hash2d(c + Math.floor(t * 8), r) > 0.42) {
                ctx.fillStyle = `rgba(240, 240, 240, ${(d * 0.80).toFixed(2)})`;
                ctx.fillRect(px + (hash2d(c, r * 3) - 0.5) * 6, py + (hash2d(c * 5, r) - 0.5) * 6, 1.5, 1.5);
              }
              continue;
            }

            const shimmer = Math.floor(t * 4.2 + hash2d(c, r) * 19);
            const ch = d > 0.66
              ? INTRO_CHARS[shimmer % 10]
              : d > 0.38
                ? INTRO_CHARS[8 + (shimmer % 8)]
                : GLYPH_RAMP[Math.max(1, Math.floor(d * 10))];

            const boost = Math.max(0, 1 - Math.hypot(px - flareX, py - flareY) / (scale * 0.65));
            const lum = Math.min(255, Math.round(165 + d * 85 + boost * 40));
            ctx.fillStyle = `rgba(${lum}, ${lum}, ${lum}, ${Math.min(0.96, 0.24 + d * 0.76).toFixed(2)})`;
            ctx.fillText(ch, px, py);
          }
        }
      }

      heroAnimId = requestAnimationFrame(drawFrame);
    }

    ctx.fillStyle = '#020202';
    ctx.fillRect(0, 0, width, height);
    heroAnimId = requestAnimationFrame(drawFrame);

    return {
      setMode(nextMode) {
        mode = nextMode;
        hAccum.fill(0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#020202';
        ctx.fillRect(0, 0, width, height);
      },
      destroy() {
        if (heroAnimId) cancelAnimationFrame(heroAnimId);
        window.removeEventListener('resize', resize);
      }
    };
  }

  /* ==========================================================================
     3. STIPPLED POINT-CLOUD NEUROSCIENCE COVERS (Zero Coordinates!)
        5 Brain-Science Subjects rendered in TouchDesigner Stipple Texture:
        - 'acoustic'     : Focused Ultrasound Neuromodulation Concentric Waves
        - 'tractography' : DTI White-Matter Axonal Nerve Fiber Tractography
        - 'gestalt_ring' : Gestalt Perceptual Closure Neural Torus
        - 'synapse'      : Bilateral Dendritic Arbor & Synaptic Vesicle Cloud
        - 'phase'        : EEG Multi-Band Brainwave Harmonics (Alpha/Theta/Delta)
     ========================================================================== */
  function renderMotifCanvas(canvas, motif = 'gestalt_ring', seed = 1024, timeOffset = 0) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(240, rect.width || 360);
    const h = Math.max(135, rect.height || 202);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rand = seededRandom(seed);
    ctx.fillStyle = '#030303';
    ctx.fillRect(0, 0, w, h);

    const cx = w * (0.5 + (rand() - 0.5) * 0.05);
    const cy = h * 0.5;
    const minDim = Math.min(w, h);

    // Soft monochrome ambient depth halo
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, minDim * 0.62);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
    glow.addColorStop(0.55, 'rgba(180, 180, 180, 0.035)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';

    if (motif === 'acoustic') {
      // 1. Focused Neuromodulation Concentric Interference Waves in Stippled Dust
      const rings = 14;
      for (let i = 0; i < rings; i++) {
        const baseR = minDim * (0.09 + i * 0.034);
        const pts = 90 + i * 10;
        for (let p = 0; p < pts; p++) {
          const ang = (p / pts) * Math.PI * 2 + rand() * 0.06;
          const mod = Math.sin(ang * 4 + i * 0.65 + timeOffset) * 4.2;
          const spread = (rand() - 0.5) * (2.2 + i * 0.25);
          const r = baseR + mod + spread;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r * 0.86;
          const alpha = (i % 3 === 0 ? 0.42 : 0.22) * (0.6 + rand() * 0.4);
          ctx.fillStyle = `rgba(245, 245, 245, ${alpha.toFixed(2)})`;
          ctx.fillRect(px, py, 1.3, 1.3);
        }
      }
      // Subtle cortical contour whisper inside the focal target
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * 0.12, 0, Math.PI * 2);
      ctx.stroke();

    } else if (motif === 'tractography') {
      // 2. DTI White-Matter Axonal Fiber Bundles (Crossing Nerve Streams + Stippled Action Potentials)
      const bundles = 30;
      for (let i = 0; i < bundles; i++) {
        const yStart = h * (0.14 + rand() * 0.72);
        const bend = (rand() - 0.5) * h * 0.86;
        const x0 = w * 0.07, y0 = yStart;
        const cx1 = w * 0.36, cy1 = cy + bend + Math.sin(timeOffset + i) * 9;
        const cx2 = w * 0.64, cy2 = cy - bend * 0.82;
        const x3 = w * 0.93, y3 = h - yStart;

        // Ultra-thin axonal guide filament
        ctx.strokeStyle = 'rgba(220, 220, 220, 0.08)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x3, y3);
        ctx.stroke();

        // Stippled myelin/action-potential particles streaming along the nerve tract
        const steps = 64;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const inv = 1 - u;
          const bx = inv*inv*inv*x0 + 3*inv*inv*u*cx1 + 3*inv*u*u*cx2 + u*u*u*x3 + (rand() - 0.5) * 3.2;
          const by = inv*inv*inv*y0 + 3*inv*inv*u*cy1 + 3*inv*u*u*cy2 + u*u*u*y3 + (rand() - 0.5) * 3.2;
          const pulse = Math.exp(-Math.pow(u - ((0.5 + Math.sin(timeOffset * 0.6 + i) * 0.35)), 2) / 0.04);
          const alpha = 0.12 + pulse * 0.48;
          ctx.fillStyle = `rgba(248, 248, 248, ${alpha.toFixed(2)})`;
          const sz = pulse > 0.6 ? 1.7 : 1.15;
          ctx.fillRect(bx, by, sz, sz);
        }
      }

    } else if (motif === 'synapse') {
      // 3. Bilateral Dendritic Neuron Arbor & Synaptic Vesicle Particle Cloud
      const nodes = [];
      for (let i = 0; i < 10; i++) {
        nodes.push({
          dx: minDim * (0.07 + rand() * 0.38),
          dy: (rand() - 0.5) * h * 0.68,
          rad: 2.2 + rand() * 2.4
        });
      }
      nodes.forEach((p, idx) => {
        const next = nodes[(idx + 1) % nodes.length];
        for (const side of [-1, 1]) {
          const xA = cx + side * p.dx, yA = cy + p.dy;
          const xB = cx + side * next.dx, yB = cy + next.dy;
          const mx = cx + side * minDim * 0.04, my = cy + (p.dy + next.dy) * 0.32;

          // Stippled dendritic branch
          for (let s = 0; s <= 38; s++) {
            const u = s / 38;
            const inv = 1 - u;
            const px = inv*inv*xA + 2*inv*u*mx + u*u*xB + (rand() - 0.5) * 3.0;
            const py = inv*inv*yA + 2*inv*u*my + u*u*yB + (rand() - 0.5) * 3.0;
            ctx.fillStyle = 'rgba(235, 235, 235, 0.24)';
            ctx.fillRect(px, py, 1.2, 1.2);
          }

          // Glowing neuron soma + stippled synaptic vesicle halo
          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(xA, yA, p.rad * 0.75, 0, Math.PI * 2);
          ctx.fill();

          for (let v = 0; v < 26; v++) {
            const a = rand() * Math.PI * 2;
            const rr = rand() * 14;
            ctx.fillStyle = `rgba(230, 230, 230, ${(0.45 * (1 - rr / 15)).toFixed(2)})`;
            ctx.fillRect(xA + Math.cos(a) * rr, yA + Math.sin(a) * rr, 1.2, 1.2);
          }
        }
      });

    } else if (motif === 'phase') {
      // 4. Multi-Band EEG Brainwave Oscillations (NSDR Slow-Wave Harmonics in Stippled Grain)
      for (let b = 0; b < 18; b++) {
        const frac = b / 18;
        const pts = 140;
        for (let i = 0; i <= pts; i++) {
          const nx = i / pts;
          const x = nx * w;
          const env = Math.sin(nx * Math.PI);
          const y = cy + Math.sin(nx * 8.5 + frac * 4.2 + timeOffset) * (minDim * 0.31 * env) + (rand() - 0.5) * 3.2;
          const alpha = (b % 4 === 0 ? 0.44 : 0.20) * env;
          ctx.fillStyle = `rgba(245, 245, 245, ${Math.max(0.05, alpha).toFixed(2)})`;
          ctx.fillRect(x, y, 1.35, 1.35);
        }
      }

    } else {
      // 5. Gestalt Perceptual Closure Neural Torus (Open C-Ring in Dense Stippled Caustics)
      for (let ring = 0; ring < 20; ring++) {
        const frac = ring / 20;
        const rad = minDim * (0.25 + (frac - 0.5) * 0.15);
        const startA = frac * 0.45 + timeOffset * 0.35;
        const endA = Math.PI * 1.76 + frac * 0.35 + timeOffset * 0.35;
        const steps = 110;
        for (let s = 0; s <= steps; s++) {
          const ang = startA + (s / steps) * (endA - startA);
          const rJit = rad + (rand() - 0.5) * 4.5;
          const px = cx + Math.cos(ang) * rJit;
          const py = cy + Math.sin(ang) * rJit;
          const rimBoost = 1 - Math.abs(frac - 0.35);
          const alpha = 0.14 + rimBoost * 0.32;
          ctx.fillStyle = `rgba(246, 246, 246, ${alpha.toFixed(2)})`;
          ctx.fillRect(px, py, 1.3, 1.3);
        }
      }
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  /* ========================================================================
     4. ABOUT PAGE FLOWING BLACK-HOLE HORIZON & COSMIC OCEAN SHADER
        - WebGL1 relativistic accretion-halo flow + perspective ocean wave swells
        - Protects inner black-hole shadow core & solitary small planet from warp
        - Interactive mouse Schwarzschild lensing + orbiting silver photon motes
        - Seamless 2D Canvas wave-scan + photon-stipple fallback if WebGL fails
     ======================================================================== */
  function mountCosmosFlowCanvas(canvas, imgSrc) {
    if (!canvas || !imgSrc) return { destroy() {} };

    let destroyed = false;
    let rafId = null;
    const pointer = { x: 0.5, y: 0.5, active: 0, targetActive: 0 };

    const host = canvas.parentElement || canvas;
    function onMove(e) {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = (e.clientX - rect.left) / rect.width;
      pointer.y = (e.clientY - rect.top) / rect.height;
      pointer.targetActive = 1;
    }
    function onLeave() {
      pointer.targetActive = 0;
    }
    host.addEventListener('pointermove', onMove, { passive: true });
    host.addEventListener('pointerleave', onLeave, { passive: true });

    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';

    let cleanupGl = null;

    function start2DFallback() {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const rand = seededRandom(20270101);
      const motes = Array.from({ length: 42 }, (_, idx) => ({
        orbit: idx < 26,
        r: 0.365 + rand() * 0.25,
        ang: rand() * Math.PI * 2,
        speed: (0.22 + rand() * 0.36) * (idx % 2 === 0 ? 1 : -0.7),
        x: 0.22 + rand() * 0.72,
        yOff: 0.015 + rand() * 0.16,
        size: 0.9 + rand() * 1.35,
        alpha: 0.32 + rand() * 0.55
      }));

      canvas.classList.add('is-ready');
      const t0 = performance.now();

      function tick2D(now) {
        if (destroyed) return;
        const t = (now - t0) * 0.001;
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(2, Math.floor(rect.width * dpr));
        const h = Math.max(2, Math.floor(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        // Strip wave displacement across lower cosmic sea
        const strips = 42;
        const startRow = Math.floor(h * 0.36);
        const bandH = Math.max(2, Math.ceil((h - startRow) / strips));
        for (let s = 0; s < strips; s++) {
          const sy = startRow + s * bandH;
          if (sy >= h) break;
          const ny = sy / h;
          const depth = Math.max(0.02, ny - 0.36);
          const shift = Math.sin(t * 2.1 + (1.1 / (depth + 0.08)) + s * 0.35) * (1.4 + depth * 9.5) * dpr;
          const srcY = Math.round((sy / h) * img.naturalHeight);
          const srcH = Math.max(1, Math.round((bandH / h) * img.naturalHeight));
          ctx.save();
          ctx.beginPath();
          // Clip below tilted ocean plane so solitary planet at (0.638, 0.333) stays untouched
          ctx.moveTo(0, h * 0.365);
          ctx.lineTo(w, h * 0.85);
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(img, 0, srcY, img.naturalWidth, srcH, shift, sy, w, bandH + 1);
          ctx.restore();
        }

        // Flowing photon motes along accretion ring & wave crests
        const aspect = w / h;
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          let px, py;
          if (m.orbit) {
            const a = m.ang + t * m.speed;
            px = (0.092 + (Math.cos(a) * m.r) / aspect) * w;
            py = (0.358 + Math.sin(a) * m.r) * h;
          } else {
            const fx = (m.x + t * 0.042 * (0.5 + (i % 4) * 0.2)) % 0.96;
            const hy = 0.365 + 0.485 * fx;
            px = fx * w;
            py = (hy + m.yOff + Math.sin(t * 2.2 + fx * 16.0) * 0.012) * h;
          }
          if (px >= 0 && px <= w && py >= 0 && py <= h) {
            const pulse = 0.55 + 0.45 * Math.sin(t * 3.1 + i * 1.7);
            ctx.fillStyle = `rgba(255, 255, 255, ${(m.alpha * pulse).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px, py, m.size * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        rafId = requestAnimationFrame(tick2D);
      }

      rafId = requestAnimationFrame(tick2D);
    }

    function startWebGL() {
      const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false })
        || canvas.getContext('experimental-webgl');
      if (!gl) {
        start2DFallback();
        return;
      }

      const vsSource = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        void main() {
          v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
          gl_Position = vec4(a_pos, 0.0, 1.0);
        }
      `;

      const fsSource = `
        precision highp float;
        varying vec2 v_uv;
        uniform sampler2D u_tex;
        uniform float u_time;
        uniform vec2 u_res;
        uniform vec2 u_imgRes;
        uniform vec3 u_mouse;

        vec2 coverUv(vec2 uv, float cAsp, float iAsp) {
          vec2 s = vec2(1.0);
          if (cAsp > iAsp) {
            s.y = iAsp / cAsp;
          } else {
            s.x = cAsp / iAsp;
          }
          return (uv - 0.5) * s + 0.5;
        }

        void main() {
          float cAsp = u_res.x / max(u_res.y, 1.0);
          float iAsp = u_imgRes.x / max(u_imgRes.y, 1.0);
          vec2 uv = coverUv(v_uv, cAsp, iAsp);

          // 1. Protect solitary small planet near (0.638, 0.333) so it stays crisp & still
          vec2 dpPlanet = vec2((uv.x - 0.638) * iAsp, uv.y - 0.333);
          float planetSafe = smoothstep(0.034, 0.092, length(dpPlanet));

          // 2. Black-hole shadow center & polar coordinates in physical aspect space
          vec2 bhCenter = vec2(0.092, 0.358);
          vec2 dpBh = vec2((uv.x - bhCenter.x) * iAsp, uv.y - bhCenter.y);
          float rBh = length(dpBh);
          float angBh = atan(dpBh.y, dpBh.x);

          // Keep inner event-horizon shadow disk (r < 0.34) undistorted & deep obsidian
          float coreMask = smoothstep(0.332, 0.398, rBh);

          // 3. Relativistic Accretion Ring Swirl & Azimuthal Light Streamers
          float haloBand = coreMask * (1.0 - smoothstep(0.54, 1.04, rBh)) * planetSafe;
          vec2 tang = vec2(-dpBh.y, dpBh.x) / max(rBh, 0.001);
          vec2 radDir = dpBh / max(rBh, 0.001);

          float swirl1 = sin(angBh * 5.0 - u_time * 1.75 + rBh * 16.0);
          float swirl2 = cos(angBh * 9.0 - u_time * 2.55 - rBh * 22.0);
          float swirlMix = swirl1 * 0.64 + swirl2 * 0.36;

          vec2 haloDisp = (
            tang * (0.0155 * swirlMix + 0.0075 * sin(u_time * 1.05 + rBh * 11.0)) +
            radDir * (0.0052 * sin(angBh * 4.0 - u_time * 1.90))
          ) * haloBand;
          haloDisp.x /= iAsp;

          // 4. Tilted Cosmic Ocean Rolling Swells & Perspective Travelling Waves
          float horizon = 0.365 + 0.485 * uv.x;
          float seaDepth = uv.y - horizon;
          float seaMask = smoothstep(-0.022, 0.078, seaDepth) * planetSafe;
          float uSea = uv.x * 0.898 + uv.y * 0.440;
          float pDepth = max(0.020, seaDepth + 0.036);

          float swell1 = sin(uSea * 21.0 - 1.18 / pDepth - u_time * 2.15);
          float swell2 = sin(uSea * 38.0 + 0.82 / pDepth - u_time * 2.95 + swell1 * 0.68);
          float swell3 = cos(uSea * 12.0 - pDepth * 15.0 - u_time * 1.45);

          float waveAmp = (0.0045 + 0.0175 * clamp(seaDepth * 1.85, 0.0, 1.0)) * seaMask;
          vec2 seaDisp = vec2(
            (swell1 * 0.56 + swell2 * 0.32) * waveAmp * 0.88,
            (swell2 * 0.46 + swell3 * 0.46) * waveAmp * 0.64
          );

          // 5. Interactive Cursor Schwarzschild Gravitational Lensing
          vec2 mouseUv = coverUv(u_mouse.xy, cAsp, iAsp);
          vec2 dm = vec2((uv.x - mouseUv.x) * iAsp, uv.y - mouseUv.y);
          float rm = length(dm);
          float lensStrength = u_mouse.z * planetSafe * coreMask * exp(-rm * rm * 20.0);
          vec2 lensTang = vec2(-dm.y, dm.x) / max(rm, 0.012);
          vec2 lensDisp = (
            (dm / max(rm, 0.018)) * (-0.016 * sin(rm * 26.0 - u_time * 3.8)) +
            lensTang * 0.014
          ) * lensStrength;
          lensDisp.x /= iAsp;

          vec2 sampleUv = clamp(uv + haloDisp + seaDisp + lensDisp, vec2(0.002), vec2(0.998));
          vec3 texCol = texture2D(u_tex, sampleUv).rgb;
          float lum = dot(texCol, vec3(0.299, 0.587, 0.114));

          // Silver-gelatin S-curve contrast matching website monochrome aesthetic
          lum = clamp((lum - 0.5) * 1.09 + 0.49, 0.0, 1.0);

          // Flowing relativistic photon caustics along bright accretion filaments
          float filament = sin(angBh * 11.0 - u_time * 2.75 + rBh * 28.0) * 0.5 + 0.5;
          float photonShimmer = pow(filament, 2.1) * haloBand * smoothstep(0.24, 0.86, lum) * 0.17;

          // Travelling silver specular glints on rolling ocean crests
          float crest = pow(max(0.0, swell1 * 0.62 + swell2 * 0.38), 2.8);
          float seaGlint = crest * seaMask * smoothstep(0.09, 0.72, lum) * 0.15;

          // 6. 24 Orbiting & Skimming Silver Photon Stipple Motes
          float sparks = 0.0;
          for (int i = 0; i < 24; i++) {
            float fi = float(i);
            float h1 = fract(sin(fi * 12.9898 + 4.1414) * 43758.5453);
            float h2 = fract(sin(fi * 78.2330 + 1.7171) * 29432.1357);
            vec2 mPos;
            if (i < 15) {
              float orbR = 0.372 + h1 * 0.255;
              float dir = (mod(fi, 2.0) < 0.5) ? 1.0 : -0.72;
              float orbA = h2 * 6.283185 + u_time * (0.24 + h1 * 0.34) * dir;
              mPos = vec2(bhCenter.x + (cos(orbA) * orbR) / iAsp, bhCenter.y + sin(orbA) * orbR);
            } else {
              float fx = fract(h1 + u_time * (0.032 + h2 * 0.035));
              float hy = 0.365 + 0.485 * fx;
              mPos = vec2(fx, hy + 0.015 + h2 * 0.15 + sin(u_time * 2.1 + fx * 15.0) * 0.010);
            }
            vec2 dSpark = vec2((uv.x - mPos.x) * iAsp, uv.y - mPos.y);
            float d2 = dot(dSpark, dSpark);
            float twinkle = 0.55 + 0.45 * sin(u_time * (2.4 + h1 * 2.2) + fi * 1.9);
            sparks += exp(-d2 * 42000.0) * twinkle * 0.55 * planetSafe;
          }

          float finalLum = clamp(lum + photonShimmer + seaGlint + sparks, 0.0, 1.0);
          gl_FragColor = vec4(vec3(finalLum), 1.0);
        }
      `;

      function compileShader(type, src) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      }

      const vs = compileShader(gl.VERTEX_SHADER, vsSource);
      const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
      if (!vs || !fs) {
        start2DFallback();
        return;
      }

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        start2DFallback();
        return;
      }

      gl.useProgram(prog);

      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const aPos = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // Critical NPOT (736x414) WebGL1 texture settings
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);

      const uTime = gl.getUniformLocation(prog, 'u_time');
      const uRes = gl.getUniformLocation(prog, 'u_res');
      const uImgRes = gl.getUniformLocation(prog, 'u_imgRes');
      const uMouse = gl.getUniformLocation(prog, 'u_mouse');
      const uTex = gl.getUniformLocation(prog, 'u_tex');

      gl.uniform1i(uTex, 0);
      gl.uniform2f(uImgRes, img.naturalWidth || 736, img.naturalHeight || 414);

      cleanupGl = () => {
        gl.deleteTexture(tex);
        gl.deleteBuffer(quadBuf);
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      };

      canvas.classList.add('is-ready');
      const t0 = performance.now();

      function tickGl(now) {
        if (destroyed) return;
        const t = (now - t0) * 0.001;
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(2, Math.floor(rect.width * dpr));
        const h = Math.max(2, Math.floor(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }

        pointer.active += (pointer.targetActive - pointer.active) * 0.08;

        gl.uniform1f(uTime, t);
        gl.uniform2f(uRes, w, h);
        gl.uniform3f(uMouse, pointer.x, pointer.y, pointer.active);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        rafId = requestAnimationFrame(tickGl);
      }

      rafId = requestAnimationFrame(tickGl);
    }

    img.onload = () => {
      if (!destroyed) startWebGL();
    };
    img.src = imgSrc;

    return {
      destroy() {
        destroyed = true;
        if (rafId) cancelAnimationFrame(rafId);
        host.removeEventListener('pointermove', onMove);
        host.removeEventListener('pointerleave', onLeave);
        if (cleanupGl) cleanupGl();
      }
    };
  }

  window.GestaltArt = {
    mountGlobalTrajectoryField,
    mountHeroSculpture,
    renderMotifCanvas,
    mountCosmosFlowCanvas
  };
})();
