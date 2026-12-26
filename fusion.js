document.addEventListener('pet-catalog', ({detail: pets}) => {
  const get = id => document.getElementById('fp-' + id);
  const main = get('main'), second = get('second'), pairs = get('pairs');
  const result = get('result'), other = get('other'), status = get('status');
  const key = 'angel-boss-maps.preview.v1';
  const names = new Map();
  for (const p of pets) for (const id of p.fusion) names.set(id, p.name);
  const ids = [...names.keys()].sort((a,b) => a-b);
  const label = id => '#' + id + ' ' + names.get(id);
  const pair = () => main.value + '/' + second.value;
  const validPair = str => typeof str === 'string' && /^\d+\/\d+$/.test(str)
    && str.split('/').every(n => names.has(+n) && String(+n) === n);
  const valid = rows => Array.isArray(rows) && rows.every(r => r && validPair(r.pair)
    && typeof r.id === 'string' && /^[a-f0-9-]{36}$/i.test(r.id)
    && typeof r.time === 'string' && Number.isFinite(Date.parse(r.time))
    && (names.has(r.outcome) || (typeof r.outcome === 'string' && r.outcome.trim() && r.outcome.length <= 80)));
  let log = [], version = null, blocked = false;
  function read() {
    try {
      version = localStorage.getItem(key);
      const rows = JSON.parse(version ?? '[]');
      if (!valid(rows)) throw Error();
      log = rows;
      blocked = false;
    } catch {
      blocked = true;
      status.textContent = 'Cannot read browser storage. Logging is disabled to protect existing records.';
    }
  }
  function save(rows, message) {
    try {
      if (blocked) return;
      if (version !== localStorage.getItem(key)) {
        read();
        render();
        if (!blocked) status.textContent = 'Log changed in another tab. Check the counts and try again.';
        return;
      }
      const json = JSON.stringify(rows);
      localStorage.setItem(key, json);
      version = json;
      log = rows;
      render();
      status.textContent = message;
    } catch { status.textContent = 'Could not save. Check browser storage and export your log.'; }
  }
  function outcomeName(value) { return names.has(value) ? label(value) : value; }
  function render() {
    const totals = new Map(), counts = new Map();
    let n = 0;
    for (const r of log) {
      totals.set(r.pair, (totals.get(r.pair) || 0) + 1);
      if (r.pair !== pair()) continue;
      n++;
      counts.set(r.outcome, (counts.get(r.outcome) || 0) + 1);
    }
    pairs.replaceChildren(new Option('Select a logged pair', ''));
    for (const [combo, count] of totals) {
      pairs.add(new Option(combo.split('/').map(Number).map(label).join(' → ') + ' (' + count + ')', combo));
    }
    pairs.value = totals.has(pair()) ? pair() : '';
    pairs.disabled = !totals.size;
    get('undo').disabled = !n || blocked;
    get('add').disabled = blocked || !pairReady();
    get('export').disabled = !log.length;
    get('import').disabled = blocked;
    get('count').textContent = n.toLocaleString() + (n === 1 ? ' preview' : ' previews') + ' · ' + counts.size + ' distinct outcomes';
    const body = get('rows');
    body.replaceChildren();
    if (!n) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 3;
      cell.textContent = 'Log a preview to start estimating chances.';
    }
    for (const [outcome, count] of [...counts].sort((a,b) => b[1]-a[1])) {
      const row = body.insertRow();
      row.insertCell().textContent = outcomeName(outcome);
      row.insertCell().textContent = count;
      const cell = row.insertCell();
      const bar = document.createElement('progress');
      bar.max = n;
      bar.value = count;
      cell.append(bar, (count * 100 / n).toFixed(2) + '%');
    }
  }
  function pairReady() { return Boolean(main.value && second.value); }
  function setOther() {
    other.required = result.value === 'other';
    get('other-label').hidden = !other.required;
    other.setCustomValidity('');
  }
  function changePair() {
    if (!blocked) status.textContent = '';
    const avg = (+main.value + +second.value)/2;
    const inBand = ids.filter(id => Math.abs(id-avg) <= 20);
    get('range').textContent = pairReady()
      ? 'Average ID ' + avg + '   ·   Estimated range ±20   ·   IDs ' + inBand[0] + '–' + inBand.at(-1)
      : 'Select both pets to calculate the average fusion ID ±20.';
    get('band').hidden = !pairReady();
    get('band-title').textContent = inBand.length + ' IDs within ±20 (rule of thumb only)';
    get('list').replaceChildren();
    result.replaceChildren(new Option('Choose an outcome', ''));
    for (const inside of [true,false]) {
      const group = document.createElement('optgroup');
      group.label = inside ? 'Within estimated range' : 'Outside estimated range';
      for (const id of ids.filter(id => inBand.includes(id) === inside)) {
        group.append(new Option(label(id), String(id)));
        if (inside) {
          const line = document.createElement('span');
          line.textContent = label(id);
          get('list').append(line);
        }
      }
      result.append(group);
    }
    result.add(new Option('Other / unlisted pet', 'other'));
    result.disabled = !pairReady();
    other.value = '';
    setOther();
    render();
  }
  for (const select of [main, second]) {
    select.add(new Option('Choose a pet', ''));
    for (const id of ids) select.add(new Option(label(id), String(id)));
    select.onchange = changePair;
  }
  pairs.onchange = () => {
    if (pairs.value) [main.value,second.value] = pairs.value.split('/');
    changePair();
  };
  get('swap').onclick = () => {
    [main.value, second.value] = [second.value, main.value];
    changePair();
  };
  result.onchange = setOther;
  other.oninput = () => other.setCustomValidity('');
  get('log').onsubmit = e => {
    e.preventDefault();
    const outcome = other.required ? other.value.trim() : Number(result.value);
    if (!outcome) {
      other.setCustomValidity('Enter a result.');
      other.reportValidity();
      return;
    }
    save([...log, {id:crypto.randomUUID(), time:new Date().toISOString(), pair:pair(), outcome}],
      'Logged ' + outcomeName(outcome) + '.');
  };
  get('undo').onclick = () => {
    const i = log.findLastIndex(r => r.pair === pair());
    if (i >= 0) save(log.filter((_,j) => i !== j), 'Removed ' + outcomeName(log[i].outcome) + '.');
  };
  get('export').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(log,null,2)], {type:'application/json'}));
    link.download = 'fusion-previews.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
  get('import').onclick = () => get('file').click();
  get('file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = JSON.parse(await file.text());
      if (!valid(rows)) throw Error();
      const merged = new Map(log.map(r => [r.id,r]));
      for (const r of rows) if (!merged.has(r.id)) merged.set(r.id,r);
      save([...merged.values()].sort((a,b) => Date.parse(a.time)-Date.parse(b.time)),
        'Imported ' + (merged.size-log.length) + ' new previews.');
    } catch { status.textContent = 'Invalid preview backup. Your existing log is unchanged.'; }
  };
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) { read(); render(); }
  });
  read();
  if (log.length) [main.value,second.value] = log.at(-1).pair.split('/');
  changePair();
}, {once:true});
