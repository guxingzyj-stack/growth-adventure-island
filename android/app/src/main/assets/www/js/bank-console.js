/* 题库管理：真实数据、草稿、确认发布、版本回退和电视智能任务。 */
(function () {
  'use strict';
  var B = window.KBQuestionBank, C = window.KBTVCore, View = window.KBAuditView, Auth = window.KBParentAuth, Family=window.KBFamily;
  var $ = function (s) { return document.querySelector(s); }, esc = C.esc;
  var conn, catalog, profile, drafts = [], selected = new Set(), page = 0, pageSize = window.innerWidth < 700 ? 10 : 25, busy = false;
  var editing = null, editingDraft = null, worker = '', jobs = [], activeJobTimer = null, editorDirty = false, reviewedDrafts = new Set();
  var rememberedView = null, courseCatalog = [], refreshTicket = 0, contextChild = '';
  try { rememberedView = JSON.parse(sessionStorage.getItem('kb_bank_view') || 'null'); } catch (_) {}
  function msg(text, error) { $('#bankMessage').textContent = text || ''; $('#bankMessage').hidden = !text; $('#bankMessage').classList.toggle('error', !!error); }
  function http(base, route, body) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t, p = fetch(base + route, { method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
      headers: Object.assign({ 'X-KB-Token': conn.token, 'Content-Type': 'application/json' }, Auth ? Auth.headers(conn.base) : {}),
      body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { if (r.status === 401 && Auth) Auth.expire(); throw new Error(data.error || (r.status === 403 ? '请重新使用家长管理密码登录。' : '请求失败 HTTP ' + r.status)); } return data;
      });
    });
    var timeout = new Promise(function (_, reject) { t = setTimeout(function () { if (ctrl) ctrl.abort(); reject(new Error('服务未响应，请检查连接。')); }, 15000); });
    return Promise.race([p, timeout]).then(function (x) { clearTimeout(t); return x; }, function (e) { clearTimeout(t); throw new Error(Auth&&Auth.errorText?Auth.errorText(e):e.message); });
  }
  function api(route, body) { if(route==='/api/settings'&&Family&&Family.id())route+='?child='+encodeURIComponent(Family.id());return http(conn.base, route, body); }
  function ai(route, body) { if(Family&&Family.id()){if(body)body=Object.assign({},body,{childId:Family.id()});else if(route==='/api/ai/plan')route+='?child='+encodeURIComponent(Family.id());} return http(conn.base, route, body); }
  function controls() {
    var locked = document.body.dataset.ready !== 'true';
    var readOnly=Auth&&Auth.actor()&&Auth.actor().role==='viewer';
    document.querySelectorAll('button').forEach(function (el) { if (!el.closest('.auth-card')&&!el.closest('#familyMount')) el.disabled = busy || !catalog || locked || (readOnly&&['prevPage','nextPage'].indexOf(el.id)<0); });
    if ($('#questionForm')) Array.prototype.forEach.call($('#questionForm').elements, function (el) {
      el.disabled = busy || locked || readOnly || (!!editing && ['qSubject','qGrade','qSemester'].indexOf(el.id) >= 0);
    });
    $('#prevPage').disabled = busy || page <= 0;
    $('#nextPage').disabled = busy || !catalog || (page + 1) * pageSize >= filtered().length;
    var picked = Array.from(document.querySelectorAll('[data-draft]:checked'));
    $('#publishDrafts').disabled = busy || locked || readOnly || !picked.length || !$('#publishApproved').checked;
    $('#publishApproved').disabled = busy || locked || readOnly || !picked.length;
  }
  function run(task) {
    if (busy || !catalog) return;
    busy = true; controls(); msg('');
    return Promise.resolve().then(task).catch(function (e) { msg(e.message, true); })
      .then(function () { busy = false; controls(); });
  }
  function filtered() {
    if (!catalog) return [];
    var grade = +$('#filterGrade').value, subject = $('#filterSubject').value, needle = $('#bankSearch').value.trim().toLowerCase();
    var status = $('#filterStatus').value;
    return catalog.questions.filter(function (q) {
      var disabled = catalog.disabled.indexOf(q.id) >= 0;
      return (!grade || q.grade === grade) && (!subject || q.subject === subject) &&
        (status === 'all' || (status === 'disabled' ? disabled : !disabled)) &&
        (!needle || [q.id,q.stem,q.unitName,(q.kp || []).join(' ')].join(' ').toLowerCase().indexOf(needle) >= 0);
    });
  }
  function renderRows() {
    var list = filtered(); if (page * pageSize >= list.length) page = 0;
    var subTone = { '语文':'sub-yw', '数学':'sub-sx', '英语':'sub-yy' };
    $('#questionRows').innerHTML = list.slice(page * pageSize, (page + 1) * pageSize).map(function (q) {
      var disabled = catalog.disabled.indexOf(q.id) >= 0;
      var stars = '★'.repeat(Math.max(1, Math.min(5, q.difficulty || 3)));
      return '<tr><td><input type="checkbox" data-select="' + esc(q.id) + '" aria-label="选择 ' + esc(q.id) + '"' + (selected.has(q.id) ? ' checked' : '') +
        '></td><td><span class="q-sub-badge ' + (subTone[q.subject] || 'sub-other') + '">' + esc(q.subject + ' ' + q.grade + '年级') + '</span><span class="question-meta">' + esc(q.unitName || q.id) +
        '</span></td><td class="question-preview">' + esc(q.stem.slice(0, 140)) + '</td><td><span class="q-type-line">' +
        esc({choice:'单选',multi:'多选',fill:'填空',short:'简答'}[q.type]) + ' · <em>' + stars + '</em></span><span class="bank-tag' + (disabled ? ' disabled' : '') + '">' +
        (disabled ? '已停用' : '启用中') + '</span></td><td><button class="pbtn q-edit-btn" data-edit="' + esc(q.id) + '">查看</button></td></tr>';
    }).join('') || '<tr><td colspan="5">没有匹配的题目。</td></tr>';
    $('#pageInfo').textContent = '共 ' + list.length + ' 题 · 第 ' + (page + 1) + '/' + Math.max(1, Math.ceil(list.length / pageSize)) + ' 页' + (selected.size ? ' · 已选 ' + selected.size + ' 题' : '');
    try { sessionStorage.setItem('kb_bank_view', JSON.stringify({grade:$('#filterGrade').value,subject:$('#filterSubject').value,status:$('#filterStatus').value,search:$('#bankSearch').value,page:page})); } catch (_) {}
    document.querySelectorAll('[data-edit]').forEach(function (el) { el.onclick = function () { openEditor(catalog.questions.find(function (q) { return q.id === el.dataset.edit; })); }; });
    document.querySelectorAll('[data-select]').forEach(function (el) { el.onchange = function () {
      if (el.checked) selected.add(el.dataset.select); else selected.delete(el.dataset.select); renderRows();
    }; }); controls();
  }
  function unitsFor(grade, semester, subject) {
    return Object.keys(catalog.units).filter(function (id) { var u = catalog.units[id]; return u.grade === grade && u.semester === semester && u.subject === subject; });
  }
  function fillUnits(chosen) {
    var ids = unitsFor(+$('#qGrade').value, +$('#qSemester').value, $('#qSubject').value);
    $('#qUnit').innerHTML = ids.map(function (id) { return '<option value="' + esc(id) + '">' + esc(catalog.units[id].name) + '</option>'; }).join('');
    if (ids.indexOf(chosen) >= 0) $('#qUnit').value = chosen;
    if (!editing) assignId();
  }
  function assignId() {
    var codes = { '语文':'yw','数学':'sx','英语':'yy' };
    var prefix = codes[$('#qSubject').value] + '-g' + $('#qGrade').value + '-s' + $('#qSemester').value + '-';
    var used = new Set(catalog.questions.concat(drafts.map(function (d) { return d.question; })).map(function (q) { return q.id; }));
    var n = 1; while (n <= 999 && used.has(prefix + String(n).padStart(3, '0'))) n++;
    $('#qId').value = n <= 999 ? prefix + String(n).padStart(3, '0') : '';
  }
  function openEditor(q, d) {
    if (busy) return;
    if (editorDirty) { if (!window.confirm('有未保存的题目修改，放弃并查看其他题目吗？')) return; sessionStorage.removeItem('kb_question_draft'); }
    editing = q || null; editingDraft = d || null; editorDirty = false;
    var value = q || { subject: profile.subjects[0], grade: profile.grade, semester: profile.semester || 1,
      type:'choice', difficulty:3, kp:[], stem:'', options:[], answer:'', analysis:'', variant:{type:'choice',stem:'',options:[],answer:'',analysis:''} };
    $('#questionEditor').hidden = false; $('#editorTitle').textContent = d ? '修订待发布草稿' : q ? '查看 / 修订题目' : '新增题目';
    $('#editorOrigin').textContent = q ? '题号保持不变。实质换成另一道题时请新增；保存草稿暂不改变盒子出题。' : '新题号自动分配，保存后还需要确认发布。';
    $('#qSubject').value = value.subject; $('#qGrade').value = value.grade; $('#qSemester').value = value.semester;
    fillUnits(value.unitId); if (q) $('#qId').value = value.id;
    $('#qType').value = value.type; $('#qDifficulty').value = value.difficulty; $('#qKp').value = value.kp.join('，');
    $('#qStem').value = value.stem; $('#qOptions').value = (value.options || []).join('\n');
    $('#qAnswer').value = Array.isArray(value.answer) ? value.answer.join('\n') : value.answer;
    $('#qAnalysis').value = value.analysis; $('#qSource').value = value.source || '';
    var v = value.variant || {};
    $('#vType').value = v.type || value.type; $('#vStem').value = v.stem || ''; $('#vOptions').value = (v.options || []).join('\n');
    $('#vAnswer').value = Array.isArray(v.answer) ? v.answer.join('\n') : v.answer || ''; $('#vAnalysis').value = v.analysis || '';
    $('#editorAudit').innerHTML = d && (d.aiAudit || d.deepseekAudit) ? View.audit(d.aiAudit || d.deepseekAudit) : '';
    var button = $('#editorDisable'); button.hidden = !q || !!d;
    if (q && !d) {
      var disabled = catalog.disabled.indexOf(q.id) >= 0;
      button.textContent = disabled ? '保存启用草稿' : '保存停用草稿';
      button.onclick = function () { run(function () { return api('/api/bank/drafts', { expectedRevision:catalog.revision,
        action:disabled ? 'enable':'disable', questionId:q.id }).then(function () { return refreshDrafts(); }).then(function () { msg('已保存状态变更草稿，确认发布后生效。'); }); }); };
    }
    controls(); $('#questionEditor').scrollIntoView({ behavior:'smooth', block:'start' });
  }
  function lines(id) { return $(id).value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function readQuestion() {
    var q = editing ? B.clone(editing) : {};
    q.id = $('#qId').value; q.subject = $('#qSubject').value; q.grade = +$('#qGrade').value; q.semester = +$('#qSemester').value;
    q.unitId = $('#qUnit').value; q.unitName = catalog.units[q.unitId] && catalog.units[q.unitId].name;
    q.type = $('#qType').value; q.difficulty = +$('#qDifficulty').value; q.kp = Array.from(new Set($('#qKp').value.split(/[,，、\n]/).map(function (s) { return s.trim(); }).filter(Boolean)));
    q.stem = $('#qStem').value.trim(); q.analysis = $('#qAnalysis').value.trim(); q.source = $('#qSource').value.trim();
    if (q.type === 'choice' || q.type === 'multi') q.options = lines('#qOptions'); else delete q.options;
    q.answer = q.type === 'fill' ? lines('#qAnswer') : $('#qAnswer').value.trim();
    q.variant = { type:$('#vType').value, stem:$('#vStem').value.trim(), answer:$('#vType').value === 'fill' ? lines('#vAnswer') : $('#vAnswer').value.trim(), analysis:$('#vAnalysis').value.trim() };
    if (['choice','multi'].indexOf(q.variant.type) >= 0) q.variant.options = lines('#vOptions');
    return q;
  }
  function refreshDrafts() {
    return api('/api/bank/drafts').then(function (data) {
      drafts = data.drafts; reviewedDrafts.clear(); $('#publishApproved').checked = false;
      $('#draftRows').innerHTML = drafts.map(function (d) {
        var q = d.question, action = {upsert:'修订 / 新增', disable:'停用', enable:'启用'}[d.action];
        var audit = (d.aiAudit || d.deepseekAudit) ? '<details><summary>查看智能审核依据</summary>' + View.audit(d.aiAudit || d.deepseekAudit) + '</details>' : '';
        return '<div class="draft-item"><label><input type="checkbox" data-draft="' + esc(d.id) + '"> ' + esc(action + ' · ' + q.id) +
          '</label><p class="question-preview">' + esc(q.stem) + '</p><p class="bank-note">来源：' + (d.source === 'ai' ? '火山引擎智能草稿' : d.source === 'deepseek' ? '历史智能草稿' : '家长修订') +
          '</p><details data-review-draft="' + esc(d.id) + '"><summary>核对原题、答案和变式</summary>' + View.question(q) + '</details>' + audit + '<div class="draft-actions">' + (d.action === 'upsert' ? '<button class="pbtn" data-draft-edit="' + esc(d.id) + '">查看 / 修订</button>' : '') +
          '<button class="pbtn" data-draft-delete="' + esc(d.id) + '">删除草稿</button></div></div>';
      }).join('') || '<p class="pnote">暂无草稿。已有题目可以修订，智能补题结果也会保存在这里。</p>';
      document.querySelectorAll('[data-review-draft]').forEach(function (el) { el.ontoggle = function () { if (el.open) reviewedDrafts.add(el.dataset.reviewDraft); }; });
      document.querySelectorAll('[data-draft]').forEach(function (el) { el.onchange = function () { $('#publishApproved').checked = false; controls(); }; });
      document.querySelectorAll('[data-draft-edit]').forEach(function (el) { el.onclick = function () {
        var d = drafts.find(function (x) { return x.id === el.dataset.draftEdit; }); openEditor(d.question, d);
      }; });
      document.querySelectorAll('[data-draft-delete]').forEach(function (el) { el.onclick = function () { run(function () {
        if (!window.confirm('确认删除这份未发布草稿？已发布内容不受影响。')) return;
        return api('/api/bank/drafts', {operation:'delete', draftId:el.dataset.draftDelete}).then(refreshDrafts);
      }); }; }); controls();
    });
  }
  function refreshHistory() {
    return api('/api/bank/history').then(function (data) {
      $('#historyRows').innerHTML = data.history.map(function (h) { return '<p>r' + h.revision + ' · ' + esc(h.note) +
        ' · 修订/新增 ' + h.updates + ' 题，停用 ' + h.disabled + ' 题</p>'; }).join('');
      $('#rollbackTarget').innerHTML = data.history.filter(function (h) { return h.revision < catalog.revision; }).map(function (h) {
        return '<option value="' + h.revision + '">r' + h.revision + ' · ' + esc(h.note) + '</option>';
      }).join(''); $('#rollbackApproved').checked = false;
    });
  }
  function fillSupplementContext() {
    var id = $('#generateUnit').value, unit = catalog.units[id], child = Family&&Family.selected();
    if (!unit) { ['#aiCurriculum','#aiReference','#generateKp'].forEach(function(s){$(s).value='';}); $('#supplementContext').textContent='当前范围没有可补题单元，请先在规则页选择学习范围。';return; }
    var matching = courseCatalog.filter(function(c){return c.grade===profile.grade&&c.subject===unit.subject&&c.semester===unit.semester&&(c.unitIds||[]).indexOf(id)>=0;});
    var questions = catalog.questions.filter(function(q){return q.unitId===id&&catalog.disabled.indexOf(q.id)<0;});
    var kps = Array.from(new Set(questions.reduce(function(a,q){return a.concat(q.kp||[]);},[]))).slice(0,6);
    var course = matching[0], title = unit.grade+'年级'+(unit.semester===1?'上':'下')+'册 · '+unit.subject+' · '+unit.name;
    $('#aiCurriculum').value = course ? [course.publisher,course.edition,course.chapter,title].filter(Boolean).join(' · ') : title+'（教材版本待核对）';
    $('#generateKp').value = kps.join('、');
    $('#aiReference').value = course ? '已关联课程：'+matching.map(function(c){return c.title;}).join('、')+'。学习要求：'+Array.from(new Set(matching.reduce(function(a,c){return a.concat(c.objectives||[]);},[]))).join('；')+'。请围绕这些要求设计不同情境，不复用原题。' : '当前题库范围：'+title+'。已有知识点：'+kps.join('、')+'。这些是题库范围提示，并非教材原文；不要编造教材版本、课文或课程内容，超出范围时明确说明。';
    $('#supplementContext').textContent = '已带入'+(child?child.name+'的':'当前')+'补题范围'+(course?'和关联课程要求':'；教材版本仍需核对')+'。可修改下方内容，生成后仍须审核草稿。';
  }
  function refresh() {
    var mine=++refreshTicket,childId=Family&&Family.id(),previousUnit=$('#generateUnit').value;
    return Promise.all([api('/api/bank'), api('/api/settings'),fetch('data/courses.json').then(function(r){if(!r.ok)throw Error();return r.json();}).catch(function(){return {courses:[]};})]).then(function (all) {
      if(mine!==refreshTicket||childId!==(Family&&Family.id()))return;
      catalog = all[0]; profile = all[1].config.profile;
      courseCatalog=all[2].courses||[];
      $('#publishedVersion').textContent = catalog.baseVersion + ' / r' + catalog.revision;
      $('#bankConnection').textContent = '已连接 ' + conn.base;
      var ids = Object.keys(catalog.units).filter(function (id) { var u = catalog.units[id]; return u.grade === profile.grade &&
        (!profile.semester || u.semester === profile.semester) && profile.subjects.indexOf(u.subject) >= 0 && (!profile.unitIds.length || profile.unitIds.indexOf(id) >= 0); });
      $('#generateUnit').innerHTML = ids.map(function (id) { return '<option value="' + esc(id) + '">' + esc(catalog.units[id].subject + ' · ' + catalog.units[id].name) + '</option>'; }).join('');
      var sameChild=contextChild===childId;
      var allowed=(all[1].config.gate.learning||{}).courseIds||[],preferred=courseCatalog.find(function(c){return allowed.indexOf(c.id)>=0&&c.grade===profile.grade&&(c.unitIds||[]).some(function(id){return ids.indexOf(id)>=0;});});
      if(sameChild&&ids.indexOf(previousUnit)>=0)$('#generateUnit').value=previousUnit;
      else if(preferred)$('#generateUnit').value=preferred.unitIds.find(function(id){return ids.indexOf(id)>=0;});
      if(!sameChild||previousUnit!==$('#generateUnit').value||!$('#aiCurriculum').value)fillSupplementContext();
      contextChild=childId;
      renderRows(); return Promise.all([refreshDrafts(), refreshHistory()]);
    });
  }
  function chosen() {
    var questions = catalog.questions.filter(function (q) { return selected.has(q.id); });
    if (!questions.length || questions.length > 10) throw new Error('请勾选 1–10 道题目。');
    return questions;
  }
  function renderJobs() {
    var activeProvider=connectionStatus&&connectionStatus.modelProvider||'volcengine';
    var check=jobs.find(function(j){return (j.type==='test'||j.type==='speech-test')&&(!j.modelProvider||j.modelProvider===activeProvider);});
    $('#aiCheckResult').textContent=check?'最近一次'+(check.type==='test'?'文字':'语音')+'验证：'+({queued:'等待电视处理',running:'正在验证，请稍候',succeeded:check.message||'已完成',failed:check.error||'未通过'}[check.status]||''):'';
    $('#jobOutput').innerHTML = jobs.map(function (j) { return '<div class="job-item"><b>' + esc({audit:'智能审核',generate:'智能补题',test:'文字连接验证','speech-test':'语音接口验证'}[j.type]||'智能任务') +
      ' · ' + esc({queued:'排队中',running:'处理中',succeeded:'已完成',failed:'失败'}[j.status] || j.status) + '</b><p>' + esc(j.status === 'failed' ? j.error || j.message || '' : j.message || '') +
      '</p>' + (j.results || []).map(function (r) {
        return '<div class="job-result"><p>' + esc(r.questionId || '候选题') + (r.accepted === true ? ' · 已存为待审核草稿' : r.accepted === false ? ' · 未采用' : '') + '</p>' +
          (r.reason ? '<p>' + esc(r.reason) + '</p>' : '') + View.audit(r.audit) + (r.issues || []).map(function (i) { return '<p>' + esc(i.message || '') + '</p>'; }).join('') + '</div>';
      }).join('') + '</div>'; }).join('');
  }
  function watchJob(job) {
    jobs.unshift(job); jobs = jobs.slice(0, 12); renderJobs();
    if (activeJobTimer) return;
    activeJobTimer = setInterval(function () {
      var pending = jobs.filter(function (j) { return j.status === 'queued' || j.status === 'running'; });
      if (!pending.length) { clearInterval(activeJobTimer); activeJobTimer = null; return; }
      pending.forEach(function (j) { ai('/api/ai/jobs/' + encodeURIComponent(j.id)).then(function (updated) {
        var index = jobs.findIndex(function (x) { return x.id === j.id; }); jobs[index] = updated; renderJobs();
        if (['succeeded','failed'].indexOf(updated.status) >= 0 && updated.status !== j.status) Promise.all([refreshDrafts(),checkWorker()]).catch(function (e) { msg(e.message,true); });
      }).catch(function (e) { $('#workerState').textContent = '暂时无法读取任务：' + e.message; }); });
    }, 1200);
  }
  var connectionStatus=null, connectionDirty=false, aiInitialFolded=false;
  function providerFields() {
    var ds=$('#aiProvider').value==='deepseek';
    $('#aiVolcFields').hidden=ds;$('#aiDeepSeekFields').hidden=!ds;$('#aiVolcRemove').hidden=ds;
    var saved=connectionStatus&&connectionStatus.providers&&connectionStatus.providers[$('#aiProvider').value];
    $('#aiProviderSaved').textContent=(ds?'DeepSeek':'火山豆包')+'：'+(saved&&saved.configured?'文字已存':'文字未填')+' · '+(saved&&saved.speechConfigured?'语音已存':'语音未填');
  }
  function checkWorker(force) {
    var owner=Auth&&Auth.actor()&&Auth.actor().role==='owner';
    $('#aiConnectionSettings').hidden=!owner;
    return ai('/api/ai/status').then(function (s) {
      connectionStatus=s;
      if(!connectionDirty||force===true){
        var providers=s.providers||{},volc=providers.volcengine||(s.modelProvider!=='deepseek'?s:{}),ds=providers.deepseek||{};
        $('#aiProvider').value=s.modelProvider||'volcengine';
        $('#aiModel').value=volc.model||'doubao-seed-2-0-mini-260428';$('#aiVoice').value=volc.voice||'zh_female_xiaohe_uranus_bigtts';
        $('#aiDeepseekModel').value=ds.model||'deepseek-flash';$('#aiDeepseekVoice').value=ds.voice||'stella';providerFields();
      }
      var provName = s.modelProvider==='deepseek'?'DeepSeek 官方':'火山豆包';
      var voiceMap = {'zh_female_xiaohe_uranus_bigtts':'小何','zh_female_xiaoxue_uranus_bigtts':'绘本女声','zh_male_taocheng_uranus_bigtts':'小天','stella':'海星','tide':'暗潮'};
      var curVoice = voiceMap[s.voice] || '';
      var pProv = $('#aiPillProvider'), pText = $('#aiPillText'), pSpeech = $('#aiPillSpeech'), badge = $('#aiReadyBadge'), sum = $('#aiSettingsSummary');
      if (pProv) pProv.textContent = '平台：' + provName;
      if (pText) {
        pText.textContent = s.configured ? (s.verified ? '文字讲题：已就绪' : '文字讲题：待测试') : '文字讲题：未填写';
        pText.className = 'ai-pill ' + (s.configured ? (s.verified ? 'is-ok' : 'is-warn') : '');
      }
      if (pSpeech) {
        var spOk = s.speechConfigured && (s.ttsVerified || s.asrVerified);
        pSpeech.textContent = s.speechConfigured ? ((spOk ? '语音读题：已就绪' : '语音读题：待测试') + (curVoice ? ' · ' + curVoice : '')) : '语音读题：未填写';
        pSpeech.className = 'ai-pill ' + (s.speechConfigured ? (spOk ? 'is-ok' : 'is-warn') : '');
      }
      var allReady = !!(s.configured && s.verified);
      if (badge) { badge.textContent = allReady ? '运行正常' : (s.configured ? '待测试' : '待配置'); badge.className = 'cat-tag ' + (allReady ? 'tag-forest' : 'tag-amber'); }
      if (sum) sum.textContent = allReady ? '修改密钥与星芽声音' : '填写星芽密钥（首次配置）';
      if (!aiInitialFolded) {
        aiInitialFolded = true;
        if (owner && location.hash !== '#aiConnectionSettings') $('#aiConnectionSettings').open = !allReady;
      }
      $('#workerState').textContent = provName + ' · ' + (s.configured ? '讲题已配置' : '待填密钥');
      return ai('/api/ai/jobs').then(function (data) { if (Array.isArray(data.jobs)) { jobs = data.jobs.slice(0,12); renderJobs(); var waiting = jobs.find(function (j) { return j.status === 'running' || j.status === 'queued'; }); if (waiting) { jobs = jobs.filter(function (j) { return j.id !== waiting.id; }); watchJob(waiting); } } });
    });
  }
  function bind() {
    var smartEntry=document.querySelector('[data-smart-entry]');if(smartEntry)smartEntry.onclick=function(e){e.preventDefault();var settings=$('#aiConnectionSettings');if(settings.hidden){msg('智能服务连接由主管理员设置；当前账号仍可使用已配置的服务。');return;}settings.open=true;settings.scrollIntoView({block:'start',behavior:'smooth'});};
    $('#generateUnit').onchange=fillSupplementContext;
    $('#publishApproved').onchange=controls;
    ['#filterGrade','#filterSubject','#filterStatus'].forEach(function (id) { $(id).onchange = function () { page=0; renderRows(); }; });
    $('#bankSearch').oninput = function () { page=0; renderRows(); };
    $('#prevPage').onclick = function () { page--; renderRows(); }; $('#nextPage').onclick = function () { page++; renderRows(); };
    $('#refreshBank').onclick = function () { run(refresh); }; $('#newQuestion').onclick = function () { openEditor(null); };
    $('#closeEditor').onclick = function () { if (editorDirty && !window.confirm('放弃尚未保存的题目修改？')) return; $('#questionEditor').hidden = true; editing = null; editingDraft = null; editorDirty = false; sessionStorage.removeItem('kb_question_draft'); };
    $('#questionForm').addEventListener('input', function () { editorDirty = true; $('#publishApproved').checked = false;
      try { sessionStorage.setItem('kb_question_draft', JSON.stringify({base:conn.base,parentId:Auth&&Auth.actor()?Auth.actor().id:'',question:readQuestion(),draftId:editingDraft && editingDraft.id})); } catch (_) {}
    });
    window.addEventListener('beforeunload', function (e) { if (editorDirty) { e.preventDefault(); e.returnValue = ''; } });
    ['#qSubject','#qGrade','#qSemester'].forEach(function (id) { $(id).onchange = function () { fillUnits(); }; });
    $('#questionForm').onsubmit = function (e) { e.preventDefault(); run(function () {
      var q = readQuestion(), result = B.audit(q, catalog.units, catalog.questions);
      $('#editorAudit').textContent = result.issues.map(function (i) { return i.message; }).join('\n') || '规则检查通过；请核对答案、解析与教材范围。';
      $('#editorAudit').classList.toggle('error', result.verdict === 'block');
      if (result.verdict === 'block') throw new Error('规则检查未通过，尚未保存草稿。');
      var body = { expectedRevision:catalog.revision, action:'upsert', question:q };
      if (editingDraft) body.draftId = editingDraft.id;
      return api('/api/bank/drafts', body).then(function () { return refreshDrafts(); }).then(function () {
        msg('草稿已保存，尚未改变已发布题库。'); $('#questionEditor').hidden = true; editing = null; editingDraft = null; editorDirty = false; reviewedDrafts.clear(); sessionStorage.removeItem('kb_question_draft');
      });
    }); };
    $('#publishDrafts').onclick = function () { run(function () {
      var ids = Array.from(document.querySelectorAll('[data-draft]:checked')).map(function (el) { return el.dataset.draft; });
      if (!ids.length || !$('#publishApproved').checked) throw new Error('请选择草稿，并确认已核对题目、答案和解析。');
      if (ids.some(function (id) { return !reviewedDrafts.has(id); })) throw new Error('请先逐题展开“核对原题、答案和变式”，再确认发布。');
      return api('/api/bank/publish', {expectedRevision:catalog.revision,draftIds:ids,parentApproved:true,note:'家长确认发布'}).then(function (r) {
        return refresh().then(function () { if (catalog.revision < r.revision) throw new Error('发布回读未确认，请刷新核对。'); msg('已发布并回读确认 r' + r.revision + '，下一批练习使用。'); });
      });
    }); };
    $('#rollbackTarget').onchange = function () { $('#rollbackApproved').checked = false; };
    $('#rollbackBank').onclick = function () { run(function () {
      if (!$('#rollbackApproved').checked || $('#rollbackTarget').value === '') throw new Error('请选择历史版本并确认回退。');
      return api('/api/bank/rollback', {expectedRevision:catalog.revision,targetRevision:+$('#rollbackTarget').value,parentApproved:true})
        .then(function (r) { return refresh().then(function () { msg('已回退内容并发布为 r' + r.revision + '；当前批次保持不变。'); }); });
    }); };
    $('#ruleAuditSelected').onclick = function () { run(function () {
      $('#auditOutput').innerHTML = chosen().map(function (q) { var result = B.audit(q,catalog.units,catalog.questions);
        return '<div class="audit-item"><b>' + esc(q.id) + '</b><p>' + esc(result.issues.map(function (x) { return x.message; }).join('\n') ||
          '已通过已覆盖的规则；答案语义与教材适配仍需复核。') + '</p></div>'; }).join('');
    }); };
    $('#deepAuditSelected').onclick = function () { run(function () {
      return ai('/api/ai/jobs', {type:'audit',questionIds:chosen().map(function (q) { return q.id; }),
        curriculum:$('#aiCurriculum').value.trim(), reference:$('#aiReference').value.trim()}).then(watchJob);
    }); };
    $('#createPlan').onclick = function () { run(function () { return ai('/api/ai/plan').then(function (p) {
      $('#planOutput').innerHTML = '<p>' + esc(p.basis) + '</p>' + p.items.map(function (x, i) { return '<div class="plan-item"><b>' +
        esc(x.subject + ' · ' + x.unitName + ' · ' + x.kp) + '</b><p>' + esc(x.reason) + '</p><button class="pbtn" data-plan="' + i + '">按此范围补题</button></div>'; }).join('');
      document.querySelectorAll('[data-plan]').forEach(function (el) { el.onclick = function () { var x = p.items[+el.dataset.plan];
        $('#generateUnit').value = x.unitId; fillSupplementContext(); $('#generateKp').value = x.kp; $('#generateCount').value = Math.min(6,x.count); $('#aiReference').value+=' 本次补充依据：'+x.reason; }; });
    }); }); };
    $('#generateQuestions').onclick = function () { run(function () {
      var count = +$('#generateCount').value, unitId = $('#generateUnit').value;
      if (!Number.isInteger(count) || count < 1 || count > 6) throw new Error('每次请生成 1–6 题。');
      if (!$('#aiCurriculum').value.trim() || !$('#aiReference').value.trim() || !$('#generateKp').value.trim()) throw new Error('请填写教材范围、参考内容和知识点。');
      return ai('/api/ai/jobs', {type:'generate',unitId:unitId,kp:$('#generateKp').value.trim(),count:count,
        curriculum:$('#aiCurriculum').value.trim(),reference:$('#aiReference').value.trim()}).then(watchJob);
    }); };
    $('#aiConnectionSettings').addEventListener('input',function(){connectionDirty=true;});
    $('#aiProvider').onchange=function(){connectionDirty=true;providerFields();};
    $('#saveAIConnection').onclick=function(){run(function(){
      var ds=$('#aiProvider').value==='deepseek';
      var body=ds?{modelProvider:'deepseek',deepseekApiKey:$('#aiDeepseekKey').value.trim(),deepseekModel:$('#aiDeepseekModel').value.trim(),deepseekVoice:$('#aiDeepseekVoice').value,clearDeepseekApiKey:$('#clearDeepseekKey').checked}:
        {modelProvider:'volcengine',volcApiKey:$('#aiModelKey').value.trim(),volcSpeechKey:$('#aiSpeechKey').value.trim(),volcVoice:$('#aiVoice').value,volcModel:$('#aiModel').value.trim(),clearVolcApiKey:$('#clearAIKey').checked,clearVolcSpeechKey:$('#clearSpeechKey').checked};
      if((body.clearVolcApiKey&&body.volcApiKey)||(body.clearVolcSpeechKey&&body.volcSpeechKey)||(body.clearDeepseekApiKey&&body.deepseekApiKey))throw new Error('移除密钥时请将对应的密钥输入框留空。');
      return api('/api/ai/config',body).then(function(){
        ['#aiModelKey','#aiSpeechKey','#aiDeepseekKey'].forEach(function(id){$(id).value='';});
        ['#clearAIKey','#clearSpeechKey','#clearDeepseekKey'].forEach(function(id){$(id).checked=false;});
        connectionDirty=false;msg('连接已加密保存在电视；请分别验证文字和语音。');return checkWorker(true);
      });
    });};
    function requireSavedConnection(){if(connectionDirty)throw new Error('请先保存连接设置，再验证当前服务。');}
    function runCheck(route, pendingText){
      $('#aiCheckResult').textContent=pendingText;
      run(function(){
        return Promise.resolve().then(function(){requireSavedConnection();return api(route,{});}).then(watchJob,function(e){
          $('#aiCheckResult').textContent='验证未开始：'+(e&&e.message?e.message:'请先保存连接设置');
          throw e;
        });
      });
    }
    $('#testAIConnection').onclick=function(){runCheck('/api/ai/test','正在验证文字连接，请稍候…');};
    $('#testSpeechConnection').onclick=function(){runCheck('/api/ai/speech-test','正在验证语音接口，请稍候…');};

  }
  function boot() {
    conn = Auth && Auth.connection() || (/^https?:$/.test(location.protocol) ? {base:location.origin,token:''} : null);
    if (!conn || !conn.base) { $('#bankConnection').textContent = '请先从电视“手机管理”扫码进入。'; controls(); return; }
    for (var n=1;n<=6;n++) { $('#filterGrade').add(new Option(n+'年级',n)); $('#qGrade').add(new Option(n+'年级',n)); }
    bind(); controls();
    (Auth ? Auth.ensure(conn) : Promise.resolve()).then(function(){return Family?Family.load(conn):null;}).then(function () { document.body.dataset.ready = 'true';
      if(location.hash==='#aiConnectionSettings'&&Auth&&Auth.actor()&&Auth.actor().role==='owner'){
        var settings=$('#aiConnectionSettings');settings.hidden=false;settings.open=true;settings.scrollIntoView({block:'start'});
      }
      return refresh(); }).then(function () {
      $('#filterGrade').value = rememberedView ? rememberedView.grade : profile.grade;
      if (rememberedView) { $('#filterSubject').value = rememberedView.subject; $('#filterStatus').value = rememberedView.status; $('#bankSearch').value = rememberedView.search; page = rememberedView.page || 0; }
      renderRows();
      try { var pendingEditor = JSON.parse(sessionStorage.getItem('kb_question_draft') || 'null');
        if (pendingEditor && pendingEditor.base === conn.base && (pendingEditor.parentId||'')===(Auth&&Auth.actor()?Auth.actor().id:'')) {
          var original = catalog.questions.find(function (q) { return q.id === pendingEditor.question.id; });
          openEditor(pendingEditor.question, drafts.find(function (d) { return d.id === pendingEditor.draftId; }));
          editing = original || null; editorDirty = true; controls(); msg('已恢复未保存的题目修改，请核对后保存。');
        }
      } catch (_) {}
      return checkWorker().catch(function (e) { $('#workerState').textContent = '智能功能暂不可用：' + e.message + '。已发布题库仍可正常使用。'; });
    }).catch(function (e) { msg(e.message,true); });
    window.addEventListener('kb-parent-expired', function () { document.body.dataset.ready = 'false'; $('#publishApproved').checked = false; controls();
      Auth.ensure(conn).then(function () { location.reload(); }, function (e) { msg(e.message,true); }); });
    if(Family)Family.beforeChange(function(){if(busy)return false;if(editorDirty&&!confirm('尚未保存题目，放弃修改并切换孩子？'))return false;editorDirty=false;$('#questionEditor').hidden=true;sessionStorage.removeItem('kb_question_draft');return true;});
    window.addEventListener('kb-child-change',function(){selected.clear();reviewedDrafts.clear();page=0;refresh().then(function(){$('#filterGrade').value=profile.grade;renderRows();}).catch(function(e){msg(e.message,true);});});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();
