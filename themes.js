(() => {
  const KEY = 'angel-boss-maps-theme';
  const THEMES = [
    ['midnight', 'Midnight (Default)'],
    ['atlas', 'Celestial Atlas'],
    ['aether', 'Aether Glass'],
    ['retro', 'Pixel Tavern'],
    ['pastel', 'Pastel Lyceum'],
  ];
  const valid = new Set(THEMES.map(([id]) => id));
  const param = new URLSearchParams(location.search).get('theme');
  const saved = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
  const initial = valid.has(param) ? param : (valid.has(saved) ? saved : 'midnight');

  function apply(id) {
    if (!valid.has(id) || id === 'midnight') {
      delete document.documentElement.dataset.theme;
      id = 'midnight';
    } else {
      document.documentElement.dataset.theme = id;
    }
    try { localStorage.setItem(KEY, id); } catch {}
    const sel = document.getElementById('theme-select');
    if (sel && sel.value !== id) sel.value = id;
  }

  apply(initial);

  function mount() {
    const toolbar = document.querySelector('.toolbar-in');
    if (!toolbar || document.getElementById('theme-select')) return;
    const label = document.createElement('label');
    label.className = 'theme-switcher';
    label.textContent = 'Theme';
    const select = document.createElement('select');
    select.id = 'theme-select';
    select.setAttribute('aria-label', 'Color theme');
    for (const [id, name] of THEMES) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      select.append(opt);
    }
    select.value = document.documentElement.dataset.theme || 'midnight';
    select.addEventListener('change', () => apply(select.value));
    label.append(select);
    toolbar.append(label);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
