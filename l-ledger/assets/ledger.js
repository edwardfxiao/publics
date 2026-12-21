'use strict';
const $ = id => document.getElementById(id);
const display = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
const bottleCount = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const currency = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const collator = new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
const rangeNames = {paid:'实付金额', amount:'金额', bookUnit:'账面单价', paidUnit:'实付单价', spec:'单瓶 / 分杯规格', volumeTotal:'购入总量', quantity:'购买数量'};
const state={columns:[],records:[],matches:[],brands:new Set(),brandOptions:[],kinds:new Set(),tags:new Map(),tagFilter:new Set(),page:1,expanded:null};
const filterSelects=document.querySelectorAll('#filter-fields [data-choice]:not(#brand-choice)');
const choices=new Map();
let brandQuery='';
Object.assign(rangeNames,{strength:'酒精度',community:'Whiskybase 评分',personal:'个人评分'});
const imageStatus=r=>r.photo_status||'未配图';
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
function editBadge(label, kind, action, dialogId, onEdit) {
  const button = fromTemplate('edit-badge-template');
  button.classList.add(kind);
  button.dataset.testid = kind + '-badge';
  button.textContent = label;
  button.title = action;
  button.setAttribute('aria-label', action + ' · ' + label);
  button.setAttribute('aria-controls', dialogId);
  button.onclick = onEdit;
  return button;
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
let ratingSession;
const ratingDrafts = new Map();

function ratingStorageKey(record) {
  return 'whisky-ledger/rating/v1/' + record.id + '/' + record.r.name_en;
}

function showRatingDrafts() {
  $('rating-drafts').hidden = !ratingDrafts.size;
  $('rating-drafts-note').textContent = '已使用 CSV 里的评分。本机另有 ' + ratingDrafts.size + ' 条不同的评分草稿。';
}

function findRatingDrafts(records) {
  ratingDrafts.clear();
  for (const record of records) {
    if (!record.canRate) continue;
    try {
      const draft = JSON.parse(localStorage.getItem(ratingStorageKey(record)));
      if (draft?.base !== record.inputScore || draft.value === record.inputScore) continue;
      if (draft.value === '' || validScore(draft.value)) ratingDrafts.set(record, draft.value);
    } catch {}
  }
  showRatingDrafts();
}

$('apply-drafts').onclick = () => {
  const rows = [];
  for (const [record, value] of ratingDrafts) {
    record.r.personal_score = value;
    rows.push(record.r);
  }
  ratingSession.publish(rows);
  ratingDrafts.clear();
  showRatingDrafts();
  run();
};
$('ignore-drafts').onclick = () => {
  ratingDrafts.clear();
  showRatingDrafts();
};

function ratingEditor(x){
  const wrap=node('div',undefined,'score-editor wide');
  const form=node('form'),label=node('label','个人评分（百分制）'),input=fromTemplate('number-template');
  input.id='personal-score-input';label.htmlFor=input.id;input.min='0';input.max='100';input.step='0.01';
  input.placeholder='未评';input.value=x.r[userColumn];
  const save=node('button','保存评分');save.type='submit';
  const hint=node('small','评分会暂存为本机草稿。换电脑前，请导出全量 CSV。');
  form.append(label,input,save);wrap.append(form,hint);
  form.onsubmit=e=>{
    e.preventDefault();const s=input.value.trim();
    if(input.validity.badInput||(s&&!validScore(s))){input.setCustomValidity('请输入 0 至 100 的评分，最多两位小数。');input.reportValidity();return;}
    const value=s===''?'':Number(s).toFixed(2);
    x.r[userColumn]=value;
    ratingSession.publish([x.r]);
    ratingDrafts.delete(x);
    showRatingDrafts();
    const storageKey=ratingStorageKey(x);
    let persistent=true;
    try{if(value===x.inputScore)localStorage.removeItem(storageKey);else localStorage.setItem(storageKey,JSON.stringify({base:x.inputScore,value}));}catch{persistent=false;}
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
  if($('empty-only').checked)addFilter('酒瓶状态',['空瓶']);
  if(state.brands.size)addFilter('品牌',[...state.brands].map(brandLabel));
  if(state.tagFilter.size)addFilter('标签',[...state.tagFilter]);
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
  state.tagFilter.clear();
  purchaseBatch.drawFilters();
  for(const select of filterSelects)setChoiceValue(select,'');
  $('empty-only').checked=false;
  document.querySelectorAll('[data-range] input').forEach(i=>i.value='');
  $('query').value='';setChoiceValue($('sort'),'');$('sort-direction').value='asc';brandQuery='';state.brands.clear();clearKinds();
  drawBrandQuery();changeFilter();
}
function changeFilter(){state.page=1;state.expanded=null;state.openGroup=null;run();}
const scroller = $('scroller');
const resultTable = scroller.querySelector('table');
const recordControls = $('record-controls');
let scrollsHorizontally = false;
let controlsHeight = 0;
function alignTableHeader() {
  if (!scrollsHorizontally) return;
  // A horizontal scroll container anchors sticky cells to itself. Offset them by the page scroll.
  const bounds = resultTable.getBoundingClientRect();
  const maxOffset = bounds.height - resultTable.tHead.getBoundingClientRect().height;
  const offset = Math.max(0, Math.min(controlsHeight - bounds.top, maxOffset));
  resultTable.tHead.style.setProperty('--header-offset', offset + 'px');
}
function updateTableLayout() {
  // Keep subpixel heights when the page is zoomed. Rounding to offsetHeight
  // can leave a strip of the scrolling rows visible between the sticky bars.
  controlsHeight = recordControls.getBoundingClientRect().height;
  scroller.style.setProperty('--controls-height', controlsHeight + 'px');
  scrollsHorizontally = resultTable.offsetWidth > scroller.clientWidth;
  scroller.classList.toggle('table-fits', !scrollsHorizontally);
  if (scrollsHorizontally) alignTableHeader();
  else resultTable.tHead.style.removeProperty('--header-offset');
}
const tableSizeObserver = new ResizeObserver(updateTableLayout);
tableSizeObserver.observe(scroller);
tableSizeObserver.observe(resultTable);
tableSizeObserver.observe(recordControls);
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
  if (payoutFields.includes(field)) {
    if (!record.sales.length) return null;
    if (field === 'net_proceeds_cny') return record.sale.netCents;
    if (field === 'sale_recorded_on') return record.sales.map(sale => sale.fields[field]).sort().at(-1);
    if (field === 'sale_type') return record.sales.map(sale => sale.fields[field]).join(' ');
    const values = record.sales.map(sale => Number(sale.fields[field]));
    if (field === 'platform_fee_percent') return ascending ? Math.min(...values) : Math.max(...values);
    return values.reduce((sum, value) => sum + value, 0);
  }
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
function countEmptyBottles(records) {
  return records.reduce((total, record) => total + record.emptyBottles.size, 0);
}
function updateEmptyBottleCount() {
  $('empty-bottle-count').textContent = display.format(countEmptyBottles(state.matches));
}
function run(){
  const {values,error,descriptions}=ranges();
  $('range-error').hidden=!error;$('range-error').textContent=error;
  const query=$('query').value.trim(),terms=normalize(query).split(/\s+/).filter(Boolean);
  const excludeKinds=$('invert-kind').checked;
  const emptyOnly=$('empty-only').checked;
  renderFilterSummary(query,excludeKinds,descriptions);
  const vol=$('volume').value, order=$('order').value, cat=$('category').value,year=$('year').value,status=$('capacity-status').value;
  const tagGroups = [...state.tagFilter].map(name => state.tags.get(name));
  const filtered=error?[]:state.records.filter(x=>{
    if(tagGroups.length && !tagGroups.some(group => group.has(x.id)))return false;
    if(emptyOnly && !x.emptyBottles.size)return false;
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
  updateEmptyBottleCount();
  $('empty-filter-note').hidden=!emptyOnly || !filtered.length;
  $('empty').textContent = emptyOnly
    ? '当前筛选条件下没有空瓶。展开购买记录，点击「标为空瓶」即可在这里查看。'
    : state.records.length ? '没有符合条件的购买记录。' : '这份 CSV 没有购买记录。';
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
  $('export-scores').disabled=!filtered.length;
  $('export').disabled=!state.records.length;
  $('export-options').querySelector('[value="detail"]').disabled=!filtered.length;
  $('export-options').querySelector('[value="summary"]').disabled=!filtered.length;
  $('export-all').disabled=!state.records.length; renderPage();
}
function formatCents(cents){
  return cents===null?'—':'¥'+currency.format(cents/100);
}
function proceedsLine(record, sale){
  const {r,id} = record;
  const line=node('li');
  line.dataset.saleId=id;
  const title=node('div',r.name_zh||r.name,'sale-title');
  const meta=[sale.fields.sale_recorded_on, sale.fields.sale_type, ledgerBottleCode(record,sale.number)].filter(Boolean);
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
  const edit = payoutAction(record, sale.number);
  line.append(title,amounts,edit);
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
  const payouts = sales.flatMap(record => record.sales.map(sale => ({record,sale})));
  payouts.sort((a,b) => b.sale.fields.sale_recorded_on.localeCompare(a.sale.fields.sale_recorded_on));
  $('proceeds-count').textContent=display.format(payouts.length);
  $('proceeds-note').textContent=sales.length?'已扣邮费和手续费':'暂无回款';
  $('toggle-proceeds').hidden=!sales.length;
  if(!sales.length)showProceeds(false);
  $('proceeds-list').replaceChildren(...payouts.map(({record,sale}) => proceedsLine(record,sale)));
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
  td.append(dl);
  if (canTrackBottles(x)) td.append(bottleActions(x, $('empty-only').checked));
  tr.append(td);return tr;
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
    titleBlock.append(meta);

    const badges = node('div', undefined, 'purchase-badges');
    badges.dataset.testid = 'purchase-badges';
    if($('empty-only').checked){
      const count = x.items ? countEmptyBottles(x.items) : x.emptyBottles.size;
      const tag = badge('空瓶 ' + count + ' 瓶');
      tag.dataset.testid = 'empty-bottle-badge';
      badges.append(tag);
    }
    if (x.sale) {
      badges.append(editBadge('净回款 ' + formatCents(x.sale.netCents), 'proceeds',
        '编辑回款', 'payout-dialog', () => payoutEditor.editSales(x.items ?? [x])));
    }
    const releases = x.items ? x.items.flatMap(item => item.bottlings) : x.bottlings;
    const saved = new Set(releases.filter(release => release.repurchase));
    if (saved.size) {
      const target = releases[0].targetCents;
      let label = '值得回购';
      if (new Set(releases).size > 1) label += ' ' + saved.size + ' 款';
      else if (target !== null) label += ' · 目标价 ' + formatCents(target);
      badges.append(editBadge(label, 'repurchase', '编辑回购目标价', 'repurchase-dialog',
        () => repurchaseList.edit(saved)));
    }
    if (x.remnant) badges.append(badge('余瓶购入', 'remnant'));
    purchaseBatch.appendBadges(badges, x);
    if (badges.childElementCount) titleBlock.append(badges);

    const card=node('div',undefined,'wine-card');card.append(photoBtn,titleBlock);name.append(card);tr.append(purchaseBatch.selectionCell(x),name);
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
  purchaseBatch.startPage();
  const rows=state.displayRows;
  const pageSize=$('page-size').value==='all'?Math.max(1,rows.length):Number($('page-size').value);
  state.page=Math.max(1,Math.min(state.page,Math.ceil(rows.length/pageSize)));
  const start=(state.page-1)*pageSize, end=Math.min(start+pageSize,rows.length), fragment=document.createDocumentFragment();
  for(const x of rows.slice(start,end))appendPurchase(fragment,x);
  $('results').replaceChildren(fragment);$('empty').hidden=Boolean(rows.length);
  $('showing').textContent=rows.length?'第 '+(start+1)+'–'+end+' 条，共 '+rows.length+' 条':'共 0 条';
  if(rows.length!==state.matches.length)$('showing').textContent+='（'+state.matches.length+' 笔明细）';
  $('prev').disabled=state.page===1;$('next').disabled=end>=rows.length;
  purchaseBatch.update();
}
function displayDB({columns,records,tags = new Map()},label){
  const loaded=columns.length>0;
  if ($('payout-dialog').open) $('payout-dialog').close();
  markLedgerChangesExported();
  $('new-payout').disabled = !records.some(canRegisterPayout);
  ratingSession?.close();
  ratingSession = createRatingSession(records, rows => {
    for (const record of ratingDrafts.keys()) {
      if (rows.includes(record.r)) ratingDrafts.delete(record);
    }
    showRatingDrafts();
    run();
  },tags);
  findRatingDrafts(records);
  repurchaseList.reset(records);
  purchaseBatch.reset();
  state.tags=tags;
  state.columns=columns;state.records=records;
  $('ledger').hidden=!loaded;
  $('upload-view').hidden=loaded;
  document.title=loaded?document.querySelector('#ledger h1').textContent:'上传文件';
  $('upload-error').hidden=true;$('upload-error').textContent='';
  showProceeds(false);
  buildOptions();clearFilters();$('source').textContent=label;showNotice('');
  updateBackToTop();
}
let loadSequence=0;
let rankingFileName = '';
window.addEventListener('pagehide', event => {
  if (!event.persisted) ratingSession?.close();
});
$('rank-open').onclick=()=>{
  if(!rankingFileName)return;
  const ticket=Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
  const ranking=window.open(ledgerTheme.pageUrl('ranking.html#'+ticket),'_blank');
  if(!ranking){showNotice('请允许打开排序页，或直接打开 ranking.html 并选择账本 CSV。');return;}
  const session = ratingSession;
  const receive=event=>{
    if(event.source!==ranking || event.data?.rankingTicket!==ticket || !event.ports[0])return;
    if(location.protocol!=='file:' && event.origin!==location.origin)return;
    if (session !== ratingSession) { cleanup(); return; }
    const scores = new MessageChannel();
    session.connect(scores.port1);
    event.ports[0].postMessage({
      name: rankingFileName,
      text: ledgerCsvText(databaseRows(state)),
      scores: scores.port2,
    }, [scores.port2]);
    ledgerTheme.connect(event.ports[0],true);cleanup();
  };
  const cleanup=()=>{window.removeEventListener('message',receive);clearTimeout(timer);};
  window.addEventListener('message',receive);
  const timer=setTimeout(cleanup,30000);
};
$('upload').onclick=$('load').onclick=()=>$('file').click();
$('unload-db').onclick=()=>beforeReplacingLedger(()=>{
  ++loadSequence;
  rankingFileName='';
  if($('photo-dialog').open)$('photo-dialog').close();
  $('photo-gallery').replaceChildren();$('photo-title').textContent='';$('photo-note').textContent='';
  displayDB({columns:[],records:[]},'');
  $('upload').focus();
});
$('file').onchange=async event=>{
  const f=event.target.files[0];event.target.value='';if(!f)return;
  const seq=++loadSequence;
  try{
    const text=await f.text();
    if(seq!==loadSequence)return;
    const database = parseDB(text);
    beforeReplacingLedger(() => {
      if (seq !== loadSequence) return;
      displayDB(database,'当前文件 · '+f.name);
      rankingFileName=f.name;
      $('load').focus({preventScroll:true});
    });
  }catch(e){
    if(seq!==loadSequence)return;
    if(state.columns.length)showNotice('载入失败。'+e.message);
    else{
      $('upload-error').textContent='载入失败。'+e.message;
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
  return [...databaseRows({records}, {includeRepurchases:false}),columns.map(c=>totals.get(c)??'')];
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
  const end='-'+csvFileName(suffix);
  const start=prefix+'-';
  if(encoder.encode(start+scope+end).length<=240)return start+scope+end;
  // Keep the export options, count and timestamp intact even with long search terms.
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
$('export-all').onclick = () => {
  downloadDatabase(state);
  markLedgerChangesExported();
};
$('export').onclick = () => $('export-dialog').showModal();
$('export-options').onsubmit = event => {
  const format = event.submitter?.value;
  if (format === 'all-summary') {
    downloadCsv(subtotalReport(state.records), csvFileName('Whisky.Purchases.With.Sample.Subtotals'));
    return;
  }
  const records = state.matches;
  if (!records.length) return;
  if (format === 'summary') {
    downloadCsv(subtotalReport(records), filteredCsvName('威士忌筛选结果', records.length + '条-含订单小计'));
  } else if (format === 'detail') {
    downloadCsv(detailedReport(records), filteredCsvName('威士忌筛选结果', records.length + '条'));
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
$('empty-only').onchange=changeFilter;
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
