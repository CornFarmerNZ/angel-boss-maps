(() => {
  const ITEMS = [
    {"src": "atlantis_boss_maps/map_84_Blue_Sea_bosses.png", "title": "Map 84 — Blue Sea (藍海陸棚)", "sub": "Atlantis Expansion · 300×180 · Lv.73–95", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_85_Colorful_Coral_Reefs_bosses.png", "title": "Map 85 — Colorful Coral Reefs (幻彩珊瑚礁)", "sub": "Atlantis Expansion · 300×180 · Lv.80", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_86_Golden_Beach_bosses.png", "title": "Map 86 — Golden Beach (黃金海灘)", "sub": "Atlantis Expansion · 300×180 · Lv.48–60", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_89_Wave_Harbor_bosses.png", "title": "Map 89 — Wave Harbor (浪濤岩灣)", "sub": "Atlantis Expansion · 250×285 · Lv.90", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_90_Blue_Ocean_bosses.png", "title": "Map 90 — Blue Ocean (湛藍深洋)", "sub": "Atlantis Expansion · 300×180 · Lv.83–100", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_91_Sunken_Ruins_bosses.png", "title": "Map 91 — Sunken Ruins (沉沒遺跡)", "sub": "Atlantis Expansion · 300×180 · Lv.93–100", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_92_Shining_Coast_bosses.png", "title": "Map 92 — Shining Coast (晴空海岸)", "sub": "Atlantis Expansion · 250×280 · Lv.59–70", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_93_Dream_Ocean_bosses.png", "title": "Map 93 — Dream Ocean (幻惑之海)", "sub": "Atlantis Expansion · 300×180 · Lv.68–95", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_94_Raging_Reefs_bosses.png", "title": "Map 94 — Raging Reefs (怒海環礁)", "sub": "Atlantis Expansion · 300×180 · Lv.86–88", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_95_Quiet_Ocean_bosses.png", "title": "Map 95 — Quiet Ocean (靜謐海域)", "sub": "Atlantis Expansion · 300×190 · Lv.100", "exp": "atlantis"},
    {"src": "atlantis_boss_maps/map_96_Coral_Vale_bosses.png", "title": "Map 96 — Coral Vale (惡礁峽谷)", "sub": "Atlantis Expansion · 300×180 · Lv.91–98", "exp": "atlantis"},
    {"src": "forest_boss_maps/map_102_River_Valley_bosses.png", "title": "Map 102 — River Valley (風林河谷)", "sub": "Forest Expansion · 300×180 · Lv.80–85", "exp": "forest"},
    {"src": "forest_boss_maps/map_103_Secret_Den_bosses.png", "title": "Map 103 — Secret Den (隱流祕穴)", "sub": "Forest Expansion · 250×284 · Lv.90–95", "exp": "forest"},
    {"src": "forest_boss_maps/map_104_Waterfall_Camp_bosses.png", "title": "Map 104 — Waterfall Camp (觀瀑營地)", "sub": "Forest Expansion · 300×180 · Lv.95–100", "exp": "forest"},
    {"src": "forest_boss_maps/map_105_Roaring_Rainforest_bosses.png", "title": "Map 105 — Roaring Rainforest (喧嘩雨林)", "sub": "Forest Expansion · 300×180 · Lv.100–105", "exp": "forest"},
    {"src": "forest_boss_maps/map_106_Ancient_Glide_River_bosses.png", "title": "Map 106 — Ancient Glide River (古溜溜流域)", "sub": "Forest Expansion · 300×180 · Lv.105–110", "exp": "forest"},
    {"src": "forest_boss_maps/map_107_Orc_Village_bosses.png", "title": "Map 107 — Orc Village (半獸部落)", "sub": "Forest Expansion · 300×180 · Lv.110–115", "exp": "forest"},
    {"src": "forest_boss_maps/map_108_Clouding_Forest_bosses.png", "title": "Map 108 — Clouding Forest (溼熱林)", "sub": "Forest Expansion · 300×180 · Lv.120", "exp": "forest"},
    {"src": "forest_boss_maps/map_109_Giantwood_Steps_bosses.png", "title": "Map 109 — Giantwood Steps (巨木梯道)", "sub": "Forest Expansion · 308×180 · Lv.120", "exp": "forest"},
    {"src": "desert_boss_maps/map_120_Crescent_Valley_bosses.png", "title": "Map 120 — Crescent Valley (月牙峽谷)", "sub": "Desert Expansion · 300×180 · Lv.85–90", "exp": "desert"},
    {"src": "desert_boss_maps/map_121_Desert_Racetrack_bosses.png", "title": "Map 121 — Desert Racetrack (荒漠賽道)", "sub": "Desert Expansion · 300×180 · Lv.90–95", "exp": "desert"},
    {"src": "desert_boss_maps/map_122_Ghost_Village_bosses.png", "title": "Map 122 — Ghost Village (鬼影寨)", "sub": "Desert Expansion · 250×280 · Lv.95–100", "exp": "desert"},
    {"src": "desert_boss_maps/map_123_Centaur_Outpost_bosses.png", "title": "Map 123 — Centaur Outpost (人馬崗哨)", "sub": "Desert Expansion · 300×180 · Lv.103–105", "exp": "desert"},
    {"src": "desert_boss_maps/map_124_Ancient_Battleground_bosses.png", "title": "Map 124 — Ancient Battleground (遠古戰地)", "sub": "Desert Expansion · 300×180 · Lv.105–110", "exp": "desert"},
    {"src": "desert_boss_maps/map_125_Fantastic_Sand_City_bosses.png", "title": "Map 125 — Fantastic Sand City (迷幻沙都)", "sub": "Desert Expansion · 300×180 · Lv.110–115", "exp": "desert"},
    {"src": "desert_boss_maps/map_126_Nightmare_Palace_bosses.png", "title": "Map 126 — Nightmare Palace (千夜魔宮)", "sub": "Desert Expansion · 380×250 · Lv.125", "exp": "desert"},
    {"src": "desert_boss_maps/map_128_Dragon_Field_bosses.png", "title": "Map 128 — Dragon Field (龍息之地)", "sub": "Desert Expansion · 300×180 · Lv.85–95", "exp": "desert"},
    {"src": "desert_boss_maps/map_129_Hermit_Wetland_bosses.png", "title": "Map 129 — Hermit Wetland (隱者溼地)", "sub": "Desert Expansion · 300×180 · Lv.95–100", "exp": "desert"},
    {"src": "desert_boss_maps/map_130_Flower_Corridor_bosses.png", "title": "Map 130 — Flower Corridor (花舞長廊)", "sub": "Desert Expansion · 300×180 · Lv.103–112", "exp": "desert"},
    {"src": "desert_boss_maps/map_131_Sunshine_Palace_bosses.png", "title": "Map 131 — Sunshine Palace (光明殿)", "sub": "Desert Expansion · 300×180 · Lv.115–125", "exp": "desert"},
    {"src": "floating_boss_maps/map_137_Vine_Path_bosses.png", "title": "Map 137 — Vine Path (蔓蔓走)", "sub": "Floating Isle Expansion · 250×288 · Lv.95–100", "exp": "floating"},
    {"src": "floating_boss_maps/map_138_Skyvine_Crossing_bosses.png", "title": "Map 138 — Skyvine Crossing (空中蔓步)", "sub": "Floating Isle Expansion · 250×280 · Lv.95–105", "exp": "floating"},
    {"src": "floating_boss_maps/map_139_Floating_Stones_bosses.png", "title": "Map 139 — Floating Stones (半空浮石)", "sub": "Floating Isle Expansion · 300×180 · Lv.100–110", "exp": "floating"},
    {"src": "floating_boss_maps/map_140_Bloom_Corridor_bosses.png", "title": "Map 140 — Bloom Corridor (百花迴廊)", "sub": "Floating Isle Expansion · 300×180 · Lv.110–120", "exp": "floating"},
    {"src": "floating_boss_maps/map_146_Airship_Station_bosses.png", "title": "Map 146 — Airship Station (青空飛艇站)", "sub": "Floating Isle Expansion · 300×180 · Lv.124–125", "exp": "floating"},
    {"src": "floating_boss_maps/map_147_Assembly_Hall_bosses.png", "title": "Map 147 — Assembly Hall (集會所)", "sub": "Floating Isle Expansion · 300×180 · Lv.128–133", "exp": "floating"},
    {"src": "floating_boss_maps/map_148_Season_Garden_bosses.png", "title": "Map 148 — Season Garden (四季花園)", "sub": "Floating Isle Expansion · 300×180 · Lv.136–140", "exp": "floating"},
    {"src": "candy_boss_maps/map_151_Mushroom_Village_bosses.png", "title": "Map 151 — Mushroom Village (菇菇村)", "sub": "Candy Expansion · 300×180 · Lv.115–120", "exp": "candy"},
    {"src": "candy_boss_maps/map_152_Building_Blocks_County_bosses.png", "title": "Map 152 — Building Blocks County (積木城郊)", "sub": "Candy Expansion · 300×180 · Lv.125–130", "exp": "candy"},
    {"src": "candy_boss_maps/map_153_Building_Blocks_City_bosses.png", "title": "Map 153 — Building Blocks City (積木城)", "sub": "Candy Expansion · 300×180 · Lv.135–140", "exp": "candy"},
    {"src": "candy_boss_maps/map_154_Fruit_Town_bosses.png", "title": "Map 154 — Fruit Town (果風之地)", "sub": "Candy Expansion · 300×180 · Lv.145–150", "exp": "candy"},
    {"src": "candy_boss_maps/map_155_Chocolate_Village_bosses.png", "title": "Map 155 — Chocolate Village (卡滋村)", "sub": "Candy Expansion · 300×180 · Lv.150–155", "exp": "candy"},
    {"src": "candy_boss_maps/map_156_Strawberry_Garden_bosses.png", "title": "Map 156 — Strawberry Garden (莓莓花園)", "sub": "Candy Expansion · 300×180 · Lv.155–160", "exp": "candy"},
    {"src": "candy_boss_maps/map_157_Chocolate_Forest_bosses.png", "title": "Map 157 — Chocolate Forest (黑森林)", "sub": "Candy Expansion · 300×180 · Lv.160", "exp": "candy"},
    {"src": "christmas_reindeer_maps/map_087_Puki_Puki_Village.png", "title": "Map 87 — Puki Puki Village (噗吉噗吉村)", "sub": "Christmas Reindeer (World Boss) · 250×150 · Lv.170", "exp": "reindeer"},
    {"src": "christmas_reindeer_maps/map_123_Centaur_Outpost.png", "title": "Map 123 — Centaur Outpost (人馬崗哨)", "sub": "Christmas Reindeer (World Boss) · 300×180 · Lv.170", "exp": "reindeer"},
    {"src": "christmas_reindeer_maps/map_147_Assembly_Hall.png", "title": "Map 147 — Assembly Hall (集會所)", "sub": "Christmas Reindeer (World Boss) · 300×180 · Lv.170", "exp": "reindeer"},
    {"src": "christmas_reindeer_maps/map_151_Mushroom_Village.png", "title": "Map 151 — Mushroom Village (菇菇村)", "sub": "Christmas Reindeer (World Boss) · 300×180 · Lv.170", "exp": "reindeer"},
    {"src": "christmas_reindeer_maps/map_153_Building_Blocks_City.png", "title": "Map 153 — Building Blocks City (積木城)", "sub": "Christmas Reindeer (World Boss) · 300×180 · Lv.170", "exp": "reindeer"}
  ];

  let curFilter = 'all';
  let curLB = 0;

  function applyFilters() {
    const market = curFilter === 'stalls';
    const pets = curFilter === 'pets';
    document.querySelector('#pet-atlas').hidden = !pets;
    document.querySelector('#gallery').hidden = market || pets;
    document.querySelector('.controls').style.display = market || pets ? 'none' : '';
    document.querySelector('#market').hidden = !market;
    if (market || pets) return;
    const q = document.getElementById('search').value.trim().toLowerCase();
    let visibleCards = 0;
    document.querySelectorAll('.exp-section').forEach(sec => {
      const exp = sec.dataset.exp;
      const tabMatch = (curFilter === 'all' || curFilter === exp);
      let secVis = 0;
      sec.querySelectorAll('.card').forEach(card => {
        const show = tabMatch && (!q || card.dataset.search.includes(q));
        card.style.display = show ? '' : 'none';
        if (show) { secVis++; visibleCards++; }
      });
      sec.style.display = (tabMatch && secVis > 0) ? '' : 'none';
    });
    document.getElementById('empty').style.display = visibleCards === 0 ? 'block' : 'none';
  }

  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      curFilter = btn.dataset.filter;
      applyFilters();
    });
  });

  document.getElementById('search').addEventListener('input', applyFilters);

  document.querySelectorAll('.size-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.size-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.body.classList.remove('size-sm', 'size-lg');
      if (btn.dataset.size !== 'md') document.body.classList.add('size-' + btn.dataset.size);
    });
  });

  function openLB(i) {
    if (!Number.isInteger(i) || i < 0 || i >= ITEMS.length) return;
    curLB = i;
    renderLB();
    document.getElementById('lb').classList.add('open');
  }
  function closeLB() {
    document.getElementById('lb').classList.remove('open');
  }
  function visibleIndices() {
    const cards = Array.from(document.querySelectorAll('.card'));
    return cards.map((c, i) => c.style.display !== 'none' ? i : -1).filter(i => i >= 0);
  }
  function stepLB(dir) {
    const vis = visibleIndices();
    if (!vis.length) return;
    let pos = vis.indexOf(curLB);
    if (pos === -1) pos = 0;
    curLB = vis[(pos + dir + vis.length) % vis.length];
    renderLB();
  }
  function renderLB() {
    const it = ITEMS[curLB];
    document.getElementById('lb-img').src = it.src;
    document.getElementById('lb-title').textContent = it.title;
    document.getElementById('lb-sub').textContent = it.sub;
    document.getElementById('lb-open').href = it.src;
    document.getElementById('lb-idx').textContent = (curLB + 1) + ' / ' + ITEMS.length;
  }

  document.getElementById('gallery').addEventListener('click', e => {
    const wrap = e.target.closest('.img-wrap[data-lb]');
    if (!wrap) return;
    const idx = Number(wrap.dataset.lb);
    openLB(idx);
  });

  const lb = document.getElementById('lb');
  lb.addEventListener('click', e => { if (e.target === lb) closeLB(); });
  document.getElementById('lb-close').addEventListener('click', closeLB);
  document.querySelector('.lb-prev').addEventListener('click', () => stepLB(-1));
  document.querySelector('.lb-next').addEventListener('click', () => stepLB(1));

  document.addEventListener('keydown', e => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') closeLB();
    else if (e.key === 'ArrowLeft') stepLB(-1);
    else if (e.key === 'ArrowRight') stepLB(1);
  });
})();
