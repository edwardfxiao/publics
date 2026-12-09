'use strict';
(() => {
  const byId=id=>document.getElementById(id);
  const list=byId('rank-list'), picker=byId('rank-file'), exportButton=byId('rank-export');
  let model=null, drag=null, revision=0;
  const say=message=>{byId('rank-status').textContent=message;};

  function readLedger(text,edits=[]) {
    const rows=parseLedgerRows(text), header=rows[0]||[], column=key=>header.indexOf(key);
    if(new Set(header).size!==header.length)throw Error('表头中有重复列名。');
    for(const key of ['record_id','name','name_en','name_zh','purchase_type']){
      if(column(key)<0)throw Error('账本缺少「'+ledgerColumnLabel(key)+'」列。');
    }
    if(column('personal_score')<0){
      header.push('personal_score');
      for(const row of rows.slice(1))row.push('');
    }
    const scoreCol=column('personal_score'), pending=new Map(edits), seen=new Set(), ranked=[], unrated=[];
    for(let i=1;i<rows.length;i++){
      const row=rows[i], id=row[column('record_id')], zh=row[column('name_zh')], kind=row[column('purchase_type')];
      if(row.length!==header.length)throw Error('第 '+(i+1)+' 行的列数与表头不符。');
      if(i===rows.length-1 && !id && zh==='合计' && !kind)continue;
      if(!id.trim() || seen.has(id))throw Error('第 '+(i+1)+' 行的记录编号为空或重复。');
      seen.add(id);
      const record=Object.fromEntries(header.map((key,index)=>[key,row[index]]));
      if(!isPersonalRatingCategory(drinkCategory(record)))continue;
      if(pending.has(id))row[scoreCol]=pending.get(id);
      if(!['整瓶','余瓶','整瓶（余瓶）'].includes(kind.trim()))continue;
      const raw=row[scoreCol].trim();
      const entry={row,name:row[column('name')],name_zh:zh,name_en:row[column('name_en')],rowIndex:i};
      if(!raw)unrated.push(entry);
      else {
        if(!validScore(raw))throw Error(id+' 的个人评分须为 0 至 100，最多两位小数。');
        ranked.push(entry);
      }
    }
    const cents=entry=>Math.round(Number(entry.row[scoreCol])*100);
    ranked.sort((a,b)=>cents(b)-cents(a));
    if(ranked.length>10001)throw Error('百分制保留两位小数，最多可排列 10001 条不同名次。');
    return {rows,scoreCol,ranked,unrated,slots:ranked.map(cents)};
  }

  function openFile(text,name,edits) {
    const next=readLedger(text,edits);
    cancelDrag();
    model=next;
    model.name=name;
    byId('rank-error').hidden=true;
    byId('unrated-list').replaceChildren(...model.unrated.map(unratedRow));
    updateCounts();
    render();
  }
  function updateCounts(){
    byId('rank-source').textContent=model.name+' · '+model.ranked.length+' 条已评分 · '+model.unrated.length+' 条待评分';
    byId('unrated-panel').hidden=!model.unrated.length;
    byId('rank-panel').hidden=!model.ranked.length;
    exportButton.disabled=!model.ranked.length&&!model.unrated.length;
  }
  function unratedRow(entry){
    const row=byId('unrated-row').content.firstElementChild.cloneNode(true);
    row.querySelector('strong').textContent=(entry.name_zh||entry.name);
    row.querySelector('.rank-name span').textContent=entry.name_zh && entry.name_en!==entry.name_zh ? entry.name_en : '';
    const input=row.querySelector('input');
    input.setAttribute('aria-label',(entry.name_zh||entry.name)+'的个人评分');
    input.oninput=()=>input.setCustomValidity('');
    row.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      if(!validScore(input.value)){
        input.setCustomValidity('请输入 0 至 100 的评分，最多两位小数。');input.reportValidity();return;
      }
      if(model.ranked.length>=10001){showError(Error('排名已达到 10001 条。'));return;}
      const score=Math.round(input.valueAsNumber*100);
      const next=model.slots.findIndex((s,i)=>s<score||(s===score&&model.ranked[i].rowIndex>entry.rowIndex));
      const pos=next<0?model.ranked.length:next;
      cancelDrag();
      entry.row[model.scoreCol]=(score/100).toFixed(2);
      model.unrated.splice(model.unrated.indexOf(entry),1);
      model.ranked.splice(pos,0,entry);
      model.slots.splice(pos,0,score);
      row.remove();updateCounts();render(pos);
      say((entry.name_zh||entry.name)+'已加入排名，第 '+(pos+1)+' 名。');
    };
    return row;
  }
  function showError(error){
    byId('rank-error').textContent=error.message;
    byId('rank-error').hidden=false;
  }
  function render(focusIndex){
    const content=document.createDocumentFragment();
    model.ranked.forEach((entry,index)=>{
      const row=byId('rank-row').content.firstElementChild.cloneNode(true);
      row.querySelector('.rank-number').textContent=String(index+1);
      row.querySelector('strong').textContent=(entry.name_zh||entry.name);
      row.querySelector('.rank-name span').textContent=entry.name_zh && entry.name_en!==entry.name_zh ? entry.name_en : '';
      row.querySelector('.rank-score').textContent=(model.slots[index]/100).toFixed(2);
      row.querySelector('button').setAttribute('aria-label','移动第 '+(index+1)+' 名，'+(entry.name_zh||entry.name));
      content.append(row);
    });
    list.replaceChildren(content);
    if(focusIndex!==undefined){
      list.children[focusIndex].querySelector('button').focus({preventScroll:true});
      list.children[focusIndex].scrollIntoView({block:'nearest',behavior:'instant'});
    }
  }
  function move(from,to,keyboard=false){
    if(from===to)return;
    const {ranked,slots,scoreCol}=model;
    const [entry]=ranked.splice(from,1);
    ranked.splice(to,0,entry);
    // Imported ties need distinct positions to survive a CSV export and re-import.
    let ceiling=10000;
    ranked.forEach((item,i)=>{
      slots[i]=Math.min(ceiling,Math.max(ranked.length-1-i,slots[i]));
      ceiling=slots[i]-1;
      if(Math.round(Number(item.row[scoreCol])*100)!==slots[i])item.row[scoreCol]=(slots[i]/100).toFixed(2);
    });
    render(keyboard?to:undefined);
    say((entry.name_zh||entry.name)+'移至第 '+(to+1)+' 名，'+(slots[to]/100).toFixed(2)+' 分。');
  }
  list.addEventListener('keydown',event=>{
    if(event.key==='Escape' && drag){cancelDrag();return;}
    const grip=event.target.closest('.rank-grip');
    if(!grip || !['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();
    cancelDrag();
    const from=Array.prototype.indexOf.call(list.children,grip.closest('li')), last=model.ranked.length-1;
    const to={ArrowUp:Math.max(0,from-1),ArrowDown:Math.min(last,from+1),Home:0,End:last}[event.key];
    move(from,to,true);
  });

  function markDrop(){
    const d=drag;
    const index=d.others.findIndex(el=>{
      const box=el.getBoundingClientRect();
      return d.y<box.top+box.height/2;
    });
    d.to=index<0?d.others.length:index;
    d.mark?.classList.remove('insert-before','insert-after');
    d.mark=null;
    if(d.to!==d.from){
      d.mark=index<0?d.others.at(-1):d.others[index];
      d.mark?.classList.add(index<0?'insert-after':'insert-before');
    }
  }
  function scrollEdge(){
    const d=drag;
    if(!d || !d.started)return;
    d.frame=0;
    const band=64, bottom=window.innerHeight-d.y;
    const speed=d.y<band?-Math.ceil((band-d.y)/4):bottom<band?Math.ceil((band-bottom)/4):0;
    if(!speed)return;
    const previous=window.scrollY;
    window.scrollBy(0,Math.max(-24,Math.min(24,speed)));
    if(window.scrollY!==previous){markDrop();d.frame=requestAnimationFrame(scrollEdge);}
  }
  function cancelDrag(){
    if(!drag)return;
    const d=drag;drag=null;
    cancelAnimationFrame(d.frame);
    d.row.classList.remove('dragging');
    d.mark?.classList.remove('insert-before','insert-after');
    if(d.grip.hasPointerCapture(d.id))d.grip.releasePointerCapture(d.id);
  }
  list.addEventListener('pointerdown',event=>{
    const grip=event.target.closest('.rank-grip');
    if(!grip || drag || !event.isPrimary || event.button!==0)return;
    const row=grip.closest('li'), all=Array.from(list.children), from=all.indexOf(row);
    if(all.length<2)return;
    grip.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,grip,row,others:all.filter(el=>el!==row),from,to:from,startY:event.clientY,y:event.clientY,frame:0,started:false,mark:null};
  });
  list.addEventListener('pointermove',event=>{
    if(!drag || event.pointerId!==drag.id)return;
    drag.y=event.clientY;
    if(!drag.started && Math.abs(drag.y-drag.startY)<4)return;
    drag.started=true;drag.row.classList.add('dragging');
    markDrop();
    if(!drag.frame)drag.frame=requestAnimationFrame(scrollEdge);
  });
  list.addEventListener('pointerup',event=>{
    if(!drag || event.pointerId!==drag.id)return;
    drag.y=event.clientY;
    if(drag.started)markDrop();
    const {from,to,started}=drag;
    cancelDrag();if(started)move(from,to);
  });
  for(const type of ['pointercancel','lostpointercapture']){
    list.addEventListener(type,event=>{if(drag?.id===event.pointerId)cancelDrag();});
  }
  window.addEventListener('blur',cancelDrag);
  byId('rank-load').onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];picker.value='';if(!file)return;
    const current=++revision;
    try{const text=await file.text();if(current===revision)openFile(text,file.name);}
    catch(error){if(current===revision)showError(error);}
  };
  exportButton.onclick=()=>{
    const now=new Date();
    const pad=value=>String(value).padStart(2,'0');
    const date=String(now.getFullYear())+pad(now.getMonth()+1)+pad(now.getDate());
    const time=pad(now.getHours())+pad(now.getMinutes());
    downloadCsv(model.rows,'Whisky.Database.'+date+'-'+time+'.csv');
    say('已导出完整账本。');
  };

  // A dedicated channel transfers the active ledger once. Direct opens use the file picker.
  const ticket=location.hash.slice(1);
  if(window.opener && /^[a-f0-9]{32}$/.test(ticket)){
    const channel=new MessageChannel();
    channel.port1.onmessage=event=>{
      ledgerTheme.connect(channel.port1);
      if(revision)return;
      try{openFile(event.data.text,event.data.name,event.data.edits);}
      catch(error){showError(error);}
    };
    window.opener.postMessage({rankingTicket:ticket},location.protocol==='file:'?'*':location.origin,[channel.port2]);
    document.querySelector('.rank-back').onclick=event=>{event.preventDefault();window.close();};
    history.replaceState(null,'',location.pathname+location.search);
  }
})();
