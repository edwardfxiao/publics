'use strict';
(() => {
  const byId=id=>document.getElementById(id);
  const list=byId('rank-list'), picker=byId('rank-file'), exportButton=byId('rank-export');
  let model=null, drag=null, revision=0;
  const say=message=>{byId('rank-status').textContent=message;};

  function readLedger(text,edits=[]) {
    const rows=parseCSV(text), header=rows[0]||[], column=key=>header.indexOf(key);
    if(new Set(header).size!==header.length)throw Error('表头中有重复列名。');
    for(const key of ['记录编号','中文酒名','英文酒名','购买类型']){
      if(column(key)<0)throw Error('账本缺少「'+key+'」列。');
    }
    if(column('个人评分')<0){
      header.push('个人评分');
      for(const row of rows.slice(1))row.push('');
    }
    const scoreCol=column('个人评分'), pending=new Map(edits), seen=new Set(), ranked=[];
    for(let i=1;i<rows.length;i++){
      const row=rows[i], id=row[column('记录编号')], zh=row[column('中文酒名')], kind=row[column('购买类型')];
      if(row.length!==header.length)throw Error('第 '+(i+1)+' 行的列数与表头不符。');
      if(i===rows.length-1 && !id && zh==='合计' && !kind)continue;
      if(!id.trim() || seen.has(id))throw Error('第 '+(i+1)+' 行的记录编号为空或重复。');
      seen.add(id);
      if(pending.has(id))row[scoreCol]=pending.get(id);
      const raw=row[scoreCol].trim();
      if(kind!=='整瓶' || raw==='')continue;
      if(!validScore(raw))throw Error(id+' 的个人评分须为 0 至 100，最多两位小数。');
      ranked.push({row,zh,en:row[column('英文酒名')],cents:Math.round(Number(raw)*100)});
    }
    ranked.sort((a,b)=>b.cents-a.cents);
    if(ranked.length>10001)throw Error('百分制保留两位小数，最多可排列 10001 条不同名次。');
    return {rows,scoreCol,ranked,slots:ranked.map(x=>x.cents)};
  }

  function openFile(text,name,edits) {
    const next=readLedger(text,edits);
    cancelDrag();
    model=next;
    byId('rank-error').hidden=true;
    byId('rank-source').textContent=name+' · '+(model.ranked.length?model.ranked.length+' 条已评分整瓶记录':'暂无已评分的整瓶记录');
    byId('rank-panel').hidden=!model.ranked.length;
    exportButton.disabled=!model.ranked.length;
    render();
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
      row.querySelector('strong').textContent=entry.zh;
      row.querySelector('.rank-name span').textContent=entry.en;
      row.querySelector('.rank-score').textContent=(model.slots[index]/100).toFixed(2);
      row.querySelector('button').setAttribute('aria-label','移动第 '+(index+1)+' 名，'+entry.zh);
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
    say(entry.zh+'移至第 '+(to+1)+' 名，'+(slots[to]/100).toFixed(2)+' 分。');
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
      channel.port1.close();
      if(revision)return;
      try{openFile(event.data.text,event.data.name,event.data.edits);}
      catch(error){showError(error);}
    };
    window.opener.postMessage({rankingTicket:ticket},location.protocol==='file:'?'*':location.origin,[channel.port2]);
    document.querySelector('.rank-back').onclick=event=>{event.preventDefault();window.close();};
    history.replaceState(null,'',location.pathname+location.search);
  }
})();
