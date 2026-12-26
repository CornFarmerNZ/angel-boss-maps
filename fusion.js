document.addEventListener('pet-catalog', ({detail: pets}) => {
  const main = document.getElementById('fp-main');
  const second = document.getElementById('fp-second');
  const range = document.getElementById('fp-range');
  const list = document.getElementById('fp-list');
  const entries = pets.flatMap(pet => pet.fusion.map(id => ({id, pet})))
    .sort((a, b) => a.id - b.id);

  const curveBox = document.createElement('div');
  curveBox.id = 'fp-curve';
  curveBox.hidden = true;
  range.after(curveBox);

  const TIERS = [
    {key: 'Auspicious', color: '#d97706'},
    {key: 'Rare',       color: '#7c3aed'},
    {key: 'Uncommon',   color: '#2563eb'},
    {key: 'Common',     color: '#0d9488'},
  ];
  const TIER_COLOR = Object.fromEntries(TIERS.map(t => [t.key, t.color]));
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let activeTier = 'All';
  let current = null;

  function tierFor(distance) {
    return distance <= 10 ? 'Common' : distance <= 15 ? 'Uncommon'
      : distance <= 18 ? 'Rare' : 'Auspicious';
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function setSpotlight(entry) {
    const spot = curveBox.querySelector('.fp-spot');
    if (!spot || !current) return;
    spot.replaceChildren();
    if (!entry) return;
    const {id, pet, distance, tier} = entry;
    const wrap = document.createElement('div');
    wrap.className = 'fp-spot-in';
    wrap.dataset.tier = tier;
    if (pet.art) {
      const img = new Image();
      img.alt = '';
      img.src = 'pets/' + pet.art + '.png';
      wrap.append(img);
    }
    const meta = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'fp-spot-title';
    const num = document.createElement('b');
    num.textContent = '#' + id + ' ';
    const pill = document.createElement('span');
    pill.className = 'fp-spot-pill';
    pill.dataset.tier = tier;
    pill.textContent = tier;
    title.append(num, pet.name, ' ', pill);

    const sub = document.createElement('div');
    sub.className = 'fp-spot-sub';
    const diff = id - current.average;
    const offTxt = diff === 0 ? 'Exact average (±0)'
      : 'Offset ' + (diff > 0 ? '+' : '') + diff + ' from avg';
    const tags = [offTxt];
    if (id === current.mainId) tags.push('Main parent');
    if (id === current.secondId) tags.push('Secondary parent');
    sub.textContent = tags.join(' · ');

    meta.append(title, sub);
    wrap.append(meta);
    spot.append(wrap);
  }

  function setHover(idx) {
    if (!current) return;
    const entry = idx == null ? current.defaultEntry : current.matches[idx];
    setSpotlight(entry);
    curveBox.querySelectorAll('.fp-bar-rect').forEach(r => {
      r.classList.toggle('hl', idx != null && Number(r.dataset.idx) === idx);
    });
    list.querySelectorAll('li').forEach(li => {
      li.classList.toggle('hl', idx != null && Number(li.dataset.idx) === idx);
    });
  }

  function renderCurrent() {
    list.replaceChildren();
    curveBox.replaceChildren();
    if (!current || !current.matches.length) {
      curveBox.hidden = true;
      return;
    }
    const {matches, average, mainId, secondId} = current;
    curveBox.hidden = false;

    const counts = {Auspicious: 0, Rare: 0, Uncommon: 0, Common: 0};
    for (const m of matches) counts[m.tier]++;

    // Top row: spotlight + legend
    const head = document.createElement('div');
    head.className = 'fp-curve-head';
    const spot = document.createElement('div');
    spot.className = 'fp-spot';
    const legend = document.createElement('div');
    legend.className = 'fp-legend';
    legend.textContent = '● Red dot = Avg · ▬ Underline = Parents';
    head.append(spot, legend);
    curveBox.append(head);

    // SVG Bell Curve
    const step = 22;
    const svgW = Math.max(matches.length * step + 4, 220);
    const svg = svgEl('svg', {viewBox: `0 0 ${svgW} 122`, class: 'fp-svg', role: 'img', 'aria-label': 'Fusion outcome probability curve'});
    const minDist = Math.min(...matches.map(m => m.distance));
    let avgX = svgW / 2;

    matches.forEach((m, idx) => {
      const h = Math.round(14 + 84 * Math.exp(-(m.distance * m.distance) / 145));
      const x = idx * step + 3;
      const y = 104 - h;
      const g = svgEl('g', {class: 'fp-bar' + (activeTier !== 'All' && activeTier !== m.tier ? ' dimmed' : '')});
      const hit = svgEl('rect', {x: idx * step, y: 0, width: step, height: 114, fill: 'transparent'});
      const bar = svgEl('rect', {
        class: 'fp-bar-rect', 'data-idx': idx,
        x, y, width: 16, height: h, rx: 3, fill: TIER_COLOR[m.tier]
      });
      g.append(hit, bar);
      if (m.distance === minDist) {
        avgX = x + 8;
        g.append(svgEl('circle', {cx: x + 8, cy: y - 7, r: 3.5, class: 'fp-avg-dot'}));
      }
      if (m.id === mainId || m.id === secondId) {
        g.append(svgEl('rect', {x, y: 107, width: 16, height: 3.5, rx: 1.5, class: 'fp-parent-mark'}));
      }
      g.addEventListener('pointerenter', () => setHover(idx));
      g.addEventListener('pointerleave', () => setHover(null));
      g.addEventListener('click', () => {
        activeTier = activeTier === m.tier ? 'All' : m.tier;
        renderCurrent();
      });
      svg.append(g);
    });

    const lblMin = svgEl('text', {x: 4, y: 120, class: 'fp-axis'});
    lblMin.textContent = '#' + matches[0].id;
    const lblAvg = svgEl('text', {x: Math.max(36, Math.min(svgW - 44, avgX)), y: 120, 'text-anchor': 'middle', class: 'fp-axis fp-axis-avg'});
    lblAvg.textContent = '#' + average + ' Avg';
    const lblMax = svgEl('text', {x: svgW - 4, y: 120, 'text-anchor': 'end', class: 'fp-axis'});
    lblMax.textContent = '#' + matches[matches.length - 1].id;
    svg.append(lblMin, lblAvg, lblMax);

    const svgWrap = document.createElement('div');
    svgWrap.className = 'fp-svg-wrap';
    svgWrap.append(svg);
    curveBox.append(svgWrap);

    // Tier filter pills
    const bar = document.createElement('div');
    bar.className = 'fp-filters';
    const pills = [['All', matches.length], ...TIERS.map(t => [t.key, counts[t.key]]).filter(([, c]) => c > 0)];
    for (const [key, count] of pills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-pill' + (activeTier === key ? ' active' : '');
      if (key !== 'All') btn.dataset.tier = key;
      btn.textContent = `${key} (${count})`;
      btn.addEventListener('click', () => {
        activeTier = key;
        renderCurrent();
      });
      bar.append(btn);
    }
    const hint = document.createElement('span');
    hint.className = 'fp-hint';
    hint.textContent = 'Click a tier or bar to filter';
    bar.append(hint);
    curveBox.append(bar);

    // Outcome cards (Version B: full rarity-tinted card fill)
    matches.forEach((m, idx) => {
      if (activeTier !== 'All' && m.tier !== activeTier) return;
      const row = document.createElement('li');
      row.dataset.tier = m.tier;
      row.dataset.idx = idx;
      row.title = `Distance from average ID: ${m.distance}`;
      if (m.pet.art) {
        const image = new Image();
        image.alt = '';
        image.loading = 'lazy';
        image.src = 'pets/' + m.pet.art + '.png';
        row.append(image);
      }
      const info = document.createElement('div');
      info.className = 'fp-info';
      const top = document.createElement('div');
      top.className = 'fp-top';
      const number = document.createElement('b');
      number.textContent = '#' + m.id;
      const tier = document.createElement('span');
      tier.className = 'fp-tier';
      tier.textContent = m.tier;
      top.append(number, tier);
      const name = document.createElement('span');
      name.className = 'fp-name';
      name.textContent = m.pet.name;
      info.append(top, name);
      row.append(info);
      row.addEventListener('pointerenter', () => setHover(idx));
      row.addEventListener('pointerleave', () => setHover(null));
      list.append(row);
    });

    setSpotlight(current.defaultEntry);
  }

  function update() {
    activeTier = 'All';
    if (!main.value || !second.value) {
      current = null;
      range.textContent = '';
      list.replaceChildren();
      curveBox.replaceChildren();
      curveBox.hidden = true;
      return;
    }
    const mainId = Number(main.value);
    const secondId = Number(second.value);
    const average = (mainId + secondId) / 2;
    const matches = entries
      .filter(({id}) => Math.abs(id - average) <= 20)
      .map(({id, pet}) => {
        const distance = Math.abs(id - average);
        return {id, pet, distance, tier: tierFor(distance)};
      });
    const defaultEntry = matches.reduce((best, m) => !best || m.distance < best.distance ? m : best, null);
    current = {mainId, secondId, average, matches, defaultEntry};
    range.textContent = 'Possible outcomes · Average ID ' + average + ' · ' + matches.length + ' IDs within ±20';
    renderCurrent();
  }

  for (const select of [main, second]) {
    select.add(new Option('Choose a pet', ''));
    for (const {id, pet} of entries) select.add(new Option('#' + id + ' ' + pet.name, String(id)));
    select.onchange = update;
  }
}, {once:true});
