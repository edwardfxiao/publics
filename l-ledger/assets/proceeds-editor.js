'use strict';

// Bottle numbers are positions within the purchase, independent of sorting,
// filters and the manufacturer's optional printed bottle number.
function canRegisterPayout(record) {
  return (record.kind === '整瓶' || record.remnant || record.sales.length > 0) &&
    bottleCountFor(record) > 0;
}

function payoutAction(record, number) {
  const edit = fromTemplate('payout-action-template');
  const sale = record.sales.find(entry => entry.number === number);
  const label = sale ? '编辑回款' : '记回款';
  edit.querySelector('span').textContent = label;
  edit.dataset.bottleCode = ledgerBottleCode(record,number);
  edit.setAttribute('aria-label',label + ' · ' + edit.dataset.bottleCode);
  edit.onclick = () => payoutEditor.open(record,number);
  return edit;
}

function bottleActions(record) {
  const section = node('section', undefined, 'bottle-actions');
  const title = node('h3', '酒瓶与回款');
  const count = bottleCountFor(record);
  title.append(node('small', '已回款 ' + record.sales.length + ' / ' + count));
  section.append(title);
  for (let number = 1; number <= count; number++) {
    const sale = record.sales.find(entry => entry.number === number);
    const item = node('div');
    const status = sale ? [sale.fields.sale_recorded_on, sale.fields.sale_type, formatCents(sale.netCents)].join(' · ') : '未售';
    item.append(node('b',ledgerBottleCode(record,number)), node('small',status), payoutAction(record,number));
    section.append(item);
  }
  return section;
}

const payoutEditor = (() => {
  const dialog = $('payout-dialog'), picker = $('bottle-picker'), form = $('payout-form');
  const search = $('bottle-search'), results = $('bottle-results');
  const filters = [...picker.querySelectorAll('[data-state-filter]')];
  const controls = Object.fromEntries(['gross','shipping','rate','date'].map(key => [key,$('payout-'+key)]));
  let selected, status, options, confirming;

  function bottleInfo(record,number) {
    const {r} = record;
    const photo = node('span', undefined, 'photo-thumb');
    const cover = productPhotos(r)[0];
    if (cover) photo.append(bottleImage(cover));
    else photo.append(node('small','未配图','photo-pending'));
    const info = node('span',undefined,'bottle-info');
    info.append(node('strong',r.name_zh || r.name));
    if (r.name_en && r.name_en !== r.name_zh) info.append(node('small',r.name_en));
    const unitCost = Number(r.paid_amount_cny) / bottleCountFor(record);
    const meta = [
      ledgerBottleCode(record,number),
      record.remnant ? '余瓶购入' : '',
      r.volume_ml ? r.volume_ml+' mL' : '',
      (bottleCountFor(record)>1 ? '均价 ' : '实付 ') + formatCents(Math.round(unitCost*100)),
      r.purchased_on,
    ];
    info.append(node('small',meta.filter(Boolean).join(' · ')));
    return [photo,info];
  }

  function renderOptions() {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    const matched = options.filter(item => terms.every(term => item.search.includes(term)));
    const sold = matched.filter(item => item.sold).length;
    const counts = {all:matched.length, sold, available:matched.length-sold};
    for (const button of filters) {
      const key = button.dataset.stateFilter;
      button.setAttribute('aria-pressed',String(key === status));
      button.querySelector('span').textContent = counts[key];
    }
    const fragment = document.createDocumentFragment();
    for (const item of matched) {
      if (status !== 'all' && item.sold !== (status === 'sold')) continue;
      const button = fromTemplate('bottle-option-template');
      button.dataset.bottleCode = item.code;
      button.dataset.sold = String(item.sold);
      button.prepend(...bottleInfo(item.record,item.number),node('span',item.sold?'已回款':'未售','bottle-state'));
      button.onclick = () => open(item.record,item.number,true);
      fragment.append(button);
    }
    if (!fragment.childNodes.length) fragment.append(node('p','没有符合条件的酒瓶','empty'));
    results.replaceChildren(fragment);
    results.scrollTop = 0;
  }

  function showPicker(reset) {
    if (reset) {
      options = [];
      for (const record of state.records.filter(canRegisterPayout)) {
        const wb = links(record.r.whiskybase_url).map(url => url.match(/whisky\/(?:WB)?(\d+)/i)?.[1]).filter(Boolean);
        for (let number = 1; number <= bottleCountFor(record); number++) {
          const code = ledgerBottleCode(record,number);
          options.push({record,number,code,sold:record.sales.some(entry => entry.number === number),
            search:normalize([record.r.name,record.r.name_en,record.r.name_zh,record.r.brand,code,record.r.bottle_number,...wb.map(id=>'WB'+id)].join(' '))});
        }
      }
      search.value = '';
      status = 'all';
      renderOptions();
    }
    $('payout-title').textContent = '酒瓶库 · 选择回款酒瓶';
    $('payout-back').hidden = form.hidden = true;
    picker.hidden = false;
    if (!dialog.open) dialog.showModal();
    if (reset) search.focus();
    else [...results.children].find(button => button.dataset.bottleCode === selected.code)?.focus();
  }

  function clearError() {
    for (const input of Object.values(controls)) input.removeAttribute('aria-invalid');
    $('payout-error').hidden = true;
  }

  function preview(submit = false) {
    clearError();
    const inputs = Object.fromEntries(Object.entries(controls).map(([key,input]) => [key,input.value.trim()]));
    for (const preset of form.querySelectorAll('[data-rate]')) {
      preset.setAttribute('aria-pressed',String(inputs.rate !== '' && Number(inputs.rate) === Number(preset.dataset.rate)));
    }
    try {
      const payout = calculatePayout({...inputs, type:form.elements.sale_type.value});
      const {record, previous} = selected;
      const otherNet = (record.sale?.netCents ?? 0) - (previous?.netCents ?? 0);
      $('payout-net').textContent = formatCents(payout.netCents);
      $('payout-fee').textContent = formatCents(payout.feeCents);
      $('payout-balance').textContent = formatCents(Math.round(record.paid*100) - otherNet - payout.netCents);
      return payout;
    } catch (error) {
      $('payout-net').textContent = $('payout-balance').textContent = $('payout-fee').textContent = '—';
      if (!submit && !inputs.gross) return;
      $('payout-error').textContent = error.message;
      $('payout-error').hidden = false;
      const input = controls[error.field];
      input?.setAttribute('aria-invalid','true');
      if (submit) input?.focus();
    }
  }

  function confirmRemoval(active) {
    confirming = active;
    $('payout-confirm-note').hidden = $('payout-confirm').hidden = !active;
    $('payout-remove').hidden = active || !selected.previous;
    $('payout-save').hidden = active;
    $('payout-cancel').textContent = active ? '返回' : '取消';
    form.querySelector('.payout-body').inert = active;
    if (active) {
      clearError();
      $('payout-confirm-note').textContent = '删除 ' + selected.code + ' 的 ' + formatCents(selected.previous.netCents) + ' 回款？购买记录会保留。';
      $('payout-cancel').focus();
    }
  }

  function open(record, number, fromPicker = false) {
    const previous = record.sales.find(entry => entry.number === number);
    const values = previous?.fields;
    selected = {record, number, previous, code:ledgerBottleCode(record,number)};
    $('payout-title').textContent = previous ? '编辑回款' : '登记回款';
    $('payout-back').hidden = !fromPicker;
    $('payout-bottle').replaceChildren(...bottleInfo(record,number));
    picker.hidden = true;
    form.hidden = false;
    form.elements.sale_type.value = values?.sale_type || '残瓶出售';
    if (!form.elements.sale_type.value) form.elements.sale_type.value = '其他';
    controls.date.value = values?.sale_recorded_on || localSaleDate();
    controls.gross.value = values?.sale_amount_cny || '';
    controls.shipping.value = values?.outbound_shipping_cny || '';
    controls.rate.value = values?.platform_fee_percent || '0.6';
    confirmRemoval(false);
    preview();
    if (!dialog.open) dialog.showModal();
    form.querySelector('.payout-body').scrollTop = 0;
    controls.gross.focus({preventScroll:true});
    controls.gross.select();
  }

  function commit(payout) {
    const {record, number, code, previous} = selected;
    if (!dialog.open || !state.records.includes(record)) return;
    setBottlePayout(record, number, payout?.fields);
    ratingSession.publishPayout(record, number);
    dialog.close();
    run();
    const message = payout ? (previous?'已更新':'已登记') + '净回款 ' + formatCents(payout.netCents) : '已删除回款';
    notifyPayoutChange(code + ' · ' + message);
  }

  $('new-payout').onclick = () => showPicker(true);
  for (const button of filters) button.onclick = () => { status = button.dataset.stateFilter; renderOptions(); };
  search.oninput = renderOptions;
  picker.onkeydown = event => {
    if (event.isComposing) return;
    const buttons = [...results.querySelectorAll('button')];
    if (event.target === search && event.key === 'Enter') {
      event.preventDefault();
      if (buttons.length === 1) buttons[0].click();
      else buttons[0]?.focus();
    }
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const index = buttons.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
    if (index < 0) search.focus();
    else buttons[index]?.focus();
  };
  $('payout-back').onclick = () => showPicker(false);
  $('payout-close').onclick = () => dialog.close();
  $('payout-cancel').onclick = () => confirming ? confirmRemoval(false) : dialog.close();
  $('payout-remove').onclick = () => confirmRemoval(true);
  $('payout-confirm').onclick = () => { if (confirming) commit(null); };
  form.oninput = () => preview();
  for (const preset of form.querySelectorAll('[data-rate]')) preset.onclick = () => {
    controls.rate.value = preset.dataset.rate;
    preview();
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (confirming) return;
    const payout = preview(true);
    if (payout) commit(payout);
  };
  return {open};
})();

let payoutsChanged = false;
function beforeReplacingLedger(proceed) {
  if (!payoutsChanged) return proceed();
  const pending = $('payout-pending');
  pending.returnValue = 'cancel';
  pending.onclose = () => {
    pending.onclose = null;
    if (pending.returnValue === 'export') $('export-all').click();
    if (pending.returnValue === 'discard' || pending.returnValue === 'export') proceed();
  };
  pending.showModal();
}

function notifyPayoutChange(message) {
  payoutsChanged = true;
  $('payout-saved-text').textContent = message + '。请导出保存。';
  $('payout-saved').hidden = false;
}
function markPayoutsExported() {
  payoutsChanged = false;
  $('payout-saved').hidden = true;
}
$('payout-export').onclick = () => $('export-all').click();
$('payout-dismiss').onclick = () => { $('payout-saved').hidden = true; };
window.addEventListener('beforeunload', event => {
  if (payoutsChanged) {
    event.preventDefault();
    event.returnValue = true;
  }
});
