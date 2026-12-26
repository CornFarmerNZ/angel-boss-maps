(() => {
  const $ = id => document.getElementById(id);
  const market = $('market'), rows = $('market-rows'), status = $('market-status');
  const fmt = new Intl.NumberFormat();
  const stamp = value => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? 'Unknown time' : d.toLocaleString();
  };
  const colour = /\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*)/ig;
  let data = [], lastPayload = '', limit = 60, pending = false, error = '', icons = null, catalog = null;
  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.textContent = text;
    return node;
  }
  function finiteNum(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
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
    };
  }
  function stallLocation(stall) {
    const valid = n => Number.isInteger(n) && n >= 0 && n <= 2047;
    return valid(stall.x) && valid(stall.y) ? 'Angel LyceumA ('+stall.x+', '+stall.y+')' : '';
  }
  function normalizeStalls(raw) {
    if (!Array.isArray(raw)) throw new Error('Invalid stalls payload');
    const out = [];
    for (const stall of raw) {
      if (!stall || typeof stall !== 'object' || Array.isArray(stall)) continue;
      if (!Array.isArray(stall.items)) continue;
      const items = [];
      for (const item of stall.items) {
        const normalized = normalizeItem(item);
        if (normalized) items.push(normalized);
      }
      out.push({
        realm: typeof stall.realm === 'string' ? stall.realm : '',
        location: stallLocation(stall),
        owner: typeof stall.owner === 'string' ? stall.owner : '',
        title: typeof stall.title === 'string' ? stall.title : '',
        type: typeof stall.type === 'string' ? stall.type : '',
        time: typeof stall.time === 'string' || typeof stall.time === 'number' ? stall.time : '',
        items,
      });
    }
    if (raw.length > 0 && out.length === 0) throw new Error('No valid stalls in payload');
    return out;
  }
  function itemName(item) {
    const raw = item.name || '';
    if (raw && !/^Item #\d+$/i.test(raw)) return raw;
    const entry = item.id != null ? catalog?.get(String(item.id)) : null;
    const base = entry?.[0];
    if (!base) return raw || (item.id != null ? 'Item #' + item.id : 'Unknown item');
    const enh = item.equipment?.enhancement;
    return enh ? `${base} (+${enh})` : base;
  }
  function itemTooltip(item) {
    const entry = item.id != null ? catalog?.get(String(item.id)) : null;
    return entry?.[1] || (item.details || '').trim();
  }
  const tip = element('div', '', '');
  tip.id = 'item-tooltip';
  tip.hidden = true;
  document.body.append(tip);
  function positionTip(x, y) {
    const pad = 12, gap = 16;
    const rect = tip.getBoundingClientRect();
    let left = x + gap;
    let top = y + gap;
    if (left + rect.width > window.innerWidth - pad) left = Math.max(pad, x - rect.width - gap);
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, y - rect.height - gap);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function showTip(item, name, text, x, y) {
    if (!text) return;
    const head = element('div', '', 'tip-head');
    const img = icon(item, name);
    if (img) head.append(img);
    head.append(element('div', name, 'tip-title'));
    tip.replaceChildren(head, attributes(text));
    tip.hidden = false;
    positionTip(x, y);
  }
  function hideTip() { tip.hidden = true; }
  window.addEventListener('scroll', hideTip, {passive: true});
  function icon(item, name) {
    if (!icons || item.id == null) return null;
    const idx = icons.items.get(String(item.id));
    if (!Number.isInteger(idx) || idx < 0) return null;
    const perSheet = icons.cols * icons.rows;
    const sheet = Math.floor(idx / perSheet);
    const local = idx % perSheet;
    const col = local % icons.cols;
    const row = Math.floor(local / icons.cols);
    const frame = element('span', '', 'item-icon-frame');
    const sprite = element('span', '', 'item-icon');
    sprite.setAttribute('role', 'img');
    sprite.setAttribute('aria-label', name);
    sprite.style.backgroundImage = `url("item_icons/sheet_${sheet}.png?v=5")`;
    sprite.style.backgroundPosition = `${-col * icons.cell}px ${-row * icons.cell}px`;
    frame.append(sprite);
    return frame;
  }
  function attributes(raw) {
    const box = element('div', '', 'attributes');
    let bonus = false;
    for (const part of raw.split(/(\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*))/ig)) {
      if (/^\/c[$#*]/i.test(part)) {
        bonus = /^\/c(?:\$b|#00ff00)$/i.test(part);
      } else box.append(element('span', part, bonus ? 'bonus' : ''));
    }
    return box;
  }
  function filterByStall(s) {
    const owner = s.owner || '';
    $('market-search').value = !owner ? '' :
      /[\s"\\]/.test(owner) ? `owner:"${owner.replace(/([\\"])/g, '\\$1')}"` : `owner:${owner}`;
    $('kind').value = s.type || '';
    $('side').value = '';
    $('currency').value = '';
    $('minimum').value = '';
    $('maximum').value = '';
    $('min-enhancement').value = '';
    $('min-piercings').value = '';
    limit = 60;
    render();
    const top = $('market-filters').getBoundingClientRect().top;
    if (top < 0) $('market-filters').scrollIntoView({behavior: 'smooth', block: 'start'});
  }
  function card({stall:s, item:i, side, name, tooltip}) {
    const article = element('article','');
    const head = element('div','','item-head');
    const img = icon(i, name);
    if (img) head.append(img);
    const main = element('div','','item-main');
    main.append(element('h3', name));
    const offer = element('div','','offer');
    offer.append(element('span', side + ' × ' + fmt.format(i.quantity)),
      element('span', fmt.format(i.price) + (i.currency === 'Gold' ? ' ' : ' × ') + i.currency,'price'));
    main.append(offer);
    head.append(main);
    const seller = element('div','','seller');
    const link = element('a', 'View stall', 'stall-link');
    link.href = '#stall-gazing';
    link.title = `Show only ${s.owner}'s stall`;
    link.addEventListener('click', e => { e.preventDefault(); filterByStall(s); });
    seller.append(element('span', s.owner+' · '+s.type+' stall'), link);
    article.append(head, seller,
      element('div',s.title || 'Untitled stall','sign'),
      element('div',s.realm+' · '+stamp(s.time),'meta'));
    if (s.location) article.append(element('div', s.location, 'stall-location'));
    if (i.equipment) {
      const {piercings, gems, bonuses, durability, uses} = i.equipment;
      const cond = [];
      if (durability) cond.push('Durability ' + durability);
      if (uses) cond.push('Remaining uses: ' + uses);
      if (cond.length) article.append(element('div', cond.join(' · '), 'meta'));
      if (bonuses.length) article.append(element('div','Base bonuses · '+bonuses.join(' · '),'bonus modifiers'));
      if (piercings) {
        const counts = new Map();
        for (const gem of gems) counts.set(gem,(counts.get(gem)||0)+1);
        const group = element('div',gems.length+' / '+piercings+' piercings filled','gems');
        for (const [gem,count] of counts) group.append(element('div',gem+(count>1?' × '+count:'')));
        article.append(group);
      }
    } else if (i.details) {
      const disclosure = document.createElement('details');
      const sockets = i.details.replace(colour,'').match(/Socketed Gems\s*\(\d+\/\d+\)/i);
      disclosure.append(element('summary',sockets ? 'Item details · '+sockets[0] : 'Item details'), attributes(i.details));
      article.append(disclosure);
    }
    if (tooltip) {
      article.addEventListener('pointerenter', e => {
        if (e.pointerType !== 'touch') showTip(i, name, tooltip, e.clientX, e.clientY);
      });
      article.addEventListener('pointermove', e => {
        if (e.pointerType !== 'touch' && !tip.hidden) positionTip(e.clientX, e.clientY);
      });
      article.addEventListener('pointerleave', hideTip);
    }
    return article;
  }
  function render() {
    hideTip();
    const value = id => $(id).value;
    let rawQuery = value('market-search').trim();
    let ownerFilter = '';
    rawQuery = rawQuery.replace(/(?:^|\s)owner:(?:"((?:\\.|[^"\\])*)"|(\S+))/gi, (_, quoted, bare) => {
      ownerFilter = (quoted != null ? quoted.replace(/\\(.)/g, '$1') : (bare || '')).toLowerCase();
      return '';
    }).trim();
    const query = rawQuery ? rawQuery.toLowerCase().split(/\s+/) : [];
    const seen = new Set(), matches = [];
    const min = finiteNum(value('minimum'), 0);
    const maxRaw = value('maximum');
    const max = maxRaw === '' ? Infinity : finiteNum(maxRaw, Infinity);
    const enhancement = finiteNum(value('min-enhancement'), 0);
    const piercings = finiteNum(value('min-piercings'), 0);
    for (const stall of data) {
      const key = JSON.stringify([stall.realm,stall.owner]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (ownerFilter && stall.owner.toLowerCase() !== ownerFilter) continue;
      if (value('kind') && value('kind') !== stall.type) continue;
      for (const item of stall.items) {
        const side = item.buying ? 'Buying' : 'Selling';
        if (value('side') && side !== value('side')) continue;
        if (value('currency') && item.currency !== value('currency')) continue;
        if (item.price < min || item.price > max) continue;
        const name = itemName(item);
        const tooltip = itemTooltip(item);
        const level = item.equipment?.enhancement ?? Number(name.match(/\(\+(\d+)\)/)?.[1] || 0);
        const holes = item.equipment?.piercings ?? Number(tooltip.match(/Socketed Gems\s*\(\d+\/(\d+)\)/i)?.[1] || 0);
        if (level < enhancement || holes < piercings) continue;
        const text = [stall.realm,stall.owner,stall.title,stall.type,stall.location,stall.location.replace(', ',','),name,item.id ?? '',
          tooltip.replace(colour,''),(item.details || '').replace(colour,''),item.currency,item.price,fmt.format(item.price)].join(' ').toLowerCase();
        if (query.every(word => text.includes(word))) matches.push({stall,item,side,name,tooltip});
      }
    }
    const order = $('order').selectedIndex;
    if (order === 3) matches.sort((a,b) => a.name.localeCompare(b.name));
    else if (order) matches.sort((a,b) => a.item.currency.localeCompare(b.item.currency) ||
      (order === 1 ? 1 : -1) * (a.item.price-b.item.price));
    rows.replaceChildren(...matches.slice(0,limit).map(card));
    $('more-listings').hidden = matches.length <= limit;
    status.textContent = error + (data.length ? (matches.length ? fmt.format(matches.length)+(matches.length === 1 ? ' listing' : ' listings') :
      'No listings match these filters.') + ' · Latest change '+stamp(data[0].time) +
      (order === 1 || order === 2 ? ' · Prices sorted within each currency' : '') :
      error ? '' : 'No stalls have been recorded yet.');
  }
  const DATA_URL = 'https://gist.githubusercontent.com/CornFarmerNZ/fa3634688a9c9337bebd3774e2d96a96/raw/stalls.json';
  const ICONS_URL = 'item_icons/index.json?v=5';
  const DETAILS_URL = 'item_icons/details.json';
  let assetsPromise = null;
  function loadAssets() {
    if ((icons && catalog) || assetsPromise) return;
    assetsPromise = Promise.all([
      icons ? null : fetch(ICONS_URL).then(r => r.ok ? r.json() : null).catch(() => null),
      catalog ? null : fetch(DETAILS_URL).then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([nextIcons, nextCatalog]) => {
      let changed = false;
      if (nextIcons && typeof nextIcons === 'object' && !Array.isArray(nextIcons) &&
          Number.isInteger(nextIcons.cols) && nextIcons.cols > 0 &&
          Number.isInteger(nextIcons.rows) && nextIcons.rows > 0 &&
          Number.isInteger(nextIcons.cell) && nextIcons.cell > 0 &&
          nextIcons.items && typeof nextIcons.items === 'object' && !Array.isArray(nextIcons.items)) {
        const itemsMap = new Map();
        for (const [k, v] of Object.entries(nextIcons.items)) {
          if (Number.isInteger(v) && v >= 0) itemsMap.set(k, v);
        }
        icons = { cols: nextIcons.cols, rows: nextIcons.rows, cell: nextIcons.cell, items: itemsMap };
        changed = true;
      }
      if (nextCatalog && typeof nextCatalog === 'object' && !Array.isArray(nextCatalog)) {
        const catalogMap = new Map();
        for (const [k, v] of Object.entries(nextCatalog)) {
          if (Array.isArray(v)) {
            catalogMap.set(k, [
              typeof v[0] === 'string' ? v[0] : '',
              typeof v[1] === 'string' ? v[1] : '',
            ]);
          }
        }
        catalog = catalogMap;
        changed = true;
      }
      if (changed && data.length) render();
    }).finally(() => { assetsPromise = null; });
  }
  async function refresh() {
    if (pending || market.hidden) return;
    loadAssets();
    pending = true;
    if (!data.length) status.textContent = 'Loading listings…';
    try {
      const response = await fetch(DATA_URL,{cache:'no-cache'});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const text = await response.text();
      if (!error && data.length && text === lastPayload) return;
      const normalized = normalizeStalls(JSON.parse(text));
      error = '';
      lastPayload = text;
      data = normalized;
      render();
    } catch {
      error = 'Refresh failed. '+(data.length?'Showing earlier results. ':'Try again shortly.');
      render();
    } finally { pending = false; }
  }
  $('market-filters').addEventListener('submit',e => e.preventDefault());
  $('market-filters').addEventListener('input',() => {limit=60;render();});
  $('market-filters').addEventListener('reset',() => setTimeout(() => {limit=60;render();}));
  $('more-listings').onclick = () => {limit+=60;render();};
  $('reload-market').onclick = refresh;
  const tab = document.querySelector('[data-filter="stalls"]');
  document.querySelectorAll('.tab').forEach(button => button.addEventListener('click',() => {
    if (button === tab) {history.replaceState(null,'','#stall-gazing');refresh();}
    else if (location.hash === '#stall-gazing') history.replaceState(null,'',location.pathname+location.search);
  }));
  if (location.hash === '#stall-gazing') tab.click();
  setInterval(() => {if (!document.hidden) refresh();},60000);
})();
