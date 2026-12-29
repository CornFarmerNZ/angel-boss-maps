(() => {
  const TARGET_REALM = 'Venus(NEW)-1';
  const DATA_URL = 'https://gist.githubusercontent.com/CornFarmerNZ/fa3634688a9c9337bebd3774e2d96a96/raw/stalls.json';
  const ICONS_URL = 'item_icons/index.json';
  const DETAILS_URL = 'item_icons/details.json';
  const META_URL = 'market_assets/item_meta.json?v=2';

  const colourRegex = /\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*)/ig;
  const fmtComma = new Intl.NumberFormat();

  const $ = id => document.getElementById(id);
  const market = $('market');
  const statusEl = $('market-status');
  const errEl = $('market-error');

  function makeFilterState(defaultSort) {
    return {
      q: '',
      sides: new Set(['sell', 'buy']),
      sort: defaultSort,
      advOpen: false,
      kinds: new Set(['Normal', 'Silver', 'Gold']),
      currencies: new Set(['Gold', '100 million Angelic Voucher']),
      hasGreen: false,
      enh: 0,
      minSockets: 0,
    };
  }

  let data = [], lastPayload = '', pending = false, error = '', assetsPromise = null;
  const state = {
    icons: null,
    fixedIcons: null,
    catalog: new Map(),
    itemMeta: new Map(),
    cmpSide: 'sell',
    cmpLimit: 12,
    cmpFilter: makeFilterState('stalls'),
    stlLimit: 12,
    stlFilter: makeFilterState('newest'),
    stallTabs: new Map(),
    expandedGroups: new Set(),
    collapsedStalls: new Set(),
  };

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function finiteNum(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function svgIcon(pathD) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'currentColor');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', pathD);
    svg.append(p);
    return svg;
  }

  const ICONS = {
    pin: 'M6 1h4v2H9v4l2 2v1H8.5v5h-1v-5H5V9l2-2V3H6V1z',
    close: 'M3 2l5 5 5-5 1 1-5 5 5 5-1 1-5-5-5 5-1-1 5-5-5-5 1-1z',
    chat: 'M2 3h12v8H6l-3 3v-3H2V3zm2 3v1h2V6H4zm3 0v1h2V6H7zm3 0v1h2V6h-2z',
    info: 'M7 3h2v2H7V3zm0 4h2v6H7V7zM1 8a7 7 0 1114 0A7 7 0 011 8zm1.5 0a5.5 5.5 0 1011 0 5.5 5.5 0 00-11 0z',
    scroll: 'M3 2h9v2h2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V4h1V2zm1 2v8h8V4H4zm1 2h6v1H5V6zm0 2h6v1H5V8zm0 2h4v1H5v-1z',
    stallPot: 'M5 1h6v2h-1v1l2 2v6l-1 1H5l-1-1V6l2-2V3H5V1zm1.5 5.5v4h3v-4h-3zM2 2h1.5v1.5H2V2zm10.5 0H14v1.5h-1.5V2zm0 10.5H14V14h-1.5v-1.5zM2 12.5h1.5V14H2v-1.5z',
    sellTag: 'M2 2h6l6 6-6 6-6-6V2zm3 2a1 1 0 100 2 1 1 0 000-2z',
    buyBag: 'M5 5V4a3 3 0 016 0v1h3l-1 9H3L2 5h3zm2 0h2V4a1 1 0 00-2 0v1z',
  };

  // Shared overlay nodes (tooltip, modal, toast)
  const tip = el('div', '', '');
  tip.id = 'ao-tooltip';
  tip.hidden = true;

  const modalBackdrop = el('div', '', '');
  modalBackdrop.id = 'ao-modal-backdrop';
  modalBackdrop.hidden = true;
  const modalSlot = el('div', '', '');
  modalSlot.id = 'ao-modal-slot';
  modalBackdrop.append(modalSlot);

  const toastEl = el('div', '', '');
  toastEl.id = 'ao-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.hidden = true;
  document.body.append(tip, modalBackdrop, toastEl);

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }
  function copyText(text, label) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(`Copied ${label}: ${text}`),
        () => showToast(`${label}: ${text}`)
      );
    } else showToast(`${label}: ${text}`);
  }

  function normalizeEquipment(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    return {
      enhancement: finiteNum(raw.enhancement, 0),
      piercings: finiteNum(raw.piercings, 0),
      gems: Array.isArray(raw.gems) ? raw.gems.filter(g => typeof g === 'string') : [],
      bonuses: Array.isArray(raw.bonuses) ? raw.bonuses.filter(b => typeof b === 'string') : [],
      durability: typeof raw.durability === 'string' ? raw.durability : '',
      uses: raw.uses != null ? finiteNum(raw.uses, 0) : 0,
    };
  }
  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const rawId = raw.id;
    let id = null;
    if (typeof rawId === 'number' && Number.isInteger(rawId) && rawId >= 0) id = rawId;
    else if (typeof rawId === 'string' && /^\d+$/.test(rawId)) id = Number(rawId);
    return {
      id,
      name: typeof raw.name === 'string' ? raw.name : '',
      quantity: finiteNum(raw.quantity, 0),
      price: finiteNum(raw.price, 0),
      currency: typeof raw.currency === 'string' ? raw.currency : '',
      buying: Boolean(raw.buying),
      details: typeof raw.details === 'string' ? raw.details : '',
      equipment: normalizeEquipment(raw.equipment),
      pet: raw.pet && typeof raw.pet === 'object' ? raw.pet : null,
      gachaDrops: Array.isArray(raw.gachaDrops) ? raw.gachaDrops : null,
      setInfo: raw.setInfo && typeof raw.setInfo === 'object' ? raw.setInfo : null,
      collectionLine: typeof raw.collectionLine === 'string' ? raw.collectionLine : '',
    };
  }
  function normalizeStalls(raw) {
    if (!Array.isArray(raw)) throw new Error('Invalid stalls payload');
    const out = [];
    for (const stall of raw) {
      if (!stall || typeof stall !== 'object' || Array.isArray(stall)) continue;
      if (!Array.isArray(stall.items)) continue;
      const realm = typeof stall.realm === 'string' ? stall.realm : '';
      if (realm && realm !== TARGET_REALM) continue;
      const items = [];
      for (const it of stall.items) {
        const n = normalizeItem(it);
        if (n) items.push(n);
      }
      out.push({
        realm,
        owner: typeof stall.owner === 'string' ? stall.owner : '',
        title: typeof stall.title === 'string' ? stall.title : '',
        type: typeof stall.type === 'string' ? stall.type : 'Normal',
        time: typeof stall.time === 'string' || typeof stall.time === 'number' ? stall.time : '',
        x: typeof stall.x === 'number' && Number.isFinite(stall.x) ? stall.x : null,
        y: typeof stall.y === 'number' && Number.isFinite(stall.y) ? stall.y : null,
        items,
      });
    }
    return out;
  }

  function stallKey(s) { return `${s.realm}::${s.owner}`; }
  function isVoucher(currency) { return /voucher/i.test(currency || ''); }
  function goldEquivalent(price, currency) { return isVoucher(currency) ? price * 100_000_000 : price; }
  function priceTierClass(price, currency) {
    const g = goldEquivalent(price, currency);
    if (g >= 1_000_000_000) return 'p-t5';
    if (g >= 100_000_000) return 'p-t4';
    if (g >= 10_000_000) return 'p-t3';
    if (g >= 1_000_000) return 'p-t2';
    if (g >= 100_000) return 'p-t1';
    return 'p-t0';
  }
  function timeAgo(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return 'Unknown';
    const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 48) return `${hrs}h ago`;
    return d.toLocaleDateString();
  }
  function itemName(item) {
    const raw = item.name || '';
    if (raw && !/^Item #\d+$/i.test(raw)) return raw;
    const entry = item.id != null ? state.catalog.get(String(item.id)) : null;
    if (!entry?.[0]) return raw || (item.id != null ? `Item #${item.id}` : 'Unknown item');
    const enh = item.equipment?.enhancement;
    return enh ? `${entry[0]} (+${enh})` : entry[0];
  }
  function stripEnhSuffix(name) { return String(name || '').replace(/\s*\(\+\d+\)\s*$/, '').trim(); }
  function itemTooltipText(item) {
    const entry = item.id != null ? state.catalog.get(String(item.id)) : null;
    const parts = [];
    if (item.details) parts.push(item.details.trim());
    if (entry?.[1] && (!item.details || !entry[1].includes(item.details.trim()))) parts.push(entry[1].trim());
    return parts.join('\n\n');
  }
  function getPetBase(item) {
    const meta = item.id != null ? state.itemMeta.get(String(item.id)) : null;
    return meta?.pet || null;
  }
  function detectRarity(item, name, catText) {
    const meta = item.id != null ? state.itemMeta.get(String(item.id)) : null;
    if (meta?.c) return meta.c;
    if (meta?.s) return 'gold';
    if (/rank\s*v\b|skill:.*\bV\b/i.test(name) || /rank\s*V\b/i.test(catText)) return 'gold';
    return 'normal';
  }
  function itemFrameClass(item) {
    const meta = item.id != null ? state.itemMeta.get(String(item.id)) : null;
    if (meta?.c === 'cyan') return 'frame-cyan';
    if (meta?.s || meta?.c === 'gold') return 'frame-gold';
    return '';
  }

  function makeSprite(item, name) {
    if (item.id != null) {
      const key = String(item.id);
      if (state.fixedIcons && state.fixedIcons.items.has(key)) {
        const idx = state.fixedIcons.items.get(key);
        const col = idx % state.fixedIcons.cols;
        const row = Math.floor(idx / state.fixedIcons.cols);
        const sp = el('span', '', 'item-sprite');
        sp.setAttribute('role', 'img');
        sp.setAttribute('aria-label', name);
        sp.style.backgroundImage = 'url("market_assets/icons_fixed.png?v=2")';
        sp.style.backgroundPosition = `${-col * state.fixedIcons.cell}px ${-row * state.fixedIcons.cell}px`;
        return sp;
      }
      if (state.icons && state.icons.items.has(key)) {
        const idx = state.icons.items.get(key);
        const perSheet = state.icons.cols * state.icons.rows;
        const sheet = Math.floor(idx / perSheet);
        const local = idx % perSheet;
        const col = local % state.icons.cols;
        const row = Math.floor(local / state.icons.cols);
        const sp = el('span', '', 'item-sprite');
        sp.setAttribute('role', 'img');
        sp.setAttribute('aria-label', name);
        sp.style.backgroundImage = `url("item_icons/sheet_${sheet}.png")`;
        sp.style.backgroundPosition = `${-col * state.icons.cell}px ${-row * state.icons.cell}px`;
        return sp;
      }
    }
    return el('span', '?', 'item-sprite-fallback');
  }

  function makeVoucherChip(qty) {
    const chip = el('span', '', 'v-voucher-chip');
    chip.title = `${fmtComma.format(qty)} × 100 million Angelic Voucher (${fmtComma.format(qty * 100_000_000)} Gold eq.)`;
    chip.append(makeSprite({ id: 42399 }, '100 million Angelic Voucher'), el('span', String(qty), 'v-voucher-qty'));
    return chip;
  }
  function makePriceNode(price, currency) {
    const wrap = el('span', '', 'v-price-val-wrap');
    if (isVoucher(currency)) wrap.append(makeVoucherChip(price));
    else wrap.append(el('span', String(Number(price) || 0), `v-price-val ${priceTierClass(price, currency)}`));
    return wrap;
  }

  /* Authentic Slate-Glass Tooltip */
  function stripColorCodes(raw) {
    return String(raw || '').replace(colourRegex, '');
  }
  function isRichDetails(raw) {
    const d = String(raw || '');
    if (!d.trim()) return false;
    return /─|Can Equip|Base Form:|Weight:|Usable|Collection:|LSHIFT|PD Dismantle/i.test(d);
  }
  function createColorParser() {
    let cls = '';
    let hex = '';
    const applyTag = tag => {
      const t = tag.toLowerCase();
      if (t === '/c*') { cls = ''; hex = ''; return; }
      if (t === '/c$b' || t === '/c#00ff00') { cls = 'aot-green'; hex = ''; return; }
      if (t === '/c$3') { cls = 'aot-gold'; hex = ''; return; }
      if (t === '/c$2') { cls = 'aot-cyan'; hex = ''; return; }
      if (t === '/c$4' || t === '/c#777777') { cls = 'aot-muted'; hex = ''; return; }
      if (t === '/c#c894ff') { cls = 'aot-purple'; hex = ''; return; }
      if (t === '/c#9a9cf7') { cls = 'aot-gems-title'; hex = ''; return; }
      if (t === '/c#ff0000') { cls = 'aot-req-red'; hex = ''; return; }
      if (t === '/c#ffffff') { cls = ''; hex = ''; return; }
      const hm = t.match(/^\/c(#[0-9a-f]{6})$/);
      if (hm) { cls = ''; hex = hm[1]; }
    };
    return {
      append(parent, rawText) {
        const parts = String(rawText || '').split(/(\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*))/ig);
        for (const part of parts) {
          if (!part) continue;
          if (/^\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*)$/i.test(part)) { applyTag(part); continue; }
          if (cls || hex) {
            const sp = el('span', part, cls);
            if (hex) sp.style.color = hex;
            parent.append(sp);
          } else {
            parent.append(document.createTextNode(part));
          }
        }
      },
      peek() { return { cls, hex }; },
      reset() { cls = ''; hex = ''; },
    };
  }
  function renderColoredText(raw) {
    const box = el('div', '', 'aot-desc');
    createColorParser().append(box, raw);
    return box;
  }
  function buildRichTooltipContent(item, stall, fullName, baseName, enh, rarity) {
    const rawLines = String(item.details || '').replace(/\r/g, '').split('\n');
    // Remove [Current Equipment] compare-header artifact and <[LSHIFT] Compare On/Off> footer
    const cleaned = [];
    for (const raw of rawLines) {
      const plain = stripColorCodes(raw).trim();
      if (/^<\[LSHIFT\]\s*Compare\s*(On|Off)>$/i.test(plain)) continue;
      if (/^\[Current Equipment\]$/i.test(plain)) continue;
      cleaned.push(raw);
    }
    while (cleaned.length && (!stripColorCodes(cleaned[cleaned.length - 1]).trim() || /^─{3,}$/.test(stripColorCodes(cleaned[cleaned.length - 1]).trim()))) {
      cleaned.pop();
    }
    if (!cleaned.length) return null;

    // Join wrapped "Collection: ... Value\n: 7" lines
    const lines = [];
    for (const raw of cleaned) {
      const plain = stripColorCodes(raw).trim();
      if (lines.length && /^:\s*\d/.test(plain) && /Value$/i.test(stripColorCodes(lines[lines.length - 1]).trim())) {
        lines[lines.length - 1] = lines[lines.length - 1].trimEnd() + raw.trim();
      } else {
        lines.push(raw);
      }
    }

    const frag = document.createDocumentFragment();
    let isWide = false;
    const parser = createColorParser();

    // Title line (first line of item.details)
    const titleRaw = lines[0];
    const hasTitleTag = colourRegex.test(titleRaw);
    colourRegex.lastIndex = 0;

    const top = el('div', '', 'aot-top');
    const fCls = itemFrameClass(item);
    const iconFrame = el('div', '', `aot-icon-frame${fCls ? ` ${fCls}` : ''}`);
    iconFrame.append(makeSprite(item, baseName));

    const headLines = el('div', '', 'aot-head-lines');
    const nameEl = el('div', '', `aot-name${!hasTitleTag && rarity !== 'normal' && rarity !== 'white' ? ` rarity-${rarity}` : ''}`);
    if (hasTitleTag) {
      parser.append(nameEl, titleRaw);
      parser.reset();
    } else {
      nameEl.append(document.createTextNode(stripColorCodes(titleRaw).trim() || baseName));
      if (enh > 0 && !/\(\+\d+\)/.test(titleRaw)) nameEl.append(el('span', `(+${enh})`, 'aot-enh'));
    }
    headLines.append(nameEl);

    // Split lines after title into header block (before first divider) and body
    let bodyStart = lines.length;
    for (let i = 1; i < lines.length; i++) {
      const p = stripColorCodes(lines[i]).trim();
      if (/^─{3,}$/.test(p) || /^.+\s+─{3,}$/.test(p)) { bodyStart = i; break; }
    }
    const headerRest = lines.slice(1, bodyStart).filter(l => stripColorCodes(l).trim() !== '');
    const metaBlock = el('div', '', 'aot-meta-block');
    for (let i = 0; i < headerRest.length; i++) {
      const lineNode = el('div', '', 'aot-meta-line');
      parser.append(lineNode, headerRest[i].trim());
      if (i < 2) headLines.append(lineNode);
      else metaBlock.append(lineNode);
    }
    top.append(iconFrame, headLines);
    frag.append(top);
    if (metaBlock.childNodes.length) frag.append(metaBlock);

    // Body lines
    let i = bodyStart;
    let inPetAttrs = false;
    while (i < lines.length) {
      const raw = lines[i];
      const plain = stripColorCodes(raw).trim();
      if (!plain) { i++; continue; }

      if (/^─{3,}$/.test(plain)) {
        inPetAttrs = false;
        frag.append(el('hr', '', 'aot-divider'));
        i++;
        continue;
      }
      const inDiv = raw.match(/^(.+?)\s+─{3,}\s*$/);
      if (inDiv) {
        inPetAttrs = false;
        const divRow = el('div', '', 'aot-inline-div');
        parser.append(divRow, inDiv[1].trim());
        frag.append(divRow);
        i++;
        continue;
      }

      if (/^Attributes:?$/i.test(plain)) {
        inPetAttrs = true;
        const lineEl = el('div', '', 'aot-pet-line');
        parser.append(lineEl, raw.trim());
        frag.append(lineEl);
        i++;
        continue;
      }

      if (inPetAttrs && /^\s+/.test(raw)) {
        isWide = true;
        const pLine = el('div', '', 'aot-pet-attr');
        parser.append(pLine, raw.trim());
        frag.append(pLine);
        i++;
        continue;
      }
      if (inPetAttrs) inPetAttrs = false;

      // Check for gacha drop rows (group consecutive rows into aligned table)
      const gachaMatch = plain.match(/^(.+?)\s*\*\s*(\d+)\s+(\d+(?:\.\d+)?%)$/);
      if (gachaMatch) {
        isWide = true;
        const tbl = el('table', '', 'aot-gacha-tbl');
        while (i < lines.length) {
          const gRaw = lines[i];
          const gPlain = stripColorCodes(gRaw).trim();
          const gm = gPlain.match(/^(.+?)\s*\*\s*(\d+)\s+(\d+(?:\.\d+)?%)$/);
          if (!gm) break;
          const tr = el('tr');
          const { cls: pCls, hex: pHex } = parser.peek();
          // Advance parser state over gRaw in case a closing /c* is at end of last drop line
          const dummy = document.createDocumentFragment();
          parser.append(dummy, gRaw);
          const colorCls = pCls || (pHex ? '' : 'aot-cyan');
          const applyC = td => { if (colorCls) td.classList.add(colorCls); if (pHex) td.style.color = pHex; return td; };
          tr.append(
            applyC(el('td', gm[1].trim(), 'g-name')),
            applyC(el('td', '*', 'g-star')),
            applyC(el('td', gm[2], 'g-qty')),
            applyC(el('td', gm[3], 'g-pct')),
          );
          tbl.append(tr);
          i++;
        }
        frag.append(tbl);
        continue;
      }

      // Pet attribute line (with Star Rating:)
      if (/Star Rating:/i.test(plain)) {
        if (/^\s+/.test(raw)) isWide = true;
        const pLine = el('div', '', /^\s+/.test(raw) ? 'aot-pet-attr' : 'aot-pet-line');
        parser.append(pLine, raw.trim());
        frag.append(pLine);
        i++;
        continue;
      }

      // Attack Speed line
      if (/^Attack Speed\s+\d+/i.test(plain)) {
        const spLine = el('div', '', 'aot-atkspd');
        parser.append(spLine, raw.trim());
        frag.append(spLine);
        i++;
        continue;
      }

      // Equipment / mount stat row: e.g. "ATK           /c$b+5792~6030/c* (4348~4586/c$b+1444/c*)" or "MOV /c$b+65%/c* (50%/c$b+15%/c*)"
      const stMatch = raw.trim().match(/^(Max HP|Max MP|ATK|MATK|DEF|MDEF|ACC|EVA|CRI|CATK|TATK|FATK|FDEF|MOV|Weight|Move Speed)\s+(\S.*)$/i);
      if (stMatch && /^[+\d]/.test(stripColorCodes(stMatch[2]).trim())) {
        const row = el('div', '', 'aot-stat-row');
        row.append(el('span', stMatch[1]));
        const val = el('span', '');
        parser.append(val, stMatch[2].trim());
        row.append(val);
        frag.append(row);
        i++;
        continue;
      }

      // Default line (description, socket header, gem names, pet fields, etc.)
      const lineEl = el('div', '', 'aot-desc-line');
      parser.append(lineEl, raw.trim());
      frag.append(lineEl);
      i++;
    }

    if (stall) {
      const sf = el('div', '', 'aot-seller-foot');
      const pTxt = isVoucher(item.currency) ? `${item.price} V` : String(item.price);
      sf.append(el('span', `${stall.owner} (${stall.type})`), el('span', `${pTxt} · ×${item.quantity}`));
      frag.append(sf);
    }
    return { frag, isWide };
  }
  function parseCatalogMeta(catText) {
    const lines = String(catText || '').replace(colourRegex, '').split(/\r?\n/);
    const meta = { headerLine: '', itemLvLine: '', durability: '', attackSpeed: '', stats: [], descLines: [], category: '' };
    let inDesc = false;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { inDesc = true; continue; }
      if (!meta.headerLine && (line.includes('Weight:') || /^(Scroll|Pet|Empty Pet Egg|General|Lucky Bag|Gift Box|Enhancement Tool|Top-Up Item)\b/i.test(line))) {
        meta.headerLine = line;
        meta.category = line.split('/')[0].trim();
        continue;
      }
      if (/^Item LV\./i.test(line)) {
        const keep = [];
        for (const p of line.split('/').map(x => x.trim())) {
          if (/^Durability\s+/i.test(p)) meta.durability = p;
          else keep.push(p);
        }
        meta.itemLvLine = keep.join(' / ');
        continue;
      }
      if (/^Durability\s+/i.test(line)) { meta.durability = line; continue; }
      if (!inDesc && /^Attack Speed\s+\d+/i.test(line)) { meta.attackSpeed = line; continue; }
      if (!inDesc) {
        const sm = line.match(/^(Max HP|Max MP|ATK|MATK|DEF|MDEF|ACC|EVA|CRI|CATK|MOV|Move Speed)\s+\+?(\d+(?:~\d+)?%?)$/i);
        if (sm) {
          const isMov = /^move speed$/i.test(sm[1]);
          meta.stats.push({ label: isMov ? 'MOV' : sm[1], base: isMov && !sm[2].endsWith('%') ? `${sm[2]}%` : sm[2], bonus: null });
          continue;
        }
      }
      inDesc = true;
      meta.descLines.push(line);
    }
    return meta;
  }
  function parseBonusList(bonuses) {
    const out = [];
    for (const b of (bonuses || [])) {
      const m = String(b).replace(colourRegex, '').trim().match(/^(Max HP|Max MP|ATK|MATK|DEF|MDEF|ACC|EVA|CRI|CATK|MOV|Move Speed)\s*\+\s*(\d+%?)$/i);
      if (m) out.push({ label: /^move speed$/i.test(m[1]) ? 'MOV' : m[1], val: m[2] });
      else if (b.trim()) out.push({ label: b.trim(), val: '' });
    }
    return out;
  }
  function mergeStats(baseStats, bonusList) {
    const merged = baseStats.map(s => ({ ...s }));
    const findKey = lbl => merged.find(m => m.label.toLowerCase() === lbl.toLowerCase());
    for (const b of bonusList) {
      if (!b.val) continue;
      const existing = findKey(b.label);
      const bNum = parseInt(b.val, 10);
      const isPct = b.val.endsWith('%');
      if (existing && !Number.isNaN(bNum)) {
        const range = existing.base.match(/^(\d+)~(\d+)$/);
        if (range) {
          existing.total = `${parseInt(range[1], 10) + bNum}~${parseInt(range[2], 10) + bNum}`;
          existing.bonusText = `+${bNum}`;
        } else {
          const baseNum = parseInt(existing.base, 10);
          if (!Number.isNaN(baseNum)) {
            const suf = isPct || existing.base.endsWith('%') ? '%' : '';
            existing.total = `${baseNum + bNum}${suf}`;
            existing.baseDisplay = `${baseNum}${suf}`;
            existing.bonusText = `+${bNum}${suf}`;
          }
        }
      } else merged.push({ label: b.label, base: b.val, onlyBonus: true });
    }
    return merged;
  }
  function parseGachaDrops(rawText) {
    const drops = [];
    for (const l of String(rawText || '').split(/\r?\n/)) {
      const m = l.trim().match(/^(.+?)\s*\*\s*(\d+)\s+(\d+(?:\.\d+)?%)$/);
      if (m) drops.push({ name: m[1].trim(), qty: m[2], pct: m[3] });
    }
    return drops;
  }
  function detectTooltipKind(item, name, catMeta) {
    if (item.gachaDrops?.length || parseGachaDrops(item.details).length) return 'gacha';
    if (item.pet || /^Pet$/i.test(catMeta.category)) return 'pet';
    if (/scroll/i.test(catMeta.category) || /skill:/i.test(name)) return 'scroll';
    if (item.equipment || /\b(Headgear|Armor|Boots|Gloves|Blade|Sword|Spear|Bow|Axe|Staff|Wand|Shield|Mount|Ring|Necklace|Leg|Body|Foot|Hand)\b/i.test(catMeta.headerLine)) return 'equipment';
    return 'general';
  }
  function hasLegacyDisclaimer(item) {
    if (isRichDetails(item.details)) return false;
    const fullName = itemName(item);
    const baseName = stripEnhSuffix(fullName);
    const enh = item.equipment?.enhancement ?? Number(fullName.match(/\(\+(\d+)\)/)?.[1] || 0);
    const entry = item.id != null ? state.catalog.get(String(item.id)) : null;
    const catMeta = parseCatalogMeta(entry?.[1] || '');
    const kind = detectTooltipKind(item, baseName, catMeta);
    if (kind === 'pet') return !item.pet;
    if (kind === 'equipment' && enh > 0) {
      if (/\bMount\b/i.test(catMeta.headerLine)) return true;
      if (!(item.equipment?.bonuses?.length)) return true;
    }
    return false;
  }
  function formatEquipSlotLine(headerLine) {
    const parts = headerLine.split('/').map(p => p.trim()).filter(Boolean);
    const weight = parts.find(p => /^Weight:/i.test(p));
    const nonWeight = parts.filter(p => !/^Weight:/i.test(p));
    if (nonWeight.length >= 2 && /Main|Off|Two|Head|Body|Foot|Hand/i.test(nonWeight[1])) {
      return weight ? `${nonWeight.slice(0, 2).join(' / ')} / ${weight}` : nonWeight.slice(0, 2).join(' / ');
    }
    if (nonWeight.length >= 2 && weight) return `${nonWeight[1]} / ${weight}`;
    return headerLine;
  }
  function buildItemTooltipContent(item, stall) {
    const fullName = itemName(item);
    const baseName = stripEnhSuffix(fullName);
    const enh = item.equipment?.enhancement ?? Number(fullName.match(/\(\+(\d+)\)/)?.[1] || 0);
    const entry = item.id != null ? state.catalog.get(String(item.id)) : null;
    const catText = entry?.[1] || '';
    const catMeta = parseCatalogMeta(catText);
    const kind = detectTooltipKind(item, baseName, catMeta);
    const rarity = detectRarity(item, baseName, catText);
    if (isRichDetails(item.details)) {
      const rich = buildRichTooltipContent(item, stall, fullName, baseName, enh, rarity);
      if (rich) return rich;
    }
    const frag = document.createDocumentFragment();
    let isWide = false;

    const top = el('div', '', 'aot-top');
    const fCls = itemFrameClass(item);
    const iconFrame = el('div', '', `aot-icon-frame${fCls ? ` ${fCls}` : ''}`);
    iconFrame.append(makeSprite(item, baseName));

    const headLines = el('div', '', 'aot-head-lines');
    const nameEl = el('div', '', `aot-name${rarity !== 'normal' && rarity !== 'white' ? ` rarity-${rarity}` : ''}`);
    nameEl.append(document.createTextNode(baseName));
    if (enh > 0) nameEl.append(el('span', `(+${enh})`, 'aot-enh'));
    headLines.append(nameEl);

    if (kind === 'equipment') {
      const uses = item.equipment?.uses;
      headLines.append(el('div', uses ? `Can Equip (Remaining Uses: ${uses})` : 'Can Equip', 'aot-meta-line'));
      if (catMeta.headerLine) headLines.append(el('div', formatEquipSlotLine(catMeta.headerLine), 'aot-meta-line'));
    } else if (kind === 'pet') {
      const uses = item.pet?.uses ?? item.equipment?.uses;
      if (uses != null && uses > 0) headLines.append(el('div', `Usable (Remaining Uses: ${uses})`, 'aot-meta-line'));
      const weight = catMeta.headerLine.match(/Weight:\s*\d+/i)?.[0] || '';
      if (weight) headLines.append(el('div', weight, 'aot-meta-line'));
    } else if (kind === 'scroll') {
      if (catMeta.itemLvLine) headLines.append(el('div', catMeta.itemLvLine, 'aot-meta-line'));
    } else {
      const weight = catMeta.headerLine.match(/Weight:\s*\d+/i)?.[0] || '';
      if (weight) headLines.append(el('div', weight, 'aot-meta-line'));
      if (catMeta.itemLvLine) headLines.append(el('div', catMeta.itemLvLine, 'aot-meta-line'));
    }
    top.append(iconFrame, headLines);
    frag.append(top);

    if (kind === 'equipment') {
      const mb = el('div', '', 'aot-meta-block');
      if (catMeta.itemLvLine) mb.append(el('div', catMeta.itemLvLine, 'aot-meta-line'));
      const dur = item.equipment?.durability ? `Durability ${item.equipment.durability.replace(/\s*\/\s*/, ' / ')}` : catMeta.durability;
      if (dur) mb.append(el('div', dur, 'aot-meta-line'));
      if (item.collectionLine) mb.append(el('div', item.collectionLine, 'aot-meta-line'));
      if (mb.childNodes.length) frag.append(mb);

      const isMount = /\bMount\b/i.test(catMeta.headerLine);
      const feedBonuses = (enh > 0 && isMount) ? mountEvolutionFeedBonuses(catMeta.stats, enh) : [];
      const merged = mergeStats(catMeta.stats, [...feedBonuses, ...parseBonusList(item.equipment?.bonuses)]);
      if (catMeta.attackSpeed || merged.length) {
        frag.append(el('hr', '', 'aot-divider'));
        if (catMeta.attackSpeed) frag.append(el('div', catMeta.attackSpeed, 'aot-atkspd'));
        const stBox = el('div', '', 'aot-stats');
        for (const s of merged) {
          const row = el('div', '', 'aot-stat-row');
          row.append(el('span', s.label));
          const val = el('span', '');
          if (s.total) {
            val.append(el('span', `+${s.total}`, 'aot-green'), document.createTextNode(` (${s.baseDisplay || s.base}`), el('span', s.bonusText, 'aot-green'), document.createTextNode(')'));
          } else if (s.onlyBonus) val.append(el('span', `+${s.base}`, 'aot-green'));
          else val.append(document.createTextNode(`+${s.base}`));
          row.append(val);
          stBox.append(row);
        }
        frag.append(stBox);
        if (enh > 0 && isMount) {
          frag.append(el('div', `Mount Evolution Feed (+${enh}): ATK/MATK +8%/lv (min +1), MOV +2%/lv. Extra rolled green bonuses aren't in stalls.json for this legacy listing.`, 'aot-missing-note'));
        } else if (enh > 0 && !(item.equipment?.bonuses?.length)) {
          frag.append(el('div', `Pestle (+${enh}) green bonus stats aren't in stalls.json for this listing.`, 'aot-missing-note'));
        }
      }
      const piercings = item.equipment?.piercings || 0;
      const gems = item.equipment?.gems || [];
      if (piercings > 0 || gems.length > 0) {
        frag.append(el('hr', '', 'aot-divider'), el('div', `Socketed Gems (${gems.length}/${piercings || gems.length})`, 'aot-gems-title'));
        for (const g of gems) frag.append(el('div', g));
      }
      if (item.setInfo?.pieces?.length) {
        frag.append(el('hr', '', 'aot-divider'), el('div', `${item.setInfo.name} ( ${item.setInfo.count} / ${item.setInfo.total} )`));
        for (const piece of item.setInfo.pieces) frag.append(el('div', piece, 'aot-green'));
      }
    } else if (kind === 'pet') {
      const p = item.pet;
      if (p) {
        const divRow = el('div', '', 'aot-inline-div');
        divRow.append(el('span', 'Pet '), el('span', p.name || '', 'aot-pet-name'));
        frag.append(divRow);
        for (const line of [
          `Base Form: ${p.baseForm || ''}`, `Level: ${p.level ?? ''}`, `EXP: ${p.exp || ''}`,
          `HP: ${p.hp || ''}`, `MP: ${p.mp || ''}`, `Hunger: ${p.hunger || ''}`,
          `Affinity: ${p.affinity || ''}`, `EXP Gem (${p.expGemPct || '0%'}): ${p.expGem || '0 / 0'}`,
          `Skills: ${p.skills || ''}`, 'Attributes:',
        ]) frag.append(el('div', line, 'aot-pet-line'));
        if (Array.isArray(p.attrs)) {
          const attrs = el('div', '', 'aot-pet-attrs');
          for (const a of p.attrs) {
            const line = el('div', '', 'aot-pet-attr');
            line.append(document.createTextNode(`${a.label} ${a.total} (${a.base} `), el('span', `+ ${a.bonus}`, 'aot-green'), document.createTextNode(`) Star Rating: ${a.star}`));
            attrs.append(line);
          }
          frag.append(attrs);
        }
        frag.append(el('hr', '', 'aot-divider'), el('div', `Star Rating: ${p.starRating ?? ''}`, 'aot-pet-line'));
        if (p.desc) frag.append(el('div', p.desc, 'aot-desc'));
        isWide = true;
      } else {
        const pb = getPetBase(item);
        if (pb) {
          const divRow = el('div', '', 'aot-inline-div');
          divRow.append(el('span', 'Pet '), el('span', pb.name, 'aot-pet-name'));
          frag.append(divRow);
          const bits = [];
          if (pb.type) bits.push(`Type: ${pb.type}`);
          if (pb.family) bits.push(`Family: ${pb.family}`);
          if (bits.length) frag.append(el('div', bits.join(' · '), 'aot-pet-line'));
          const metaBits = [];
          if (pb.stage) metaBits.push(`Stage: ${pb.stage}`);
          if (pb.rank) metaBits.push(`Rank: ${pb.rank}`);
          if (metaBits.length) frag.append(el('div', metaBits.join(' · '), 'aot-pet-line'));
          if (pb.evos?.length) frag.append(el('div', `Evolves to: ${pb.evos.join(' / ')}`, 'aot-pet-line'));
          if (pb.ranges?.length) {
            frag.append(el('div', 'Base Stat Ranges (Client DB):', 'aot-pet-line'));
            const grid = el('div', '', 'aot-pet-ranges');
            for (const [lbl, rng] of pb.ranges) {
              const cell = el('span', ''); cell.append(el('b', lbl + ' '), document.createTextNode(rng)); grid.append(cell);
            }
            frag.append(grid);
          }
          const spd = [];
          if (pb.mov) spd.push(`MOV ${pb.mov}`);
          if (pb.aspd) spd.push(`ASPD ${pb.aspd}`);
          if (pb.crit) spd.push(`Crit ${pb.crit}`);
          if (spd.length) frag.append(el('div', spd.join(' · '), 'aot-pet-line'));
        }
        frag.append(el('hr', '', 'aot-divider'));
        if (item.details) frag.append(renderColoredText(item.details));
        const desc = catMeta.descLines.join('\n');
        if (desc) frag.append(el('div', desc, 'aot-desc'));
        frag.append(el('div', "Live instance stats (Level, EXP, Skills, rolled Attributes, Star Rating) aren't in stalls.json yet.", 'aot-missing-note'));
      }
    } else if (kind === 'scroll') {
      frag.append(el('hr', '', 'aot-divider'), el('div', catMeta.descLines.join('\n') || item.details || 'No description recorded.', 'aot-desc'));
    } else if (kind === 'gacha') {
      isWide = true;
      frag.append(el('hr', '', 'aot-divider'));
      const drops = item.gachaDrops || parseGachaDrops(item.details);
      const wrap = el('div', '', 'aot-gacha');
      wrap.append(el('div', 'You have a chance to obtain one of the following:'));
      if (drops.length) {
        const tbl = el('table', '', 'aot-gacha-tbl');
        for (const dr of drops) {
          const tr = el('tr');
          tr.append(el('td', dr.name, 'g-name'), el('td', '*', 'g-star'), el('td', String(dr.qty), 'g-qty'), el('td', dr.pct, 'g-pct'));
          tbl.append(tr);
        }
        wrap.append(tbl);
      } else if (catMeta.descLines.length) wrap.append(el('div', catMeta.descLines.join('\n'), 'aot-desc'));
      frag.append(wrap);
    } else {
      frag.append(el('hr', '', 'aot-divider'), el('div', catMeta.descLines.join('\n') || item.details || 'No description recorded.', 'aot-desc'));
    }
    if (stall) {
      const sf = el('div', '', 'aot-seller-foot');
      const pTxt = isVoucher(item.currency) ? `${item.price} V` : String(item.price);
      sf.append(el('span', `${stall.owner} (${stall.type})`), el('span', `${pTxt} · ×${item.quantity}`));
      frag.append(sf);
    }
    return { frag, isWide };
  }
  function positionTip(x, y) {
    const pad = 12, gap = 16;
    const rect = tip.getBoundingClientRect();
    let left = x + gap, top = y + gap;
    if (left + rect.width > window.innerWidth - pad) left = Math.max(pad, x - rect.width - gap);
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, y - rect.height - gap);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }
  function showTip(item, stall, x, y) {
    const { frag, isWide } = buildItemTooltipContent(item, stall);
    tip.classList.toggle('wide', isWide);
    tip.replaceChildren(frag);
    tip.hidden = false;
    positionTip(x, y);
  }
  function hideTip() { tip.hidden = true; }
  window.addEventListener('scroll', hideTip, { passive: true });
  function attachTipHandlers(node, item, stall) {
    node.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') showTip(item, stall, e.clientX, e.clientY); });
    node.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && !tip.hidden) positionTip(e.clientX, e.clientY); });
    node.addEventListener('pointerleave', hideTip);
  }

  /* Mount Evolution Feed Math (verified against live enhanced mounts: +8% ceil ATK/MATK, min +1, +2% MOV per level) */
  function mountEvolutionFeedBonuses(baseStats, enh) {
    if (!enh || enh <= 0) return [];
    let baseAtk = 0, baseMatk = 0;
    for (const st of (baseStats || [])) {
      const k = st.label.toLowerCase();
      if (k === 'atk') baseAtk = parseInt(st.base, 10) || 0;
      else if (k === 'matk') baseMatk = parseInt(st.base, 10) || 0;
    }
    return [
      { label: 'ATK', val: String(baseAtk > 0 ? Math.ceil(baseAtk * 0.08) * enh : enh) },
      { label: 'MATK', val: String(baseMatk > 0 ? Math.ceil(baseMatk * 0.08) * enh : enh) },
      { label: 'MOV', val: `${2 * enh}%` },
    ];
  }

  /* Filter Engine */
  function countActiveAdv(f) {
    let n = 0;
    if (f.kinds.size < 3) n++;
    if (f.currencies.size < 2) n++;
    if (f.hasGreen) n++;
    if (f.enh > 0) n++;
    if (f.minSockets > 0) n++;
    return n;
  }
  function hasRealGreenStat(item) {
    const rawDetails = String(item.details || '');
    // Exclude pets (green numbers in pet Attributes are training/stars, not equipment rolled bonuses)
    if (item.pet || /Base Form:|^Pet\s/im.test(stripColorCodes(rawDetails))) return false;
    const cat = item.id != null ? (state.catalog.get(String(item.id))?.[1] || '') : '';
    const enh = item.equipment?.enhancement ?? Number(itemName(item).match(/\(\+(\d+)\)/)?.[1] || 0);
    const isRich = isRichDetails(rawDetails);

    if (isRich) {
      const isMount = /\bMount\b/i.test(rawDetails) || /\bMount\b/i.test(cat);
      const whiteBases = new Map();
      const baseNums = new Map();
      const greenDeltas = new Map();
      let anyOtherGreen = false;

      for (const rawLine of rawDetails.replace(/\r/g, '').split('\n')) {
        const plain = stripColorCodes(rawLine).trim();
        if (!plain || /^─{3,}$/.test(plain)) continue;
        if (/^(Can Equip|Usable|Weight:|Item LV\.|Durability|Collection:|PD Dismantle|Socketed Gems|<\[LSHIFT\]|\[Current Equipment\])/i.test(plain)) continue;
        const hasGreen = /\/[cC](?:\$b|#00[fF][fF]00)/.test(rawLine);
        const sm = plain.match(/^(Max HP|Max MP|ATK|MATK|DEF|MDEF|ACC|EVA|CRI|CATK|TATK|FATK|FDEF|IATK|MOV|Weight|Move Speed)\s+\+?(.+)$/i);
        if (sm) {
          const lbl = /^move speed$/i.test(sm[1]) ? 'mov' : sm[1].toLowerCase();
          const rest = sm[2].trim();
          const paren = rest.match(/^\d+(?:~\d+)?%?\s*\((\d+)(?:~\d+)?%?\s*\+\s*(\d+)%?\)$/);
          if (paren) {
            baseNums.set(lbl, parseInt(paren[1], 10) || 0);
            if (hasGreen) greenDeltas.set(lbl, parseInt(paren[2], 10) || 0);
          } else {
            const numM = rest.match(/^(\d+)(?:~\d+)?%?$/);
            if (numM) baseNums.set(lbl, parseInt(numM[1], 10) || 0);
            if (hasGreen) {
              const gVal = parseInt(rest, 10);
              if (!Number.isNaN(gVal)) greenDeltas.set(lbl, gVal);
            } else {
              if (!whiteBases.has(lbl)) whiteBases.set(lbl, new Set());
              whiteBases.get(lbl).add(rest.replace(/\s+/g, ''));
            }
          }
        } else if (hasGreen) {
          anyOtherGreen = true;
        }
      }

      if (isMount) {
        const feedAtk = enh > 0 ? ((baseNums.get('atk') || 0) > 0 ? Math.ceil(baseNums.get('atk') * 0.08) * enh : enh) : 0;
        const feedMatk = enh > 0 ? ((baseNums.get('matk') || 0) > 0 ? Math.ceil(baseNums.get('matk') * 0.08) * enh : enh) : 0;
        const feedMov = enh > 0 ? 2 * enh : 0;
        for (const [lbl, delta] of greenDeltas.entries()) {
          const feed = lbl === 'atk' ? feedAtk : lbl === 'matk' ? feedMatk : lbl === 'mov' ? feedMov : 0;
          if (delta - feed > 0) return true;
        }
        return false;
      }

      if (enh === 0) return greenDeltas.size > 0 || anyOtherGreen;

      // Enhanced non-mount with rich details: scraper already subtracts pestle bonus from equipment.bonuses,
      // leaving rolled green stats + white base stats. Filter out exact white base matches.
      for (const b of parseBonusList(item.equipment?.bonuses)) {
        if (!b.val) continue;
        const lbl = b.label.toLowerCase();
        const wb = whiteBases.get(lbl);
        if (wb && wb.has(b.val.replace(/\s+/g, ''))) continue;
        return true;
      }
      return false;
    }

    // Legacy listing (no rich details): equipment.bonuses holds only genuine rolled bonuses
    return (item.equipment?.bonuses?.length || 0) > 0 || /Base bonuses/i.test(rawDetails);
  }
  /* Smart Shorthand Search (e.g. "150s sb", "140a staff", "140a wand", "150s bow") */
  const SLOT_ALIASES = {
    sb: ['Shadow Blade'],
    shadowblade: ['Shadow Blade'],
    dagger: ['Shadow Blade'],
    staff: ['Staff'],
    wand: ['Staff'],
    bow: ['Bow'],
    sword: ['Sword'],
    swd: ['Sword'],
    axe: ['Axe'],
    spear: ['Spear'],
    lance: ['Spear'],
    hammer: ['Hammer'],
    mace: ['Hammer'],
    blade: ['Blade', 'Shadow Blade'],
    shield: ['Shield'],
    armor: ['Armor'],
    armour: ['Armor'],
    helm: ['Headgear'],
    helmet: ['Headgear'],
    headgear: ['Headgear'],
    glove: ['Gloves'],
    gloves: ['Gloves'],
    boot: ['Boots'],
    boots: ['Boots'],
    shoe: ['Boots'],
    shoes: ['Boots'],
    mount: ['Mount'],
    ride: ['Mount'],
    mecha: ['Mecha'],
    mech: ['Mecha'],
  };
  function parseSearchQuery(rawInput) {
    let rawQ = (rawInput || '').trim();
    let ownerFilter = '';
    rawQ = rawQ.replace(/(?:^|\s)owner:(?:"((?:\\.|[^"\\])*)"|(\S+))/gi, (_, quoted, bare) => {
      ownerFilter = (quoted != null ? quoted.replace(/\\(.)/g, '$1') : (bare || '')).toLowerCase();
      return '';
    }).trim();
    rawQ = rawQ.replace(/\bshadow\s+blade\b/gi, 'shadowblade');
    const tokens = rawQ ? rawQ.split(/\s+/) : [];
    const hasLvTier = tokens.some(t => /^\d{1,3}[sa]$/i.test(t));
    const hasAlias = tokens.some(t => Object.prototype.hasOwnProperty.call(SLOT_ALIASES, t.toLowerCase()));
    let lvFilter = null;
    let tierFilter = '';
    const slotFilters = [];
    const words = [];
    for (const tok of tokens) {
      const lt = tok.match(/^(\d{1,3})([sa])$/i);
      if (lt) {
        lvFilter = Number(lt[1]);
        tierFilter = lt[2].toLowerCase();
        continue;
      }
      const lower = tok.toLowerCase();
      if (hasAlias && lvFilter == null && /^\d{2,3}$/.test(tok)) {
        lvFilter = Number(tok);
        continue;
      }
      if ((hasLvTier || lvFilter != null || lower === 'sb' || lower === 'shadowblade') && Object.prototype.hasOwnProperty.call(SLOT_ALIASES, lower)) {
        slotFilters.push(SLOT_ALIASES[lower]);
        continue;
      }
      words.push(lower);
    }
    return { ownerFilter, lvFilter, tierFilter, slotFilters, words };
  }
  function getItemLvSlotTier(item, catText) {
    const cleanCat = stripColorCodes(catText);
    const cleanDet = stripColorCodes(item.details || '');
    const lvMatch = cleanCat.match(/Item LV\.\s*(\d+)/i) || cleanDet.match(/Item LV\.\s*(\d+)/i);
    const lv = lvMatch ? Number(lvMatch[1]) : null;
    const catHead = (cleanCat.split(/\r?\n/)[0] || '').split('/')[0].trim();
    const detLines = cleanDet.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const detHead = (detLines.find(l => /Weight:/i.test(l) && !/^Weight:/i.test(l)) || '').split('/')[0].trim();
    const slot = catHead || detHead;
    const meta = item.id != null ? state.itemMeta.get(String(item.id)) : null;
    let tier = '';
    if (meta?.c === 'gold') tier = 's';
    else if (meta?.c === 'cyan') tier = 'a';
    else if (item.details) {
      const l0 = String(item.details).split(/\r?\n/)[0] || '';
      if (/\/c\$3/i.test(l0)) tier = 's';
      else if (/\/c#00f7ff/i.test(l0)) tier = 'a';
    }
    return { lv, slot, tier };
  }
  function matchesSlotGroup(slot, detHead, group) {
    const s = slot.toLowerCase();
    return group.some(target => {
      const t = target.toLowerCase();
      if (t === 'mount') return /\bmount\b/i.test(slot) || /\bmount\b/i.test(detHead);
      if (t === 'mecha') return s === 'mecha';
      return s === t;
    });
  }

  function filterStalls(f, forceSide) {
    const { ownerFilter, lvFilter, tierFilter, slotFilters, words } = parseSearchQuery(f.q);
    const seen = new Set(), listings = [], stallMap = new Map();

    for (const s of data) {
      const sk = stallKey(s);
      if (seen.has(sk)) continue;
      seen.add(sk);
      if (ownerFilter && (s.owner || '').toLowerCase() !== ownerFilter) continue;
      if (!f.kinds.has(s.type || 'Normal')) continue;
      for (let idx = 0; idx < s.items.length; idx++) {
        const it = s.items[idx];
        if (hasLegacyDisclaimer(it)) continue;
        const side = it.buying ? 'buy' : 'sell';
        if (forceSide ? side !== forceSide : !f.sides.has(side)) continue;
        if (!f.currencies.has(it.currency)) continue;
        const name = itemName(it);
        const enh = it.equipment?.enhancement ?? Number(name.match(/\(\+(\d+)\)/)?.[1] || 0);
        const pierce = it.equipment?.piercings ?? 0;
        if (enh < f.enh || pierce < f.minSockets) continue;
        if (f.hasGreen && !hasRealGreenStat(it)) continue;
        if (lvFilter != null || tierFilter || slotFilters.length) {
          const catText = it.id != null ? (state.catalog.get(String(it.id))?.[1] || '') : '';
          const { lv, slot, tier } = getItemLvSlotTier(it, catText);
          if (lvFilter != null && lv !== lvFilter) continue;
          if (tierFilter && tier !== tierFilter) continue;
          if (slotFilters.length) {
            const detHead = stripColorCodes(it.details || '');
            if (!slotFilters.every(grp => matchesSlotGroup(slot, detHead, grp))) continue;
          }
        }
        if (words.length) {
          const tipTxt = itemTooltipText(it).replace(colourRegex, '');
          const pb = getPetBase(it);
          const hay = [s.owner, s.title, s.type, name, it.id ?? '', pb?.name ?? '', tipTxt, it.currency, it.price, fmtComma.format(it.price)].join(' ').toLowerCase();
          if (!words.every(w => hay.includes(w))) continue;
        }
        const entry = { key: `${sk}#${idx}`, stall: s, item: it, side, name };
        listings.push(entry);
        if (!stallMap.has(sk)) stallMap.set(sk, { stall: s, matches: [] });
        stallMap.get(sk).matches.push(entry);
      }
    }
    const matchedStalls = [...stallMap.values()];
    if (f.sort === 'items') matchedStalls.sort((a, b) => b.matches.length - a.matches.length);
    else if (f.sort === 'name') matchedStalls.sort((a, b) => (a.stall.owner || '').localeCompare(b.stall.owner || ''));
    else if (f.sort === 'price-asc') {
      const minG = g => Math.min(...g.matches.map(m => goldEquivalent(m.item.price, m.item.currency)));
      matchedStalls.sort((a, b) => minG(a) - minG(b));
    } else if (f.sort === 'price-desc') {
      const maxG = g => Math.max(...g.matches.map(m => goldEquivalent(m.item.price, m.item.currency)));
      matchedStalls.sort((a, b) => maxG(b) - maxG(a));
    }
    return { listings, matchedStalls };
  }

  /* Filter Bar Builder */
  function buildFilterBar(cfg) {
    const f = cfg.filter;
    const wrap = el('div', '', 'sec-filter');
    const row = el('div', '', 'sec-filter-row');

    const qLbl = el('label', 'Search', 'f-search');
    const qInput = document.createElement('input');
    qInput.type = 'search'; qInput.placeholder = cfg.placeholder; qInput.value = f.q;
    qInput.addEventListener('input', () => { f.q = qInput.value; cfg.onUpdate(); });
    qLbl.append(qInput);
    row.append(qLbl);

    if (cfg.showSide) {
      const sideField = el('div', '', 'toggle-group-field');
      sideField.append(el('span', 'Offer'));
      const tRow = el('div', '', 'toggle-row');
      const sideBtns = {};
      for (const [val, txt, icoPath] of [['sell', 'Sell', ICONS.sellTag], ['buy', 'Buy', ICONS.buyBag]]) {
        const b = el('button', '', `offer-tgl-btn side-${val}${f.sides.has(val) ? ' active' : ''}`);
        b.type = 'button';
        b.title = `Toggle ${txt} offers (both active = All sides)`;
        b.append(svgIcon(icoPath), el('span', txt));
        b.addEventListener('click', () => {
          if (f.sides.has(val) && f.sides.size === 1) { f.sides.add('sell'); f.sides.add('buy'); }
          else if (f.sides.has(val)) f.sides.delete(val);
          else f.sides.add(val);
          sideBtns.sell.classList.toggle('active', f.sides.has('sell'));
          sideBtns.buy.classList.toggle('active', f.sides.has('buy'));
          cfg.onUpdate();
        });
        sideBtns[val] = b; tRow.append(b);
      }
      sideField.append(tRow); row.append(sideField);
    }

    const sortLbl = el('label', 'Sort by');
    const sortSel = document.createElement('select');
    for (const [val, txt] of cfg.sortOptions) { const o = el('option', txt); o.value = val; sortSel.append(o); }
    sortSel.value = f.sort;
    sortSel.addEventListener('change', () => { f.sort = sortSel.value; cfg.onUpdate(); });
    sortLbl.append(sortSel);
    row.append(sortLbl);

    const advBtn = el('button', '', `ao-btn adv-toggle-btn${f.advOpen ? ' open' : ''}`);
    advBtn.type = 'button';
    advBtn.append(document.createTextNode(`Advanced search ${f.advOpen ? '▴' : '▾'}`));
    if (countActiveAdv(f) > 0) advBtn.append(el('span', String(countActiveAdv(f)), 'adv-badge'));

    const advPanel = el('div', '', 'sec-adv-panel');
    advPanel.hidden = !f.advOpen;
    advBtn.addEventListener('click', () => {
      f.advOpen = !f.advOpen;
      advPanel.hidden = !f.advOpen;
      advBtn.classList.toggle('open', f.advOpen);
      advBtn.firstChild.textContent = `Advanced search ${f.advOpen ? '▴' : '▾'}`;
    });

    const clearBtn = el('button', 'Clear', 'ao-btn');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () => {
      const keepOpen = f.advOpen;
      Object.assign(f, makeFilterState(cfg.defaultSort), { advOpen: keepOpen });
      cfg.onReset();
    });
    row.append(advBtn, clearBtn);
    wrap.append(row);

    const kindField = el('div', '', 'toggle-group-field');
    kindField.append(el('span', 'Stall type'));
    const kindRow = el('div', '', 'toggle-row');
    const kindBtns = [];
    for (const [val, cls] of [['Normal', 'sq-normal'], ['Silver', 'sq-silver'], ['Gold', 'sq-gold']]) {
      const b = el('button', '', `stall-sq-btn ${cls}${f.kinds.has(val) ? ' active' : ''}`);
      b.type = 'button'; b.title = `${val} stalls`; b.setAttribute('aria-label', `${val} stalls`);
      b.append(svgIcon(ICONS.stallPot), el('span', '✓', 'sq-check'));
      b.addEventListener('click', () => {
        if (f.kinds.has(val) && f.kinds.size === 1) { f.kinds.add('Normal'); f.kinds.add('Silver'); f.kinds.add('Gold'); }
        else if (f.kinds.has(val)) f.kinds.delete(val);
        else f.kinds.add(val);
        kindBtns.forEach(([k, btn]) => btn.classList.toggle('active', f.kinds.has(k)));
        refreshBadge(); cfg.onUpdate();
      });
      kindBtns.push([val, b]); kindRow.append(b);
    }
    kindField.append(kindRow);

    const curField = el('div', '', 'toggle-group-field');
    curField.append(el('span', 'Currency'));
    const curRow = el('div', '', 'toggle-row');
    const curBtns = [];
    for (const [val, itemId, label] of [['Gold', 1, 'Gold'], ['100 million Angelic Voucher', 42399, '100M Angelic Voucher']]) {
      const b = el('button', '', `cur-ico-btn${f.currencies.has(val) ? ' active' : ''}`);
      b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
      b.append(makeSprite({ id: itemId }, label));
      b.addEventListener('click', () => {
        if (f.currencies.has(val) && f.currencies.size === 1) { f.currencies.add('Gold'); f.currencies.add('100 million Angelic Voucher'); }
        else if (f.currencies.has(val)) f.currencies.delete(val);
        else f.currencies.add(val);
        curBtns.forEach(([k, btn]) => btn.classList.toggle('active', f.currencies.has(k)));
        refreshBadge(); cfg.onUpdate();
      });
      curBtns.push([val, b]); curRow.append(b);
    }
    curField.append(curRow);

    const greenField = el('div', '', 'toggle-group-field');
    greenField.append(el('span', 'Green stat'));
    const greenRow = el('div', '', 'toggle-row');
    const greenBtn = el('button', '', `green-tgl-btn${f.hasGreen ? ' active' : ''}`);
    greenBtn.type = 'button';
    greenBtn.title = 'Show only items with rolled green bonus stats (excludes pestles & ride feed)';
    greenBtn.setAttribute('aria-pressed', f.hasGreen ? 'true' : 'false');
    greenBtn.append(el('span', '', 'g-dot'), el('span', 'Has green stat'));
    greenBtn.addEventListener('click', () => {
      f.hasGreen = !f.hasGreen;
      greenBtn.classList.toggle('active', f.hasGreen);
      greenBtn.setAttribute('aria-pressed', f.hasGreen ? 'true' : 'false');
      refreshBadge(); cfg.onUpdate();
    });
    greenRow.append(greenBtn);
    greenField.append(greenRow);

    const enhLbl = el('label', 'Min Enhance (0–15)');
    const enhBox = el('div', '', 'enh-control');
    const enhRange = document.createElement('input');
    enhRange.type = 'range'; enhRange.min = '0'; enhRange.max = '15'; enhRange.step = '1'; enhRange.value = String(f.enh);
    const enhVal = el('span', f.enh > 0 ? `+${f.enh}` : 'Any', 'enh-readout');
    enhRange.addEventListener('input', () => { f.enh = Number(enhRange.value) || 0; enhVal.textContent = f.enh > 0 ? `+${f.enh}` : 'Any'; refreshBadge(); cfg.onUpdate(); });
    enhBox.append(enhRange, enhVal); enhLbl.append(enhBox);

    const sockField = el('div', '', 'socket-filter-field');
    sockField.append(el('span', 'Min Sockets (1–5)'));
    const sockRow = el('div', '', 'socket-pips-row');
    const sockBtns = [];
    const sockReadout = el('span', f.minSockets > 0 ? `${f.minSockets}+` : 'Any', 'sock-val');
    for (let i = 1; i <= 5; i++) {
      const b = el('button', '', `sock-btn${i <= f.minSockets ? ' filled' : ''}`);
      b.type = 'button'; b.title = `At least ${i} socket${i > 1 ? 's' : ''}`; b.setAttribute('aria-label', `Minimum ${i} sockets`);
      b.addEventListener('click', () => {
        f.minSockets = f.minSockets === i ? 0 : i;
        sockBtns.forEach((btn, idx) => btn.classList.toggle('filled', idx + 1 <= f.minSockets));
        sockReadout.textContent = f.minSockets > 0 ? `${f.minSockets}+` : 'Any';
        refreshBadge(); cfg.onUpdate();
      });
      sockBtns.push(b); sockRow.append(b);
    }
    sockRow.append(sockReadout); sockField.append(sockRow);

    function refreshBadge() {
      const cnt = countActiveAdv(f);
      const old = advBtn.querySelector('.adv-badge');
      if (cnt > 0) { if (old) old.textContent = String(cnt); else advBtn.append(el('span', String(cnt), 'adv-badge')); }
      else if (old) old.remove();
    }

    advPanel.append(kindField, curField, greenField, enhLbl, sockField);
    wrap.append(advPanel);
    return wrap;
  }

  /* Vending Window Builder */
  function makeSocketPips(item, extraCls = '') {
    const piercings = item.equipment?.piercings || 0;
    const filled = item.equipment?.gems?.length || 0;
    const total = Math.min(5, Math.max(piercings, filled));
    if (total <= 0) return null;
    const cappedFilled = Math.min(filled, total);
    const sock = el('span', '', `v-sockets${extraCls ? ` ${extraCls}` : ''}`);
    const label = `${cappedFilled}/${total} socket${total === 1 ? '' : 's'} filled`;
    sock.title = label;
    sock.setAttribute('aria-label', label);
    for (let i = 0; i < total; i++) sock.append(el('span', '', `v-pip${i < cappedFilled ? ' filled' : ''}`));
    return sock;
  }

  function buildVendingWindow(stall, opts = {}) {
    const sk = stallKey(stall);
    const sellItems = stall.items.filter(i => !i.buying && !hasLegacyDisclaimer(i));
    const buyItems = stall.items.filter(i => i.buying && !hasLegacyDisclaimer(i));
    let activeTab = opts.forceTab || state.stallTabs.get(sk);
    if (!activeTab) {
      if (opts.preferredSide === 'buy' && buyItems.length) activeTab = 'buy';
      else if (opts.preferredSide === 'sell' && sellItems.length) activeTab = 'sell';
      else activeTab = sellItems.length ? 'sell' : 'buy';
    }
    const typeName = stall.type || 'Normal';
    const typeCls = typeName === 'Gold' ? 'stall-gold' : typeName === 'Silver' ? 'stall-silver' : 'stall-normal';
    const win = el('section', '', `ao-window ${typeCls}`);

    const bar = el('div', '', 'ao-titlebar ao-sign-header');
    const badge = el('span', '', 'ao-sign-badge');
    badge.title = `${typeName} stall`; badge.append(svgIcon(ICONS.stallPot));
    const titleWrap = el('div', stall.title || `${stall.owner}'s Stall`, 'ao-title');
    titleWrap.title = `${stall.title || 'Untitled stall'} — ${stall.owner} (${typeName})`;

    const right = el('div', '', 'ao-title-right');
    const pinBtn = el('button', '', 'ao-win-ico');
    pinBtn.type = 'button'; pinBtn.title = stall.x != null ? `Copy coords (${stall.x}, ${stall.y})` : 'No coords';
    pinBtn.append(svgIcon(ICONS.pin));
    pinBtn.addEventListener('click', () => {
      if (stall.x != null) copyText(`Angel LyceumA (${stall.x}, ${stall.y}) - ${stall.owner}`, 'Stall location');
      else showToast('No coordinates recorded for this stall.');
    });
    const closeBtn = el('button', '', 'ao-win-ico');
    closeBtn.type = 'button'; closeBtn.title = opts.onClose ? 'Close window' : 'Collapse/expand stall';
    closeBtn.append(svgIcon(ICONS.close));
    closeBtn.addEventListener('click', () => {
      if (opts.onClose) opts.onClose();
      else {
        if (state.collapsedStalls.has(sk)) state.collapsedStalls.delete(sk);
        else state.collapsedStalls.add(sk);
        renderClassicSection();
      }
    });
    right.append(el('span', '', 'ao-title-sep'), pinBtn, closeBtn);
    bar.append(badge, titleWrap, right);
    win.append(bar);
    if (!opts.onClose && state.collapsedStalls.has(sk)) return win;

    const body = el('div', '', 'ao-body');
    const sellerStrip = el('div', '', 'ao-seller-strip');
    const sellerLeft = el('span', '', 'ao-seller-name');
    sellerLeft.append(el('span', stall.owner || 'Unknown'), el('span', typeName, `ao-tier-tag tier-${typeName.toLowerCase()}`));
    sellerStrip.append(sellerLeft);
    if (stall.x != null && stall.y != null) {
      const cBtn = el('button', `(${stall.x}, ${stall.y})`, 'ao-sign-coords');
      cBtn.type = 'button';
      cBtn.addEventListener('click', () => copyText(`Angel LyceumA (${stall.x}, ${stall.y}) - ${stall.owner}`, 'Coordinates'));
      sellerStrip.append(cBtn);
    }
    body.append(sellerStrip);

    const rowsEl = el('div', '', `ao-rows${opts.tall ? ' tall' : ''}`);
    const listRaw = activeTab === 'buy' ? buyItems : sellItems;
    const sortMode = opts.sortMode || state.stlFilter.sort || 'newest';
    const list = (sortMode === 'price-asc' || sortMode === 'price-desc')
      ? [...listRaw].sort((a, b) => (sortMode === 'price-asc' ? 1 : -1) * (goldEquivalent(a.price, a.currency) - goldEquivalent(b.price, b.currency)))
      : listRaw;

    if (!list.length) {
      for (let e = 0; e < 5; e++) { const es = el('div', '', 'v-empty-slot'); es.append(el('div', '', 'es-ico'), el('div', '', 'es-box')); rowsEl.append(es); }
      rowsEl.append(el('div', activeTab === 'buy' ? 'No buying offers' : 'No selling offers', 'v-empty-overlay'));
    } else {
      for (const item of list) {
        const name = itemName(item);
        const row = el('div', '', 'v-row');
        const fCls = itemFrameClass(item);
        const slot = el('div', '', `v-icon-slot${fCls ? ` ${fCls}` : ''}`);
        slot.append(makeSprite(item, name));
        if (item.equipment?.enhancement > 0) slot.append(el('span', `+${item.equipment.enhancement}`, 'v-enh'));
        slot.append(el('span', String(item.quantity ?? 1), 'v-qty'));

        const info = el('div', '', 'v-info');
        const nameLine = el('div', '', 'v-name-line');
        nameLine.append(el('span', name, 'v-name'));
        const sock = makeSocketPips(item);
        if (sock) nameLine.append(sock);
        const pLine = el('div', '', 'v-price-line');
        const pLeft = el('span', '', 'v-price-val-wrap');
        pLeft.append(el('span', 'Unit Price: ', 'v-price-label'), makePriceNode(item.price, item.currency));
        pLine.append(pLeft);
        info.append(nameLine, pLine);
        row.append(slot, info);
        attachTipHandlers(row, item, stall);
        row.addEventListener('click', () => {
          rowsEl.querySelectorAll('.v-row.selected').forEach(r => r.classList.remove('selected'));
          row.classList.add('selected');
        });
        rowsEl.append(row);
      }
      for (let e = 0; e < Math.max(0, 5 - list.length); e++) {
        const es = el('div', '', 'v-empty-slot'); es.append(el('div', '', 'es-ico'), el('div', '', 'es-box')); rowsEl.append(es);
      }
    }
    body.append(rowsEl);
    win.append(body);

    const tabsBar = el('div', '', 'ao-tabs-bar');
    for (const [id, label] of [['sell', 'Sell'], ['buy', 'Buy']]) {
      const btn = el('button', label, `ao-folder-tab${activeTab === id ? ' active' : ''}`);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        state.stallTabs.set(sk, id);
        if (opts.onTabChange) opts.onTabChange(id);
        else renderClassicSection();
      });
      tabsBar.append(btn);
    }
    tabsBar.append(el('span', timeAgo(stall.time), 'ao-tabs-meta'));
    win.append(tabsBar);

    const foot = el('div', '', 'ao-footer');
    const footClose = el('button', '', 'ao-foot-btn ao-foot-close');
    footClose.type = 'button'; footClose.title = opts.onClose ? 'Close' : 'Filter to this stall';
    footClose.append(svgIcon(ICONS.close));
    footClose.addEventListener('click', () => {
      if (opts.onClose) opts.onClose();
      else {
        state.stlFilter.q = /\s/.test(stall.owner) ? `owner:"${stall.owner}"` : `owner:${stall.owner}`;
        mountFilters(); renderClassicSection();
      }
    });
    const rightBtns = el('div', '', 'ao-foot-btns');
    const whisperBtn = el('button', '', 'ao-foot-btn');
    whisperBtn.type = 'button'; whisperBtn.title = `Copy /w ${stall.owner}`; whisperBtn.append(svgIcon(ICONS.chat));
    whisperBtn.addEventListener('click', () => copyText(`/w ${stall.owner} `, 'Whisper command'));
    const infoBtn = el('button', '', 'ao-foot-btn');
    infoBtn.type = 'button'; infoBtn.title = 'Open focused Vending Window'; infoBtn.append(svgIcon(ICONS.info));
    infoBtn.addEventListener('click', () => openStallModal(stall, activeTab));
    const logBtn = el('button', '', 'ao-foot-btn');
    logBtn.type = 'button'; logBtn.title = 'Copy stall summary'; logBtn.append(svgIcon(ICONS.scroll));
    logBtn.addEventListener('click', () => {
      const summary = `${stall.owner} (${typeName}) @ (${stall.x ?? '?'},${stall.y ?? '?'}) — ` +
        list.slice(0, 8).map(i => `${itemName(i)} x${i.quantity} (${isVoucher(i.currency) ? `${i.price} V` : i.price})`).join(', ');
      copyText(summary, 'Stall summary');
    });
    rightBtns.append(whisperBtn, infoBtn, logBtn);
    foot.append(footClose, rightBtns);
    win.append(foot);
    return win;
  }

  function openStallModal(stall, forceTab) {
    modalBackdrop.hidden = false;
    const renderModal = tab => modalSlot.replaceChildren(buildVendingWindow(stall, {
      tall: true, forceTab: tab, onTabChange: renderModal,
      onClose: () => { modalBackdrop.hidden = true; modalSlot.replaceChildren(); },
    }));
    renderModal(forceTab);
  }
  modalBackdrop.addEventListener('click', e => { if (e.target === modalBackdrop) { modalBackdrop.hidden = true; modalSlot.replaceChildren(); } });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !modalBackdrop.hidden) { modalBackdrop.hidden = true; modalSlot.replaceChildren(); } });

  /* Renderers */
  function renderCompareSection() {
    hideTip();
    const { listings } = filterStalls(state.cmpFilter);
    const sellCount = listings.filter(l => l.side === 'sell').length;
    const buyCount = listings.filter(l => l.side === 'buy').length;

    const tabsStrip = el('div', '', 'ao-tabs-bar cmp-tabs-strip');
    for (const [id, label, count] of [['sell', 'Selling Market', sellCount], ['buy', 'Buying Orders', buyCount]]) {
      const btn = el('button', `${label} (${count})`, `ao-folder-tab${state.cmpSide === id ? ' active' : ''}`);
      btn.type = 'button';
      btn.addEventListener('click', () => { state.cmpSide = id; state.cmpLimit = 12; renderCompareSection(); });
      tabsStrip.append(btn);
    }

    const byItem = new Map();
    for (const l of listings) {
      if (l.side !== state.cmpSide) continue;
      const gKey = l.item.id != null ? `id:${l.item.id}` : `name:${l.name.toLowerCase()}`;
      if (!byItem.has(gKey)) byItem.set(gKey, { key: gKey, name: l.name, sample: l.item, totalQty: 0, offers: [], sellers: new Set() });
      const g = byItem.get(gKey);
      g.totalQty += Number(l.item.quantity) || 0;
      g.sellers.add(stallKey(l.stall));
      g.offers.push(l);
    }
    const groups = [...byItem.values()];
    const s = state.cmpFilter.sort;
    if (s === 'stalls') groups.sort((a, b) => b.sellers.size - a.sellers.size || b.offers.length - a.offers.length || b.totalQty - a.totalQty);
    else if (s === 'qty-desc') groups.sort((a, b) => b.totalQty - a.totalQty || b.sellers.size - a.sellers.size);
    else if (s === 'price-asc') {
      const minG = g => Math.min(...g.offers.map(o => goldEquivalent(o.item.price, o.item.currency)));
      groups.sort((a, b) => minG(a) - minG(b));
    } else if (s === 'price-desc') {
      const maxG = g => Math.max(...g.offers.map(o => goldEquivalent(o.item.price, o.item.currency)));
      groups.sort((a, b) => maxG(b) - maxG(a));
    } else if (s === 'name') groups.sort((a, b) => a.name.localeCompare(b.name));

    tabsStrip.append(el('span', `${groups.length} unique items · showing ${Math.min(state.cmpLimit, groups.length)}`, 'ao-tabs-meta'));
    $('cmp-tabs-mount').replaceChildren(tabsStrip);
    $('cmp-summary').textContent = `${fmtComma.format(groups.length)} items · ${fmtComma.format(state.cmpSide === 'sell' ? sellCount : buyCount)} listings`;

    const frag = document.createDocumentFragment();
    for (const g of groups.slice(0, state.cmpLimit)) {
      const isBuy = state.cmpSide === 'buy';
      const sellerCount = g.sellers.size;
      g.offers.sort((a, b) => (isBuy ? -1 : 1) * (goldEquivalent(a.item.price, a.item.currency) - goldEquivalent(b.item.price, b.item.currency)));
      const best = g.offers[0];
      const bestG = goldEquivalent(best.item.price, best.item.currency);

      const win = el('section', '', 'ao-window');
      const bar = el('div', '', 'ao-titlebar');
      bar.append(el('span', isBuy ? 'Buy Market' : 'Sell Market', 'ao-title'), el('span', `${fmtComma.format(g.totalQty)} qty · ${sellerCount} ${sellerCount === 1 ? 'stall' : 'stalls'}`, 'ao-title-stat'));
      win.append(bar);

      const body = el('div', '', 'ao-body');
      const head = el('div', '', 'grp-head');
      const fCls = itemFrameClass(best.item);
      const iconBox = el('div', '', `v-icon-slot${fCls ? ` ${fCls}` : ''}`);
      iconBox.append(makeSprite(best.item, best.name));
      const main = el('div', '', 'grp-main');
      main.append(el('div', best.name, 'grp-name'), el('div', `Total stock: ${fmtComma.format(g.totalQty)} · ${sellerCount} seller${sellerCount === 1 ? '' : 's'}`, 'grp-stats'));
      const bestBox = el('div', '', 'grp-best');
      bestBox.append(el('div', isBuy ? 'Top Bid' : 'Lowest Ask', 'grp-best-lbl'), makePriceNode(best.item.price, best.item.currency));
      head.append(iconBox, main, bestBox);
      attachTipHandlers(head, best.item, best.stall);
      body.append(head);

      const expanded = state.expandedGroups.has(g.key);
      for (const o of (expanded ? g.offers : g.offers.slice(0, 3))) {
        const oG = goldEquivalent(o.item.price, o.item.currency);
        const row = el('div', '', 'grp-offer');
        const left = el('div', '', 'grp-offer-left');
        const stType = o.stall.type || 'Normal';
        const sName = el('div', '', 'grp-seller');
        sName.append(el('span', o.stall.owner), el('span', stType, `ao-tier-tag tier-${stType.toLowerCase()}`));
        left.append(sName, el('div', `Qty ×${fmtComma.format(o.item.quantity)}${o.stall.x != null ? ` · (${o.stall.x}, ${o.stall.y})` : ''} · ${timeAgo(o.stall.time)}`, 'grp-meta'));
        const right = el('div', '', 'grp-offer-right');
        right.append(makePriceNode(o.item.price, o.item.currency));
        if (oG === bestG) right.append(el('span', 'BEST', 'grp-diff best'));
        else if (bestG > 0) {
          if (isBuy) {
            const pct = Math.round(((bestG - oG) / bestG) * 100);
            right.append(el('span', `-${pct}%`, 'grp-diff up'));
          } else {
            const ratio = oG / bestG;
            const pct = Math.round((ratio - 1) * 100);
            right.append(el('span', ratio >= 100 ? '>99×' : (pct > 999 ? `${Math.round(ratio)}×` : `+${pct}%`), 'grp-diff up'));
          }
        }
        const sock = makeSocketPips(o.item, 'grp-sockets');
        row.append(left);
        if (sock) row.append(sock);
        row.append(right);
        attachTipHandlers(row, o.item, o.stall);
        row.addEventListener('click', () => openStallModal(o.stall, state.cmpSide));
        body.append(row);
      }
      if (g.offers.length > 3) {
        const tgl = el('button', expanded ? 'Show fewer listings ▲' : `Show all ${g.offers.length} listings ▼`, 'grp-toggle');
        tgl.type = 'button';
        tgl.addEventListener('click', () => {
          if (expanded) state.expandedGroups.delete(g.key); else state.expandedGroups.add(g.key);
          renderCompareSection();
        });
        body.append(tgl);
      }
      win.append(body);
      frag.append(win);
    }
    if (!groups.length) frag.append(el('div', data.length ? 'No items match these filters.' : (error || 'Loading listings…'), 'v-empty'));
    $('cmp-grid').replaceChildren(frag);
    const leftCount = groups.length - state.cmpLimit;
    $('cmp-more-wrap').hidden = leftCount <= 0;
    $('cmp-more-btn').textContent = `Show more items (${leftCount} left)`;
  }

  function renderClassicSection() {
    hideTip();
    const { matchedStalls, listings } = filterStalls(state.stlFilter);
    $('stl-summary').textContent = `${matchedStalls.length} stalls · ${fmtComma.format(listings.length)} listings`;
    const prefSide = state.stlFilter.sides.size === 1 ? [...state.stlFilter.sides][0] : '';
    const frag = document.createDocumentFragment();
    for (const g of matchedStalls.slice(0, state.stlLimit)) {
      frag.append(buildVendingWindow(g.stall, { preferredSide: prefSide, sortMode: state.stlFilter.sort }));
    }
    if (!matchedStalls.length) frag.append(el('div', data.length ? 'No stalls match these filters.' : (error || 'Loading stalls…'), 'v-empty'));
    $('stl-grid').replaceChildren(frag);
    const leftCount = matchedStalls.length - state.stlLimit;
    $('stl-more-wrap').hidden = leftCount <= 0;
    $('stl-more-btn').textContent = `Show more items (${leftCount} stalls left)`;
  }

  function mountFilters() {
    $('cmp-filter-mount').replaceChildren(buildFilterBar({
      filter: state.cmpFilter, defaultSort: 'stalls', showSide: false,
      placeholder: 'Search item, seller, or 150s sb / 140a staff…',
      sortOptions: [['stalls', 'Most popular'], ['qty-desc', 'Highest quantity'], ['price-asc', 'Lowest price'], ['price-desc', 'Highest price'], ['name', 'Item name']],
      onUpdate: () => { state.cmpLimit = 12; renderCompareSection(); },
      onReset: () => { state.cmpLimit = 12; mountFilters(); renderCompareSection(); },
    }));
    $('stl-filter-mount').replaceChildren(buildFilterBar({
      filter: state.stlFilter, defaultSort: 'newest', showSide: true,
      placeholder: 'Item, seller, owner:Name, or 150s bow / 140a wand…',
      sortOptions: [['newest', 'Newest'], ['price-asc', 'Lowest price'], ['price-desc', 'Highest price'], ['items', 'Most items'], ['name', 'Seller name']],
      onUpdate: () => { state.stlLimit = 12; renderClassicSection(); },
      onReset: () => { state.stlLimit = 12; mountFilters(); renderClassicSection(); },
    }));
  }

  function renderAll() {
    errEl.hidden = !error;
    errEl.textContent = error;
    statusEl.textContent = data.length
      ? `${data.length} stalls · updated ${timeAgo(data[0].time)}`
      : (pending ? 'Loading…' : '');
    renderCompareSection();
    renderClassicSection();
  }

  function loadAssets() {
    if ((state.icons && state.catalog.size && state.fixedIcons) || assetsPromise) return;
    assetsPromise = Promise.all([
      state.icons ? null : fetch(ICONS_URL).then(r => r.ok ? r.json() : null).catch(() => null),
      state.catalog.size ? null : fetch(DETAILS_URL).then(r => r.ok ? r.json() : null).catch(() => null),
      state.fixedIcons ? null : fetch(META_URL).then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([nextIcons, nextCatalog, nextMeta]) => {
      let changed = false;
      if (nextIcons && Number.isInteger(nextIcons.cols) && nextIcons.items) {
        state.icons = { cols: nextIcons.cols, rows: nextIcons.rows, cell: nextIcons.cell, items: new Map(Object.entries(nextIcons.items)) };
        changed = true;
      }
      if (nextCatalog && typeof nextCatalog === 'object') {
        const m = new Map();
        for (const [k, v] of Object.entries(nextCatalog)) if (Array.isArray(v)) m.set(k, [String(v[0] || ''), String(v[1] || '')]);
        state.catalog = m; changed = true;
      }
      if (nextMeta && typeof nextMeta === 'object') {
        if (nextMeta.itemMeta) state.itemMeta = new Map(Object.entries(nextMeta.itemMeta));
        if (nextMeta.fixedIcons?.items) state.fixedIcons = { cell: nextMeta.fixedIcons.cell, cols: nextMeta.fixedIcons.cols, rows: nextMeta.fixedIcons.rows, items: new Map(Object.entries(nextMeta.fixedIcons.items)) };
        changed = true;
      }
      if (changed && data.length) { mountFilters(); renderAll(); }
    }).finally(() => { assetsPromise = null; });
  }

  async function refresh() {
    if (pending || market.hidden) return;
    loadAssets();
    pending = true;
    if (!data.length) statusEl.textContent = 'Loading listings…';
    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const text = await response.text();
      if (!error && data.length && text === lastPayload) return;
      data = normalizeStalls(JSON.parse(text));
      error = '';
      lastPayload = text;
      renderAll();
    } catch {
      error = 'Refresh failed. ' + (data.length ? 'Showing earlier results. ' : 'Try again shortly.');
      renderAll();
    } finally { pending = false; }
  }

  mountFilters();
  $('cmp-more-btn').addEventListener('click', () => { state.cmpLimit += 12; renderCompareSection(); });
  $('stl-more-btn').addEventListener('click', () => { state.stlLimit += 12; renderClassicSection(); });
  $('reload-market').addEventListener('click', refresh);

  const tab = document.querySelector('[data-filter="stalls"]');
  document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
    if (button === tab) { history.replaceState(null, '', '#stall-gazing'); refresh(); }
    else if (location.hash === '#stall-gazing') history.replaceState(null, '', location.pathname + location.search);
  }));
  if (location.hash === '#stall-gazing') tab.click();
  setInterval(() => { if (!document.hidden && !market.hidden) refresh(); }, 60000);
})();
