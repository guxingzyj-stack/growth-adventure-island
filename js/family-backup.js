/* Family backup data stays in the download or on the paired TV. */
(function () {
  'use strict';
  var auth = window.KBParentAuth;
  var el = function (id) { return document.getElementById(id); };
  var panel = el('familyBackupPanel'), input = el('backupFile'), confirm = el('backupConfirm');
  var download = el('backupDownload'), restore = el('backupRestore'), preview = el('backupPreview');
  var source = '', connection = '', ticket = '', blobUrl = '', busy = false, epoch = 0;
  function message(text) { el('backupMessage').textContent = text; }
  function clearDownload() {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = ''; download.hidden = true; download.removeAttribute('href');
  }
  function clearPreview() {
    ticket = ''; confirm.checked = false; restore.disabled = true;
    el('backupComparison').hidden = true; preview.disabled = busy || !input.files.length;
  }
  function reset() {
    epoch++; busy = false; connection = ''; source = ''; panel.hidden = true;
    input.value = ''; clearPreview(); clearDownload(); message(''); controls();
  }
  function controls() {
    el('backupExport').disabled = busy; input.disabled = busy;
    preview.disabled = busy || !input.files.length;
    confirm.disabled = busy || !ticket; restore.disabled = busy || !ticket || !confirm.checked;
  }
  function sync() {
    var link = auth.connection(), actor = auth.actor();
    if (document.body.dataset.ready !== 'true' || !actor || actor.role !== 'owner' || !link) {
      if (connection) reset();
      return;
    }
    if (connection === link.base) return;
    reset(); connection = link.base;
    var requestEpoch = epoch;
    fetch(link.base + '/api/ping', {cache:'no-store'}).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (value) {
      if (epoch === requestEpoch) panel.hidden = !value || value.familyBackup !== 1;
    }).catch(function () { if (epoch === requestEpoch) connection = ''; });
  }
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(Error('文件读取失败，请重新选择')); };
      reader.readAsText(file, 'UTF-8');
    });
  }
  async function request(name, file) {
    var base = connection;
    var response = await fetch(base + '/api/family-backup/' + name, {
      method: file === undefined ? 'GET' : 'POST', body: file,
      headers: Object.assign({'Content-Type':'application/json'}, auth.headers(base)), cache:'no-store'
    });
    if (!response.ok) {
      if (response.status === 401) auth.expire();
      var data = await response.json();
      throw Error(data.error || '电视未能完成备份操作');
    }
    return response;
  }
  async function run(fn) {
    if (busy || panel.hidden) return;
    busy = true; controls(); var mark = epoch;
    try { await fn(function () { return epoch === mark; }); }
    catch (error) { if (epoch === mark) message(auth.errorText(error)); }
    finally { if (epoch === mark) { busy = false; controls(); } }
  }
  function describe(label, summary) {
    return label + ' · ' + summary.names.join('、') + '。有作答记录的题目 ' + summary.progress +
      ' 道，课程记录 ' + summary.lessons + ' 条，家庭题库已编辑 ' + summary.updated + ' 道、停用 ' + summary.disabled + ' 道。';
  }
  el('backupExport').onclick = function () { run(async function (current) {
    clearDownload(); message('正在从电视读取家庭数据…');
    var response = await request('export'), blob = await response.blob();
    if (!current()) return;
    blobUrl = URL.createObjectURL(blob); download.href = blobUrl;
    download.download = '成长冒险岛-家庭备份-' + new Date().toISOString().replace(/[:.]/g,'-') + '.json';
    download.hidden = false; download.focus(); message('备份已生成，点“保存备份文件”下载。');
  }); };
  input.onchange = function () { source = ''; clearPreview(); message(''); controls(); };
  preview.onclick = function () { run(async function (current) {
    clearPreview(); source = ''; var file = input.files[0];
    if (!file || file.size > 12 * 1024 * 1024) throw Error('请选择 12 MB 以内的家庭备份 JSON 文件');
    message('正在核对文件与电视数据…');
    var contents = await readFile(file);
    if (!current()) return;
    var value = await (await request('preview', contents)).json();
    if (!current()) return;
    el('backupIncoming').textContent = describe('备份文件（' + value.version + '，' +
      new Date(value.createdAt).toLocaleDateString('zh-CN') + '）', value.incoming);
    el('backupCurrent').textContent = describe('当前电视', value.current);
    el('backupComparison').hidden = false;
    source = contents; ticket = value.ticket; message(value.blocked || '文件已核验，请核对两边的数据。');
  }); };
  confirm.onchange = controls;
  restore.onclick = function () { run(async function (current) {
    if (!ticket || !confirm.checked || !source) return;
    message('正在恢复家庭数据…');
    await (await request('restore?ticket=' + encodeURIComponent(ticket), source)).json();
    if (!current()) return;
    clearPreview(); input.value = ''; source = ''; message('已恢复，正在重新读取家庭数据…');
    try {
      var drafts = JSON.parse(sessionStorage.getItem('kb_parent_drafts') || '{}');
      Object.keys(drafts).forEach(function (key) { if (drafts[key].base === connection) delete drafts[key]; });
      sessionStorage.setItem('kb_parent_drafts', JSON.stringify(drafts));
      Object.keys(sessionStorage).filter(function (key) { return key.indexOf('kb_quick_setup:' + connection + ':') === 0; })
        .forEach(function (key) { sessionStorage.removeItem(key); });
      sessionStorage.removeItem('kb_selected_child');
    } catch (_) {}
    window.location.reload();
  }); };
  new MutationObserver(sync).observe(document.body, {attributes:true, attributeFilter:['data-ready','data-page']});
  window.addEventListener('kb-family-updated', sync);
  window.addEventListener('kb-parent-expired', reset);
  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', sync);
  sync();
})();
