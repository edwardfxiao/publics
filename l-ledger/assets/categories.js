'use strict';
const normalize = s => String(s).normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").trim();
const categoryLabels = new Map([
  ['whisky', 'Whisky（全部威士忌）'], ['bourbon', 'Bourbon（波本威士忌）'],
  ['scotch', 'Scotch（苏格兰威士忌）'], ['tennessee', 'Tennessee Whiskey（田纳西威士忌）'],
  ['rum', 'Rum（朗姆酒）']
]);
const categoryAliases = new Map([
  ['whiskey', 'whisky'], ['威士忌', 'whisky'], ['苏格兰威士忌', 'scotch'], ['scotch whisky', 'scotch'],
  ['波本', 'bourbon'], ['波本威士忌', 'bourbon'], ['bourbon whiskey', 'bourbon'], ['bourbon whisky', 'bourbon'],
  ['田纳西威士忌', 'tennessee'], ['田纳西', 'tennessee'], ['tennessee whiskey', 'tennessee'], ['tennessee whisky', 'tennessee'],
  ['朗姆', 'rum'], ['朗姆酒', 'rum']
]);
const scotchBrands = new Set([
  'Aberlour', 'Ardbeg', 'Arran', 'Aultmore', 'Balvenie', 'Benriach', 'Bowmore', 'Bunnahabhain',
  'Caol Ila', 'Clynelish', 'Craigellachie', 'Dalmore', 'Dewar’s', 'Edradour', 'GlenAllachie',
  'Glenburgie', 'GlenDronach', 'Glenfarclas', 'Glengoyne', 'Glenlivet', 'Glenmorangie', 'Highland Park',
  'Johnnie Walker', 'Kilchoman', 'Lagavulin', 'Laphroaig', 'Ledaig', 'Linkwood', 'Macallan', 'Mortlach',
  'Octomore', 'Port Charlotte', 'Springbank', 'Talisker', 'Tamdhu', 'The Glen Stag', 'The Singleton'
].map(normalize));
const bourbonBottlings = new Set([
  'Buffalo Trace Bourbon', 'Maker’s Mark 46', 'Michter’s Bourbon', 'Wild Turkey Rare Breed'
].map(normalize));
function drinkCategory(record) {
  const raw = (record.category || '').trim();
  const key = normalize(raw);
  if (/\bscotch whisky$/.test(key)) return 'scotch';
  if (/\bbourbon(?: whiske?y)?$/.test(key)) return 'bourbon';
  const category = categoryAliases.get(key) || (categoryLabels.has(key) ? key : raw);
  if (category && category !== 'whisky') return category;

  const version = normalize(record.edition || '');
  const name = normalize(record.name_en || '');
  if (version === 'bourbon' || categoryAliases.get(version) === 'bourbon' || bourbonBottlings.has(name)) return 'bourbon';
  const brands = (record.related_brands || record.brand || '').split('|').map(normalize).filter(Boolean);
  if (brands.length && brands.every(brand => scotchBrands.has(brand))) return 'scotch';
  if (categoryAliases.get(version) === 'tennessee' || /\btennessee whiske?y\b/.test(name) ||
      (record.name_zh || '').includes('田纳西威士忌')) return 'tennessee';
  if (/\bscotch whisky$/.test(name)) return 'scotch';
  if (/\bbourbon(?: whiske?y)?$/.test(name)) return 'bourbon';
  return category;
}
function isPersonalRatingCategory(category) {
  return category === 'scotch' || category === 'bourbon' || category === 'tennessee';
}
