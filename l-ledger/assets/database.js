'use strict';

// Both pages import and export the same complete ledger, independent of their visible rows.
const aliases = {Ardbeg:'阿贝',Arran:'艾伦',Balvenie:'百富',Bowmore:'波摩',Bunnahabhain:'布纳哈本','Caol Ila':'卡尔里拉',Clynelish:'克里尼利基',Craigellachie:'克莱嘉赫','Dewar’s':'帝王',GlenAllachie:'格兰纳里奇','Johnnie Walker':'尊尼获加',Kilchoman:'齐侯门',Lagavulin:'乐加维林',Laphroaig:'拉弗格',Macallan:'麦卡伦',Mortlach:'慕赫',Tamdhu:'檀都',Plantation:'蔗园',Diplomático:'外交官','Ron Zacapa':'萨凯帕',Yamazaki:'山崎',Glenlivet:'格兰威特',Edradour:'埃德拉多尔',GlenDronach:'格兰多纳',Glenmorangie:'格兰杰',Dalmore:'大摩',Glenfarclas:'格兰花格',Aultmore:'欧摩',Benriach:'本利亚克',Aberlour:'亚伯乐',Glengoyne:'格兰哥尼',Springbank:'云顶','Wild Turkey':'威凤凰','Maker’s Mark':'美格','Michter’s':'酩帝斯','Buffalo Trace':'水牛足迹'};
const abvColumn='abv_percent', scoreColumn='whiskybase_score', userColumn='personal_score';

function links(s){return (s||'').split(' | ').map(v=>v.trim());}
function webAddress(value){
  try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}
}
function whiskybaseId(value) {
  const address = webAddress(value);
  if (!address) return '';
  const url = new URL(address);
  if (!['www.whiskybase.com','whiskybase.com'].includes(url.hostname)) return '';
  return url.pathname.match(/\/whisky\/(?:WB)?(\d+)(?:\/|$)/i)?.[1] || '';
}

// Use the same release identity for the count, the picker and both CSV exports.
function indexBottlings(records) {
  const idsByName = new Map();
  const entries = records.map(record => {
    const {r} = record;
    const name = normalize(r.name || r.name_en || r.name_zh || record.id).replace(/\s+/g,' ');
    const cask = normalize(r.cask_number).replace(/\s+/g,'');
    const nameKey = JSON.stringify([name,cask]);
    const ids = links(r.whiskybase_url).map(whiskybaseId).filter(Boolean);
    record.hasWbEntry = ids.length > 0;
    const flight = r.whiskybase_match === '各酒款参考';
    const matched = r.whiskybase_match === '对应版本' || (r.whiskybase_match === '同款条目参考' && !cask);
    const keys = flight || (matched && ids.length === 1) ? ids.map(id => 'wb:' + id) : [];
    if (!flight && keys.length) {
      if (!idsByName.has(nameKey)) idsByName.set(nameKey, new Set());
      idsByName.get(nameKey).add(keys[0]);
    }
    return {record, nameKey, keys};
  });

  // Repeated purchases share one selection. A flight may contain several
  // individually selectable releases. Never guess between different WB IDs.
  const releases = new Map();
  const fallbackByName = new Map();
  for (const {record, nameKey, keys} of entries) {
    if (!keys.length) {
      const matches = idsByName.get(nameKey);
      if (matches?.size === 1) keys.push(...matches);
      else {
        if (!fallbackByName.has(nameKey)) fallbackByName.set(nameKey, 'record:' + record.id);
        keys.push(fallbackByName.get(nameKey));
      }
    }
    record.bottlings = keys.map(id => {
      if (!releases.has(id)) releases.set(id, {id, repurchase:false, targetCents:null});
      return releases.get(id);
    });
  }
  return releases;
}

function remnantPurchase(r, listedPrice){
  const kind=r.purchase_type.trim(), note=r.notes;
  const isRemnant=kind==='余瓶'||kind==='整瓶（余瓶）'||kind==='余瓶购入'||
    (kind==='整瓶'&&/余瓶购入|购入余瓶|购入(?:瓶中)?剩余|购入时剩余/.test(note));
  if(!isRemnant)return null;

  // This older purchase stores the confirmed whole-bottle price in 单价.
  const known2021=r.record_id==='W0029'&&r.name_en==='Lagavulin 12 Year Old Special Releases 2021';
  const caolIla700=r.cask_number==='302374'&&/\/whiskies\/whisky\/243632(?:\/|$)/.test(r.whiskybase_url);
  const sizeInNote=note.match(/(?:原瓶(?:容量)?|原规格)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:ml\b|毫升)/i);
  const priceInNote=note.match(/(?:原瓶价|原价)\s*[:：]?\s*[¥￥]?\s*(\d[\d,]*(?:\.\d+)?)/);
  const size=r.original_volume_ml?.trim()||sizeInNote?.[1];
  const price=r.original_price_cny?.trim()||priceInNote?.[1].replaceAll(',','');
  return {
    originalSize:size&&Number.isFinite(Number(size))?Number(size):(known2021||caolIla700)?700:null,
    originalPrice:price&&Number.isFinite(Number(price))?Number(price):known2021?listedPrice:null
  };
}
function averageUnitPrice(total,units){
  return units>0?Math.round(Math.round(total*100)/units)/100:null;
}

function validateTagName(name, tags) {
  if (!name || name !== name.trim() || /[\u0000-\u001f\u007f]/.test(name) || name.length > 40) {
    throw new Error('标签名需为 1 至 40 个字符，不能包含换行。');
  }
  if ([...tags.keys()].some(existing => normalize(existing) === normalize(name))) {
    throw new Error('该标签已存在。');
  }
}

function parseRepurchaseTarget(value) {
  const text = value.trim();
  if (!text) return null;
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) {
    throw new Error('请输入金额，最多保留两位小数。');
  }
  const cents = Math.round(Number(text) * 100);
  if (!cents) throw new Error('目标价须大于 0，留空可清除。');
  if (!Number.isSafeInteger(cents) || cents > Number.MAX_SAFE_INTEGER / 100) {
    throw new Error('目标价过大。');
  }
  return cents;
}

function parseDB(text){
  const [columns,...table]=parseLedgerRows(text);
  const ids=new Set();
  const searchable=columns.filter(k=>!['photo_files','whiskybase_url',userColumn,...payoutFields].includes(k));
  const records = [], bottleRows = [], repurchaseRows = [], tagRows = [];
  table.forEach((values,index)=>{
    const issue=s=>new Error('第 '+(index+2)+' 行：'+s);
    const r=Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
    const id=r.record_id;
    if(!id.trim()||ids.has(id))throw issue('记录编号为空或重复。');
    ids.add(id);
    // A tag can exist without any purchases. Its notes cell holds the linked
    // purchase IDs, so commas in tag names and IDs remain unambiguous.
    if (id.startsWith('tag:')) {
      if (columns.some(key => key !== 'record_id' && key !== 'notes' && r[key])) {
        throw issue('标签行只能填写标签和购买记录编号。');
      }
      tagRows.push({name:id.slice(4), members:r.notes, issue});
      return;
    }
    // Only a repurchase marker uses unit_price_cny for the optional target.
    // Purchase rows retain their original prices and financial totals.
    if (id.startsWith('repurchase:')) {
      if (columns.some(key => key !== 'record_id' && key !== 'unit_price_cny' && r[key])) {
        throw issue('回购清单行只能填写酒款编号和目标价。');
      }
      repurchaseRows.push({id:id.slice('repurchase:'.length), target:r.unit_price_cny, issue});
      return;
    }
    // Bottle 01's payout lives on the purchase. Extra payouts and empty
    // bottles use child rows so the original 41-column ledger stays portable.
    if (id.startsWith('sale:') || id.startsWith('empty:')) {
      const match = /^(sale|empty):(.+)-(\d+)$/.exec(id);
      if (!match) throw issue('酒瓶记录格式有误。');
      const [,type,parent,suffix] = match;
      const number = Number(suffix);
      if (type === 'empty') {
        if (values.slice(1).some(Boolean)) throw issue('空瓶行只能填写酒瓶编号。');
      } else if (number < 2 || columns.some(k => k !== 'record_id' && !payoutFields.includes(k) && r[k])) {
        throw issue('回款行格式有误。');
      }
      bottleRows.push({type,parent,number,fields:r,issue});
      return;
    }
    const strength=percentageList(r[abvColumn],issue),community=percentageList(r[scoreColumn],issue);
    const category=drinkCategory(r), canRate=isPersonalRatingCategory(category);
    const inputScore=r[userColumn].trim();
    if(canRate&&inputScore&&!validScore(inputScore))throw issue('个人评分须在 0 至 100 之间，最多两位小数。');
    function number(v,key){
      if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v.trim())||!Number.isFinite(Number(v)))throw issue(key+'需要非负数值。');
      return Number(v);
    }
    const specs=r.volume_ml.trim()?r.volume_ml.split('|').map(v=>number(v,'规格容量')):[];
    const brands=r.related_brands.split('|').map(v=>v.trim()).filter(Boolean);
    const date=r.purchased_on.trim();
    const year=/^\d{4}-\d{2}-\d{2}$/.test(date)?date.slice(0,4):date?'年份未记':'日期未记';
    function optionalPrice(field){
      const value=r[field]?.trim();
      return !value||['未知','未记','—'].includes(value)?null:number(value,ledgerColumnLabel(field));
    }
    const purchasedUnits=number(r.quantity,'数量');
    const amount=number(r.amount_cny,'金额'), paid=number(r.paid_amount_cny,'实付金额');
    const listedPrice=optionalPrice('book_unit_price_cny')??optionalPrice('unit_price_cny'), recordedPaidUnit=optionalPrice('paid_unit_price_cny');
    // A remnant is one purchased item even when its volume is a fraction of a bottle.
    const bookUnit=listedPrice??averageUnitPrice(amount,purchasedUnits);
    const paidUnit=recordedPaidUnit??averageUnitPrice(paid,purchasedUnits);
    const remnant=remnantPurchase(r,listedPrice);
    const volumeTotal=r.purchased_volume_ml.trim()?number(r.purchased_volume_ml,'购入总量'):null;
    let quantity=purchasedUnits;
    if(remnant){
      const remaining=volumeTotal??(specs.length===1?specs[0]*purchasedUnits:null);
      quantity=remaining!==null&&remnant.originalSize>0&&r.volume_status!=='部分已知'?remaining/remnant.originalSize:null;
    }
    const record = {r,id,index,brands,date,year,specs,bookUnit,paidUnit,bookAverage:listedPrice===null&&purchasedUnits>1,paidAverage:recordedPaidUnit===null&&purchasedUnits>1,
      quantity,amount,paid,sales:[],sale:null,emptyBottles:new Set(),remnant,volumeTotal,strength,community,inputScore,kind:r.purchase_type,category,canRate,
      purchaseSearch:normalize([...searchable.map(k=>r[k]),...brands.map(b=>aliases[b]||'')].join(' '))};
    record.search = record.purchaseSearch;
    if (payoutFields.some(key => r[key])) {
      try { setBottlePayout(record, 1, r); }
      catch (error) { throw issue(error.message); }
    }
    records.push(record);
  });
  const byId = new Map(records.map(record => [record.id,record]));
  const tags = new Map();
  for (const {name,members,issue} of tagRows) {
    try { validateTagName(name,tags); }
    catch (error) { throw issue(error.message); }
    let ids;
    try { ids = JSON.parse(members); }
    catch { throw issue('标签关联记录的格式有误。'); }
    if (!Array.isArray(ids) || ids.some(id => !byId.has(id)) || new Set(ids).size !== ids.length) {
      throw issue('标签关联的购买记录不存在或重复。');
    }
    tags.set(name, new Set(ids));
  }
  const releases = indexBottlings(records);
  for (const {id,target,issue} of repurchaseRows) {
    // A duplicate purchase can move ahead of the original in a sorted CSV.
    const purchase = id.startsWith('record:') ? byId.get(id.slice('record:'.length)) : null;
    const release = purchase?.bottlings.length === 1 ? purchase.bottlings[0] : releases.get(id);
    if (!release) throw issue('找不到回购清单对应的酒款。');
    if (release.repurchase) throw issue('回购清单中有重复酒款。');
    try { release.targetCents = parseRepurchaseTarget(target); }
    catch (error) { throw issue(error.message); }
    release.repurchase = true;
  }
  for (const {type,parent,number,fields,issue} of bottleRows) {
    const record = byId.get(parent);
    if (!record || fields.record_id !== type + ':' + ledgerBottleCode(record,number)) {
      throw issue('找不到对应的酒瓶。');
    }
    try {
      if (type === 'empty') setBottleEmpty(record, number, true);
      else setBottlePayout(record, number, fields);
    }
    catch (error) { throw issue(error.message); }
  }
  return {columns,records,tags};
}
function percentageList(s,issue){
  if(!s.trim())return [];
  return s.split('|').map(t=>{const s=t.trim();if(!validScore(s))throw issue('度数或评分超出 0 至 100 的范围。');return Number(s);});
}

function databaseRows({records,tags = new Map()}, {includeRepurchases = true} = {}) {
  const rows = [databaseColumns];
  const repurchases = new Set();
  for (const record of records) {
    rows.push(databaseColumns.map(column => record.r[column]));
    for (const release of record.bottlings) {
      if (includeRepurchases && release.repurchase) repurchases.add(release);
    }
    for (const sale of record.sales) {
      if (sale.number === 1) continue;
      const id = 'sale:' + ledgerBottleCode(record, sale.number);
      rows.push(databaseColumns.map(key => key === 'record_id' ? id : sale.fields[key] ?? ''));
    }
    for (const number of [...record.emptyBottles].sort((a,b) => a-b)) {
      const id = 'empty:' + ledgerBottleCode(record, number);
      rows.push(databaseColumns.map(key => key === 'record_id' ? id : ''));
    }
  }
  for (const {id,targetCents} of repurchases) {
    const row = {record_id:'repurchase:' + id, unit_price_cny:targetCents == null ? '' : (targetCents / 100).toFixed(2)};
    rows.push(databaseColumns.map(key => row[key] ?? ''));
  }
  for (const [name, members] of tags) {
    const row = {record_id:'tag:' + name, notes:JSON.stringify([...members])};
    rows.push(databaseColumns.map(key => row[key] ?? ''));
  }
  return rows;
}

function downloadDatabase(database) {
  downloadCsv(databaseRows(database), csvFileName('Whisky.Database'));
}

// Only windows explicitly opened from this ledger share changes. Opening a new
// file disconnects the old session, even when both ledgers contain the same IDs.
function createRatingSession(records, onChange, tags = new Map()) {
  const byId = new Map(records.map(record => [record.id, record]));
  const releases = new Map(records.flatMap(record => record.bottlings).map(item => [item.id,item]));
  const peers = new Set();

  function publish(rows, source) {
    if (!rows.length || !peers.size) return;
    const changes = rows.map(row => [row.record_id, row.personal_score]);
    for (const port of peers) {
      if (port !== source) port.postMessage(changes);
    }
  }

  function publishPayout(record, number) {
    const fields = record.sales.find(sale => sale.number === number)?.fields ?? null;
    for (const port of peers) port.postMessage({id:record.id,number,fields});
  }

  function publishEmpty(record, number) {
    const empty = record.emptyBottles.has(number);
    for (const port of peers) port.postMessage({id:record.id,number,empty});
  }

  function publishRepurchases(items) {
    const repurchases = items.map(({id,repurchase,targetCents}) => [id,repurchase,targetCents]);
    for (const port of peers) port.postMessage({repurchases});
  }

  function publishTags() {
    for (const port of peers) port.postMessage({tags:[...tags]});
  }

  function connect(port) {
    peers.add(port);
    port.onmessage = ({data}) => {
      if (data === null) {
        peers.delete(port);
        port.close();
        return;
      }
      if (!Array.isArray(data)) {
        if (Array.isArray(data.tags)) {
          tags.clear();
          for (const [name,members] of data.tags) tags.set(name,new Set(members));
          return;
        }
        if (Array.isArray(data.repurchases)) {
          for (const [id,selected,targetCents = null] of data.repurchases) {
            const release = releases.get(id);
            if (!release || typeof selected !== 'boolean') continue;
            if (targetCents !== null && (!Number.isSafeInteger(targetCents) || targetCents <= 0)) continue;
            release.repurchase = selected;
            release.targetCents = selected ? targetCents : null;
          }
          return;
        }
        const record = byId.get(data.id);
        if (!record) return;
        if (typeof data.empty === 'boolean') setBottleEmpty(record, data.number, data.empty);
        else setBottlePayout(record, data.number, data.fields);
        return;
      }
      const changed = [];
      for (const [id, score] of data) {
        const record = byId.get(id);
        if (!record?.canRate || (score !== '' && !validScore(score))) continue;
        if (record.r.personal_score === score) continue;
        record.r.personal_score = score;
        changed.push(record.r);
      }
      if (!changed.length) return;
      publish(changed, port);
      onChange(changed);
    };
  }

  function close() {
    for (const port of peers) {
      port.onmessage = null;
      port.postMessage(null);
      port.close();
    }
    peers.clear();
  }
  return {connect, publish, publishPayout, publishEmpty, publishRepurchases, publishTags, close};
}
