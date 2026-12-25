(() => {
  const $ = id => document.getElementById(id);
  const market = $('market'), rows = $('market-rows'), status = $('market-status');
  const fmt = new Intl.NumberFormat();
  const stamp = value => new Date(value).toLocaleString();
  const colour = /\/c(?:\$[a-z0-9]|#[0-9a-f]{6}|\*)/ig;
  let data = [], limit = 60, pending = false, error = '';
  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.textContent = text;
    return node;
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
  function card({stall:s, item:i, side}) {
    const article = element('article','');
    article.append(element('h3', i.name));
    const offer = element('div','','offer');
    offer.append(element('span', side + ' × ' + fmt.format(i.quantity)),
      element('span', fmt.format(i.price) + (i.currency === 'Gold' ? ' ' : ' × ') + i.currency,'price'));
    article.append(offer, element('div',s.owner+' · '+s.type+' stall','seller'),
      element('div',s.title || 'Untitled stall','sign'),
      element('div',s.realm+' · '+stamp(s.time),'meta'));
    if (i.details) {
      const disclosure = document.createElement('details');
      const sockets = i.details.replace(colour,'').match(/Socketed Gems\s*\(\d+\/\d+\)/i);
      disclosure.append(element('summary',sockets ? 'Item details · '+sockets[0] : 'Item details'), attributes(i.details));
      article.append(disclosure);
    }
    return article;
  }
  function render() {
    const value = id => $(id).value;
    const query = value('market-search').toLowerCase().trim().split(/\s+/);
    const seen = new Set(), matches = [];
    const min = Number(value('minimum')), max = Number(value('maximum') || Infinity);
    for (const stall of data) {
      const key = JSON.stringify([stall.realm,stall.owner]);
      if (seen.has(key) && !$('versions').selectedIndex) continue;
      seen.add(key);
      if (value('kind') && value('kind') !== stall.type) continue;
      for (const item of stall.items) {
        const side = item.buying ? 'Buying' : 'Selling';
        if (value('side') && side !== value('side')) continue;
        if (value('currency') && item.currency !== value('currency')) continue;
        if (item.price < min || item.price > max) continue;
        const text = [stall.realm,stall.owner,stall.title,stall.type,item.name,item.id,
          item.details.replace(colour,''),item.currency,item.price,fmt.format(item.price)].join(' ').toLowerCase();
        if (query.every(word => text.includes(word))) matches.push({stall,item,side});
      }
    }
    const order = $('order').selectedIndex;
    if (order === 3) matches.sort((a,b) => a.item.name.localeCompare(b.item.name));
    else if (order) matches.sort((a,b) => a.item.currency.localeCompare(b.item.currency) ||
      (order === 1 ? 1 : -1) * (a.item.price-b.item.price));
    rows.replaceChildren(...matches.slice(0,limit).map(card));
    $('more-listings').hidden = matches.length <= limit;
    status.textContent = error + (data.length ? (matches.length ? fmt.format(matches.length)+(matches.length === 1 ? ' listing' : ' listings') :
      'No listings match these filters.') + ' · Latest change '+stamp(data[0].time) +
      (order === 1 || order === 2 ? ' · Prices sorted within each currency' : '') :
      error ? '' : 'No stalls have been recorded yet.');
  }
  async function refresh() {
    if (pending || market.hidden) return;
    pending = true;
    if (!data.length) status.textContent = 'Loading listings…';
    try {
      const response = await fetch('stalls.json',{cache:'no-store'});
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
