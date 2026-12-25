(() => {
  const $ = id => document.getElementById(id);
  const market = $('market'), rows = $('market-rows'), status = $('market-status');
  const fmt = new Intl.NumberFormat();
  const stamp = value => new Date(value).toLocaleString();
  const colour = /\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*)/ig;
  let data = [], limit = 60, pending = false, error = '', icons = null, catalog = null;
  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.textContent = text;
    return node;
  }
  function itemName(item) {
    const raw = item.name || '';
    if (raw && !/^Item #\d+$/i.test(raw)) return raw;
    const base = catalog?.[item.id]?.[0];
    if (!base) return raw || ('Item #' + item.id);
    const enh = item.equipment?.enhancement;
    return enh ? `${base} (+${enh})` : base;
  }
  function itemTooltip(item) {
    return catalog?.[item.id]?.[1] || (item.details || '').trim();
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
    const idx = icons?.items?.[item.id];
    if (idx == null) return null;
    const perSheet = icons.cols * icons.rows;
    const sheet = Math.floor(idx / perSheet);
    const local = idx % perSheet;
    const col = local % icons.cols;
    const row = Math.floor(local / icons.cols);
    const frame = element('span', '', 'item-icon-frame');
    const sprite = element('span', '', 'item-icon');
    sprite.setAttribute('role', 'img');
    sprite.setAttribute('aria-label', name);
    sprite.style.backgroundImage = `url("item_icons/sheet_${sheet}.png")`;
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
    $('market-search').value = /\s/.test(s.owner) ? `owner:"${s.owner}"` : `owner:${s.owner}`;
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
    rawQuery = rawQuery.replace(/(?:^|\s)owner:(?:"([^"]+)"|(\S+))/gi, (_, quoted, bare) => {
      ownerFilter = (quoted || bare || '').toLowerCase();
      return '';
    }).trim();
    const query = rawQuery ? rawQuery.toLowerCase().split(/\s+/) : [];
    const seen = new Set(), matches = [];
    const min = Number(value('minimum')), max = Number(value('maximum') || Infinity);
    const enhancement = Number(value('min-enhancement')), piercings = Number(value('min-piercings'));
    for (const stall of data) {
      const key = JSON.stringify([stall.realm,stall.owner]);
      if (seen.has(key) && !$('versions').selectedIndex) continue;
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
        const text = [stall.realm,stall.owner,stall.title,stall.type,name,item.id,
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
  const ICONS_URL = 'item_icons/index.json';
  const DETAILS_URL = 'item_icons/details.json';
  let assetsPromise = null;
  function loadAssets() {
    if ((icons && catalog) || assetsPromise) return;
    assetsPromise = Promise.all([
      icons ? null : fetch(ICONS_URL).then(r => r.ok ? r.json() : null).catch(() => null),
      catalog ? null : fetch(DETAILS_URL).then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([nextIcons, nextCatalog]) => {
      let changed = false;
      if (nextIcons && nextIcons.items) { icons = nextIcons; changed = true; }
      if (nextCatalog) { catalog = nextCatalog; changed = true; }
      if (changed && data.length) render();
    });
  }
  async function refresh() {
    if (pending || market.hidden) return;
    loadAssets();
    pending = true;
    if (!data.length) status.textContent = 'Loading listings…';
    try {
      const response = await fetch(DATA_URL,{cache:'no-store'});
      if (!response.ok) throw Error();
      const next = await response.json();
      if (!Array.isArray(next)) throw Error();
      if (error || !data.length || next[0]?.time !== data[0]?.time || next.length !== data.length) {
        error = '';
        data = next;
        render();
      }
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
