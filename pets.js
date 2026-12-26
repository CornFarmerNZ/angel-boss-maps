(() => {
  const get = id => document.getElementById('pet-' + id);
  const grid = get('grid'), status = get('status'), more = get('more');
  const tab = document.querySelector('[data-filter="pets"]');
  const stats = ['HP','MP','ATK','DEF','MATK','MDEF','HIT','EVA'];
  const colors = {Beast:'#ffbd72',Humanoid:'#8bd3ff',Energy:'#7cebd9',Demon:'#ff9694',Plant:'#bce68b',Undead:'#c2adff'};
  let data, pending = false, results = [], shown = 0;

  function node(tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function icon(file) {
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.src = 'pets/' + file + '.png';
    return img;
  }
  const tip = node('div');
  tip.id = 'pet-skill-tip';
  tip.setAttribute('role', 'region');
  tip.hidden = true;
  document.body.append(tip);
  let activeSkill, tipScrollY;
  function hideTip() {
    activeSkill?.setAttribute('aria-expanded', 'false');
    activeSkill?.removeAttribute('aria-describedby');
    activeSkill = null;
    tip.hidden = true;
  }
  function rankTable(id, firstRank) {
    const table = node('table');
    const head = table.createTHead().insertRow();
    for (const title of ['Rank', 'Pet Lv.', 'MP cost', 'Cooldown', 'Range', 'Effect values']) {
      head.append(node('th', title));
    }
    const body = table.createTBody();
    data.ranks[id].forEach(([cost, effect, cooldownMs, range], i) => {
      if (i + 1 < firstRank) return;
      const row = body.insertRow();
      const level = 15 + i * 10;
      if (level <= 60 && level + 10 > 60) row.className = 'current-rank';
      row.append(node('th', i + 1), node('td', level), node('td', cost ?? '—'),
        node('td', (cooldownMs / 1000) + 's'), node('td', range ?? '—'), node('td', effect));
    });
    return table;
  }
  function showTip(button) {
    hideTip();
    activeSkill = button;
    button.setAttribute('aria-expanded', 'true');
    tipScrollY = window.scrollY;
    const id = button.dataset.skill;
    const stage = Number(button.dataset.stage);
    const firstRank = stage === 1 ? 1 : stage === 2 ? 3 : 5;
    tip.setAttribute('aria-label', data.skills[id]);
    tip.replaceChildren(node('strong', data.skills[id]), node('div', data.descriptions[id]),
      node('small', `Stage ${stage} starts at rank ${firstRank} (Lv. ${firstRank * 10 + 5}) · Rank 5 at Lv. 60`),
      rankTable(id, firstRank), node('small', 'Range is spell reach. A dash means no value is listed. Levels above 200 are projected.'));
    tip.hidden = false;
    tip.scrollTop = 0;
    button.setAttribute('aria-describedby', tip.id);
    const box = button.getBoundingClientRect();
    const above = box.top > innerHeight - box.bottom;
    const space = above ? box.top : innerHeight - box.bottom;
    tip.style.maxHeight = Math.min(410, Math.max(120, space - 16)) + 'px';
    const left = Math.min(box.left, document.documentElement.clientWidth - tip.offsetWidth - 12);
    tip.style.left = Math.max(12, left) + 'px';
    tip.style.top = (above ? box.top - tip.offsetHeight - 4 : box.bottom + 4) + 'px';
  }
  document.addEventListener('pointerdown', e => {
    if (!tip.contains(e.target) && !activeSkill?.contains(e.target)) hideTip();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Tab') hideTip();
    if (e.key === 'Escape' && activeSkill) {
      e.preventDefault();
      hideTip();
    }
  });
  window.addEventListener('scroll', () => {
    if (activeSkill && window.scrollY !== tipScrollY) hideTip();
  }, {passive:true});
  window.addEventListener('resize', hideTip);

  function card(p) {
    const article = node('article'), head = node('div'), info = node('div');
    article.style.setProperty('--family', colors[p.family]);
    const portrait = node('span');
    if (p.art) portrait.append(icon(p.art));
    else portrait.textContent = p.name.split(/\s+/).slice(0,2).map(w => w[0]).join('').toUpperCase();
    info.append(node('small', '#' + p.id + '  ·  Stage ' + p.stage), node('h3', p.name),
      node('div', p.family + ' · ' + p.role));
    head.append(portrait, info);
    article.append(head);
    if (p.fusion.length) {
      const meta = node('small', 'Fusion ID ' + p.fusion.join(' / '));
      if (p.capturedFrom) {
        const tag = node('b', 'Caught pet');
        tag.className = 'caught-pet';
        meta.append(' ', tag);
      }
      article.append(meta);
    }
    const list = node('dl');
    stats.forEach((name, i) => {
      const pair = node('div');
      pair.append(node('dt', name), node('dd', p.stats[i].toLocaleString()));
      list.append(pair);
    });
    article.append(list);
    if (p.stage > 0) {
      const skills = node('ul');
      for (const id of p.skills) {
        const row = node('li');
        const button = node('button');
        button.type = 'button';
        button.dataset.skill = id;
        button.dataset.stage = p.stage;
        button.append(icon('i' + id), data.skills[id]);
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-controls', tip.id);
        button.onkeydown = e => {
          if (activeSkill !== button) return;
          const offsets = {ArrowUp:-40, ArrowDown:40, PageUp:-tip.clientHeight, PageDown:tip.clientHeight,
            Home:-tip.scrollHeight, End:tip.scrollHeight};
          if (Object.hasOwn(offsets, e.key)) {
            e.preventDefault();
            tip.scrollTop += offsets[e.key];
          }
        };
        button.onclick = () => activeSkill === button ? hideTip() : showTip(button);
        row.append(button);
        skills.append(row);
      }
      article.append(p.skills.length ? skills : node('small','No skills listed for this form'));
    }
    const note = node('small', 'Example stats at level 60');
    note.className = 'stat-note';
    article.append(note);
    return article;
  }

  function next() {
    const batch = results.slice(shown, shown + 24);
    grid.append(...batch.map(card));
    shown += batch.length;
    more.hidden = shown >= results.length;
    status.textContent = results.length ? 'Showing ' + shown + ' of ' + results.length.toLocaleString() + ' forms'
      : 'No matching pets. Try another search or collection.';
  }
  function filter() {
    if (!data) return;
    const query = get('query').value.trim().toLowerCase();
    const scope = get('scope').value;
    const family = get('family').value, stage = get('stage').value, sort = get('sort').value;
    results = data.pets.filter(p => (scope !== 'fusion' || p.fusion.length)
      && (!family || p.family === family)
      && (!stage || String(p.stage) === stage) && (!query || p.search.includes(query)));
    if (sort === 'name') results.sort((a,b) => a.name.localeCompare(b.name));
    else if (sort === 'fusion') results.sort((a,b) => (a.fusion[0] ?? Infinity) - (b.fusion[0] ?? Infinity));
    else if (sort === 'id') results.sort((a,b) => a.id - b.id);
    else results.sort((a,b) => b.stats[sort] - a.stats[sort]);

    hideTip();
    grid.replaceChildren();
    shown = 0;
    next();
  }
  async function load() {
    if (pending || data) return;
    pending = true;
    status.textContent = 'Loading pets…';
    try {
      const response = await fetch('pets/cards.json?v=5');
      if (!response.ok) throw Error();
      const catalog = await response.json();
      for (const p of catalog.pets) {
        p.search = [p.name, p.role, p.family, p.id, p.capturedFrom, p.capturedFrom ? 'caught pet' : '',
          ...p.fusion, ...p.skills.map(i => catalog.skills[i])].join(' ').toLowerCase();
      }
      data = catalog;
      document.dispatchEvent(new CustomEvent("pet-catalog", {detail: catalog.pets}));
      filter();
    } catch {
      status.textContent = 'Could not load pets. ';
      const retry = node('button','Retry');
      retry.onclick = load;
      status.append(retry);
    } finally { pending = false; }
  }

  Object.keys(colors).sort().forEach(f => get('family').add(new Option(f,f)));
  for (let i=0; i<=4; i++) get('stage').add(new Option('Stage ' + i, String(i)));
  stats.forEach((s,i) => get('sort').add(new Option('Highest ' + s,String(i))));
  get('filters').onsubmit = e => e.preventDefault();
  get('filters').oninput = filter;
  get('filters').onreset = () => setTimeout(filter);
  more.onclick = next;
  document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => {
    hideTip();
    if (btn === tab) {
      history.replaceState(null,'','#pets');
      load();
    } else if (location.hash === '#pets') history.replaceState(null,'',location.pathname + location.search);
  }));
  if (location.hash === '#pets') tab.click();
})();
