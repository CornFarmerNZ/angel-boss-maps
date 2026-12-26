(() => {
  const MANIFEST_URL = 'sprites/index.json';
  const SHP_BASE = 'sprites/shp/';

  let manifest = null;
  const rawCache = new Map();     // fileIdx -> Promise<{ frames }>
  const variantCache = new Map(); // cacheKey -> Promise<{ canvases, boxW, boxH }>
  const active = new Set();       // currently visible animated instances
  let rafId = 0;

  /* ---------- Binary EWSP + TLHS (.SHP) Decoder ---------- */
  function rgb565ToRgb(c) {
    return [
      ((c >> 11) & 0x1f) * 255 / 31 | 0,
      ((c >> 5) & 0x3f) * 255 / 63 | 0,
      (c & 0x1f) * 255 / 31 | 0,
    ];
  }

  function decodeTLHSLayer(bytes, dv, off, sharedPal565, rgba, outW, outH) {
    if (bytes[off] !== 0x54 || bytes[off + 1] !== 0x4c || bytes[off + 2] !== 0x48 || bytes[off + 3] !== 0x53) {
      return;
    }
    const fmt = dv.getUint32(off + 8, true);
    const keycolor = dv.getUint32(off + 16, true);
    const h = dv.getUint32(off + 24, true);
    const subOff = dv.getUint32(off + 52, true);
    const paloff = dv.getUint32(off + 64, true);

    // Decode nested opaque TLHS sub-frame first when present (used by fmt=4 translucent sprites)
    if (subOff && off + subOff + 80 <= bytes.length &&
        bytes[off + subOff] === 0x54 && bytes[off + subOff + 1] === 0x4c &&
        bytes[off + subOff + 2] === 0x48 && bytes[off + subOff + 3] === 0x53) {
      decodeTLHSLayer(bytes, dv, off + subOff, sharedPal565, rgba, outW, outH);
    }

    let pal565 = sharedPal565;
    if (paloff) {
      pal565 = new Uint16Array(256);
      for (let i = 0; i < 256; i++) pal565[i] = dv.getUint16(off + paloff + i * 2, true);
    }
    let palRgb = null;
    if (pal565) {
      palRgb = new Uint8Array(256 * 3);
      for (let i = 0; i < 256; i++) {
        const [r, g, b] = rgb565ToRgb(pal565[i]);
        palRgb[i * 3] = r;
        palRgb[i * 3 + 1] = g;
        palRgb[i * 3 + 2] = b;
      }
    }

    for (let y = 0; y < h && y < outH; y++) {
      let sp = off + dv.getUint32(off + 80 + y * 4, true);
      while (sp + 8 <= bytes.length) {
        const cnt = dv.getUint16(sp, true);
        const x = dv.getUint16(sp + 2, true);
        const doff = dv.getUint32(sp + 4, true);
        sp += 8;
        if (x === 0xffff || cnt === 0) break;
        const baseOff = off + doff;
        for (let i = 0; i < cnt; i++) {
          const px = x + i;
          if (px >= outW) break;
          const dst = (y * outW + px) * 4;
          let r, g, b, a;
          if (fmt === 2 && palRgb) {
            const idx = bytes[baseOff + i];
            if (pal565[idx] === keycolor) continue;
            r = palRgb[idx * 3]; g = palRgb[idx * 3 + 1]; b = palRgb[idx * 3 + 2]; a = 255;
          } else if (fmt === 2 && !palRgb) {
            const c = dv.getUint16(baseOff + i * 2, true);
            if (c === keycolor) continue;
            [r, g, b] = rgb565ToRgb(c); a = 255;
          } else if (fmt === 4 && palRgb) {
            const idx = bytes[baseOff + i * 2];
            a = bytes[baseOff + i * 2 + 1];
            if (a === 0) continue;
            r = palRgb[idx * 3]; g = palRgb[idx * 3 + 1]; b = palRgb[idx * 3 + 2];
          } else {
            continue;
          }
          if (a === 255 || rgba[dst + 3] === 0) {
            rgba[dst] = r; rgba[dst + 1] = g; rgba[dst + 2] = b; rgba[dst + 3] = a;
          } else {
            const inv = 255 - a;
            rgba[dst] = (r * a + rgba[dst] * inv) / 255 | 0;
            rgba[dst + 1] = (g * a + rgba[dst + 1] * inv) / 255 | 0;
            rgba[dst + 2] = (b * a + rgba[dst + 2] * inv) / 255 | 0;
            rgba[dst + 3] = Math.min(255, a + ((rgba[dst + 3] * inv) / 255 | 0));
          }
        }
      }
    }
  }

  function decodeTLHS(bytes, dv, off, sharedPal565) {
    if (bytes[off] !== 0x54 || bytes[off + 1] !== 0x4c || bytes[off + 2] !== 0x48 || bytes[off + 3] !== 0x53) {
      return null;
    }
    const w = dv.getUint32(off + 20, true);
    const h = dv.getUint32(off + 24, true);
    const ox = dv.getInt32(off + 28, true);
    const oy = dv.getInt32(off + 32, true);
    const rgba = new Uint8ClampedArray(w * h * 4);
    decodeTLHSLayer(bytes, dv, off, sharedPal565, rgba, w, h);
    return { w, h, ox, oy, rgba };
  }

  function decodeEWSP(buffer) {
    const bytes = new Uint8Array(buffer);
    const dv = new DataView(buffer);
    if (bytes[0] !== 0x45 || bytes[1] !== 0x57 || bytes[2] !== 0x53 || bytes[3] !== 0x50) {
      // Fallback: standalone TLHS .SHP
      const single = decodeTLHS(bytes, dv, 0, null);
      return single ? { frames: [single] } : null;
    }
    const nframes = dv.getUint32(8, true);
    const offTbl = dv.getUint32(12, true);
    const offPal = dv.getUint32(16, true);
    let sharedPal565 = null;
    if (offPal) {
      sharedPal565 = new Uint16Array(256);
      for (let i = 0; i < 256; i++) sharedPal565[i] = dv.getUint16(offPal + i * 2, true);
    }
    const frames = [];
    for (let i = 0; i < nframes; i++) {
      const doff = dv.getUint32(offTbl + i * 12 + 4, true);
      const fr = decodeTLHS(bytes, dv, doff, sharedPal565);
      if (fr) frames.push(fr);
    }
    return frames.length ? { frames } : null;
  }

  /* ---------- HLS Color Bias Tinting (BaseBias / MaskBias) ---------- */
  function rgbToHls(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, l, 0];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h / 6, l, s];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hlsToRgb(h, l, s) {
    if (s === 0) return [l, l, l];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
  }

  function applyBias(rgba, biasTuple) {
    if (!biasTuple || !biasTuple[0] || !biasTuple[1]) return rgba;
    const [biasVal, color565, rng = 160] = biasTuple;
    const dh = (biasVal & 0xff) / 60;
    const sRaw = (biasVal >> 8) & 0xff;
    const lRaw = (biasVal >> 16) & 0xff;
    const ds = (sRaw >= 128 ? sRaw - 256 : sRaw) / 100;
    const dl = (lRaw >= 128 ? lRaw - 256 : lRaw) / 100;
    const target = rgb565ToRgb(color565);
    const rngSq = rng * rng;
    const out = new Uint8ClampedArray(rgba);
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] === 0) continue;
      const r = out[i], g = out[i + 1], b = out[i + 2];
      const dr = r - target[0], dg = g - target[1], db = b - target[2];
      if (dr * dr + dg * dg + db * db > rngSq) continue;
      let [h, l, s] = rgbToHls(r / 255, g / 255, b / 255);
      h = (h + dh) % 1;
      if (h < 0) h += 1;
      s = Math.max(0, Math.min(1, s + ds));
      l = Math.max(0, Math.min(1, l + dl));
      const [nr, ng, nb] = hlsToRgb(h, l, s);
      out[i] = (nr * 255 + 0.5) | 0;
      out[i + 1] = (ng * 255 + 0.5) | 0;
      out[i + 2] = (nb * 255 + 0.5) | 0;
    }
    return out;
  }

  function loadRawSpr(fileIdx) {
    if (!rawCache.has(fileIdx)) {
      const url = SHP_BASE + manifest.files[fileIdx];
      rawCache.set(fileIdx, fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(buf => buf ? decodeEWSP(buf) : null).catch(() => null));
    }
    return rawCache.get(fileIdx);
  }

  function loadVariant(rec) {
    const [fileIdx, , , baseBias = null] = rec;
    const key = JSON.stringify([fileIdx, baseBias]);
    if (!variantCache.has(key)) {
      variantCache.set(key, loadRawSpr(fileIdx).then(raw => {
        if (!raw) return null;
        const frames = raw.frames;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const f of frames) {
          minX = Math.min(minX, -f.ox);
          minY = Math.min(minY, -f.oy);
          maxX = Math.max(maxX, f.w - f.ox);
          maxY = Math.max(maxY, f.h - f.oy);
        }
        const boxW = Math.max(1, maxX - minX);
        const boxH = Math.max(1, maxY - minY);
        const canvases = frames.map(f => {
          let rgba = f.rgba;
          if (baseBias) rgba = applyBias(rgba, baseBias);
          const c = document.createElement('canvas');
          c.width = boxW;
          c.height = boxH;
          const ctx = c.getContext('2d');
          const imgData = new ImageData(rgba, f.w, f.h);
          ctx.putImageData(imgData, -f.ox - minX, -f.oy - minY);
          return c;
        });
        return { canvases, boxW, boxH };
      }));
    }
    return variantCache.get(key);
  }

  /* ---------- Animation Scheduler ---------- */
  function tick(now) {
    rafId = 0;
    if (document.hidden || active.size === 0) return;
    for (const inst of active) {
      if (!inst.canvas.isConnected) {
        active.delete(inst);
        continue;
      }
      if (now - inst.last >= inst.delay) {
        inst.last = now;
        inst.step = (inst.step + 1) % inst.seq.length;
        inst.draw();
      }
    }
    if (active.size > 0) rafId = requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (!rafId && !document.hidden && active.size > 0) {
      rafId = requestAnimationFrame(tick);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) ensureLoop();
  });

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const host = entry.target;
      const inst = host._shpInst;
      if (!inst) continue;
      if (entry.isIntersecting) {
        if (!inst.loaded) {
          inst.loaded = true;
          loadVariant(inst.rec).then(variant => {
            if (!variant || !host.isConnected) return;
            inst.variant = variant;
            inst.canvas.width = variant.boxW;
            inst.canvas.height = variant.boxH;
            inst.draw();
            if (inst.img && inst.img.parentNode) {
              inst.img.replaceWith(inst.canvas);
              observer.unobserve(inst.img);
              inst.canvas._shpInst = inst;
              observer.observe(inst.canvas);
            }
            active.add(inst);
            ensureLoop();
          });
        } else if (inst.variant) {
          active.add(inst);
          ensureLoop();
        }
      } else {
        active.delete(inst);
      }
    }
  }, { rootMargin: '140px' });

  function attachToImg(img, rec, extraClass) {
    if (img.dataset.shpBound) return;
    img.dataset.shpBound = '1';
    const canvas = document.createElement('canvas');
    canvas.className = (img.className ? img.className + ' ' : '') + 'shp-anim' + (extraClass ? ' ' + extraClass : '');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', img.alt || 'Animated sprite');
    const ctx = canvas.getContext('2d');
    const [, seq, delay] = rec;
    const inst = {
      img,
      canvas,
      ctx,
      rec,
      seq,
      delay,
      step: 0,
      last: performance.now(),
      loaded: false,
      variant: null,
      draw() {
        if (!this.variant) return;
        const frameIdx = this.seq[this.step] ?? 0;
        const frame = this.variant.canvases[frameIdx] || this.variant.canvases[0];
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.drawImage(frame, 0, 0);
      },
    };
    img._shpInst = inst;
    observer.observe(img);
  }

  /* ---------- Upgrade Boss Maps & Pet Cards ---------- */
  function upgradeBosses() {
    if (!manifest?.bosses) return;
    document.querySelectorAll('#gallery img.bspr').forEach(img => {
      const m = (img.getAttribute('src') || '').match(/sprites\/(\d+)\.png$/i);
      if (!m) return;
      const rec = manifest.bosses[m[1]];
      if (rec) attachToImg(img, rec, 'boss-shp');
    });
  }

  function upgradePets() {
    if (!manifest?.pets) return;
    document.querySelectorAll('#pet-grid article').forEach(article => {
      if (article.dataset.shpChecked) return;
      article.dataset.shpChecked = '1';
      const sm = article.querySelector('small');
      const m = sm?.textContent?.match(/^#(\d+)/);
      if (!m) return;
      const rec = manifest.pets[m[1]];
      if (!rec) return;
      const span = article.querySelector(':scope > div > span');
      if (!span) return;
      let img = span.querySelector('img');
      if (!img) {
        // Pet without static PNG portrait: create placeholder img to swap once decoded
        img = document.createElement('img');
        img.alt = article.querySelector('h3')?.textContent || '';
        img.className = 'pet-shp-placeholder';
        span.replaceChildren(img);
      }
      attachToImg(img, rec, 'pet-shp');
    });
  }

  fetch(MANIFEST_URL)
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (!data) return;
      manifest = data;
      upgradeBosses();
      upgradePets();
      const petGrid = document.getElementById('pet-grid');
      if (petGrid) {
        new MutationObserver(upgradePets).observe(petGrid, { childList: true });
      }
    })
    .catch(() => {});
})();
