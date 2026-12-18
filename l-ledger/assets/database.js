'use strict';

// Both pages import and export the same complete ledger, independent of their visible rows.
const aliases = {Ardbeg:'阿贝',Arran:'艾伦',Balvenie:'百富',Bowmore:'波摩',Bunnahabhain:'布纳哈本','Caol Ila':'卡尔里拉',Clynelish:'克里尼利基',Craigellachie:'克莱嘉赫','Dewar’s':'帝王',GlenAllachie:'格兰纳里奇','Johnnie Walker':'尊尼获加',Kilchoman:'齐侯门',Lagavulin:'乐加维林',Laphroaig:'拉弗格',Macallan:'麦卡伦',Mortlach:'慕赫',Tamdhu:'檀都',Plantation:'蔗园',Diplomático:'外交官','Ron Zacapa':'萨凯帕',Yamazaki:'山崎',Glenlivet:'格兰威特',Edradour:'埃德拉多尔',GlenDronach:'格兰多纳',Glenmorangie:'格兰杰',Dalmore:'大摩',Glenfarclas:'格兰花格',Aultmore:'欧摩',Benriach:'本利亚克',Aberlour:'亚伯乐',Glengoyne:'格兰哥尼',Springbank:'云顶','Wild Turkey':'威凤凰','Maker’s Mark':'美格','Michter’s':'酩帝斯','Buffalo Trace':'水牛足迹'};
const abvColumn='abv_percent', scoreColumn='whiskybase_score', userColumn='personal_score';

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
function parseDB(text){
  const [columns,...table]=parseLedgerRows(text);
  const ids=new Set();
  const searchable=columns.filter(k=>!['photo_files','whiskybase_url',userColumn,...payoutFields].includes(k));
  const records = [], extraPayouts = [];
  table.forEach((values,index)=>{
    const issue=s=>new Error('第 '+(index+2)+' 行：'+s);
    const r=Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
    const id=r.record_id;
    if(!id.trim()||ids.has(id))throw issue('记录编号为空或重复。');
    ids.add(id);
    // The purchase row owns bottle 01. Additional payouts have a dedicated
    // row with the same eight financial columns and no duplicate purchase.
    if (id.startsWith('sale:')) {
      const match = /^sale:(.+)-(\d+)$/.exec(id);
      const hasPurchaseData = columns.some(k => k !== 'record_id' && !payoutFields.includes(k) && r[k]);
      if (!match || Number(match[2]) < 2 || hasPurchaseData) throw issue('回款行格式有误。');
      extraPayouts.push({id:match[1], number:Number(match[2]), fields:r, issue});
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
      quantity,amount,paid,sales:[],sale:null,remnant,volumeTotal,strength,community,inputScore,kind:r.purchase_type,category,canRate,
      purchaseSearch:normalize([...searchable.map(k=>r[k]),...brands.map(b=>aliases[b]||'')].join(' '))};
    record.search = record.purchaseSearch;
    if (payoutFields.some(key => r[key])) {
      try { setBottlePayout(record, 1, r); }
      catch (error) { throw issue(error.message); }
    }
    records.push(record);
  });
  const byId = new Map(records.map(record => [record.id,record]));
  for (const {id,number,fields,issue} of extraPayouts) {
    const record = byId.get(id);
    if (!record || fields.record_id !== 'sale:' + ledgerBottleCode(record,number)) {
      throw issue('找不到回款对应的酒瓶。');
    }
    try { setBottlePayout(record, number, fields); }
    catch (error) { throw issue(error.message); }
  }
  return {columns,records};
}
function percentageList(s,issue){
  if(!s.trim())return [];
  return s.split('|').map(t=>{const s=t.trim();if(!validScore(s))throw issue('度数或评分超出 0 至 100 的范围。');return Number(s);});
}

function databaseRows({records}) {
  const rows = [databaseColumns];
  for (const record of records) {
    rows.push(databaseColumns.map(column => record.r[column]));
    for (const sale of record.sales) {
      if (sale.number === 1) continue;
      const id = 'sale:' + ledgerBottleCode(record, sale.number);
      rows.push(databaseColumns.map(key => key === 'record_id' ? id : sale.fields[key] ?? ''));
    }
  }
  return rows;
}

function downloadDatabase(database) {
  downloadCsv(databaseRows(database), csvFileName('Whisky.Database'));
}

// Only windows explicitly opened from this ledger share changes. Opening a new
// file disconnects the old session, even when both ledgers contain the same IDs.
function createRatingSession(records, onChange) {
  const byId = new Map(records.map(record => [record.id, record]));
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

  function connect(port) {
    peers.add(port);
    port.onmessage = ({data}) => {
      if (data === null) {
        peers.delete(port);
        port.close();
        return;
      }
      if (!Array.isArray(data)) {
        const record = byId.get(data.id);
        if (record) setBottlePayout(record, data.number, data.fields);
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
  return {connect, publish, publishPayout, close};
}
