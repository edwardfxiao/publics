'use strict';

// One option per release, including each individually identified whisky in a flight.
function repurchaseOptions(records) {
  const options = new Map();
  for (const record of records) {
    const {r, bottlings} = record;
    const flight = bottlings.length > 1;
    bottlings.forEach((release, index) => {
      const wb = release.id.startsWith('wb:') ? release.id.replace('wb:', 'WB') : '';
      const name = flight ? links(r.photo_names)[index] || wb : r.name_zh || r.name || r.name_en;
      const english = flight ? '' : r.name_en;
      const search = normalize([name, english, r.brand, ...record.brands, record.id, wb,
        flight ? '' : r.whiskybase_url, r.cask_number].join(' ')).replace(/\s+/g, '');
      const previous = options.get(release);
      if (previous) {
        previous.search += ' ' + search;
        previous.purchases++;
        if (flight || !previous.flight) return;
      }
      options.set(release, {
        release, record, index, name, english, flight,
        search: previous?.search ?? search, purchases: previous?.purchases ?? 1,
      });
    });
  }
  return [...options.values()];
}

function repurchaseReport(options, format = 'full') {
  const compact = format === 'compact';
  const columns = compact ? ['酒名', '价格'] : [
    'name', 'name_en', 'name_zh', 'target_price_cny', 'brand', 'abv_percent',
    'volume_ml', 'paid_unit_price_cny', 'purchase_count', 'personal_score',
    'whiskybase_score', 'whiskybase_url', 'whiskybase_match',
  ];
  const rows = [columns];
  for (const {release, record, index, name, english, flight, purchases} of options) {
    if (!release.repurchase) continue;
    const {r, paidUnit} = record;
    const targetPrice = release.targetCents == null ? '' : (release.targetCents / 100).toFixed(2);
    if (compact) {
      const chineseName = flight ? links(r.photo_names)[index] : r.name_zh;
      rows.push([chineseName || '', targetPrice]);
      continue;
    }
    // A tasting set's price and an individual purchase's price are not
    // representative of a whole release across multiple purchases.
    const single = !flight && purchases === 1;
    const row = {
      name: flight ? name : r.name,
      name_en: english,
      name_zh: flight ? name : r.name_zh,
      target_price_cny: targetPrice,
      brand: r.brand,
      abv_percent: links(r.abv_percent)[index],
      volume_ml: single ? r.volume_ml : '',
      paid_unit_price_cny: single && paidUnit != null ? paidUnit.toFixed(2) : '',
      purchase_count: String(purchases),
      personal_score: !flight && record.canRate ? r.personal_score : '',
      whiskybase_score: links(r.whiskybase_score)[index],
      whiskybase_url: links(r.whiskybase_url)[index],
      whiskybase_match: r.whiskybase_match,
    };
    rows.push(columns.map(column => row[column] ?? ''));
  }
  return rows;
}

const repurchaseList = (() => {
  const dialog = $('repurchase-dialog');
  const results = $('repurchase-results');
  const search = $('repurchase-search');
  const filtered = $('repurchase-filtered');
  const all = $('repurchase-all');
  const confirm = $('repurchase-confirm');
  const exportButton = $('repurchase-export');
  const compactExportButton = $('repurchase-export-compact');
  const pending = new Set();
  let options = [], visible = [];
  let picking = false;
  let edits = null;

  function count() {
    return options.filter(item => item.release.repurchase).length;
  }

  function reset(records) {
    if (dialog.open) dialog.close();
    edits = null;
    pending.clear();
    visible = [];
    results.replaceChildren();
    options = repurchaseOptions(records);
    $('repurchase-count').textContent = count();
    $('repurchase-pick').disabled = !options.length;
  }

  function publish(items, message) {
    ratingSession.publishRepurchases(items);
    $('repurchase-count').textContent = count();
    renderPage();
    notifyLedgerChange(message);
  }

  function commit(items, selected) {
    for (const item of items) {
      item.repurchase = selected;
      if (!selected) item.targetCents = null;
    }
    publish(items, selected ? '已加入 ' + items.length + ' 款酒到回购清单' : '已从回购清单移出');
  }

  function updateSelection() {
    const available = visible.filter(item => !item.release.repurchase);
    const checked = available.filter(item => pending.has(item.release)).length;
    all.disabled = available.length === 0;
    all.checked = checked > 0 && checked === available.length;
    all.indeterminate = checked > 0 && checked < available.length;
    confirm.disabled = picking && !pending.size;
    const total = count();
    for (const button of [exportButton, compactExportButton]) {
      button.hidden = picking || Boolean(edits);
      button.disabled = !total;
    }
    const status = $('repurchase-status');
    if (edits) status.textContent = '留空可清除目标价';
    else status.textContent = picking ? '已选 ' + pending.size + ' 款' : '清单共 ' + total + ' 款';
  }

  function description({record, index, flight, name, english, purchases}) {
    const {r, strength, paidUnit} = record;
    const cover = node('span', undefined, 'photo-thumb');
    const photo = productPhotos(r)[index];
    if (photo) cover.append(bottleImage(photo));
    else cover.append(node('small', '未配图', 'photo-pending'));
    cover.setAttribute('aria-hidden', 'true');
    const info = node('span', undefined, 'bottle-info');
    info.append(node('strong', name));
    if (english && english !== name) info.append(node('small', english));
    const details = [];
    if (strength[index] != null) details.push(strength[index] + '%');
    if (purchases > 1) details.push('购入 ' + purchases + ' 笔');
    else if (flight) details.push('品鉴组合');
    else {
      if (r.volume_ml) details.push(r.volume_ml + ' mL');
      if (paidUnit != null) details.push('实付单价 ¥' + currency.format(paidUnit));
    }
    if (!flight && record.canRate && r.personal_score) details.push('我的 ' + r.personal_score);
    if (details.length) info.append(node('small', details.join(' · ')));
    return [cover, info];
  }

  function targetPriceField({release, name}) {
    const field = fromTemplate('repurchase-target-template');
    const input = field.querySelector('input');
    const error = field.querySelector('small');
    input.setAttribute('aria-label', name + ' · 回购目标价（元）');
    const savedValue = () => release.targetCents === null ? '' : (release.targetCents / 100).toFixed(2);
    input.value = savedValue();

    function clearError() {
      error.hidden = true;
      input.removeAttribute('aria-invalid');
    }
    function readCents() {
      try {
        return parseRepurchaseTarget(input.value);
      } catch (problem) {
        error.textContent = problem.message;
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        return undefined;
      }
    }
    function save() {
      const cents = readCents();
      if (cents === undefined) return false;
      clearError();
      if (cents !== release.targetCents) {
        release.targetCents = cents;
        const message = cents === null ? '已清除目标价' : '已更新目标价';
        $('repurchase-status').textContent = message;
        publish([release], message);
      }
      input.value = savedValue();
      return true;
    }
    input.oninput = clearError;
    if (edits) {
      edits.set(release, {input, readCents, clearError});
      input.onkeydown = event => {
        if (!event.isComposing && event.key === 'Enter') {
          event.preventDefault();
          saveEdits();
        }
      };
      return field;
    }
    input.onchange = input.onblur = save;
    input.onkeydown = event => {
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        if (save()) input.blur();
      } else if (event.key === 'Escape' && input.value !== savedValue()) {
        event.preventDefault();
        input.value = savedValue();
        clearError();
      }
    };
    return field;
  }

  function saveEdits() {
    // Validate every target before changing any release in a tasting flight.
    const changes = [];
    for (const [release, {input, readCents}] of edits) {
      const remove = input.disabled;
      const cents = remove ? null : readCents();
      if (cents === undefined) {
        input.focus();
        return;
      }
      if (remove || cents !== release.targetCents) changes.push({release, remove, cents});
    }
    dialog.close();
    for (const {release, remove, cents} of changes) {
      release.repurchase = !remove;
      release.targetCents = cents;
    }
    if (changes.length) publish(changes.map(change => change.release), '已更新回购清单');
  }

  function optionRow(item) {
    const {release, name} = item;
    const row = node('div');
    row.setAttribute('role', 'listitem');
    row.dataset.releaseId = release.id;
    row.dataset.testid = 'repurchase-item';
    if (picking) {
      const label = node('label', undefined, 'repurchase-row');
      const check = node('input');
      check.type = 'checkbox';
      check.dataset.testid = 'repurchase-option';
      check.checked = release.repurchase || pending.has(release);
      check.disabled = release.repurchase;
      check.onchange = () => {
        if (check.checked) pending.add(release);
        else pending.delete(release);
        updateSelection();
      };
      label.append(check, ...description(item));
      if (release.repurchase) label.append(node('small','已加入','bottle-state'));
      row.append(label);
    } else {
      row.className = 'repurchase-row';
      const remove = fromTemplate('repurchase-remove-template');
      remove.setAttribute('aria-label', '移出回购清单 · ' + name);
      remove.onclick = () => {
        if (edits) {
          const {input, clearError} = edits.get(release);
          input.disabled = !input.disabled;
          clearError();
          row.classList.toggle('pending-removal', input.disabled);
          remove.textContent = input.disabled ? '撤销移出' : '移出';
          remove.setAttribute('aria-label', remove.textContent + ' · ' + name);
          return;
        }
        const next = row.nextElementSibling ?? row.previousElementSibling;
        commit([release], false);
        row.remove();
        updateSelection();
        if (!results.childElementCount) render();
        (next?.querySelector('button') ?? $('repurchase-pick')).focus({preventScroll:true});
      };
      row.append(...description(item), targetPriceField(item), remove);
    }
    return row;
  }

  function render() {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean).map(term => term.replace(/^wb(?=\d+$)/,''));
    const pool = picking && filtered.checked ? repurchaseOptions(state.matches) : options;
    visible = pool.filter(item => (picking || item.release.repurchase) &&
      terms.every(term => item.search.includes(term)));
    renderRows();
  }

  function renderRows() {
    results.replaceChildren(...visible.map(optionRow));
    results.scrollTop = 0;
    results.hidden = !visible.length;
    search.closest('.repurchase-filters').hidden = Boolean(edits) || (!picking && !count());
    $('repurchase-empty').hidden = Boolean(visible.length);
    $('repurchase-empty-message').textContent = !picking && !count()
      ? '清单还是空的，点击「多选加入」挑选想再买的酒。' : '没有匹配的酒款';
    updateSelection();
  }

  function show(mode, releases) {
    picking = mode === 'pick';
    edits = mode === 'edit' ? new Map() : null;
    pending.clear();
    search.value = '';
    const hasFilter = state.matches.length < state.records.length;
    filtered.checked = hasFilter && state.matches.length > 0;
    $('repurchase-scope').hidden = !hasFilter;
    $('repurchase-title').textContent = {list:'值得回购', pick:'选择回购酒款', edit:'编辑回购目标价'}[mode];
    $('repurchase-price-note').hidden = picking;
    $('repurchase-filters').hidden = !picking;
    $('repurchase-cancel').hidden = confirm.hidden = mode === 'list';
    confirm.textContent = edits ? '保存' : '加入清单';
    $('repurchase-pick').hidden = mode !== 'list';
    dialog.dataset.mode = mode;
    if (edits) {
      visible = options.filter(item => releases.has(item.release) && item.release.repurchase);
      if (!visible.length) return;
      renderRows();
    } else {
      render();
    }
    if (!dialog.open) dialog.showModal();
    if (edits) {
      const target = results.querySelector('input');
      target.focus({preventScroll:true});
      target.select();
    } else if (!picking) $('repurchase-pick').focus({preventScroll:true});
    else if (window.matchMedia('(pointer: fine)').matches) search.focus({preventScroll:true});
    else $('repurchase-close').focus({preventScroll:true});
  }

  $('repurchase-open').onclick = () => show('list');
  $('repurchase-pick').onclick = () => show('pick');
  $('repurchase-close').onclick = () => dialog.close();
  $('repurchase-cancel').onclick = () => edits ? dialog.close() : show('list');
  function exportReport(format) {
    if (picking || edits || !count()) return;
    if (results.contains(document.activeElement)) document.activeElement.blur();
    const invalid = results.querySelector('input[aria-invalid="true"]');
    if (invalid) {
      invalid.focus();
      $('repurchase-status').textContent = '请先修正目标价';
      return;
    }
    const rows = repurchaseReport(options, format);
    const filename = format === 'compact' ? 'Whisky.Repurchase.Compact' : 'Whisky.Repurchase';
    downloadCsv(rows, csvFileName(filename));
    $('repurchase-status').textContent = '已导出 ' + (rows.length - 1) + ' 款';
  }

  exportButton.onclick = () => exportReport('full');
  compactExportButton.onclick = () => exportReport('compact');
  search.oninput = filtered.onchange = () => {
    if (!edits) render();
  };
  all.onchange = () => {
    for (const {release} of visible) {
      if (release.repurchase) continue;
      if (all.checked) pending.add(release);
      else pending.delete(release);
    }
    render();
  };
  confirm.onclick = () => {
    if (edits) return saveEdits();
    if (!pending.size) return;
    commit([...pending], true);
    show('list');
  };
  return {reset, add:items => commit(items, true), edit:releases => show('edit', releases)};
})();
