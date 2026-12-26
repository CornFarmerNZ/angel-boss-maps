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
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let activeSkill;
  function hideTip() {
    activeSkill?.removeAttribute('aria-describedby');
    activeSkill = null;
    tip.hidden = true;
  }
  function showTip(button) {
    hideTip();
    activeSkill = button;
    const id = button.dataset.skill;
    tip.replaceChildren(node('strong', data.skills[id]), node('div', data.descriptions[id]));
    tip.hidden = false;
    button.setAttribute('aria-describedby', tip.id);
    const box = button.getBoundingClientRect();
    const left = Math.min(box.left, document.documentElement.clientWidth - tip.offsetWidth - 12);
    tip.style.left = Math.max(12, left) + 'px';
    tip.style.top = (box.top >= tip.offsetHeight + 12
      ? box.top - tip.offsetHeight - 6 : box.bottom + 6) + 'px';
  }
  document.addEventListener('pointerdown', e => {
    if (!activeSkill?.contains(e.target)) hideTip();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  window.addEventListener('scroll', hideTip, {passive:true});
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
    const meta = [];
    if (p.fusion.length) meta.push('Fusion ID ' + p.fusion.join(' / '));
    if (p.rank.length) meta.push('Possible rank ' + p.rank.join(' / '));
    if (meta.length) article.append(node('small', meta.join('   ·   ')));
    const list = node('dl');
    stats.forEach((name, i) => {
      const pair = node('div');
      pair.append(node('dt', name), node('dd', p.stats[i].toLocaleString()));
      list.append(pair);
    });
    article.append(list);
    const skills = node('ul');
    for (const id of p.skills) {
      const row = node('li');
      const button = node('button');
      button.type = 'button';
      button.dataset.skill = id;
      button.append(icon('i' + id), data.skills[id]);
      button.onpointerenter = e => { if (e.pointerType !== 'touch') showTip(button); };
      button.onpointerleave = e => { if (e.pointerType !== 'touch' && activeSkill === button) hideTip(); };
      button.onfocus = () => { if (button.matches(':focus-visible')) showTip(button); };
      button.onblur = () => { if (activeSkill === button) hideTip(); };
      button.onclick = () => showTip(button);
      row.append(button);
      skills.append(row);
    }
    article.append(p.skills.length ? skills : node('small','No skills listed for this form'));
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
      && (scope !== 'ranked' || p.rank.length) && (!family || p.family === family)
      && (!stage || String(p.stage) === stage) && (!query || p.search.includes(query)));
    if (sort === 'name') results.sort((a,b) => a.name.localeCompare(b.name));
    else if (sort === 'fusion') results.sort((a,b) => (a.fusion[0] ?? Infinity) - (b.fusion[0] ?? Infinity));
    else if (sort) results.sort((a,b) => b.stats[sort] - a.stats[sort]);
    else if (scope === 'ranked') results.sort((a,b) => b.rank.at(-1) - a.rank.at(-1) || a.name.localeCompare(b.name));
    else if (scope === 'fusion') results.sort((a,b) => b.skills.length - a.skills.length || a.fusion[0] - b.fusion[0]);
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
      const response = await fetch('pets/cards.json?v=2');
      if (!response.ok) throw Error();
      const catalog = await response.json();
      for (const p of catalog.pets) {
        p.search = [p.name, p.role, p.family, p.id, ...p.fusion, ...p.skills.map(i => catalog.skills[i])].join(' ').toLowerCase();
      }
      data = catalog;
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
  get('sort').add(new Option('Fusion ID','fusion'));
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
