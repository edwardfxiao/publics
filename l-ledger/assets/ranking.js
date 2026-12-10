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
  function placeByScore(entry,score){
    const {ranked,slots,scoreCol}=model;
    const old=ranked.indexOf(entry);
    if(old>=0){
      if(slots[old]===score)return old;
      ranked.splice(old,1);
      slots.splice(old,1);
    }
    const next=slots.findIndex((value,i)=>value<score||(value===score&&ranked[i].rowIndex>entry.rowIndex));
    const pos=next<0?ranked.length:next;
    entry.row[scoreCol]=(score/100).toFixed(2);
    ranked.splice(pos,0,entry);
    slots.splice(pos,0,score);
    return pos;
  }
  function bindScoreForm(form,entry,scoreButton){
    const ledger=model;
    const name=entry.name_zh||entry.name, input=form.querySelector('input');
    const clear=form.querySelector('.rank-clear');
    let finished=false;
    input.setAttribute('aria-label',name+'的个人评分');
    input.oninput=()=>input.setCustomValidity('');
    clear.onpointerdown=event=>event.preventDefault();
    clear.onclick=()=>{
      input.focus();
      input.value='';
      input.setCustomValidity('');
    };
    function cancel(focus){
      if(scoreButton){
        finished=true;
        form.remove();
        if(focus)scoreButton.focus();
      }else{
        input.value='';
        input.setCustomValidity('');
      }
    }
    function commit(focus){
      if(finished||ledger!==model||!form.isConnected)return;
      const value=input.value.trim();
      if(!value&&!focus){cancel(false);return;}
      if(!validScore(value)){
        const message='请输入 0 至 100 的评分，最多两位小数。';
        if(focus){input.setCustomValidity(message);input.reportValidity();}
        else{cancel(false);showError(Error(name+'的评分未保存。'+message));}
        return;
      }
      if(!scoreButton&&model.ranked.length>=10001){showError(Error('排名已达到 10001 条。'));return;}
      const score=Math.round(Number(value)*100);
      if(scoreButton&&score===Math.round(Number(entry.row[model.scoreCol])*100)){cancel(focus);return;}
      finished=true;
      cancelDrag();
      const old=model.ranked.indexOf(entry);
      const pos=placeByScore(entry,score);
      form.closest('li').remove();
      if(old<0){
        model.unrated.splice(model.unrated.indexOf(entry),1);
        updateCounts();
      }
      const row=rankedRow(entry,pos);
      list.insertBefore(row,list.children[pos]||null);
      const last=old<0?model.ranked.length-1:Math.max(old,pos);
      for(let i=old<0?pos:Math.min(old,pos);i<=last;i++)setRank(list.children[i],model.ranked[i],i);
      byId('rank-error').hidden=true;
      if(focus)row.querySelector('.rank-score').focus();
      say(name+'的个人评分已保存为 '+(score/100).toFixed(2)+'，第 '+(pos+1)+' 名。');
    }
    form.addEventListener('focusout',event=>{
      if(!form.contains(event.relatedTarget))commit(false);
    });
    form.onsubmit=event=>{event.preventDefault();commit(true);};
    form.onkeydown=event=>{
      if(event.key==='Escape'){event.preventDefault();cancel(true);}
    };
    if(scoreButton){
      input.value=scoreButton.textContent;
      scoreButton.before(form);
      input.focus();
      input.select();
    }else{
      form.querySelector('[type=submit]').onpointerdown=event=>event.preventDefault();
    }
  }
  function unratedRow(entry){
    const row=byId('unrated-row').content.firstElementChild.cloneNode(true);
    row.querySelector('strong').textContent=(entry.name_zh||entry.name);
    row.querySelector('.rank-name span').textContent=entry.name_zh && entry.name_en!==entry.name_zh ? entry.name_en : '';
    bindScoreForm(row.querySelector('form'),entry);
    return row;
  }
  function showError(error){
    byId('rank-error').textContent=error.message;
    byId('rank-error').hidden=false;
  }
  function setRank(row,entry,index){
    row.querySelector('.rank-number').textContent=String(index+1);
    row.querySelector('.rank-grip').setAttribute('aria-label','移动第 '+(index+1)+' 名，'+(entry.name_zh||entry.name));
  }
  function leaveScoreField(){
    const active=document.activeElement;
    if(active?.closest('.rank-field'))active.blur();
  }
  function rankedRow(entry,index){
    const row=byId('rank-row').content.firstElementChild.cloneNode(true);
    const name=entry.name_zh||entry.name;
    row.querySelector('strong').textContent=name;
    row.querySelector('.rank-name span').textContent=entry.name_zh && entry.name_en!==entry.name_zh ? entry.name_en : '';
    const scoreButton=row.querySelector('.rank-score'), value=(model.slots[index]/100).toFixed(2);
    scoreButton.textContent=value;
    scoreButton.setAttribute('aria-label','修改'+name+'的个人评分，当前 '+value+' 分');
    scoreButton.onclick=()=>{
      cancelDrag();
      leaveScoreField();
      bindScoreForm(byId('rank-edit').content.firstElementChild.cloneNode(true),entry,scoreButton);
    };
    setRank(row,entry,index);
    return row;
  }
  function render(focusIndex){
    list.replaceChildren(...model.ranked.map(rankedRow));
    if(focusIndex!==undefined){
      list.children[focusIndex].querySelector('.rank-grip').focus({preventScroll:true});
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
    // Keep a tap on another score targeted until its click opens the next editor.
    const active=document.activeElement;
    if(active?.closest('.rank-field')&&event.target.closest('.rank-score')){event.preventDefault();return;}
    const grip=event.target.closest('.rank-grip');
    if(!grip || drag || !event.isPrimary || event.button!==0)return;
    leaveScoreField();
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
    leaveScoreField();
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
