'use strict';

const purchaseBatch = (() => {
  const selected = new Set();
  const pageChecks = new Map();
  const headers = document.querySelectorAll('[data-select-all]');
  const add = $('batch-repurchase');
  const dialog = $('tag-dialog');
  const nameInput = $('tag-name');
  const save = $('tag-save');
  const deleteDialog = $('tag-delete-dialog');
  let draft = new Map();
  let targets = [];

  function reset() {
    selected.clear();
    if (deleteDialog.open) deleteDialog.close();
    if (dialog.open) dialog.close();
    draft.clear();
    targets = [];
    $('tag-options').replaceChildren();
  }

  function setSelected(records, checked) {
    for (const record of records) {
      if (checked) selected.add(record);
      else selected.delete(record);
    }
    update();
  }

  function startPage() {
    pageChecks.clear();
    // Keep selections across pages and sorting, never act on filtered-out rows.
    const matches = new Set(state.matches);
    for (const record of selected) {
      if (!matches.has(record)) selected.delete(record);
    }
  }

  function selectionCell(row) {
    const cell = node('td', undefined, 'selection-cell');
    const label = node('label');
    const check = node('input');
    const members = row.items ?? [row];
    check.type = 'checkbox';
    check.dataset.testid = 'purchase-select';
    check.dataset.selectId = row.id;
    check.setAttribute('aria-label', '选择 ' + (row.r.name_zh || row.r.name) + ' · ' +
      (row.items ? members.length + ' 笔记录' : row.id));
    check.onchange = () => setSelected(members, check.checked);
    cell.onclick = event => {
      event.stopPropagation();
      if (event.target === cell) check.click();
    };
    pageChecks.set(check,members);
    label.append(check);
    cell.append(label);
    return cell;
  }

  function newReleases() {
    const releases = new Set();
    for (const record of selected) {
      for (const release of record.bottlings) {
        if (!release.repurchase) releases.add(release);
      }
    }
    return [...releases];
  }

  function update() {
    for (const header of headers) {
      header.disabled = state.matches.length === 0;
      header.checked = selected.size > 0 && selected.size === state.matches.length;
      header.indeterminate = selected.size > 0 && !header.checked;
    }
    for (const [check,members] of pageChecks) {
      const count = members.filter(record => selected.has(record)).length;
      check.checked = count === members.length;
      check.indeterminate = count > 0 && !check.checked;
      check.closest('tr').classList.toggle('batch-selected',check.checked);
    }
    $('batch-actions').hidden = !selected.size;
    $('batch-count').textContent = selected.size;
    const count = newReleases().length;
    add.disabled = !count;
    add.querySelector('span').textContent = count ? '加入值得回购 · ' + count + ' 款' : '已在回购清单';
  }

  for (const header of headers) header.onchange = () => setSelected(state.matches,header.checked);
  $('batch-clear').onclick = () => {
    selected.clear();
    update();
  };
  add.onclick = () => {
    const items = newReleases();
    if (!items.length) return;
    selected.clear();
    repurchaseList.add(items);
  };

  function appendBadges(badges,row) {
    const members = row.items ?? [row];
    for (const [name,ids] of state.tags) {
      const count = members.filter(record => ids.has(record.id)).length;
      if (!count) continue;
      const tag = badge(name, 'purchase-tag');
      tag.dataset.testid = 'purchase-tag';
      if (count < members.length) tag.append(' · ' + count + '/' + members.length);
      badges.append(tag);
    }
  }

  function drawFilters() {
    const list = $('tag-filters');
    list.replaceChildren();
    for (const [name,ids] of state.tags) {
      const button = node('button');
      button.type = 'button';
      button.dataset.testid = 'tag-filter';
      button.dataset.tag = name;
      button.setAttribute('aria-pressed', String(state.tagFilter.has(name)));
      button.append(node('span',name),node('small',ids.size));
      button.onclick = () => {
        if (state.tagFilter.has(name)) state.tagFilter.delete(name);
        else state.tagFilter.add(name);
        button.setAttribute('aria-pressed', String(state.tagFilter.has(name)));
        changeFilter();
      };
      list.append(button);
    }
    const hint = $('tag-filter-hint');
    hint.hidden = state.tags.size === 1;
    hint.textContent = state.tags.size ? '多选时匹配任意一个标签。' : '勾选购买记录后可批量设置标签。';
  }

  function updateSave() {
    save.disabled = draft.size === state.tags.size && [...draft].every(([name,ids]) => {
      const original = state.tags.get(name);
      return original?.size === ids.size && [...ids].every(id => original.has(id));
    });
  }

  function askDelete(name) {
    const count = state.tags.get(name)?.size ?? 0;
    $('tag-delete-note').textContent = '保存后将删除「' + name + '」' +
      (count ? '，并从全部 ' + count + ' 笔相关购买记录中移除此标签。' : '。');
    $('tag-remove').onclick = () => {
      deleteDialog.close();
      draft.delete(name);
      drawOptions();
      nameInput.focus();
    };
    deleteDialog.showModal();
  }

  function drawOptions() {
    const list = $('tag-options');
    list.replaceChildren();
    if (!draft.size) list.append(node('p','暂无标签，在上方新建一个。','small'));
    for (const [name,ids] of draft) {
      const row = node('div',undefined,'tag-option');
      row.dataset.tag = name;
      row.dataset.testid = 'tag-option';
      const label = node(targets.length ? 'label' : 'div');
      const hint = node('small',undefined,'small');
      const check = node('input');
      function showCoverage() {
        const count = targets.filter(id => ids.has(id)).length;
        check.checked = targets.length > 0 && count === targets.length;
        check.indeterminate = count > 0 && count < targets.length;
        hint.textContent = targets.length ? count + ' / ' + targets.length : ids.size + ' 笔';
      }
      if (targets.length) {
        check.type = 'checkbox';
        check.dataset.testid = 'tag-check';
        check.onchange = () => {
          for (const id of targets) {
            if (check.checked) ids.add(id);
            else ids.delete(id);
          }
          showCoverage();
          updateSave();
        };
        label.append(check);
      }
      showCoverage();
      label.append(node('span',name),hint);
      const remove = fromTemplate('tag-delete-template');
      remove.setAttribute('aria-label','删除标签 · ' + name);
      remove.title = '从整个账本删除标签';
      remove.onclick = () => askDelete(name);
      row.append(label, remove);
      list.append(row);
    }
    updateSave();
  }

  function editTags(records) {
    targets = [...records].map(record => record.id);
    draft = new Map([...state.tags].map(([name,ids]) => [name,new Set(ids)]));
    $('tag-title').textContent = targets.length ? '批量设置标签' : '管理标签';
    $('tag-description').textContent = targets.length
      ? '已选 ' + targets.length + ' 笔。勾选添加，取消勾选移除。半选表示部分记录已有该标签。'
      : '可新建标签，或从整个账本删除标签。';
    nameInput.value = '';
    $('tag-error').hidden = true;
    drawOptions();
    $('tag-options').scrollTop = 0;
    dialog.showModal();
  }

  $('manage-tags').onclick = () => editTags([]);
  $('batch-tags').onclick = () => editTags(selected);
  $('tag-cancel').onclick = $('tag-close').onclick = () => dialog.close();
  $('tag-keep').onclick = () => deleteDialog.close();
  nameInput.oninput = () => { $('tag-error').hidden = true; };
  $('tag-create-form').onsubmit = event => {
    event.preventDefault();
    const name = nameInput.value.trim();
    try { validateTagName(name,draft); }
    catch (error) {
      $('tag-error').textContent = error.message;
      $('tag-error').hidden = false;
      nameInput.focus();
      return;
    }
    // New labels are applied to the selection only when the dialog is saved.
    draft.set(name,new Set(targets));
    nameInput.value = '';
    $('tag-error').hidden = true;
    drawOptions();
    $('tag-options').scrollTop = $('tag-options').scrollHeight;
    nameInput.focus();
  };
  save.onclick = () => {
    state.tags.clear();
    for (const [name,ids] of draft) state.tags.set(name,ids);
    for (const name of state.tagFilter) {
      if (!state.tags.has(name)) state.tagFilter.delete(name);
    }
    if (targets.length) selected.clear();
    dialog.close();
    ratingSession.publishTags();
    drawFilters();
    run();
    notifyLedgerChange(targets.length ? '已更新 ' + targets.length + ' 笔记录的标签' : '已更新标签');
  };
  return {reset, startPage, selectionCell, appendBadges, update, drawFilters};
})();
