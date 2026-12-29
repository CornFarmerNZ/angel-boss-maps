document.addEventListener('pet-catalog', ({detail: pets}) => {
  const main = document.getElementById('fp-main');
  const second = document.getElementById('fp-second');
  const range = document.getElementById('fp-range');
  const list = document.getElementById('fp-list');
  const line = document.querySelector('#fusion .fp-line');
  const entries = pets.flatMap(pet => pet.fusion.map(id => ({id, pet})))
    .sort((a, b) => a.id - b.id);
  const byId = new Map(entries.map(e => [e.id, e]));

  /* ---------- Build Custom In-Game Fusion Altar UI ---------- */
  if (line) line.hidden = true;

  const altar = document.createElement('div');
  altar.id = 'fp-altar';

  function makeSlot(role, labelSrc, labelAlt) {
    const col = document.createElement('div');
    col.className = 'fp-slot-col';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fp-slot-btn';
    btn.setAttribute('aria-label', 'Choose ' + labelAlt + ' pet');
    const sprite = new Image();
    sprite.className = 'fp-slot-sprite';
    sprite.alt = '';
    sprite.hidden = true;
    const emptyHint = document.createElement('span');
    emptyHint.className = 'fp-slot-empty';
    emptyHint.textContent = '+';
    btn.append(sprite, emptyHint);

    const plaque = new Image();
    plaque.className = 'fp-plaque';
    plaque.src = labelSrc;
    plaque.alt = labelAlt;

    const chosen = document.createElement('div');
    chosen.className = 'fp-chosen';
    chosen.textContent = 'Click slot to select';

    btn.addEventListener('click', () => openPicker(role, btn));
    plaque.addEventListener('click', () => openPicker(role, btn));
    col.append(btn, plaque, chosen);
    return {col, btn, sprite, emptyHint, chosen};
  }

  const primarySlot = makeSlot('main', 'fusion_ui/primary.png', 'Primary');
  const secondarySlot = makeSlot('second', 'fusion_ui/secondary.png', 'Secondary');

  const plusBox = document.createElement('div');
  plusBox.className = 'fp-plus-col';
  const plusSign = document.createElement('span');
  plusSign.className = 'fp-plus';
  plusSign.textContent = '+';
  const swapBtn = document.createElement('button');
  swapBtn.type = 'button';
  swapBtn.className = 'fp-swap';
  swapBtn.title = 'Swap Primary and Secondary pets';
  swapBtn.textContent = '⇄';
  swapBtn.hidden = true;
  swapBtn.addEventListener('click', () => {
    const tmp = main.value;
    main.value = second.value;
    second.value = tmp;
    update();
  });
  plusBox.append(plusSign, swapBtn);

  const parentsRow = document.createElement('div');
  parentsRow.className = 'fp-parents';
  parentsRow.append(primarySlot.col, plusBox, secondarySlot.col);

  const arrowWrap = document.createElement('div');
  arrowWrap.className = 'fp-arrow';
  arrowWrap.innerHTML = '<svg viewBox="0 0 120 38" width="120" height="38" aria-hidden="true"><path d="M22 2 C22 16, 60 12, 60 22 M98 2 C98 16, 60 12, 60 22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="0.6"/><path d="M60 14 L60 32 M52 25 L60 34 L68 25" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const resultCol = document.createElement('div');
  resultCol.className = 'fp-result-col';
  const resultImg = new Image();
  resultImg.className = 'fp-plaque fp-result-plaque';
  resultImg.src = 'fusion_ui/result.png';
  resultImg.alt = 'Result';
  resultCol.append(resultImg);

  altar.append(parentsRow, arrowWrap, resultCol);
  range.before(altar);

  /* ---------- Searchable Pet Picker Popover ---------- */
  const picker = document.createElement('div');
  picker.id = 'fp-picker';
  picker.hidden = true;
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-label', 'Select pet');

  const pickerHead = document.createElement('div');
  pickerHead.className = 'fp-picker-head';
  const pickerInput = document.createElement('input');
  pickerInput.type = 'search';
  pickerInput.placeholder = 'Search pet name or #ID...';
  const pickerClear = document.createElement('button');
  pickerClear.type = 'button';
  pickerClear.className = 'fp-picker-clear';
  pickerClear.textContent = 'Clear';
  const pickerClose = document.createElement('button');
  pickerClose.type = 'button';
  pickerClose.className = 'fp-picker-close';
  pickerClose.textContent = '×';
  pickerClose.setAttribute('aria-label', 'Close picker');
  pickerHead.append(pickerInput, pickerClear, pickerClose);

  const pickerList = document.createElement('div');
  pickerList.className = 'fp-picker-list';
  picker.append(pickerHead, pickerList);
  document.body.append(picker);

  let pickerTarget = null;

  function renderPickerList() {
    const q = pickerInput.value.trim().toLowerCase().replace(/^#/, '');
    const frag = document.createDocumentFragment();
    let count = 0;
    for (const {id, pet} of entries) {
      if (q && !String(id).includes(q) && !pet.name.toLowerCase().includes(q)) continue;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'fp-pick-item';
      if (pet.art) {
        const img = new Image();
        img.alt = '';
        img.loading = 'lazy';
        img.src = 'pets/' + pet.art + '.png';
        item.append(img);
      }
      const num = document.createElement('b');
      num.textContent = '#' + id;
      const nm = document.createElement('span');
      nm.textContent = pet.name;
      item.append(num, nm);
      item.addEventListener('click', () => {
        const sel = pickerTarget === 'main' ? main : second;
        sel.value = String(id);
        closePicker();
        update();
      });
      frag.append(item);
      if (++count >= 120) break;
    }
    if (!count) {
      const empty = document.createElement('div');
      empty.className = 'fp-pick-empty';
      empty.textContent = 'No matching fusible pets.';
      frag.append(empty);
    }
    pickerList.replaceChildren(frag);
  }

  function openPicker(role, anchor) {
    pickerTarget = role;
    pickerInput.value = '';
    renderPickerList();
    picker.hidden = false;
    const rect = anchor.getBoundingClientRect();
    const w = Math.min(340, window.innerWidth - 24);
    picker.style.width = w + 'px';
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 12));
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const top = spaceBelow >= 240 ? rect.bottom + 8 : Math.max(12, rect.top - 328);
    picker.style.left = left + 'px';
    picker.style.top = top + 'px';
    pickerInput.focus();
  }

  function closePicker() {
    picker.hidden = true;
    pickerTarget = null;
  }

  pickerInput.addEventListener('input', renderPickerList);
  pickerClose.addEventListener('click', closePicker);
  pickerClear.addEventListener('click', () => {
    if (!pickerTarget) return;
    const sel = pickerTarget === 'main' ? main : second;
    sel.value = '';
    closePicker();
    update();
  });
  document.addEventListener('pointerdown', e => {
    if (!picker.hidden && !picker.contains(e.target) && !altar.contains(e.target)) closePicker();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !picker.hidden) closePicker();
  });

  function syncSlot(slotObj, val) {
    const entry = val ? byId.get(Number(val)) : null;
    if (entry) {
      if (entry.pet.art) {
        slotObj.sprite.src = 'pets/' + entry.pet.art + '.png';
        slotObj.sprite.hidden = false;
        slotObj.emptyHint.hidden = true;
      } else {
        slotObj.sprite.hidden = true;
        slotObj.emptyHint.textContent = '#' + entry.id;
        slotObj.emptyHint.hidden = false;
      }
      slotObj.chosen.textContent = '#' + entry.id + ' ' + entry.pet.name;
      slotObj.col.classList.add('filled');
    } else {
      slotObj.sprite.hidden = true;
      slotObj.emptyHint.textContent = '+';
      slotObj.emptyHint.hidden = false;
      slotObj.chosen.textContent = 'Click slot to select';
      slotObj.col.classList.remove('filled');
    }
  }

  /* ---------- Bell Curve + Rarity-Tinted Outcome Cards ---------- */
  const randomNote = document.createElement('p');
  randomNote.className = 'fp-random-note';
  randomNote.textContent = 'Higher tier items in the "Random" slot increase weighting towards actual average.';
  randomNote.hidden = true;

  const curveBox = document.createElement('div');
  curveBox.id = 'fp-curve';
  curveBox.hidden = true;
  range.after(randomNote, curveBox);

  const TIERS = [
    {key: 'Auspicious', color: '#d97706'},
    {key: 'Rare',       color: '#7c3aed'},
    {key: 'Uncommon',   color: '#2563eb'},
    {key: 'Common',     color: '#0d9488'},
  ];
  const TIER_COLOR = Object.fromEntries(TIERS.map(t => [t.key, t.color]));
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let activeTier = 'All';
  let showEmpirical = true;
  let current = null;
  const SIGMA_3 = 20 / 3; // ±20 = 3σ (68-95-99.7 empirical rule)

  function fmtNum(n) {
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function fmtSigned(n) {
    const s = Math.abs(n) < 0.05 ? '0' : fmtNum(Math.abs(n));
    if (s === '0') return '0';
    return (n > 0 ? '+' : '−') + s;
  }

  function fmtPct(p) {
    if (p >= 10) return p.toFixed(1) + '%';
    if (p >= 0.01) return p.toFixed(2) + '%';
    return p.toFixed(3) + '%';
  }

  function fmtOneIn(p) {
    if (!p || p <= 0) return '';
    return '1 in ' + Math.max(1, Math.round(100 / p)).toLocaleString();
  }

  function tierFor(distance) {
    return distance <= 7 ? 'Common' : distance <= 13 ? 'Uncommon'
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
    const {id, pet, tier} = entry;
    const wrap = document.createElement('div');
    wrap.className = 'fp-spot-in';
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
    const diff = id - current.mean;
    const midDiff = id - current.average;
    const offTxt = showEmpirical
      ? (Math.abs(diff) < 0.05 ? 'Exact shifted avg (μ)' : 'Offset ' + fmtSigned(diff) + ' from μ (−1σ)')
      : (diff === 0 ? 'Exact average (±0)' : 'Offset ' + fmtSigned(diff) + ' from avg');
    const tags = [offTxt];
    if (showEmpirical && midDiff === 0) tags.push('Parent midpoint');
    if (showEmpirical && entry.pct != null) {
      tags.push(`Est. ${fmtPct(entry.pct)} (${fmtOneIn(entry.pct)})`);
    }
    if (id === current.mainId) tags.push('Primary parent');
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
    list.classList.toggle('has-hover', idx != null);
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
    const {matches, average, mean, mainId, secondId} = current;
    curveBox.hidden = false;

    const counts = {Auspicious: 0, Rare: 0, Uncommon: 0, Common: 0};
    const tierPct = {Auspicious: 0, Rare: 0, Uncommon: 0, Common: 0};
    for (const m of matches) {
      counts[m.tier]++;
      tierPct[m.tier] += m.pct;
    }

    const head = document.createElement('div');
    head.className = 'fp-curve-head';
    const spot = document.createElement('div');
    spot.className = 'fp-spot';
    const legend = document.createElement('div');
    legend.className = 'fp-legend';
    legend.textContent = showEmpirical
      ? '3σ Empirical Rule (σ = 6.67, μ −1σ) · ● Peak · ┆ Midpoint'
      : '● Red dot = Avg · ▬ Underline = Parents';
    head.append(spot, legend);
    curveBox.append(head);

    const step = 22;
    const svgW = Math.max(matches.length * step + 4, 220);
    const svg = svgEl('svg', {viewBox: `0 -6 ${svgW} 128`, class: 'fp-svg', role: 'img', 'aria-label': 'Fusion outcome probability curve'});
    const minDist = Math.min(...matches.map(m => m.distance));
    const denom = showEmpirical ? (2 * SIGMA_3 * SIGMA_3) : 145;
    let avgX = svgW / 2;
    let midX = null;

    const minMidDist = showEmpirical ? Math.min(...matches.map(m => Math.abs(m.id - average))) : Infinity;
    matches.forEach((m, idx) => {
      const h = Math.round(12 + 86 * Math.exp(-(m.distance * m.distance) / denom));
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
      if (showEmpirical && midX == null && Math.abs(m.id - average) === minMidDist) {
        midX = x + 8;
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

    if (showEmpirical && midX != null && Math.abs(midX - avgX) >= 12) {
      svg.append(svgEl('line', {x1: midX, y1: 0, x2: midX, y2: 104, class: 'fp-mid-line'}));
    }

    const lblMin = svgEl('text', {x: 4, y: 120, class: 'fp-axis'});
    lblMin.textContent = '#' + matches[0].id;
    const avgLabelText = showEmpirical
      ? (mean >= 1 ? '#' + fmtNum(mean) : fmtNum(mean).replace('-', '−')) + ' μ (−1σ)'
      : '#' + fmtNum(average) + ' Avg';
    const lblAvgX = Math.max(78, Math.min(svgW - 78, avgX));
    const lblAvg = svgEl('text', {x: lblAvgX, y: 120, 'text-anchor': 'middle', class: 'fp-axis fp-axis-avg'});
    lblAvg.textContent = avgLabelText;
    if (showEmpirical && midX != null && Math.abs(midX - lblAvgX) >= 72 && midX < svgW - 60 && midX > 60) {
      const lblMid = svgEl('text', {x: midX, y: 120, 'text-anchor': 'middle', class: 'fp-axis fp-axis-mid'});
      lblMid.textContent = 'Mid #' + fmtNum(average);
      svg.append(lblMid);
    }
    const lblMax = svgEl('text', {x: svgW - 4, y: 120, 'text-anchor': 'end', class: 'fp-axis'});
    lblMax.textContent = '#' + matches[matches.length - 1].id;
    svg.append(lblMin, lblAvg, lblMax);

    const svgWrap = document.createElement('div');
    svgWrap.className = 'fp-svg-wrap';
    svgWrap.append(svg);
    curveBox.append(svgWrap);

    const bar = document.createElement('div');
    bar.className = 'fp-filters';
    const pills = [['All', matches.length], ...TIERS.map(t => [t.key, counts[t.key]]).filter(([, c]) => c > 0)];
    for (const [key, count] of pills) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-pill' + (activeTier === key ? ' active' : '');
      if (key !== 'All') btn.dataset.tier = key;
      btn.textContent = showEmpirical && key !== 'All'
        ? `${key} (${count} · ${fmtPct(tierPct[key])})`
        : `${key} (${count})`;
      btn.addEventListener('click', () => {
        activeTier = key;
        renderCurrent();
      });
      bar.append(btn);
    }
    const simLabel = document.createElement('label');
    simLabel.className = 'fp-sim-toggle';
    const simCheck = document.createElement('input');
    simCheck.type = 'checkbox';
    simCheck.checked = showEmpirical;
    simCheck.addEventListener('change', () => {
      showEmpirical = simCheck.checked;
      recompute();
    });
    simLabel.append(simCheck, 'Empirical rule simulated odds (−1σ offset)');
    bar.append(simLabel);
    curveBox.append(bar);

    matches.forEach((m, idx) => {
      if (activeTier !== 'All' && m.tier !== activeTier) return;
      const row = document.createElement('li');
      row.dataset.tier = m.tier;
      row.dataset.idx = idx;
      row.title = showEmpirical
        ? `Distance from shifted avg (μ): ${m.distance.toFixed(1)} · Offset from midpoint: ${fmtSigned(m.id - average)}`
        : `Distance from average ID: ${m.distance}`;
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
      tier.textContent = showEmpirical ? `${m.tier} · ${fmtPct(m.pct)} (${fmtOneIn(m.pct)})` : m.tier;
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

  function recompute() {
    if (!main.value || !second.value) {
      current = null;
      range.textContent = '';
      randomNote.hidden = true;
      list.replaceChildren();
      curveBox.replaceChildren();
      curveBox.hidden = true;
      return;
    }
    const mainId = Number(main.value);
    const secondId = Number(second.value);
    const average = (mainId + secondId) / 2;
    const mean = showEmpirical ? average - SIGMA_3 : average;
    const rawMatches = entries
      .filter(({id}) => Math.abs(id - average) <= 20)
      .map(({id, pet}) => {
        const distance = Math.abs(id - mean);
        const w = Math.exp(-(distance * distance) / (2 * SIGMA_3 * SIGMA_3));
        return {id, pet, distance, tier: tierFor(distance), w};
      });
    const totalW = rawMatches.reduce((s, m) => s + m.w, 0) || 1;
    const matches = rawMatches.map(m => ({...m, pct: (m.w / totalW) * 100}));
    if (activeTier !== 'All' && !matches.some(m => m.tier === activeTier)) {
      activeTier = 'All';
    }
    const defaultEntry = matches.reduce((best, m) => !best || m.distance < best.distance ? m : best, null);
    current = {mainId, secondId, average, mean, matches, defaultEntry};
    range.textContent = showEmpirical
      ? 'Possible outcomes · Shifted avg ' + fmtNum(mean).replace('-', '−') + ' (−1σ from midpoint ' + fmtNum(average) + ') · ' + matches.length + ' IDs within ±20'
      : 'Possible outcomes · Average ID ' + average + ' · ' + matches.length + ' IDs within ±20';
    randomNote.hidden = false;
    renderCurrent();
  }

  function update() {
    activeTier = 'All';
    syncSlot(primarySlot, main.value);
    syncSlot(secondarySlot, second.value);
    swapBtn.hidden = !(main.value || second.value);
    recompute();
  }

  for (const select of [main, second]) {
    select.add(new Option('Choose a pet', ''));
    for (const {id, pet} of entries) select.add(new Option('#' + id + ' ' + pet.name, String(id)));
    select.onchange = update;
  }
  update();
}, {once:true});
