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

function validScore(s){return typeof s==='string' && /^\d{1,3}(?:\.\d{1,2})?$/.test(s) && Number(s)<=100;}

function downloadCsv(rows,filename){
  const escape=v=>/[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
  const csv='\uFEFF'+rows.map(row=>row.map(escape).join(',')).join('\r\n')+'\r\n';
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
