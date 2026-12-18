'use strict';
const $ = id => document.getElementById(id);
const required = ['record_id','name','name_en','name_zh','brand','related_brands','edition','purchase_type','category','quantity','quantity_unit','amount_cny','paid_amount_cny','volume_ml','volume_status','purchased_volume_ml','sample_order','purchased_on','notes'];
const aliases = {Ardbeg:'阿贝',Arran:'艾伦',Balvenie:'百富',Bowmore:'波摩',Bunnahabhain:'布纳哈本','Caol Ila':'卡尔里拉',Clynelish:'克里尼利基',Craigellachie:'克莱嘉赫','Dewar’s':'帝王',GlenAllachie:'格兰纳里奇','Johnnie Walker':'尊尼获加',Kilchoman:'齐侯门',Lagavulin:'乐加维林',Laphroaig:'拉弗格',Macallan:'麦卡伦',Mortlach:'慕赫',Tamdhu:'檀都',Plantation:'蔗园',Diplomático:'外交官','Ron Zacapa':'萨凯帕',Yamazaki:'山崎',Glenlivet:'格兰威特',Edradour:'埃德拉多尔',GlenDronach:'格兰多纳',Glenmorangie:'格兰杰',Dalmore:'大摩',Glenfarclas:'格兰花格',Aultmore:'欧摩',Benriach:'本利亚克',Aberlour:'亚伯乐',Glengoyne:'格兰哥尼',Springbank:'云顶','Wild Turkey':'威凤凰','Maker’s Mark':'美格','Michter’s':'酩帝斯','Buffalo Trace':'水牛足迹'};
const display = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
const bottleCount = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const currency = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const collator = new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
const rangeNames = {paid:'实付金额', amount:'金额', bookUnit:'账面单价', paidUnit:'实付单价', spec:'单瓶 / 分杯规格', volumeTotal:'购入总量', quantity:'购买数量'};
const state={columns:[],records:[],matches:[],brands:new Set(),brandOptions:[],kinds:new Set(),page:1,expanded:null};
const filterSelects=document.querySelectorAll('#filter-fields [data-choice]:not(#brand-choice)');
const choices=new Map();
let brandQuery='';
const abvColumn='abv_percent', scoreColumn='whiskybase_score', userColumn='personal_score';
Object.assign(rangeNames,{strength:'酒精度',community:'Whiskybase 评分',personal:'个人评分'});
// Photo lookup for older CSV files without a local image column.
const savedImagePaths=new Map([
  ["Aberlour 18 Year Old", "assets/aberlour-18-year-old-251eab1a8b.webp"],
  ["Ardbeg 10 Year Old", "assets/ardbeg-10-year-old-e047a8ff0d.webp"],
  ["Ardbeg Corryvreckan", "assets/ardbeg-corryvreckan-ab63a4a8ed.webp"],
  ["Ardbeg Uigeadail", "assets/ardbeg-uigeadail-0ff606709c.webp"],
  ["Arran 10 Year Old", "assets/arran-10-year-old-aa50f575b2.webp"],
  ["Arran Bourbon Cask", "assets/arran-bourbon-cask-185bd85cf6.webp"],
  ["Arran Machrie Moor Cask Strength", "assets/arran-machrie-moor-cask-strength-70c669a496.webp"],
  ["Arran Port Cask", "assets/arran-port-cask-d5b13d9bec.webp"],
  ["Arran Quarter Cask Strength", "assets/arran-quarter-cask-strength-4913dfbc83.webp"],
  ["Arran Red Wine Cask", "assets/arran-red-wine-cask-36a12c22d7.webp"],
  ["Arran Sauternes Cask", "assets/arran-sauternes-cask-839c32eccb.webp"],
  ["Arran Sherry Cask Strength", "assets/arran-sherry-cask-strength-6587f07361.webp"],
  ["Aultmore 18 Year Old", "assets/aultmore-18-year-old-c20e49c8d5.webp"],
  ["Benriach 21 Year Old Peated", "assets/benriach-21-year-old-peated-680ef29fc1.webp"],
  ["Bowmore 12 Year Old (Chinese Calligraphy Packaging)", "assets/bowmore-12-year-old-chinese-calligraphy-packaging-c0fcca393a.webp"],
  ["Bowmore 12 Year Old Sherry Cask", "assets/bowmore-12-year-old-sherry-cask-eaf8c86c4d.webp"],
  ["Bowmore 15 Year Old Sherry Cask", "assets/bowmore-15-year-old-sherry-cask-a03f30618d.webp"],
  ["Bowmore 18 Year Old (Gift Set)", "assets/bowmore-18-year-old-gift-set-0997b5416a.webp"],
  ["Bowmore 18 Year Old Bourbon and Sherry Casks", "assets/bowmore-18-year-old-bourbon-and-sherry-casks-bcdc4a9e11.webp"],
  ["Bowmore 18 Year Old Double Sherry Cask", "assets/bowmore-18-year-old-double-sherry-cask-5d47130d1c.webp"],
  ["Buffalo Trace Bourbon", "assets/buffalo-trace-bourbon-9b6b814d44.webp"],
  ["Bunnahabhain 12 Year Old", "assets/bunnahabhain-12-year-old-ea603aed2c.webp"],
  ["Bunnahabhain Aonadh", "assets/bunnahabhain-aonadh-8b3afca622.webp"],
  ["Bunnahabhain Stiùireadair", "assets/bunnahabhain-stiuireadair-7613ccf88e.webp"],
  ["Bunnahabhain Toiteach A Dhà", "assets/bunnahabhain-toiteach-a-dha-f46ea64e9f.webp"],
  ["Caol Ila 10 Year Old (Signatory Vintage, White Label)", "assets/caol-ila-10-year-old-signatory-vintage-white-label-2242e67865.webp"],
  ["Caol Ila 13 Year Old", "assets/caol-ila-13-year-old-fc9508f6d8.webp"],
  ["Caol Ila 13 Year Old (Gordon & MacPhail, Spirit of Scotland)", "assets/caol-ila-13-year-old-gordon-macphail-spirit-of-scotland-3a86be8993.webp"],
  ["Caol Ila 18 Year Old", "assets/caol-ila-18-year-old-0e3220ae2e.webp"],
  ["Caol Ila 19 Year Old (Gordon & MacPhail, Connoisseurs Choice, 2003)", "assets/caol-ila-19-year-old-gordon-macphail-connoisseurs-choice-2003-ee8115fc97.webp"],
  ["Caol Ila Distillers Edition", "assets/caol-ila-distillers-edition-ca17b8678c.webp"],
  ["Clynelish 12 Year Old Special Releases 2022", "assets/clynelish-12-year-old-special-releases-2022-7db7cc7cec.webp"],
  ["Clynelish 14 Year Old", "assets/clynelish-14-year-old-692b51b75c.webp"],
  ["Clynelish Distillers Edition", "assets/clynelish-distillers-edition-57fe0009c2.webp"],
  ["Craigellachie 13 Year Old", "assets/craigellachie-13-year-old-2f29f15168.webp"],
  ["Craigellachie 17 Year Old", "assets/craigellachie-17-year-old-36f0fe1d01.webp"],
  ["Dewar’s Double Double 21 Year Old", "assets/dewars-21-year-old-efd1dec7fc.webp"],
  ["Diplomático Rum", "assets/diplomatico-reserva-exclusiva-reference.webp"],
  ["Edradour 12 Year Old Cask Strength Sherry Cask", "assets/edradour-12-year-old-cask-strength-sherry-cask-31c9274160.webp"],
  ["El Dorado 12 Year Old Rum", "assets/el-dorado-12-year-old-rum.webp"],
  ["El Dorado 15 Year Old Rum", "assets/el-dorado-15-year-old-rum.webp"],
  ["El Dorado 21 Year Old Rum", "assets/el-dorado-21-year-old-rum.webp"],
  ["Glenfarclas 12 Year Old", "assets/glenfarclas-12-year-old-a6772cf47d.webp"],
  ["Glenfarclas 18 Year Old", "assets/glenfarclas-18-year-old-efb0a46f59.webp"],
  ["Glenfarclas 25 Year Old", "assets/glenfarclas-25-year-old-7e4023c105.webp"],
  ["Glengoyne 18 Year Old", "assets/glengoyne-18-year-old-362f7f4f63.webp"],
  ["Glenmorangie Sauternes Cask", "assets/glenmorangie-sauternes-cask-ab745d4274.webp"],
  ["Johnnie Walker Black Label 12 Year Old", "assets/johnnie-walker-black-label.webp"],
  ["Johnnie Walker Blue Label", "assets/johnnie-walker-blue-label-58a9b13888.webp"],
  ["Kilchoman Loch Gorm 2023 Edition", "assets/kilchoman-loch-gorm-2023.webp"],
  ["Kilchoman Sanaig", "assets/kilchoman-sanaig-6cca79b59c.webp"],
  ["Lagavulin 11 Year Old Offerman Edition (4th Edition)", "assets/lagavulin-11-year-old-offerman-edition-4th-edition-c791d0b822.webp"],
  ["Lagavulin 12 Year Old Special Releases 2021", "assets/lagavulin-12-year-old-special-releases-2021-b4c1cfaaa6.webp"],
  ["Lagavulin 16 Year Old", "assets/lagavulin-16-year-old-028bd07477.webp"],
  ["Lagavulin 8 Year Old", "assets/lagavulin-8-year-old-08eb538068.webp"],
  ["Lagavulin Distillers Edition", "assets/lagavulin-distillers-edition-8731aeb7d1.webp"],
  ["Laphroaig 10 Year Old", "assets/laphroaig-10-year-old-c7032c4414.webp"],
  ["Laphroaig 10 Year Old Cask Strength", "assets/laphroaig-10-cask-strength-reference.webp"],
  ["Laphroaig 10 Year Old Sherry Oak", "assets/laphroaig-10-year-old-sherry-oak-9770ca1ef3.webp"],
  ["Laphroaig 12 Year Old (Exclusive to Travellers)", "assets/laphroaig-12-year-old-exclusive-to-travellers-973ef9bdd6.webp"],
  ["Laphroaig Quarter Cask", "assets/laphroaig-quarter-cask-f3537251cf.webp"],
  ["Maker’s Mark 46", "assets/makers-mark-46-30789928a1.webp"],
  ["Michter’s Bourbon", "assets/michters-bourbon-18d0443402.webp"],
  ["Mortlach 12 Year Old (Signatory Vintage)", "assets/mortlach-12-year-old-signatory-vintage-08e2154eca.webp"],
  ["Mortlach 15 Year Old (Gordon & MacPhail)", "assets/mortlach-15-year-old-gordon-macphail-f3a34a3415.webp"],
  ["Mortlach 16 Year Old", "assets/mortlach-16-year-old-e334147c8c.webp"],
  ["Plantation 5 Year Old Rum", "assets/plantation-5-year-old-rum-23d0a5c744.webp"],
  ["Plantation XO", "assets/plantation-xo-01586fdf21.webp"],
  ["Ron Zacapa 23", "assets/ron-zacapa-23-df2e4f51f6.webp"],
  ["Springbank 15 Year Old", "assets/springbank-15-year-old-e3db9d48c8.webp"],
  ["Tamdhu 12 Year Old", "assets/tamdhu-12-year-old-110d81f0fa.webp"],
  ["Tamdhu 15 Year Old", "assets/tamdhu-15-year-old-3da5f99f7c.webp"],
  ["The Balvenie 12 Year Old Single Barrel", "assets/the-balvenie-12-year-old-single-barrel-915f199197.webp"],
  ["The Balvenie 15 Year Old Single Barrel Sherry Cask", "assets/the-balvenie-15-year-old-single-barrel-sherry-cask-15901d85dc.webp"],
  ["The Balvenie 18 Year Old Pedro Ximénez Cask", "assets/the-balvenie-18-year-old-pedro-ximenez-cask-3139e585c9.webp"],
  ["The Dalmore 12 Year Old Sherry Cask", "assets/the-dalmore-12-year-old-sherry-cask-38b5efabd2.webp"],
  ["The GlenAllachie 10 Year Old Cask Strength Batch 10", "assets/glenallachie-10-year-old-cask-strength-batch-10.webp"],
  ["The GlenAllachie 10 Year Old Cask Strength Batch 11", "assets/the-glenallachie-10-year-old-cask-strength-batch-11-6e539d343e.webp"],
  ["The GlenAllachie 12 Year Old", "assets/the-glenallachie-12-year-old-6e738ff7d2.webp"],
  ["The GlenAllachie 15 Year Old", "assets/the-glenallachie-15-year-old-1bb8e99b35.webp"],
  ["The GlenDronach 12, 15, 18 and 21 Year Old Tasting", "assets/glendronach-12-original-3484a4c215.webp | assets/the-glendronach-15-year-old-c3431f1d37.webp | assets/the-glendronach-18-year-old-16fb2223bf.webp | assets/glendronach-21-parliament-8bb1506676.webp"],
  ["The GlenDronach 15 Year Old", "assets/the-glendronach-15-year-old-c3431f1d37.webp"],
  ["The GlenDronach 18 Year Old", "assets/the-glendronach-18-year-old-16fb2223bf.webp"],
  ["The Glenlivet 12 Year Old Double Oak", "assets/glenlivet-12-double-oak.webp"],
  ["The Glenlivet 12 Year Old Sherry Cask", "assets/the-glenlivet-12-year-old-sherry-cask-ea644e97ce.webp"],
  ["The Glenlivet 15 Year Old French Oak", "assets/the-glenlivet-15-year-old-french-oak-aa65169d7b.webp"],
  ["The Glenlivet Nàdurra Cask Strength", "assets/glenlivet-nadurra-oloroso-reference.webp"],
  ["The Macallan 10 Year Old Cask Strength (Estate Edition)", "assets/macallan-10-cask-strength-script-estate.webp"],
  ["The Macallan 12 Year Old Double Cask", "assets/the-macallan-12-year-old-double-cask-de88689d37.webp"],
  ["The Macallan 12 Year Old Sherry Oak", "assets/the-macallan-sherry-oak-12-years-old-pre-2025-packaging-0ea4fd8eb9.webp"],
  ["The Macallan 18 Year Old Sherry Oak", "assets/the-macallan-18-year-old-sherry-oak-67ba6550ea.webp"],
  ["The Macallan Rare Cask Black", "assets/the-macallan-rare-cask-black-8ce1c7caf1.webp"],
  ["The Macallan Sherry Oak 12 Years Old (Pre-2025 Packaging)", "assets/the-macallan-sherry-oak-12-years-old-pre-2025-packaging-0ea4fd8eb9.webp"],
  ["The Macallan Sherry Oak 18 Years Old (2025 Release)", "assets/the-macallan-sherry-oak-18-years-old-2025-release-f791b61292.webp"],
  ["The Yamazaki 12 Year Old", "assets/the-yamazaki-12-year-old-f6bea9973f.webp"],
  ["Wild Turkey Rare Breed", "assets/wild-turkey-rare-breed-fb6a0407e6.webp"]
]);
const imageStatus=r=>r.photo_status||'未配图';
function links(s){return (s||'').split(' | ').map(v=>v.trim());}
function webAddress(value){
  try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}
}
function productPhotos(r){
  const names=links(r.photo_names);
  return links(r.photo_files).map((url,i)=>({url,name:names[i]||r.name_zh||r.name}))
    .filter(p=>/^assets\/[\w.-]+\.(?:webp|jpe?g|png)$/i.test(p.url));
}
function bottleImage(p){
  const img=node('img');img.alt=p.name;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
  img.src=p.url;
  img.onerror=()=>{img.replaceWith(node('span','图暂未载入','photo-failure'));};
  return img;
}
function openPhotos(r){
  $('photo-title').textContent=r.name_zh||r.name;$('photo-note').textContent=r.photo_notes?(imageStatus(r)+' · '+r.photo_notes):'此记录尚未配图。';
  const gallery=$('photo-gallery');gallery.replaceChildren();
  for(const p of productPhotos(r)){
    const figure=node('figure'),caption=node('figcaption',p.name);
    figure.append(bottleImage(p),caption);gallery.append(figure);
  }
  $('photo-dialog').showModal();
}
$('photo-close').onclick=()=>$('photo-dialog').close();
$('photo-dialog').onclick=e=>{if(e.target===$('photo-dialog'))$('photo-dialog').close();};
function categoryMatches(selected, category) {
  if (selected === 'whisky') return ['whisky', 'bourbon', 'scotch', 'tennessee'].includes(category) || /(?:威士忌|\bwhiskeys?|\bwhiskies|\bwhisky)$/i.test(category);
  return !selected || selected === category;
}
function node(tag,label,style) {
  const el=document.createElement(tag);
  if(label!==undefined) el.textContent=label;
  if(style) el.className=style;
  return el;
}
function fromTemplate(id) {
  return $(id).content.firstElementChild.cloneNode(true);
}
function badge(label, colorClass) {
  const el=fromTemplate('badge-template');
  el.textContent=label;
  if(colorClass)el.classList.add(colorClass);
  return el;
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
function parseDB(text){
  const [columns,...table]=parseLedgerRows(text);
  if(!columns)throw Error('文件为空。');
  if(new Set(columns).size!==columns.length) throw Error('表头含有重复列名。');
  const missing=required.filter(k=>!columns.includes(k));
  if(missing.length)throw Error('请选择数据库格式的 CSV，缺少列：'+missing.map(ledgerColumnLabel).join('、')+'。');
  // Detailed exports end with a report footer. Only purchases enter the database.
  const last=table.at(-1);
  if(last?.length===columns.length && columns.every((column,i)=>{
    if(column==='name'||column==='name_zh')return last[i]==='合计';
    if(column==='amount_cny'||column==='paid_amount_cny')return /^\d+(?:\.\d+)?$/.test(last[i]);
    return last[i]==='';
  }))table.pop();
  const ids=new Set();
  const modernColumns=columns.filter(k=>!['photo_source','photo_url','reference_entry'].includes(k));
  for(const k of [abvColumn,'abv_source',scoreColumn,'whiskybase_url','whiskybase_match','whiskybase_checked_on',userColumn,'photo_files']){
    if(!modernColumns.includes(k))modernColumns.push(k);
  }
  const searchable=modernColumns.filter(k=>!['photo_files','whiskybase_url',userColumn].includes(k));
  const records=table.map((values,index)=>{
    const issue=s=>new Error('第 '+(index+2)+' 行：'+s);
    if(values.length!==columns.length)throw issue('列数与表头不一致。');
    const r=Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
    const id=r.record_id;
    if(!id.trim()||ids.has(id))throw issue('记录编号为空或重复。');
    ids.add(id);
    if(!columns.includes('photo_files'))r.photo_files=savedImagePaths.get(r.name_en)||'';
    if(!columns.includes('whiskybase_url'))r.whiskybase_url=r.reference_entry||'';
    for(const k of modernColumns)r[k]??='';
    const strength=percentageList(r[abvColumn],issue),community=percentageList(r[scoreColumn],issue);
    const category=drinkCategory(r), canRate=isPersonalRatingCategory(category);
    const inputScore=r[userColumn].trim();
    if(canRate&&inputScore&&!validScore(inputScore))throw issue('个人评分须在 0 至 100 之间，最多两位小数。');
    // Keep existing personal ratings accessible when a bottling name is corrected.
    let ratingName=r.name_en;
    if(id==='W0022'&&ratingName==='The GlenAllachie 10 Year Old Cask Strength Batch 10') ratingName='The GlenAllachie 10 Year Old Cask Strength';
    if(id==='W0026'&&ratingName==='Kilchoman Loch Gorm 2023 Edition') ratingName='Kilchoman Loch Gorm';
    if(id==='W0124'&&ratingName==='The Glenlivet 12 Year Old Double Oak') ratingName='The Glenlivet 12 Year Old Sherry Cask';
    if(['W0020','W0021','W0070'].includes(id)&&ratingName==='Dewar’s Double Double 21 Year Old') ratingName='Dewar’s 21 Year Old';
    const storageKey='whisky-ledger/rating/v1/'+id+'/'+ratingName;
    if(canRate){
      try{
        const draft=JSON.parse(localStorage.getItem(storageKey));
        if(draft && draft.base===inputScore && (draft.value===''||validScore(draft.value)))r[userColumn]=draft.value;
      }catch{}
    }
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
    return {r,id,index,brands,date,year,specs,bookUnit,paidUnit,bookAverage:listedPrice===null&&purchasedUnits>1,paidAverage:recordedPaidUnit===null&&purchasedUnits>1,
      quantity,amount,paid,sale:readSale(r,issue),remnant,volumeTotal,strength,community,storageKey,inputScore,kind:r.purchase_type,category,canRate,
      search:normalize([...searchable.map(k=>r[k]),...brands.map(b=>aliases[b]||'')].join(' '))};
  });
  indexBottlings(records);
  return {columns:modernColumns,records};
}
function indexBottlings(records){
  const idsByName=new Map();
  for(const record of records){
    const r=record.r,match=r.whiskybase_match||'';
    const name=normalize(r.name).trim().replace(/\s+/g,' ');
    const cask=normalize(r.cask_number||'').replace(/\s+/g,'');
    record.bottlingName=JSON.stringify([name,cask]);
    const ids=links(r.whiskybase_url).map(url=>{
      const safe=webAddress(url);
      if(!safe)return '';
      const u=new URL(safe);
      if(!['www.whiskybase.com','whiskybase.com'].includes(u.hostname))return '';
      return u.pathname.match(/\/whisky\/(?:WB)?(\d+)(?:\/|$)/i)?.[1]||'';
    }).filter(Boolean);
    record.hasWbEntry=ids.length>0;
    const tasting=match==='各酒款参考';
    const matched=match==='对应版本'||match==='同款条目参考'&&!cask;
    record.bottlings=tasting?ids.map(id=>'wb:'+id):matched&&ids.length===1?['wb:'+ids[0]]:[];
    if(!tasting && record.bottlings.length){
      if(!idsByName.has(record.bottlingName))idsByName.set(record.bottlingName,new Set());
      idsByName.get(record.bottlingName).add(record.bottlings[0]);
    }
  }
  for(const record of records){
    if(record.bottlings.length)continue;
    const sameName=idsByName.get(record.bottlingName);
    record.bottlings=sameName?.size===1?[...sameName]:['name:'+record.bottlingName];
  }
}
function percentageList(s,issue){
  if(!s.trim())return [];
  return s.split('|').map(t=>{const s=t.trim();if(!validScore(s))throw issue('度数或评分超出 0 至 100 的范围。');return Number(s);});
}
function ratingLinks(r,layout='detail'){
  const box=node('span',undefined,'wb-links'), urls=links(r.whiskybase_url),scores=links(r[scoreColumn]),names=links(r.photo_names);
  const column=layout==='column', match=r.whiskybase_match||'';
  const qualifier=match.includes('待核对')?'待核对':match.includes('参考')?'参考':'';
  const count=column?Math.max(urls.length,scores.length):urls.length;
  for(let i=0;i<count;i++){
    const safe=webAddress(urls[i]);
    if(!safe || !['www.whiskybase.com','whiskybase.com'].includes(new URL(safe).hostname)){
      if(column&&scores[i])box.append(node('b',scores[i]));
      continue;
    }
    const label=urls.length>1?(names[i]||'酒款 '+(i+1))+' · ':'';
    const score=scores[i]||'条目';
    const compactLabel=(urls.length>1?'WB '+(i+1)+' · ':'WB ')+score+(qualifier?' '+qualifier:'');
    const a=node('a',label+(scores[i]?scores[i]+' / 100':'查看条目'));
    if(layout!=='detail'){
      if(column)a.replaceChildren(scores[i]?node('b',score):score);
      else a.textContent=compactLabel;
      a.setAttribute('aria-label',(label||(r.name_zh||r.name)+' · ')+compactLabel);
    }
    a.href=safe;a.target='_blank';a.rel='noopener noreferrer';
    if(!column&&box.hasChildNodes())box.append(document.createTextNode(' · '));
    box.append(a);
  }
  if(column&&box.hasChildNodes()&&qualifier)box.append(node('small',qualifier));
  return box;
}
function ratingEditor(x){
  const wrap=node('div',undefined,'score-editor wide');
  const form=node('form'),label=node('label','个人评分（百分制）'),input=fromTemplate('number-template');
  input.id='personal-score-input';label.htmlFor=input.id;input.min='0';input.max='100';input.step='0.01';
  input.placeholder='未评';input.value=x.r[userColumn];
  const save=node('button','保存评分');save.type='submit';
  const hint=node('small','保存在此浏览器，导出 CSV 可保留评分。');
  form.append(label,input,save);wrap.append(form,hint);
  form.onsubmit=e=>{
    e.preventDefault();const s=input.value.trim();
    if(input.validity.badInput||(s&&!validScore(s))){input.setCustomValidity('请输入 0 至 100 的评分，最多两位小数。');input.reportValidity();return;}
    const value=s===''?'':String(Number(s));x.r[userColumn]=value;
    let persistent=true;
    try{if(value===x.inputScore)localStorage.removeItem(x.storageKey);else localStorage.setItem(x.storageKey,JSON.stringify({base:x.inputScore,value}));}catch{persistent=false;}
    run();
    showNotice(persistent?(value===''?'已清除这条记录的个人评分。':'已保存个人评分 '+value+' / 100。'):'本次页面已更新评分。此浏览器无法本地保存，请导出 CSV。');
  };
  input.oninput=()=>input.setCustomValidity('');
  return wrap;
}
const unique = values => [...new Set(values.filter(Boolean))].sort(collator.compare);
function setChoiceLabel(trigger,label){
  trigger.querySelector('[data-choice-label]').textContent=label;
  trigger.setAttribute('aria-label',trigger.dataset.choice+' · '+label);
}
function setChoiceValue(trigger,value){
  trigger.value=value;
  const option=choices.get(trigger.id)?.find(item=>item.value===value);
  if(option)setChoiceLabel(trigger,option.label);
}
function selectOptions(id,label,values){
  const options=[{value:'',label}];
  for(const entry of values){
    const [value,text]=Array.isArray(entry)?entry:[entry,entry];
    options.push({value,label:text});
  }
  choices.set(id,options);
  setChoiceValue($(id),'');
}
function showChoice(trigger,event){
  if(trigger.id==='brand-choice'){
    window.openLedgerChoice({
      trigger,multi:true,query:brandQuery,
      options:[{value:'',label:'全部品牌'},...state.brandOptions.map(value=>({value,label:brandLabel(value)}))],
      selected:()=>state.brands.size?[...state.brands]:[''],
      onQuery:query=>{brandQuery=query;drawBrandQuery();},
      onPick:value=>{
        if(!value)state.brands.clear();
        else if(state.brands.has(value))state.brands.delete(value);
        else state.brands.add(value);
        changeFilter();
      },
    },event);
    return;
  }
  window.openLedgerChoice({
    trigger,options:choices.get(trigger.id),selected:()=>[trigger.value],
    onPick:value=>{
      setChoiceValue(trigger,value);
      trigger.dispatchEvent(new Event('change',{bubbles:true}));
    },
  },event);
}
choices.set('page-size',[10,20,50,100].map(n=>({value:String(n),label:n+' 条'})).concat({value:'all',label:'全部'}));
setChoiceValue($('page-size'),'all');
for(const trigger of document.querySelectorAll('[data-choice]')){
  trigger.onclick=event=>showChoice(trigger,event);
  trigger.onkeydown=event=>{
    if(event.key!=='ArrowDown' && event.key!=='ArrowUp')return;
    event.preventDefault();showChoice(trigger,event);
  };
}
function showNotice(text){
  $('message').textContent=text;$('message').hidden=!text;
}
const remnantFilter='余瓶购入';
function purchaseFilterKind(record){return record.remnant?'整瓶':record.kind;}
function buildOptions(){
  const rs=state.records;
  const first=[scoreColumn,userColumn,abvColumn,'book_unit_price_cny','paid_unit_price_cny','paid_amount_cny'];
  const fields=[...new Set([...first,...state.columns])].filter(field=>field!=='unit_price_cny');
  const fieldLabels={[scoreColumn]:'WB 评分（Whiskybase）',[abvColumn]:'酒精度（% vol）'};
  selectOptions('sort','按账本顺序',fields.map(field=>[field,Object.hasOwn(fieldLabels,field) ? fieldLabels[field] : ledgerColumnLabel(field)]));
  state.brandOptions=unique(rs.flatMap(x=>x.brands));
  selectOptions('volume','全部规格',unique(rs.flatMap(x=>x.specs).map(String)).map(v=>[v,v+' mL']));
  selectOptions('order','全部订单',unique(rs.map(x=>x.r.sample_order)));
  const otherCategories=unique(rs.map(x=>x.category)).filter(category=>!categoryLabels.has(category));
  selectOptions('category','全部类型',[...categoryLabels,...otherCategories]);
  selectOptions('year','全部年份',unique(rs.map(x=>x.year)));
  selectOptions('capacity-status','全部状态',unique(rs.map(x=>x.r.volume_status)));
  selectOptions('photo-status','全部瓶图状态',unique(rs.map(x=>imageStatus(x.r))));
  const tab=$('kind-options');tab.replaceChildren();
  const kinds=unique(rs.map(purchaseFilterKind));
  const preferred=['整瓶','分享瓶','余瓶','组合','酒展'];
  for(const key of ['',...preferred.filter(k=>kinds.includes(k)),...kinds.filter(k=>!preferred.includes(k))]){
    const btn=fromTemplate('kind-template');btn.textContent=key||'全部';btn.dataset.kind=key;
    btn.onclick=()=>{
      state.kinds.delete(remnantFilter);
      if(!key)clearKinds();
      else if(state.kinds.has(key))state.kinds.delete(key);
      else state.kinds.add(key);
      changeFilter();
    };
    if(key!=='整瓶'){tab.append(btn);continue;}
    const group=node('div',undefined,'bottle-kind-options');
    group.setAttribute('role','group');group.setAttribute('aria-label','整瓶');
    const sub=fromTemplate('kind-template');
    sub.dataset.kind=remnantFilter;sub.classList.add('kind-subtag');sub.textContent=remnantFilter;
    sub.disabled=!rs.some(record=>record.remnant);
    sub.onclick=()=>{
      const wasSelected=state.kinds.has(remnantFilter);
      clearKinds();
      state.kinds.add(wasSelected?'整瓶':remnantFilter);
      changeFilter();
    };
    group.append(btn,sub);tab.append(group);
  }
}
function brandLabel(brand){return aliases[brand]?aliases[brand]+' · '+brand:brand;}
function drawBrandQuery(){
  const query=brandQuery.trim(),lookup=$('footer-brand-lookup');
  lookup.hidden=!query;
  lookup.querySelector('.tag').textContent=query;
}
for(const pair of document.querySelectorAll('[data-range]')){
  const key=pair.dataset.range;
  for(const [suffix,label] of [['min','最低'],['max','最高']]){
    const input=fromTemplate('number-template');input.min='0';input.step='any';
    input.id=key+'-'+suffix; input.placeholder=label;input.setAttribute('aria-label',rangeNames[key]+label);
    input.oninput=changeFilter;pair.append(input);
  }
}
function ranges(){
  const values={},descriptions=[];let error='';
  for(const [key,label] of Object.entries(rangeNames)){
    const a=$(key+'-min'), b=$(key+'-max');
    const min=a.value===''?null:a.valueAsNumber, max=b.value===''?null:b.valueAsNumber;
    let issue='';
    if(!a.validity.valid||!b.validity.valid)issue=label+'区间含无效数值。';
    else if(min!==null&&max!==null&&min>max)issue=label+'的最低值高于最高值。';
    if(issue)error=issue;
    if(min!==null||max!==null)values[key]=[min,max];
    if(values[key]||issue){
      const bounds=[];
      if(min!==null||a.validity.badInput)bounds.push('≥ '+(a.value||'？'));
      if(max!==null||b.validity.badInput)bounds.push('≤ '+(b.value||'？'));
      const legend=a.closest('fieldset').querySelector('legend').textContent;
      descriptions.push([legend,bounds.join('，')+(issue?'（范围无效）':'')]);
    }
  }
  return {values,error,descriptions};
}
function kindTag(kind){
  const colorClass={分享瓶:'sample',酒展:'event',余瓶:'remnant',余瓶购入:'remnant'}[kind]||'';
  return badge(kind,colorClass);
}
function filterGroup(label,values,makeTag=badge){
  const item=node('li');
  if(label)item.append(node('span',label),' ');
  for(const value of values)item.append(makeTag(value),' ');
  return item;
}
function renderFilterSummary(query,excludeKinds,rangeDescriptions){
  const conditions=[],kinds=state.kinds.size?[...state.kinds]:['全部'];
  const scope=[(excludeKinds?'排除':'')+kinds.map(kind=>kind===remnantFilter?'整瓶-'+kind:kind).join('、')];
  function addFilter(label,values){
    conditions.push(filterGroup(label,values));
    scope.push((label?label+' ':'')+values.join('、'));
  }
  if(query)addFilter('搜索',[query]);
  if(state.kinds.size||excludeKinds){
    conditions.push(filterGroup(excludeKinds?'排除购买类型':'购买类型',kinds,kindTag));
  }
  if(state.brands.size)addFilter('品牌',[...state.brands].map(brandLabel));
  for(const select of filterSelects){
    if(!select.value)continue;
    const label=select.dataset.choice,option=select.querySelector('[data-choice-label]').textContent;
    addFilter(option.startsWith(label)?'':label,[option]);
  }
  for(const [label,bounds] of rangeDescriptions)addFilter(label,[bounds]);
  state.exportScope=scope.join('-');
  if(!conditions.length)conditions.push(node('li','全部记录'));
  $('active-filters').replaceChildren(...conditions);
}
function inRange(n,[min,max]){return n!==null&&(min===null||n>=min)&&(max===null||n<=max);}
function clearKinds(){
  state.kinds.clear();
  $('invert-kind').checked=false;
}
function clearFilters(){
  for(const select of filterSelects)setChoiceValue(select,'');
  document.querySelectorAll('[data-range] input').forEach(i=>i.value='');
  $('query').value='';setChoiceValue($('sort'),'');$('sort-direction').value='asc';brandQuery='';state.brands.clear();clearKinds();
  drawBrandQuery();changeFilter();
}
function changeFilter(){state.page=1;state.expanded=null;state.openGroup=null;run();}
const scroller = $('scroller');
const resultTable = scroller.querySelector('table');
let scrollsHorizontally = false;
function alignTableHeader() {
  if (!scrollsHorizontally) return;
  // A horizontal scroll container anchors sticky cells to itself. Offset them by the page scroll.
  const bounds = resultTable.getBoundingClientRect();
  const maxOffset = bounds.height - resultTable.tHead.offsetHeight;
  const offset = Math.max(0, Math.min(-bounds.top, maxOffset));
  resultTable.tHead.style.setProperty('--header-offset', offset + 'px');
}
function updateTableLayout() {
  scrollsHorizontally = resultTable.offsetWidth > scroller.clientWidth;
  scroller.classList.toggle('table-fits', !scrollsHorizontally);
  if (scrollsHorizontally) alignTableHeader();
  else resultTable.tHead.style.removeProperty('--header-offset');
}
const tableSizeObserver = new ResizeObserver(updateTableLayout);
tableSizeObserver.observe(scroller);
tableSizeObserver.observe(resultTable);
window.addEventListener('scroll', alignTableHeader, {passive:true});
const backToTop=$('back-to-top');
function updateBackToTop(){
  const hide=window.scrollY<=window.innerHeight;
  if(backToTop.hidden!==hide)backToTop.hidden=hide;
}
window.addEventListener('scroll',updateBackToTop,{passive:true});
window.addEventListener('resize',updateBackToTop);
backToTop.onclick=()=>{
  $('ledger-title').focus({preventScroll:true});
  window.scrollTo(0,0);
};
const combinedBottles=new Set(['El Dorado 12 Year Old Rum','El Dorado 15 Year Old Rum','El Dorado 21 Year Old Rum','Dewar’s 21 Year Old','Dewar’s Double Double 21 Year Old'].map(normalize));
const groupTotals=new Set(['book_unit_price_cny','paid_unit_price_cny','quantity','paid_amount_cny','amount_cny','purchased_volume_ml','net_proceeds_cny']);
function groupPurchases(records,sortField){
  const groups=new Map(), rows=[];
  for(const x of records){
    if(x.kind!=='整瓶'||x.remnant||!combinedBottles.has(normalize(x.r.name_en))||x.quantity<=0){rows.push(x);continue;}
    // Keep differing notes, ratings or other record-level values individually sortable.
    const sortDetail=sortField&&!groupTotals.has(sortField)?x.r[sortField]:'';
    const key=JSON.stringify([normalize(x.r.name_en),x.r.brand,x.r.edition,x.r.volume_ml,x.r[abvColumn],x.r.quantity_unit,sortDetail]);
    if(!groups.has(key)){const members=[];groups.set(key,members);rows.push(members);}
    groups.get(key).push(x);
  }
  return rows.map(group=>{
    if(!Array.isArray(group))return group;
    if(group.length===1)return group[0];
    const quantity=group.reduce((n,x)=>n+x.quantity,0);
    const {sales,paidCents,proceedsCents}=summarizeSpending(group);
    const amount=sumMoney(group,'amount'),paid=paidCents/100;
    const prices=new Map();
    for(const x of group)prices.set(x.bookUnit,(prices.get(x.bookUnit)||0)+x.quantity);
    const priceNotes=[...prices].map(([price,qty])=>currency.format(price)+' × '+qty).join('，');
    return {...group[0],id:'group-'+group[0].id,items:group,quantity,amount,paid,
      sale:sales.length?{netCents:proceedsCents}:null,
      bookUnit:averageUnitPrice(amount,quantity),paidUnit:averageUnitPrice(paid,quantity),bookAverage:true,paidAverage:true,priceNotes:'（'+priceNotes+'）',
      volumeTotal:group.every(x=>x.volumeTotal!==null)?group.reduce((sum,x)=>sum+x.volumeTotal,0):null};
  });
}
const saleNumbers=new Set(['sold_quantity','sale_amount_cny','outbound_shipping_cny','platform_fee_percent','platform_fee_cny','net_proceeds_cny']);
const descendingFirst=new Set([scoreColumn,userColumn,abvColumn,'book_unit_price_cny','paid_unit_price_cny','paid_amount_cny','amount_cny','quantity','purchased_on','whiskybase_checked_on','sale_recorded_on',...saleNumbers]);
const numericFields=new Map([['amount_cny','amount'],['paid_amount_cny','paid'],['book_unit_price_cny','bookUnit'],['paid_unit_price_cny','paidUnit'],['quantity','quantity'],['purchased_volume_ml','volumeTotal'],
  [abvColumn,'strength'],[scoreColumn,'community'],['volume_ml','specs']]);
function orderValue(record,field,ascending){
  if(field===userColumn&&!record.canRate)return null;
  if(field==='net_proceeds_cny')return record.sale?.netCents??null;
  if(numericFields.has(field)){
    const value=record[numericFields.get(field)];
    if(!Array.isArray(value))return value;
    if(!value.length)return null;
    return ascending?Math.min(...value):Math.max(...value);
  }
  const raw=(field==='name_zh' ? record.r.name_zh || record.r.name : record.r[field]).trim();
  if(raw==='')return null;
  return field===userColumn||saleNumbers.has(field)?Number(raw):raw;
}
function recordOrder(field,ascending){
  return (a,b)=>{
    const left=orderValue(a,field,ascending),right=orderValue(b,field,ascending);
    if(left===null||right===null)return Number(left===null)-Number(right===null)||a.index-b.index;
    if(field==='purchased_on'){
      const hasYear=v=>/^\d{4}-/.test(v);
      if(hasYear(left)!==hasYear(right))return hasYear(left)?-1:1;
    }
    const difference=typeof left==='number'?left-right:collator.compare(left,right);
    return (ascending?difference:-difference)||a.index-b.index;
  };
}
function sortDirectionFor(field,advance){
  if(!field)return '';
  const first=descendingFirst.has(field)?'desc':'asc';
  if(!advance || field!==$('sort').value)return first;
  if($('sort-direction').value!==first)return '';
  return first==='desc'?'asc':'desc';
}
function chooseSort(field,advance){
  applySort(field,sortDirectionFor(field,advance));
}
function applySort(field,direction){
  setChoiceValue($('sort'),direction?field:'');
  $('sort-direction').value=direction||'asc';
  changeFilter();
}
const sortButtons=document.querySelectorAll('th button[data-sort-field]');
for(const button of sortButtons)button.onclick=()=>chooseSort(button.dataset.sortField,true);
const mobilePriceSort=$('mobile-price-sort');
const mobilePriceCycle=[
  ['book_unit_price_cny','desc'],['book_unit_price_cny','asc'],
  ['paid_unit_price_cny','desc'],['paid_unit_price_cny','asc'],
  ['','asc']
];
function run(){
  const {values,error,descriptions}=ranges();
  $('range-error').hidden=!error;$('range-error').textContent=error;
  const query=$('query').value.trim(),terms=normalize(query).split(/\s+/).filter(Boolean);
  const excludeKinds=$('invert-kind').checked;
  renderFilterSummary(query,excludeKinds,descriptions);
  const vol=$('volume').value, order=$('order').value, cat=$('category').value,year=$('year').value,status=$('capacity-status').value;
  const filtered=error?[]:state.records.filter(x=>{
    if($('photo-status').value&&imageStatus(x.r)!==$('photo-status').value)return false;
    if(!categoryMatches(cat,x.category))return false;
    const matchesKind=!state.kinds.size || state.kinds.has(purchaseFilterKind(x)) || (state.kinds.has(remnantFilter)&&Boolean(x.remnant));
    if(matchesKind===excludeKinds)return false;
    if((order&&x.r.sample_order!==order)||(year&&x.year!==year)||(status&&x.r.volume_status!==status))return false;
    if(state.brands.size&&!x.brands.some(b=>state.brands.has(b)))return false;
    if((vol||values.spec)&&!x.specs.some(n=>(!vol||n===Number(vol))&&(!values.spec||inRange(n,values.spec))))return false;
    return terms.every(t=>x.search.includes(t))&&Object.entries(values).every(([key,bounds])=>{
      if(key==='spec')return true;
      if(key==='strength'||key==='community')return x[key].some(n=>inRange(n,bounds));
      if(key==='personal')return x.canRate&&x.r[userColumn]!==''&&inRange(Number(x.r[userColumn]),bounds);
      return inRange(x[key],bounds);
    });
  });
  const field=$('sort').value,ascending=$('sort-direction').value==='asc';
  $('sort-direction').disabled=!field;
  $('reset-sort').hidden=!field;
  $('sort-direction').textContent=ascending?'升序 ↑':'降序 ↓';
  const nextDirection=sortDirectionFor(field,true);
  const nextAction=nextDirection==='asc'?'切换为升序':nextDirection==='desc'?'切换为降序':'恢复账本顺序';
  $('sort-direction').title=field?nextAction:'选择排序字段';
  for(const th of resultTable.tHead.querySelectorAll('[aria-sort]'))th.removeAttribute('aria-sort');
  const activeUnit=field==='book_unit_price_cny'||field==='paid_unit_price_cny';
  mobilePriceSort.querySelector('span').textContent=activeUnit?ledgerColumnLabel(field):'单价';
  mobilePriceSort.dataset.sortField=activeUnit?field:'book_unit_price_cny';
  resultTable.dataset.unitSort=field==='book_unit_price_cny'?'book':field==='paid_unit_price_cny'?'paid':'';
  for(const button of sortButtons){
    if(button.dataset.sortField===field){
      const direction=ascending?'ascending':'descending';
      button.closest('th').setAttribute('aria-sort',direction);
      button.dataset.direction=direction;
      button.title=nextAction;
      button.setAttribute('aria-label',ledgerColumnLabel(field)+'，当前'+(ascending?'升序':'降序')+'，点击'+nextAction);
    }else{
      delete button.dataset.direction;
      button.removeAttribute('title');
      button.removeAttribute('aria-label');
    }
  }
  const step=mobilePriceCycle.findIndex(([key,direction])=>key===field&&direction===$('sort-direction').value);
  const [nextField,nextPriceDirection]=mobilePriceCycle[(step+1)%mobilePriceCycle.length];
  mobilePriceSort.onclick=()=>applySort(nextField,nextPriceDirection);
  mobilePriceSort.title=nextField?'按'+nextField+(nextPriceDirection==='desc'?'降序':'升序')+'排列':'恢复账本顺序';
  mobilePriceSort.setAttribute('aria-label',(activeUnit?ledgerColumnLabel(field)+'，当前'+(ascending?'升序':'降序')+'。':'')+mobilePriceSort.title);
  state.displayRows=groupPurchases(filtered,field);
  if(field){
    const compare=recordOrder(field,ascending);
    filtered.sort(compare);
    state.displayRows.sort(compare);
    for(const row of state.displayRows)if(row.items)row.items.sort(compare);
  }
  state.matches=filtered;
  setChoiceLabel($('brand-choice'),state.brands.size===0?'全部品牌':state.brands.size===1?brandLabel([...state.brands][0]):'已选 '+state.brands.size+' 个品牌');
  for(const btn of $('kind-options').querySelectorAll('button[data-kind]')){
    const kind=btn.dataset.kind;
    const selected=kind?state.kinds.has(kind)||(kind==='整瓶'&&state.kinds.has(remnantFilter)):!state.kinds.size;
    btn.setAttribute('aria-pressed',String(selected));
  }
  $('reset-kinds').hidden=!state.kinds.size&&!excludeKinds;
  renderSpending(filtered);
  $('count').textContent=display.format(filtered.length);
  $('brands-count').textContent=display.format(new Set(filtered.flatMap(x=>x.brands)).size);
  $('bottlings-count').textContent=display.format(new Set(filtered.flatMap(x=>x.bottlings)).size);
  $('export').disabled=$('export-scores').disabled=!filtered.length;
  $('export-all').disabled=!state.records.length; renderPage();
}
function formatCents(cents){
  return cents===null?'—':'¥'+currency.format(cents/100);
}
function proceedsLine({r,sale,id}){
  const line=node('li');
  line.dataset.saleId=id;
  const title=node('div',r.name_zh||r.name,'sale-title');
  const quantity=r.sold_quantity?r.sold_quantity+' '+r.quantity_unit:'';
  const meta=[r.sale_recorded_on,r.sale_type,quantity].filter(Boolean);
  if(meta.length)title.append(node('small',meta.join(' · ')));
  const amounts=node('dl');
  for(const [label,cents] of [
    ['成交金额',sale.grossCents],['寄出邮费',sale.shippingCents],
    ['平台手续费',sale.feeCents],['净回款',sale.netCents],
  ]){
    const pair=node('div');
    pair.append(node('dt',label),node('dd',formatCents(cents)));
    amounts.append(pair);
  }
  line.append(title,amounts);
  return line;
}
function showProceeds(open){
  $('proceeds-details').hidden=!open;
  $('toggle-proceeds').setAttribute('aria-expanded',String(open));
}
$('toggle-proceeds').onclick=()=>showProceeds($('proceeds-details').hidden);

function renderSpending(records){
  const {sales,paidCents,proceedsCents,spendingCents}=summarizeSpending(records);
  function setAmount(id,value,footerId=id){
    $(id).textContent=$('footer-'+footerId).textContent=currency.format(value);
  }
  setAmount('nominal',sumMoney(records,'amount'),'amount');
  setAmount('paid',paidCents/100);
  setAmount('proceeds',proceedsCents/100);
  setAmount('net-spending',spendingCents/100);
  $('proceeds-count').textContent=display.format(sales.length);
  $('proceeds-note').textContent=sales.length?'已扣邮费和手续费':'暂无回款';
  $('toggle-proceeds').hidden=!sales.length;
  if(!sales.length)showProceeds(false);
  $('proceeds-list').replaceChildren(...sales.map(proceedsLine));
}
function formatQuantity(x){
  if(!x.remnant)return display.format(x.quantity)+' '+x.r.quantity_unit;
  if(x.quantity===null)return '—';
  if(x.quantity>0&&x.quantity<0.005)return '<0.01 瓶';
  return bottleCount.format(x.quantity)+' 瓶';
}
function unitPriceLabel(value,average,mobileAverage=average){
  const price=node('span',value===null?'—':currency.format(value),'unit-amount');
  if(value!==null&&(average||mobileAverage)){
    const mark=node('small','(均)','average-mark');
    if(average!==mobileAverage)mark.classList.add(average?'desktop-cell':'mobile-inline');
    price.append(mark);
  }
  return price;
}
function detailsRow(x){
  const tr=node('tr',undefined,'expanded'),td=node('td');tr.id='record-details-'+x.id;td.colSpan=resultTable.tHead.rows[0].cells.length;const dl=node('dl',undefined,'facts');
  const date=x.year==='年份未记'?x.date+'（年份未记）':x.date;
  for(const [label,v,wide] of [['记录编号',x.id],['酒款 / 版本',x.r.edition],['桶号',x.r.cask_number],['瓶号',x.r.bottle_number],['品类',x.r.category],['分享瓶订单',x.r.sample_order],['购买日期',date],['购入总量',x.volumeTotal===null?'未记全':display.format(x.volumeTotal)+' mL'],['备注',x.r.notes,true]]){
    if(!v)continue;const box=node('div',undefined,wide?'wide':'');box.append(node('dt',label),node('dd',v));dl.append(box);
  }
  for(const [label,value] of [['类型',x.kind],['品牌',x.brands.join(' / ')],['数量',formatQuantity(x)],['账面单价（元）',unitPriceLabel(x.bookUnit,x.bookAverage)],['实付单价（元）',unitPriceLabel(x.paidUnit,x.paidAverage)],['账面金额（元）',currency.format(x.amount)]]){
    const box=node('div',undefined,'phone-fact'),dd=node('dd');dd.append(value);box.append(node('dt',label),dd);dl.append(box);
  }
  if(x.sale){
    const box=node('div',undefined,'net-cost');
    box.append(node('dt','本笔回款后支出'),node('dd',formatCents(Math.round(x.paid*100)-x.sale.netCents)));
    dl.append(box);
  }
  if(x.strength.length){const box=node('div');box.append(node('dt','酒精度'),node('dd',x.strength.map(n=>n+'%').join(' / ')+' · '+(x.r.abv_source||'ABV')));dl.append(box);}
  const refs=ratingLinks(x.r);
  if(refs.childNodes.length){
    const box=node('div',undefined,'wide'),dd=node('dd');
    dd.append(refs,document.createTextNode('　'+[x.r.whiskybase_match,x.r.whiskybase_checked_on].filter(Boolean).join(' · ')));
    box.append(node('dt','Whiskybase'),dd);dl.append(box);
  }
  if(x.canRate)dl.append(ratingEditor(x));
  td.append(dl);tr.append(td);return tr;
}
function originalBottleValue(label,value){
  const block=node('div',value,'bottle-reference');
  block.append(node('small',label,'purchase-caption'));
  return block;
}
function appendPurchase(fragment,x,member=false){
    const tr=node('tr',undefined,member?'purchase-line':''),name=node('td'),button=node('button',x.r.name_zh||x.r.name,'detail-button');
    const isOpen=x.items?state.openGroup===x.id:state.expanded===x.id;
    button.setAttribute('aria-expanded',String(isOpen));button.dataset.id=x.id;
    if(isOpen&&!x.items)button.setAttribute('aria-controls','record-details-'+x.id);
    tr.dataset.purchaseId=x.id;
    tr.classList.toggle('purchase-open',isOpen);
    function toggleDetails(){
      if(x.items){state.openGroup=isOpen?null:x.id;state.expanded=null;}
      else state.expanded=isOpen?null:x.id;
      renderPage();[...$('results').querySelectorAll('button')].find(b=>b.dataset.id===x.id)?.focus({preventScroll:true});
    }
    button.onclick=toggleDetails;
    tr.onclick=event=>{
      if(event.defaultPrevented||event.target.closest('button,a,input,select,textarea,label'))return;
      const selection=window.getSelection();
      if(selection?.rangeCount&&!selection.isCollapsed&&selection.getRangeAt(0).intersectsNode(tr))return;
      toggleDetails();
    };
    const photoBtn=node('button',undefined,'photo-thumb');photoBtn.type='button';
    const ps=productPhotos(x.r);
    photoBtn.setAttribute('aria-label',(x.r.name_zh||x.r.name)+' · '+imageStatus(x.r));
    if(ps.length)photoBtn.append(bottleImage(ps[0]));else{photoBtn.classList.add('photo-pending');photoBtn.textContent=imageStatus(x.r);}
    photoBtn.onclick=()=>openPhotos(x.r);
    const titleBlock=node('div');titleBlock.append(button);
    if(x.r.name_en && x.r.name_en!==button.textContent)titleBlock.append(node('span',x.r.name_en,'english'));
    const meta=node('div',undefined,'rating-meta');
    if(x.strength.length)meta.append(node('span',x.strength.map(n=>n+'%').join(' / ')));
    const refs=ratingLinks(x.r,'inline');
    if(refs.childNodes.length)meta.append(refs);
    if(['系列参考','候选条目配图'].includes(imageStatus(x.r)) && ps.length)meta.append(node('span',imageStatus(x.r)));
    const my=node('button',x.r[userColumn]===''?'个人评分':('我的 '+x.r[userColumn]),'rate-link');
    const open=state.expanded===x.id;
    my.type='button';my.dataset.rateId=x.id;
    my.setAttribute('aria-expanded',String(open));
    if(open){my.textContent='收起评分';my.setAttribute('aria-controls','record-details-'+x.id);}
    my.setAttribute('aria-label',(x.r.name_zh||x.r.name)+(open?' · 收起个人评分':' · 编辑个人评分'));
    my.onclick=()=>{
      state.expanded=open?null:x.id;
      renderPage();
      if(open){
        [...$('results').querySelectorAll('.rate-link')].find(b=>b.dataset.rateId===x.id)?.focus({preventScroll:true});
      }else $('personal-score-input').focus();
    };
    if(x.items){
      const toggle=node('button',isOpen?'收起明细':x.items.length+' 笔明细','rate-link');
      toggle.type='button';toggle.setAttribute('aria-expanded',String(isOpen));toggle.onclick=toggleDetails;
      meta.append(toggle);
    }else if(x.canRate)meta.append(my);
    if(x.sale)meta.append(badge('净回款 '+formatCents(x.sale.netCents),'proceeds'));
    titleBlock.append(meta);
    if(x.remnant){
      const original=node('div',undefined,'original-bottle');
      original.append(badge('余瓶购入','remnant'));
      titleBlock.append(original);
    }
    const card=node('div',undefined,'wine-card');card.append(photoBtn,titleBlock);name.append(card);tr.append(name);
    const wb=node('td',undefined,'num mobile-score'), wbRefs=ratingLinks(x.r,'column');
    wb.append(wbRefs.hasChildNodes()?wbRefs:'—');
    const personal=node('td',undefined,'num mobile-score');
    personal.append(x.canRate&&x.r[userColumn]?node('b',x.r[userColumn]):'—');
    tr.append(wb,personal);
    const type=node('td',undefined,'desktop-cell');
    type.append(kindTag(x.kind));tr.append(type,node('td',x.brands.join(' / '),'dim desktop-cell'));
    const specs=x.specs.map(v=>display.format(v)+' mL').join(' / ')+(x.r.volume_status==='部分已知'?' + 未知':'');
    const volume=node('td',specs||'未知','num desktop-cell');
    const bookCell=node('td',undefined,'num desktop-cell book-unit');
    const bookPrice=unitPriceLabel(x.bookUnit,x.bookAverage);
    bookCell.append(bookPrice);
    const paidCell=node('td',undefined,'num paid-unit');
    const splitPrices=x.bookUnit!==x.paidUnit||Boolean(x.remnant);
    const mobileBook=node('div',undefined,'mobile-book-unit');
    mobileBook.append(bookPrice.cloneNode(true));
    if(x.items)bookCell.append(node('span',x.priceNotes,'price-breakdown'));
    mobileBook.append(node('small','账面单价','purchase-caption'));
    const mobileSize=node('small',undefined,'mobile-size');
    if(x.remnant){
      const {originalPrice,originalSize}=x.remnant;
      if(originalPrice!==null&&originalPrice!==x.bookUnit){
        const reference=originalBottleValue('原价',currency.format(originalPrice));
        bookCell.prepend(reference);mobileBook.prepend(reference.cloneNode(true));
      }
      if(originalSize!==null){
        const size=display.format(originalSize)+' mL';
        volume.prepend(originalBottleValue('原规格',size));
        const mobileOriginalSize=node('small',undefined,'mobile-size');
        mobileOriginalSize.append(node('span','原规格','volume-caption'),size);
        mobileBook.append(mobileOriginalSize);
      }
      volume.append(node('small','入手余量','purchase-caption'));
      mobileSize.append(node('span','入手余量','volume-caption'));
    }
    if(splitPrices)paidCell.append(mobileBook);
    const mobileAverage=splitPrices||$('sort').value==='paid_unit_price_cny'?x.paidAverage:x.bookAverage;
    paidCell.append(unitPriceLabel(x.paidUnit,x.paidAverage,mobileAverage));
    if(splitPrices)paidCell.append(node('small','实付单价','mobile-size'));
    mobileSize.append(specs||'未知');
    paidCell.append(mobileSize);
    tr.append(volume,node('td',formatQuantity(x),'num desktop-cell'),bookCell,paidCell,node('td',currency.format(x.amount),'num desktop-cell'),node('td',currency.format(x.paid),'num paid'));
    fragment.append(tr);
    if(x.items&&isOpen)for(const item of x.items)appendPurchase(fragment,item,true);
    else if(!x.items&&isOpen)fragment.append(detailsRow(x));
}
function renderPage(){
  const rows=state.displayRows;
  const pageSize=$('page-size').value==='all'?Math.max(1,rows.length):Number($('page-size').value);
  state.page=Math.max(1,Math.min(state.page,Math.ceil(rows.length/pageSize)));
  const start=(state.page-1)*pageSize, end=Math.min(start+pageSize,rows.length), fragment=document.createDocumentFragment();
  for(const x of rows.slice(start,end))appendPurchase(fragment,x);
  $('results').replaceChildren(fragment);$('empty').hidden=Boolean(rows.length);
  $('showing').textContent=rows.length?'第 '+(start+1)+'–'+end+' 条，共 '+rows.length+' 条':'共 0 条';
  if(rows.length!==state.matches.length)$('showing').textContent+='（'+state.matches.length+' 笔明细）';
  $('prev').disabled=state.page===1;$('next').disabled=end>=rows.length;
}
function displayDB({columns,records},label){
  const loaded=columns.length>0;
  state.columns=columns;state.records=records;
  $('ledger').hidden=!loaded;
  $('upload-view').hidden=loaded;
  document.title=loaded?document.querySelector('#ledger h1').textContent:'上传文件';
  $('upload-error').hidden=true;$('upload-error').textContent='';
  $('empty').textContent=records.length?'没有符合条件的购买记录。':'这份 CSV 没有购买记录。';
  showProceeds(false);
  buildOptions();clearFilters();$('source').textContent=label;showNotice('');
  updateBackToTop();
}
let loadSequence=0;
let rankingFile=null;
$('rank-open').onclick=()=>{
  if(!rankingFile)return;
  const ticket=Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
  const ranking=window.open(ledgerTheme.pageUrl('ranking.html#'+ticket),'_blank');
  if(!ranking){showNotice('请允许打开排序页，或直接打开 ranking.html 并选择账本 CSV。');return;}
  const file=rankingFile;
  const edits=state.records.filter(x=>x.r[userColumn]!==x.inputScore).map(x=>[x.id,x.r[userColumn]]);
  const receive=event=>{
    if(event.source!==ranking || event.data?.rankingTicket!==ticket || !event.ports[0])return;
    if(location.protocol!=='file:' && event.origin!==location.origin)return;
    event.ports[0].postMessage({...file,edits});
    ledgerTheme.connect(event.ports[0],true);cleanup();
  };
  const cleanup=()=>{window.removeEventListener('message',receive);clearTimeout(timer);};
  window.addEventListener('message',receive);
  const timer=setTimeout(cleanup,30000);
};
$('upload').onclick=$('load').onclick=()=>$('file').click();
$('unload-db').onclick=()=>{
  ++loadSequence;
  rankingFile=null;
  if($('photo-dialog').open)$('photo-dialog').close();
  $('photo-gallery').replaceChildren();$('photo-title').textContent='';$('photo-note').textContent='';
  displayDB({columns:[],records:[]},'');
  $('upload').focus();
};
$('file').onchange=async event=>{
  const f=event.target.files[0];event.target.value='';if(!f)return;
  const seq=++loadSequence;
  try{
    const text=await f.text();
    if(seq!==loadSequence)return;
    displayDB(parseDB(text),'当前文件 · '+f.name);
    rankingFile={name:f.name,text};
    $('load').focus({preventScroll:true});
  }catch(e){
    if(seq!==loadSequence)return;
    if(state.columns.length)showNotice('载入失败。'+e.message);
    else{
      $('upload-error').textContent='无法读取这份 CSV，请重新选择文件。';
      $('upload-error').hidden=false;
    }
  }
};
const summaryColumns=['name','name_en','name_zh','brand','edition','unit_price_cny','quantity','subtotal_cny','notes',abvColumn,'abv_source',scoreColumn,'whiskybase_url','whiskybase_match','whiskybase_checked_on',userColumn];
function sumMoney(records,key){
  return records.reduce((cents,row)=>cents+Math.round(row[key]*100),0)/100;
}
function detailedReport(records){
  const columns=state.columns;
  const totals=new Map([['name','合计'],['name_zh','合计'],['amount_cny',sumMoney(records,'amount').toFixed(2)],['paid_amount_cny',sumMoney(records,'paid').toFixed(2)]]);
  return [columns,...records.map(x=>columns.map(c=>x.r[c])),columns.map(c=>totals.get(c)??'')];
}
function subtotalReport(records){
  const orderSizes=new Map(), orders=new Map(), rows=[];
  const orderOf=x=>x.kind==='分享瓶' ? x.r.sample_order.trim() : '';
  for(const x of state.records){
    const order=orderOf(x);
    if(order)orderSizes.set(order,(orderSizes.get(order)||0)+1);
  }
  const itemRow=x=>({...x.r,subtotal_cny:x.r.paid_amount_cny});
  for(const x of records){
    const order=orderOf(x);
    if(!order){rows.push(itemRow(x));continue;}
    if(!orders.has(order))orders.set(order,[]);
    orders.get(order).push(x);
  }
  for(const [order,items] of orders){
    const count=orderSizes.get(order);
    if(count===1){rows.push(itemRow(items[0]));continue;}
    const dates=unique(items.map(x=>x.year==='年份未记'?x.date+'（年份未记）':x.date));
    const note=items.length===count ? count+' 项明细。' : '筛选命中 '+items.length+' 项（全单 '+count+' 项）。';
    rows.push({name:order,name_zh:order,edition:'订单小计',subtotal_cny:sumMoney(items,'paid').toFixed(2),notes:[...dates,note].join('，')});
  }
  rows.push({name:'合计',name_zh:'合计',subtotal_cny:sumMoney(records,'paid').toFixed(2)});
  return [summaryColumns,...rows.map(row=>summaryColumns.map(column=>row[column]||''))];
}
const scoreOptions=$('score-export-options');
function filteredCsvName(prefix,suffix){
  const scope=state.exportScope.replace(/\s*\/\s*/gu,'／').replace(/[<>:"\\|?*\u0000-\u001f\u007f]/gu,'_').replace(/\s+/gu,' ').trim();
  const encoder=new TextEncoder();
  const end='-'+suffix+'.csv';
  const start=prefix+'-';
  if(encoder.encode(start+scope+end).length<=240)return start+scope+end;
  // Keep the export options, count and extension intact even with long search terms.
  let remaining=240-encoder.encode(start+'…'+end).length,shortScope='';
  for(const char of scope){
    const size=encoder.encode(char).length;
    if(size>remaining)break;
    shortScope+=char;remaining-=size;
  }
  return start+shortScope+'…'+end;
}
function scoreExportRecords(){
  const personal=scoreOptions.elements.order.value===userColumn;
  const wbOnly=$('score-export-wb-only').checked;
  return state.matches.filter(x=>(!personal||x.canRate)&&(!wbOnly||x.hasWbEntry));
}
function updateScoreExportCount(){
  const count=scoreExportRecords().length;
  $('score-export-count').textContent='当前筛选 '+state.matches.length+' 条，将导出 '+count+' 条。';
  $('score-export-save').disabled=count===0;
}
$('export-scores').onclick=()=>{
  const sort=$('sort').value;
  if(sort===scoreColumn||sort===userColumn)scoreOptions.elements.order.value=sort;
  updateScoreExportCount();
  $('score-export-dialog').showModal();
};
scoreOptions.onchange=updateScoreExportCount;
scoreOptions.onsubmit=event=>{
  if(event.submitter?.value!=='download')return;
  const records=scoreExportRecords();
  if(!records.length)return;
  const order=scoreOptions.elements.order.value;
  const columns=['name','name_en','name_zh',order];
  records.sort(recordOrder(order,false));
  const rows=records.map(x=>columns.map(column=>x.r[column]));
  const wbFilter=$('score-export-wb-only').checked?'仅有WB条目-':'';
  const suffix=wbFilter+(order===scoreColumn?'WB评分':'个人评分')+'降序-'+rows.length+'条';
  downloadCsv([columns,...rows],filteredCsvName('筛选评分',suffix));
};
const exportDialog=$('export-dialog');
function openExport(event){
  exportDialog.dataset.scope=event.currentTarget.id;
  $('export-title').textContent=event.currentTarget.textContent;
  exportDialog.showModal();
}
$('export').onclick=$('export-all').onclick=openExport;
$('export-options').onsubmit=event=>{
  const format=event.submitter?.value;
  if(format!=='summary'&&format!=='detail')return;
  const full=exportDialog.dataset.scope==='export-all';
  const records=full?state.records:state.matches;
  if(!records.length)return;
  if(format==='summary'){
    downloadCsv(subtotalReport(records),full?'Whisky.Purchases.With.Sample.Subtotals.csv':filteredCsvName('威士忌筛选结果',records.length+'条-含订单小计'));
  }else{
    downloadCsv(detailedReport(records),full?'Whisky.Database.csv':filteredCsvName('威士忌筛选结果',records.length+'条'));
  }
};
$('clear').onclick=clearFilters;$('query').oninput=changeFilter;
for(const button of document.querySelectorAll('.clear-search')){
  const input=$(button.getAttribute('aria-controls'));
  button.onclick=()=>{
    input.focus({preventScroll:true});
    input.value='';
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
}
$('invert-kind').onchange=changeFilter;
$('reset-kinds').onclick=()=>{
  clearKinds();changeFilter();
  $('kind-options').querySelector('button').focus({preventScroll:true});
};
$('sort').onchange=()=>chooseSort($('sort').value,false);
$('sort-direction').onclick=()=>chooseSort($('sort').value,true);
$('reset-sort').onclick=()=>{chooseSort('',false);$('sort').focus({preventScroll:true});};
for(const select of filterSelects)select.onchange=changeFilter;
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{state.page+=delta;state.expanded=null;renderPage();$('scroller').scrollIntoView({block:'start'});};
$('page-size').onchange=()=>{state.page=1;state.expanded=null;renderPage();$('scroller').scrollIntoView({block:'start'});};
$('toggle-filters').onclick=()=>{const open=$('filters').classList.toggle('mobile-open');$('toggle-filters').setAttribute('aria-expanded',String(open));$('toggle-filter-label').textContent=open?'收起筛选条件':'显示筛选条件';};
