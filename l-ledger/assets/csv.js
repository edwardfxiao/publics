'use strict';
function parseCSV(text) {
  text=text.replace(/^\uFEFF/,'');
  const all=[]; let row=[], value='', quoted=false, closed=false;
  function field(){row.push(value);value='';closed=false;}
  function line(){field();if(row.some(v=>v!=='')) all.push(row);row=[];}
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c!=='"') value+=c;
      else if(text[i+1]==='"'){value+='"';i++;}
      else {quoted=false;closed=true;}
    } else if(c===',') field();
    else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;line();}
    else if(c==='"'&&!closed&&value==='')quoted=true;
    else if(closed||c==='"') throw Error('引号格式有误，位于第 '+(all.length+1)+' 行记录附近。');
    else value+=c;
  }
  if(quoted) throw Error('有一处字段引号未闭合。');
  if(row.length||value!==''||closed)line();
  return all;
}

// Stable CSV/database keys, with labels used by the UI and older exports.
const ledgerColumnLabels = {
  record_id: '记录编号',
  name: '默认酒名',
  name_en: '英文酒名',
  name_zh: '中文酒名',
  brand: '品牌',
  related_brands: '涉及品牌',
  edition: '酒款 / 版本',
  abv_percent: '酒精度(%vol)',
  abv_source: '酒精度依据',
  whiskybase_score: 'Whiskybase评分',
  whiskybase_url: 'Whiskybase链接',
  whiskybase_match: 'Whiskybase匹配',
  whiskybase_checked_on: 'Whiskybase查阅日期',
  personal_score: '个人评分',
  purchase_type: '购买类型',
  category: '品类',
  unit_price_cny: '单价',
  quantity: '数量',
  quantity_unit: '数量单位',
  amount_cny: '金额',
  paid_amount_cny: '实付金额',
  volume_ml: '规格容量(mL)',
  volume_status: '容量状态',
  purchased_volume_ml: '购入总量(mL)',
  sample_order: '分享瓶订单',
  purchased_on: '购买日期',
  notes: '备注',
  cask_number: '桶号',
  bottle_number: '瓶号',
  photo_status: '瓶图状态',
  photo_names: '瓶图酒款',
  photo_files: '瓶图文件',
  photo_notes: '瓶图说明',
  book_unit_price_cny: '账面单价',
  paid_unit_price_cny: '实付单价',
  original_volume_ml: '原规格(mL)',
  original_price_cny: '原价',
  photo_source: '瓶图来源',
  photo_url: '瓶图网址',
  reference_entry: '参考条目',
  subtotal_cny: '小计',
  sale_recorded_on: '回款记账日期',
  sale_type: '出售类型',
  sold_quantity: '售出数量',
  sale_amount_cny: '成交金额',
  outbound_shipping_cny: '寄出邮费',
  platform_fee_percent: '平台费率（%）',
  platform_fee_cny: '平台手续费',
  net_proceeds_cny: '净回款',
};
const legacyLedgerColumns = new Map(Object.entries(ledgerColumnLabels).map(([key,label]) => [label,key]));

function ledgerColumnLabel(key) {
  return Object.hasOwn(ledgerColumnLabels,key) ? ledgerColumnLabels[key] : key;
}

function parseLedgerRows(text) {
  const rows=parseCSV(text);
  if(!rows.length)return rows;
  const [header,...data]=rows;
  const columns=header.map(key=>legacyLedgerColumns.get(key) ?? key);
  if(new Set(columns).size!==columns.length)throw Error('表头含有重复列名。');
  const names=['name','name_en','name_zh'];
  const first=columns.findIndex(key=>names.includes(key));
  if(first<0)return [columns,...data];
  const others=columns.map((key,index)=>names.includes(key)?-1:index).filter(index=>index>=0);
  const normalized=others.map(i=>columns[i]);
  normalized.splice(first,0,...names);
  const [primary,en,zh]=names.map(key=>columns.indexOf(key));
  return [normalized,...data.map((row,index)=>{
    if(row.length!==header.length)throw Error('第 '+(index+2)+' 行的列数与表头不符。');
    const original=row[primary] ?? '';
    let english=row[en] ?? '', chinese=row[zh] ?? '';
    if(!english && !chinese){
      if(/\p{Script=Han}/u.test(original))chinese=original;
      else english=original;
    }
    const result=others.map(i=>row[i]);
    result.splice(first,0,english||chinese,english,chinese);
    return result;
  })];
}

function validScore(s){return typeof s==='string' && /^\d{1,3}(?:\.\d{1,2})?$/.test(s) && Number(s)<=100;}

function ledgerCsvText(rows){
  const escape=v=>/[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
  return '\uFEFF'+rows.map(row=>row.map(escape).join(',')).join('\r\n')+'\r\n';
}

function downloadCsv(rows,filename){
  const url=URL.createObjectURL(new Blob([ledgerCsvText(rows)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
