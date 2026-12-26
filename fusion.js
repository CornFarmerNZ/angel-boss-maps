document.addEventListener('pet-catalog', ({detail: pets}) => {
  const main = document.getElementById('fp-main');
  const second = document.getElementById('fp-second');
  const range = document.getElementById('fp-range');
  const list = document.getElementById('fp-list');
  const entries = pets.flatMap(pet => pet.fusion.map(id => ({id, pet})))
    .sort((a, b) => a.id - b.id);

  function update() {
    list.replaceChildren();
    range.textContent = '';
    if (!main.value || !second.value) return;
    const average = (Number(main.value) + Number(second.value)) / 2;
    const matches = entries.filter(({id}) => Math.abs(id - average) <= 20);
    range.textContent = 'Possible outcomes · Average ID ' + average + ' · ' + matches.length + ' IDs within ±20';
    for (const {id, pet} of matches) {
      const row = document.createElement('li');
      if (pet.art) {
        const image = new Image();
        image.alt = '';
        image.src = 'pets/' + pet.art + '.png';
        row.append(image);
      }
      const number = document.createElement('b');
      number.textContent = '#' + id;
      const distance = Math.abs(id - average);
      const badge = document.createElement('span');
      badge.className = 'fp-tier';
      badge.textContent = distance <= 10 ? 'Common' : distance <= 15 ? 'Uncommon'
        : distance <= 18 ? 'Rare' : 'Auspicious';
      badge.dataset.tier = badge.textContent;
      badge.title = 'Distance from average ID: ' + distance;
      row.append(number, pet.name, badge);
      list.append(row);
    }
  }

  for (const select of [main, second]) {
    select.add(new Option('Choose a pet', ''));
    for (const {id, pet} of entries) select.add(new Option('#' + id + ' ' + pet.name, String(id)));
    select.onchange = update;
  }
}, {once:true});
