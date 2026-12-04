/* 家长端：配置先读后改、显式保存和回读；远程记录只保存在页面内存。 */
(function () {
  'use strict';
  var C = window.KBTVCore, D = window.KBParentDomain, Auth = window.KBParentAuth, Family = window.KBFamily;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var params = new URLSearchParams(location.search), demo = params.get('demo') === '1';
  var base = '', token = '', ready = false, busy = false, polling = false, dirty = false;
  var revision = '', saved = null, state = C.defaults(), draft = D.editable(state);
  var records = { daily: {}, progress: {}, gateState: {}, app: {} };
  var bank = { QUESTIONS: [], BY_ID: {} }, bankRevision = -1;
  var epoch = 0, reloadRequested = false, saveFeedback = '', busyText = '正在读取电视数据…', recordsLoaded = false;
  var courses = [], officialBooks = [], connectionError = false;
  var guardStatus = null;
  function learningSettings(){if(!draft.gate.learning)draft.gate.learning=D.clone(C.defaults().gate.learning);return draft.gate.learning;}
  function renderLearningCourses(){var l=learningSettings(),p=draft.profile,available=courses.filter(function(c){return c.grade===p.grade&&(!p.semester||!c.semester||c.semester===p.semester)&&p.subjects.indexOf(c.subject)>=0&&(!p.unitIds.length||c.unitIds.some(function(id){return p.unitIds.indexOf(id)>=0;}));});
    var poolIds={};C.buildPool(currentState(),bank).forEach(function(q){poolIds[q.id]=true;});
    var launch=$('#learningLaunchCourse'),selected=launch.value;launch.innerHTML=available.filter(function(c){return l.courseIds.indexOf(c.id)>=0;}).map(function(c){return '<option value="'+C.esc(c.id)+'">'+C.esc(c.title)+'</option>';}).join('');if([].some.call(launch.options,function(o){return o.value===selected;}))launch.value=selected;
    $('#cfgLearningCourses').innerHTML=available.map(function(c){var n=c.questionIds.filter(function(id){return poolIds[id];}).length;return '<button type="button" class="pchip '+(l.courseIds.indexOf(c.id)>=0?'on':'')+'" data-learning-course="'+C.esc(c.id)+'" aria-pressed="'+(l.courseIds.indexOf(c.id)>=0)+'">'+C.esc(c.title)+' · 配套'+n+'题</button>';}).join('')||'<p class="pnote">当前范围尚未选择可自动学练的教材。请到课程页核对实际版本，准备并开启按课学练。</p>';
    var bookIds=l.bookIds||[];if(bookIds.length){$('#cfgLearningCourses').insertAdjacentHTML('beforeend','<h3>已开放教材</h3><p class="pnote">教材内课时由孩子选择，范围独立于常规练习科目与单元。更改年级或册次前请移除不匹配的教材。</p>'+bookIds.map(function(id){var book=officialBooks.find(function(b){return b.id===id;});return '<button type="button" class="pchip on" data-learning-book="'+C.esc(id)+'">移除 · '+C.esc(book?book.title:id)+'</button>';}).join(''));$('#cfgLearningCourses').querySelectorAll('[data-learning-book]').forEach(function(b){b.onclick=function(){if(!ready||busy)return;l.bookIds=bookIds.filter(function(id){return id!==b.dataset.learningBook;});markDirty();renderLearningCourses();};});}
    $('#cfgLearningCourses').insertAdjacentHTML('beforeend','<p><a class="pbtn" href="courses.html">选择全科教材、配题和查看课程记录</a></p>');
    $$('#cfgLearningCourses [data-learning-course]').forEach(function(b){b.onclick=function(){if(!ready||busy)return;var ids=l.courseIds,i=ids.indexOf(b.dataset.learningCourse);if(i<0)ids.push(b.dataset.learningCourse);else ids.splice(i,1);markDirty();};});
  }
  function message(text, error) {
    connectionError = false;
    var el = $('#pMsg'); el.hidden = !text; el.textContent = text || '';
    el.classList.toggle('error', !!error);
    saveFeedback = text || ''; var local = $('#saveStatus'); if (local) local.textContent = saveFeedback;
  }
  function errorText(error) { return Auth && Auth.errorText ? Auth.errorText(error) : error.message; }
  function renderTaskMode() {
    var l = learningSettings();
    $('#cfgTaskKind').value = l.enabled ? 'learning' : 'practice';
    $('#practiceQuantity').hidden = l.enabled;
    $('#learningQuantity').hidden = !l.enabled;
    $('#courseQuantity').hidden = !l.enabled;
    $('#learningRules').hidden = !l.enabled;
    if(l.enabled&&(!l.confirmed||!(l.courseIds.length||(l.bookIds||[]).length)))$('#learningRules .task-options').open=true;
    $$('[data-study-parent="setup"]').forEach(function(el){el.hidden=!l.enabled;});
    $('#taskModeHint').textContent = l.enabled ? '选 30 表示每课最多 30 题，新设置下一轮生效。' : '控制每次弹出的题数，新设置下一轮生效。';
    $('#learningLaunchCourse').closest('.pfield').hidden = l.automatic === true;
    $('#btnLearningLaunch').textContent = l.automatic ? '开始系统推荐任务' : '发起本次任务';
  }
  function request(path, body) {
    if (Family && Family.id() && ['/api/settings','/api/learning','/api/force','/api/reset','/api/tasks'].indexOf(path)>=0) path+='?child='+encodeURIComponent(Family.id());
    var headers = Object.assign({ 'X-KB-Token': token }, Auth ? Auth.headers(base) : {});
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeout;
    var operation = fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var e = new Error(r.status === 403 ? '登录凭据无效，请重新使用家长管理密码登录。' :
            r.status === 404 ? '盒子版本不支持此管理功能，请更新程序。' : data.error || ('请求失败 HTTP ' + r.status));
          e.status = r.status; if (r.status === 401 && Auth) Auth.expire(); throw e;
        }
        return data;
      });
    });
    var limit = new Promise(function (_, reject) { timeout = setTimeout(function () {
      if (ctrl) ctrl.abort(); reject(new Error('连接超时，请检查盒子和手机的网络。'));
    }, 10000); });
    return Promise.race([operation, limit]).then(function (x) { clearTimeout(timeout); return x; },
      function (e) { clearTimeout(timeout); throw new Error(errorText(e)); });
  }
  function currentState() {
    var s = D.clone(state); s.profile = D.clone(draft.profile); s.gate = D.clone(draft.gate);
    Object.keys(draft.adaptive).forEach(function (k) { s.adaptive[k] = draft.adaptive[k]; });
    s.daily = records.daily || {}; s.progress = records.progress || {}; s.gateState = records.gateState || {};
    return s;
  }
  function updateControls() {
    document.body.dataset.ready = ready ? 'true' : 'false';document.body.dataset.dirty=dirty?'true':'false';
    var archived=Family&&Family.selected()&&Family.selected().archived;
    var readOnly=Auth&&Auth.actor()&&Auth.actor().role==='viewer';
    $('#settingsForm').disabled = !ready || busy || archived || readOnly;
    $('#btnSave').disabled = !ready || busy || !dirty || archived || readOnly;
    $('#btnForce').disabled = !ready || busy || archived || readOnly;
    $('#btnReset').disabled = !ready || busy || archived;
    $('#btnReset').hidden = !!(Family&&Family.actor()&&Family.actor().role!=='owner');
    $('#btnConnect').disabled = busy;
    var guardDisabled = !ready || busy || readOnly || !guardStatus;
    $('#guardControl').hidden = demo;
    $('#btnGuardToggle').disabled = guardDisabled;
    $('#btnGuardToggle').setAttribute('aria-checked', String(!!(guardStatus && guardStatus.enabled)));
    $('#btnGuardRecover').disabled = guardDisabled;
    $('#btnGuardRecover').hidden = !guardStatus || !guardStatus.enabled || guardStatus.running;
    $('#guardStatusNote').textContent = !guardStatus ? (busy ? '正在读取守护状态…' : '暂未读到电视守护状态，连接恢复后可操作。') :
      [guardStatus.note, readOnly ? '当前账号仅可查看守护状态。' : ''].filter(Boolean).join(' ');
    $('#saveStatus').textContent = busy ? busyText : !ready ? '连接电视后可修改规则。' :
      saveFeedback || (dirty ? '有未保存的修改，点击右侧立即同步到电视。' : demo ? '演示模式设置已保存。' : '与电视当前规则一致。');
    if(readOnly&&ready)$('#saveStatus').textContent='当前为只读账号，如需修改请联系主管理员。';
    var ownerOnly = !(Family && Family.actor() && Family.actor().role !== 'owner');
    if ($('#tvUpdateBox')) $('#tvUpdateBox').hidden = demo || !ownerOnly;
    if ($('#btnApkUpload')) $('#btnApkUpload').disabled = !ready || busy || !ownerOnly;
    if ($('#btnUpdateCheck')) $('#btnUpdateCheck').disabled = !ready || busy || !ownerOnly;
    if ($('#btnUpdateInstall')) $('#btnUpdateInstall').disabled = !ready || busy || !ownerOnly;
    if(Family&&Family.selected()&&Family.selected().enabled===false)$('#btnForce').disabled=true;
  }
  function setUpdateState(text, tone, pct) {
    var box = $('#tvUpdateState'), wrap = $('#tvUpdateBarWrap'), bar = $('#tvUpdateBar');
    if (box) {
      box.textContent = text || '';
      box.classList.toggle('is-ok', tone === 'ok');
      box.classList.toggle('is-err', tone === 'err');
      box.classList.toggle('is-busy', tone === 'busy');
    }
    if (wrap && bar) {
      var showBar = typeof pct === 'number' && pct >= 0;
      wrap.hidden = !showBar;
      if (showBar) bar.style.width = Math.min(100, Math.max(0, pct)) + '%';
    }
  }
  function renderUpdateStatus(u) {
    var installBtn = $('#btnUpdateInstall'), urlInput = $('#updateUrlInput');
    if (!u) return;
    var ver = u.currentVersion ? ('当前版本 ' + u.currentVersion + '（' + u.currentCode + '）') : '';
    var detail = u.message || (u.state === 'downloading' ? ('正在接收更新 ' + (u.progress || 0) + '%') : u.hasReadyApk ? '新安装包已就绪，点击下方按钮在电视确认安装' : '可以直接选手机里的 .apk 传给电视，不用再插 U 盘。');
    var tone = u.state === 'error' ? 'err' : (u.state === 'ready' || u.state === 'installing') ? 'ok' : (u.busy || u.state === 'checking' || u.state === 'downloading') ? 'busy' : '';
    var pct = (u.busy || u.state === 'downloading') ? (u.progress || 0) : -1;
    setUpdateState([ver, detail].filter(Boolean).join(' · '), tone, pct);
    if (urlInput && !urlInput.value && u.savedUrl) urlInput.value = u.savedUrl;
    if (installBtn) installBtn.hidden = !u.hasReadyApk;
  }
  function refreshUpdateStatus() {
    if (demo || !ready) return Promise.resolve();
    return request('/api/update/status').then(renderUpdateStatus).catch(function () {});
  }
  function pollUpdateProgress(tries) {
    if (tries <= 0 || demo || !ready) return;
    request('/api/update/status').then(function (u) {
      renderUpdateStatus(u);
      if (u.busy || u.state === 'checking' || u.state === 'downloading') {
        setTimeout(function () { pollUpdateProgress(tries - 1); }, 1000);
      }
    }).catch(function () {});
  }
  async function uploadApkToTv() {
    var input = $('#apkUploadFile'), file = input && input.files && input.files[0];
    if (!ready || busy || demo) return;
    if (!file) {
      var pickMsg = '请先点击上面的「选择文件」，选一个 .apk 安装包。';
      setUpdateState(pickMsg, 'err', -1);
      message(pickMsg, true);
      return;
    }
    busyText = '正在把安装包传到电视…'; busy = true; updateControls();
    setUpdateState('准备上传安装包到电视，请保持手机和电视在同一 Wi-Fi…', 'busy', 0);
    try {
      var data = await new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', base + '/api/update/upload', true);
        xhr.timeout = 90000;
        xhr.setRequestHeader('X-KB-Token', token);
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        var authHeaders = Auth ? Auth.headers(base) : {};
        Object.keys(authHeaders).forEach(function (k) { xhr.setRequestHeader(k, authHeaders[k]); });
        xhr.upload.onprogress = function (ev) {
          if (ev.lengthComputable && ev.total > 0) {
            var pct = Math.min(99, Math.round((ev.loaded * 100) / ev.total));
            setUpdateState('正在上传安装包到电视 ' + pct + '%…', 'busy', pct);
          }
        };
        xhr.onload = function () {
          var parsed = {};
          try { parsed = JSON.parse(xhr.responseText || '{}'); } catch (_) {}
          if (xhr.status >= 200 && xhr.status < 300 && parsed.ok !== false) resolve(parsed);
          else reject(new Error(parsed.error || ('上传失败 HTTP ' + xhr.status)));
        };
        xhr.onerror = function () { reject(new Error('网络连接中断，请检查手机和电视是否在同一 Wi-Fi。')); };
        xhr.ontimeout = function () { reject(new Error('上传超时，请重试。')); };
        xhr.send(file);
      });
      renderUpdateStatus(data);
      message(data.message || '安装包已传到电视，请在电视用遥控器确认安装。');
      if (input) input.value = '';
    } catch (e) {
      var err = e.message || '上传失败';
      setUpdateState(err, 'err', -1);
      message(err, true);
    } finally {
      busy = false; updateControls();
    }
  }
  function markDirty() { dirty = true; saveFeedback = ''; persistDraft(); updateControls(); renderPool(); }
  function persistDraft() {
    if (demo || !base) return;
    try { var key=draftKey(),all=JSON.parse(sessionStorage.getItem('kb_parent_drafts')||'{}');if(dirty)all[key]={base:base,revision:revision,draft:draft};else delete all[key];sessionStorage.setItem('kb_parent_drafts',JSON.stringify(all)); } catch (_) {}
  }
  var draftOwner='';
  function draftKey(){return base+'|'+draftOwner+'|'+(Family&&Family.id()||'child-1');}
  function renderFields() {
    var p = draft.profile, g = draft.gate, a = draft.adaptive;
    $('#cfgGrade').value = p.grade; $('#cfgSem').value = p.semester;
    $$('#cfgSubjects .pchip').forEach(function (el) { var on = p.subjects.indexOf(el.dataset.sub) >= 0; el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); });
    $$('#cfgTypes .pchip').forEach(function (el) { var on = p.types.indexOf(el.dataset.type) >= 0; el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); });
    var prior=(saved||draft).gate;
    function select(id,key,value,old){var el=$(id);el.innerHTML=D.ruleChoiceOptions(key,value,old);}
    select('#cfgInterval','interval',g.intervalMinutes,prior.intervalMinutes);
    select('#cfgBatch','questions',g.batchQuestions,prior.batchQuestions);
    select('#cfgDaily','daily',g.dailyMinutes,prior.dailyMinutes);$('#cfgFrom').value = g.activeFrom; $('#cfgTo').value = g.activeTo;
    $('#cfgRequireCorrect').checked = g.requireCorrect; $('#cfgAdaptiveOn').checked = a.enabled;
    $('#bootQuizField').hidden = typeof g.bootQuiz !== 'boolean'; $('#cfgBootQuiz').checked = g.bootQuiz !== false;
    $('#cfgTutorEnabled').checked = g.tutorEnabled !== false;
    $('#cfgTutorVoiceEnabled').checked = g.tutorVoiceEnabled === true;
    $('#cfgTarget').value = Math.round(a.targetAccuracy * 100); $('#cfgStartDiff').value = a.startDifficulty;
    var l=learningSettings(),old=prior.learning||{};$('#cfgLearningOn').checked=l.enabled;$('#cfgLearningAutomatic').checked=l.automatic===true;
    select('#cfgLearningMinutes','study',l.minutes,old.minutes);select('#cfgLearningQuestions','questions',l.questions,old.questions);
    $('#cfgLearningDefault').value=l.defaultMode;$('#cfgLearningConfirmed').checked=l.confirmed;
    $('#learningLaunchCourse').closest('.pfield').hidden=l.automatic===true;$('#btnLearningLaunch').textContent=l.automatic?'开始系统推荐任务':'发起本次任务';
    $$('#cfgLearningModes [data-mode]').forEach(function(b){var on=l.modes.indexOf(b.dataset.mode)>=0;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
    renderTaskMode(); renderUnits(); renderPool(); renderRuntime(); updateControls();
  }
  function renderRuntime() {
    $('#curDiff').textContent = '电视当前难度：' + Number(state.adaptive.currentDifficulty || 3).toFixed(1) + ' 星。';
  }
  function renderUnits() {
    var opts = C.unitOptions(currentState(), bank), selected = draft.profile.unitIds;
    $('#cfgUnits').innerHTML = opts.length ? opts.map(function (u) {
      return '<button type="button" class="pchip' + (selected.indexOf(u.unitId) >= 0 ? ' on' : '') +
        '" data-unit="' + C.esc(u.unitId) + '" aria-pressed="' + (selected.indexOf(u.unitId) >= 0) + '">' +
        C.esc(u.name) + '（' + u.count + '）</button>';
    }).join('') : '<span class="pnote">题库加载中…</span>';
    $('#unitsHint').textContent = selected.length ? '已选 ' + selected.length + ' 单元' : '默认全部单元';
    $$('#cfgUnits [data-unit]').forEach(function (el) { el.addEventListener('click', function () {
      if (!ready || busy) return;
      var i = draft.profile.unitIds.indexOf(el.dataset.unit);
      if (i >= 0) draft.profile.unitIds.splice(i, 1); else draft.profile.unitIds.push(el.dataset.unit);
      markDirty(); renderUnits();
    }); });
  }
  function renderPool() {
    renderLearningCourses();
    var p = draft.profile;
    $('#poolInfo').textContent = (demo ? '演示范围：' : dirty ? '待保存范围：' : ready ? '当前题库：' : '未连接：') +
      p.grade + '年级 · ' + p.subjects.join('/') + ' · ' +
      (bank.QUESTIONS.length ? '共 ' + C.buildPool(currentState(), bank).length + ' 题' : '题库加载中');
  }
  function renderBoard() {
    var flow=records.gateState&&records.gateState.pending&&records.gateState.pending.flow;
    var pending=records.gateState&&records.gateState.pending,round=$('#ruleRoundNote'),count=pending&&pending.questionIds&&pending.questionIds.length;
    round.hidden=!count;round.textContent=count?'电视本轮已有 '+count+' 道题；保存后下一轮生效。':'';
    $('#learningCurrentTask').textContent=flow ? '进行中：'+(flow.course?flow.course.title:'待选课')+' · '+({studyIntro:'起点测试',studyPlan:'查看计划',studyQuiz:'配套练习',choose:'待选择',learning:'学习中',selecting:'选题中',practice:'练习中',error:'需处理'}[flow.stage]||flow.stage) : '当前无进行中的课程任务。';
    $('#btnLearningCancel').hidden=!flow;
    var ring=$('#todayRingArc');
    if (!recordsLoaded) {
      ['#todayQs','#todayMin','#todayPct','#todayAccuracy'].forEach(function (id) { $(id).textContent = '—'; });
      if(ring)ring.style.strokeDashoffset='226.2';
      $('#recordSource').textContent = '待同步';
      $('#todayState').textContent = ''; $('#trend').innerHTML = ''; $('#kpTable').innerHTML = ''; $('#wrongTable').innerHTML = ''; return;
    }
    var s = currentState(), rec = C.dailyRec(s), budget = s.gate.dailyMinutes * 60;
    var pct = Math.min(100, Math.round((rec.seconds || 0) / budget * 100));
    $('#todayQs').textContent = (rec.questions || 0) + ' 题';
    $('#todayLearnMin').textContent=C.fmtDuration(rec.learningSeconds||0);$('#todayLessons').textContent=(rec.lessons||0)+' 次';
    $('#todayAccuracy').textContent = rec.questions ? Math.round((rec.right || 0) / rec.questions * 100) + '%' : '—';
    $('#todayMin').textContent = C.fmtDuration(rec.seconds || 0); $('#todayPct').textContent = pct + '%';
    $('#todayBar').style.width = pct + '%';
    if(ring)ring.style.strokeDashoffset = String(Math.max(0, 226.2 * (1 - pct / 100)).toFixed(1));
    $('#todayState').textContent = pct >= 100 ? '今日目标已达成，电视继续按观看间隔守护。' :
      '每日目标 ' + s.gate.dailyMinutes + ' 分钟，还差 ' + C.fmtDuration(Math.max(0, budget - (rec.seconds || 0))) + '。';
    var series = C.dailySeries(s, 7), max = Math.max.apply(null, [1].concat(series.map(function (x) { return x.questions; })));
    $('#trend').innerHTML = series.map(function (x) {
      return '<div class="pb"><i style="height:' + Math.max(4, Math.round(x.questions / max * 64)) +
        'px"></i><em>' + C.esc(x.label) + '</em><em>' + x.questions + '题</em></div>';
    }).join('');
    var stats = D.learning(records, bank.QUESTIONS);
    var kpBadge = $('#kpCountBadge'), wrongBadge = $('#wrongCountBadge');
    if (kpBadge) kpBadge.textContent = stats.kps.length ? stats.kps.length + ' 项' : '暂无';
    if (wrongBadge) { wrongBadge.textContent = stats.wrong.length ? stats.wrong.length + ' 题待巩固' : '无错题'; wrongBadge.classList.toggle('has-warn', stats.wrong.length > 0); }
    $('#kpTable').innerHTML = stats.kps.slice(0, 12).map(function (k) {
      return '<article class="learning-card"><b>' + C.esc(k.kp) + '</b><p>' + k.seen + ' 次练习 · 正确率 ' + Math.round(k.mastery * 100) +
        '%</p><div class="pbar"><i style="width:' + Math.round(k.mastery * 100) + '%"></i></div></article>';
    }).join('') || '<p class="pnote">暂无知识点记录，练习后自动生成。</p>';
    $('#wrongTable').innerHTML = stats.wrong.slice(0, 20).map(function (x) {
      return '<article class="learning-card"><small>' + C.esc(x.q.subject) + ' ' + x.q.grade + '年级 · ' + C.esc(x.q.unitName) + '</small><p>' + C.esc(x.q.stem) +
        '</p><p class="wrong-count-tag">答错 ' + x.rec.wrong + ' 次</p><details><summary>查看答案与解析</summary><p><b>答案：</b>' + C.esc(Array.isArray(x.q.answer) ? x.q.answer.join('、') : x.q.answer) +
        '</p><p>' + C.esc(x.q.analysis) + '</p></details></article>';
    }).join('') || '<p class="pnote">' + (ready ? '真棒！目前没有待巩固错题' : '连接后同步错题') + '</p>';
    var nowStr = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    $('#recordSource').textContent = demo ? '演示数据' : ready ? ('已同步 ' + nowStr) : '待同步';
  }
  function showStatus(s) {
    var known = typeof s.enabled === 'boolean' && typeof s.running === 'boolean';
    var notes = {disabled:'家长已暂停守护，开启后继续计时。', stopped:'已启用守护，但电视服务未运行，请重新启动。', standby:'电视已待机，唤醒后继续计时。', foreground:'电视正在使用成长冒险岛，返回观看节目后继续计时。', outside:'当前不在观看成员的守护时段内。', no_viewers:'请先选择本次观看的孩子。', answering:'电视上有未完成的练习，完成后继续计时。', learning:'电视上有课程任务，完成后继续计时。', due:'任务已到点，等待电视显示题页。', task:'正在处理已有学习任务。', starting:'电视正在读取观看计时。', paused:'观看计时已暂停。', counting:'正在累计观看时间，到点后显示学习任务。'};
    var reason = known && !s.enabled ? 'disabled' : known && !s.running ? 'stopped' : (s.guardReason || s.phase);
    guardStatus = known ? { enabled: s.enabled, running: s.running, note: notes[reason] || '等待电视确认计时状态。' } : null;
    var dot = $('#guardLiveDot');
    if (dot) { dot.classList.toggle('is-on', !!(known && s.enabled && s.running)); dot.classList.toggle('is-warn', !!(known && (!s.enabled || !s.running))); }
    var names = { counting: '计时中', answering: '答题中', learning:'学习中', stopped: '未运行', standby: '待机中', paused: '已暂停' };
    var phase = known && !s.enabled ? '守护已暂停' : known && !s.running ? '守护待恢复' : names[s.phase] || '未知';
    $('#gatePhase').textContent = demo ? '演示模式' : phase + (s.childName && s.phase !== 'stopped' ? ' · ' + s.childName : '');
    var paused=s.phase==='paused'||s.phase==='standby';
    var nextLabel=$('#nextGateLabel');if(nextLabel)nextLabel.textContent=s.phase==='learning'?'当前':s.phase==='answering'?'进度':paused?'剩余':'距出题';
    $('#nextGate').textContent = s.phase === 'learning' ? (s.courseTitle || '选课中') : s.phase === 'answering' ? ((s.pendingIndex || 0) + 1) + '/' + s.pendingCount + '题' :
      s.phase === 'counting' ? C.fmtDuration(typeof s.remainingSeconds === 'number' ? s.remainingSeconds :
        Math.max(0, (s.intervalMinutes || draft.gate.intervalMinutes) * 60 + (s.bonusSeconds || 0) - (s.accumulatedSec || 0))) : '—';
    $('#verInfo').textContent = '电视端版本 ' + (s.version || '—') + ' · 内核 ' + C.CORE_VER;
    updateControls();
  }
  function adopt(snapshot) {
    if (!snapshot || !snapshot.config || !snapshot.revision) throw new Error('盒子返回的设置不完整。');
    state = D.clone(snapshot.config); saved = D.editable(snapshot.config); draft = D.clone(saved);
    revision = snapshot.revision; dirty = false; ready = true; renderFields();
  }
  function refreshBank() {
    if (demo) return new Promise(function (resolve) { C.loadBank(function (b) {
      bank = b; renderUnits(); renderPool(); renderBoard(); resolve();
    }, { all: true }); });
    return request('/api/bank').then(function (b) {
      bank = { QUESTIONS: [], BY_ID: {} };
      var disabled = b.disabled || [];
      (b.questions || []).forEach(function (q) { bank.BY_ID[q.id] = q; if (disabled.indexOf(q.id) < 0) bank.QUESTIONS.push(q); });
      bankRevision = b.revision; $('#bankVersion').textContent = b.baseVersion + ' / r' + b.revision;
      renderUnits(); renderPool(); renderBoard();
    });
  }
  function readAll(discard) {
    if (!ready || busy) return Promise.resolve();
    if (polling) { if (discard) reloadRequested = true; return Promise.resolve(); }
    polling = true;
    var requestEpoch = epoch;
    return Promise.all([request('/api/settings'), request('/api/learning'), request('/api/status')]).then(function (all) {
      if (requestEpoch !== epoch || busy) return;
      var focused = document.activeElement;
      var editing = focused && $('#settingsForm').contains(focused) && /^(INPUT|SELECT)$/.test(focused.tagName);
      if (discard || (!dirty && !editing)) {
        adopt(all[0]); if (discard) message('已重新读取盒子最新配置。');
      }
      else if (all[0].revision !== revision) {
        $('#saveStatus').textContent = '其他设备已修改配置；当前草稿保留，请重新读取后核对。';
      }
      records = all[1]; recordsLoaded = true; state.adaptive.currentDifficulty = all[0].config.adaptive.currentDifficulty;
      showStatus(all[2]); renderRuntime(); renderBoard();
      $('#connectionStatus').textContent = '已连接电视 · 状态已同步';
      if (connectionError) { message(''); updateControls(); }
      if (typeof all[2].bankRevision === 'number' && all[2].bankRevision !== bankRevision) refreshBank().catch(function () {});
    }).catch(function (e) {
      if (requestEpoch !== epoch) return;
      $('#connectionStatus').textContent = '连接中断：' + e.message;
      $('#gatePhase').textContent = '离线 · 上次数据'; $('#nextGate').textContent = '—';
      guardStatus = null; updateControls();
      message('暂未读到电视数据，已保留上次数据和未保存修改。' + errorText(e), true);
      connectionError = true;
    }).then(function () { polling = false; if (reloadRequested) { reloadRequested = false; return readAll(true); } });
  }
  function connect(event) {
    if (event) event.preventDefault();
    if (busy || dirty) { message('请先保存或重新读取，避免丢失未保存修改。', true); return; }
    var value = $('#boxAddress').value.trim();
    try {
      var u = new URL(/^https?:\/\//i.test(value) ? value : 'http://' + value);
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Error();
      base = u.origin; token = $('#boxToken').value.trim() || u.searchParams.get('t') || new URLSearchParams(u.hash.slice(1)).get('pair') || '';
    } catch (_) { message('请填写盒子首页显示的 HTTP 地址。', true); return; }
    var mine = ++epoch; ready = false; recordsLoaded = false; guardStatus = null; guardFeedback(''); busyText = '正在读取电视数据…'; busy = true; updateControls();
    $('#connectionStatus').textContent = '请使用家长管理密码登录'; message('');
    $('#connectionPanel').open = false;
    (Auth ? Auth.ensure({base:base,token:token}) : Promise.reject(new Error('家长登录组件未加载，请刷新页面。'))).then(function () {
      if (mine !== epoch) return;
      return Family ? Family.load({base:base,token:''}) : null;
    }).then(function(){
      if(mine!==epoch)return;return request('/api/settings');
    }).then(function (s) {
      if (mine !== epoch) return;
      draftOwner=Auth&&Auth.actor()?Auth.actor().id:''; adopt(s); token = ''; $('#boxToken').value = '';
      var rememberedDraft;
      try { rememberedDraft = JSON.parse(sessionStorage.getItem('kb_parent_drafts') || '{}')[draftKey()]; } catch (_) {}
      if (rememberedDraft && rememberedDraft.base === base) {
        draft = rememberedDraft.draft; revision = rememberedDraft.revision; dirty = true; renderFields();
        message('已恢复未保存的修改，请核对后保存。');
      }
      $('#boxAddress').value = base; $('#boxToken').value = token;
      $('#deviceInfo').textContent = base; $('#connectionStatus').textContent = '已连接电视 · 状态已同步';
      $('#connectionPanel').open = false;
      return Promise.all([request('/api/learning').then(function (r) { records = r; recordsLoaded = true; renderBoard(); }),
        request('/api/status').then(showStatus), refreshBank(), refreshUpdateStatus()]);
    }).catch(function (e) {
      if (mine !== epoch) return;
      message(e.message, true); $('#connectionStatus').textContent = ready ? '设置已读取，部分数据暂时不可用' : '尚未连接';
      $('#connectionPanel').open = !ready;
    }).then(function () { busy = false; updateControls(); });
  }
  function save() {
    if (!ready || busy || !dirty) return;
    var g=draft.gate,prior=(saved||draft).gate,l=g.learning,previous=prior.learning||{};
    if(!D.validRuleChoice('interval',g.intervalMinutes,prior.intervalMinutes)||!D.validRuleChoice('daily',g.dailyMinutes,prior.dailyMinutes)||
       !D.validRuleChoice('questions',g.batchQuestions,prior.batchQuestions)||!D.validRuleChoice('study',l.minutes,previous.minutes)||
       !D.validRuleChoice('questions',l.questions,previous.questions)){
      message('请从列表选择时间和题数，再保存。',true);return;
    }
    var errors = D.validate(draft);
    if (errors.length) { message(errors.join('\n'), true); return; }
    if (bank.QUESTIONS.length && !C.buildPool(currentState(), bank).length) {
      message('当前出题范围没有可用题目，请调整科目、单元或题型。', true); return;
    }
    if (demo) { state = D.mergeConfig(C.load(), draft); C.saveConfig(state); saved = D.clone(draft);
      dirty = false; renderFields(); message('仅保存到本机演示。'); return; }
    busyText = '正在保存并核对…'; busy = true; ++epoch; updateControls(); message('');
    var saveEpoch = epoch;
    var expected = D.clone(draft);
    request('/api/settings', { expectedRevision: revision, config: expected }).then(function () {
      return request('/api/settings');
    }).then(function (echo) {
      if (JSON.stringify(D.editable(echo.config)) !== JSON.stringify(expected))
        throw new Error('盒子配置在保存后发生变化，请重新读取核对；当前草稿已保留。');
      adopt(echo); persistDraft(); message('已保存到电视。'+D.ruleSummary(echo.config.gate)+' 本轮已出的题保持原样。');
    }).catch(function (e) {
      if (saveEpoch !== epoch) return;
      message(e.message, true); $('#saveStatus').textContent = '保存未确认，草稿保留。';
    }).then(function () { busy = false; updateControls(); });
  }
  function action(path, label, body) {
    if (!ready || busy) return;
    if (demo) { message('本机演示不执行盒子维护操作。', true); return; }
    busyText = '正在处理操作…'; busy = true; updateControls(); message('');
    request(path, body || {}).then(function () { message(label); }).catch(function (e) { message('操作失败：' + e.message, true); })
      .then(function () { busy = false; updateControls(); return readAll(false); });
  }
  function guardFeedback(text, isError) {
    var el = $('#guardFeedback');
    el.textContent = text;
    el.classList.toggle('error', !!isError);
  }
  async function changeGuard(enable) {
    var actor = Auth && Auth.actor();
    if (!ready || busy || demo || !guardStatus || !actor || actor.role === 'viewer') return;
    if (!enable && !window.confirm('暂停整台电视的守护？暂停期间不会计时或自动出题，已有任务和学习进度会保留。')) return;
    var mine = ++epoch;
    busyText = enable ? '正在开启守护…' : '正在暂停守护…';
    busy = true;
    guardFeedback(busyText);
    updateControls();
    try {
      var result = await request('/api/service', { action: enable ? 'start' : 'stop' });
      if (result.ok !== true) throw new Error([result.error, result.hint].filter(Boolean).join('。') || '电视未接受操作。');
      for (var attempt = 0; attempt < 5; attempt++) {
        var status = await request('/api/status');
        if (mine !== epoch) return;
        showStatus(status);
        if (status.enabled === enable && status.running === enable) {
          guardFeedback(enable ? '电视已开启守护。' : '电视已暂停守护。');
          return;
        }
        if (attempt < 4) await new Promise(function (resolve) { setTimeout(resolve, 500); });
      }
      throw new Error('电视暂未确认操作结果。');
    } catch (error) {
      if (mine === epoch) {
        guardFeedback(error.message, true);
        try {
          var latest = await request('/api/status');
          if (mine === epoch) showStatus(latest);
        } catch (_) {
          if (mine === epoch) { guardStatus = null; $('#gatePhase').textContent = '状态待确认'; }
        }
      }
    } finally {
      busy = false;
      updateControls();
    }
  }
  function bind() {
    window.addEventListener('kb-study-changed',function(){if(!dirty&&!busy)$('#btnReload').click();});
    $('#connectionForm').addEventListener('submit', connect); $('#btnSave').addEventListener('click', save);
    $('#btnLearningLaunch').onclick=function(){if(dirty){message('请先保存规则，再发起任务。',true);return;}var l=learningSettings();if(!l.enabled||(!l.automatic&&!$('#learningLaunchCourse').value)){message('请先开启任务模式并选择课程。',true);return;}action('/api/tasks','已安排任务，请在电视继续。',l.automatic?{action:'prepare'}:{action:'prepare',mode:l.defaultMode,courseId:$('#learningLaunchCourse').value});};
    $('#btnReload').addEventListener('click', function () { if (!busy && ready) {
      if (dirty && !window.confirm('重新读取会放弃未保存的修改，继续吗？')) return;
      dirty = false; persistDraft(); readAll(true);
    } });
    $('#btnLearningCancel').onclick=function(){var flow=records.gateState&&records.gateState.pending&&records.gateState.pending.flow;if(!flow)return;if(window.confirm('取消这次任务？已获得的阶段积分保留，取消不会补发积分。'))action('/api/tasks','已取消本次任务，已有记录保留。',{action:'cancel',taskId:flow.id});};
    $$('#pTabs button[data-page]').forEach(function (tab) { tab.addEventListener('click', function () {
      $$('#pTabs button').forEach(function (x) { x.classList.toggle('on', x === tab); });
      var positions = JSON.parse(sessionStorage.getItem('kb_parent_scroll') || '{}'); positions[document.body.dataset.page] = window.scrollY;
      sessionStorage.setItem('kb_parent_scroll', JSON.stringify(positions));
      document.body.dataset.page = tab.dataset.page; sessionStorage.setItem('kb_parent_page', tab.dataset.page);
      window.scrollTo(0, positions[tab.dataset.page] || 0);
    }); });
    $('#bankLink').addEventListener('click', function (e) {
      if (demo) { e.preventDefault(); message('演示模式不支持修改题库。', true); }
      else if (!ready) { e.preventDefault(); message('请先连接电视。', true); }
    });
    function change(id, setter) { $(id).addEventListener($(id).tagName === 'INPUT' && $(id).type !== 'checkbox' ? 'input' : 'change', function () {
      if (!ready || busy) return; setter(this); markDirty();
    }); }
    change('#cfgGrade', function (el) { draft.profile.grade = +el.value; draft.profile.unitIds = []; renderUnits(); });
    change('#cfgSem', function (el) { draft.profile.semester = +el.value; draft.profile.unitIds = []; renderUnits(); });
    [['#cfgSubjects', 'subjects', 'sub'], ['#cfgTypes', 'types', 'type']].forEach(function (group) {
      $$(group[0] + ' .pchip').forEach(function (el) { el.addEventListener('click', function () {
        if (!ready || busy) return; var list = draft.profile[group[1]], value = el.dataset[group[2]], i = list.indexOf(value);
        if (i >= 0) { if (list.length === 1) { message('至少保留一个科目和一种题型。', true); return; } list.splice(i, 1); }
        else list.push(value);
        if (group[1] === 'subjects') draft.profile.unitIds = [];
        markDirty(); renderFields();
      }); });
    });
    [['#cfgInterval','intervalMinutes'],['#cfgBatch','batchQuestions'],['#cfgDaily','dailyMinutes']].forEach(function (x) {
      change(x[0], function (el) { draft.gate[x[1]] = Number(el.value); });
    });
    change('#cfgFrom', function (el) { draft.gate.activeFrom = el.value; });
    change('#cfgTo', function (el) { draft.gate.activeTo = el.value; });
    change('#cfgRequireCorrect', function (el) { draft.gate.requireCorrect = el.checked; });
    change('#cfgBootQuiz', function (el) { draft.gate.bootQuiz = el.checked; });
    change('#cfgTutorEnabled', function (el) { draft.gate.tutorEnabled = el.checked; });
    change('#cfgTutorVoiceEnabled', function (el) { draft.gate.tutorVoiceEnabled = el.checked; });
    change('#cfgAdaptiveOn', function (el) { draft.adaptive.enabled = el.checked; });
    change('#cfgTarget', function (el) { draft.adaptive.targetAccuracy = Number(el.value) / 100; });
    change('#cfgStartDiff', function (el) { draft.adaptive.startDifficulty = Number(el.value); });
    change('#cfgLearningAutomatic',function(el){learningSettings().automatic=el.checked;renderTaskMode();});
    change('#cfgLearningOn',function(el){learningSettings().enabled=el.checked;renderTaskMode();});
    change('#cfgTaskKind',function(el){learningSettings().enabled=el.value==='learning';$('#cfgLearningOn').checked=learningSettings().enabled;renderTaskMode();});
    change('#cfgLearningMinutes',function(el){learningSettings().minutes=+el.value;});
    change('#cfgLearningQuestions',function(el){learningSettings().questions=+el.value;});
    change('#cfgLearningDefault',function(el){learningSettings().defaultMode=el.value;});
    change('#cfgLearningConfirmed',function(el){learningSettings().confirmed=el.checked;});
    $$('#cfgLearningModes [data-mode]').forEach(function(b){b.onclick=function(){if(!ready||busy)return;var l=learningSettings(),i=l.modes.indexOf(b.dataset.mode);if(i<0)l.modes.push(b.dataset.mode);else if(l.modes.length>1)l.modes.splice(i,1);else return;if(l.modes.indexOf(l.defaultMode)<0)l.defaultMode=l.modes[0];markDirty();renderFields();};});
    $('#parentLock').onclick = function () { if (Auth && ready && (!dirty || window.confirm('未保存的修改会保留，下次验证后可继续。结束管理吗？'))) Auth.lock({base:base,token:token}).catch(function (e) { message(e.message,true); }); };
    window.addEventListener('kb-parent-expired', function () {
      if (!base || !Auth) return; persistDraft(); ready = false; ++epoch; updateControls();
      Auth.ensure({base:base,token:token}).then(function () {
        var actor=Auth.actor();if((actor?actor.id:'')!==draftOwner){dirty=false;connect();return;}
        return (Family?Family.load({base:base,token:''}):Promise.resolve()).then(function(){message('');ready=true;updateControls();return readAll(false);});
      }, function (e) { message(e.message,true); });
    });
    if(Family)Family.beforeChange(function(){if(busy)return false;persistDraft();dirty=false;saveFeedback='';++epoch;return true;});
    window.addEventListener('kb-child-change',function(){ready=false;recordsLoaded=false;connect();});
    window.addEventListener('kb-family-updated',updateControls);
    $('#btnForce').addEventListener('click', function () {
      if (demo || !window.KBQuickSetup) { message('请连接电视后再验机。', true); return; }
      window.KBQuickSetup.testQuiz(function (text, error) { message(text, error); });
    });
    $('#btnGuardToggle').addEventListener('click', function () { if (guardStatus) changeGuard(!guardStatus.enabled); });
    $('#btnGuardRecover').addEventListener('click', function () { changeGuard(true); });
    var armed = false;
    $('#btnReset').addEventListener('click', function () {
      if (!ready || busy) return;
      if (!armed) { armed = true; this.textContent = '再点一次确认重置';
        setTimeout(function () { armed = false; $('#btnReset').textContent = '重置今日计时与统计'; }, 4000); return; }
      armed = false; action('/api/reset', '已重置电视计时与今日统计，错题与成长档案保留。');
    });
    if ($('#btnApkUpload')) $('#btnApkUpload').addEventListener('click', uploadApkToTv);
    if ($('#btnUpdateCheck')) $('#btnUpdateCheck').addEventListener('click', function () {
      var url = ($('#updateUrlInput') && $('#updateUrlInput').value || '').trim();
      if (!url) { message('请先输入更新地址（.apk 或更新清单网址）。', true); return; }
      if (!ready || busy || demo) return;
      request('/api/update/check', { url: url, autoInstall: true }).then(function (u) {
        renderUpdateStatus(u);
        message(u.message || '电视已开始检查更新。');
        pollUpdateProgress(30);
      }).catch(function (e) { message(e.message, true); });
    });
    if ($('#btnUpdateInstall')) $('#btnUpdateInstall').addEventListener('click', function () {
      if (!ready || busy || demo) return;
      request('/api/update/install', {}).then(function (u) {
        renderUpdateStatus(u);
        message(u.message || '已在电视弹出安装界面。');
      }).catch(function (e) { message(e.message, true); });
    });
    window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  }
  function boot() {
    bind(); renderFields(); renderBoard(); updateControls();
    fetch('data/official-catalog.json',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){officialBooks=d.books||[];renderLearningCourses();}).catch(function(){});
    fetch('data/courses.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw Error();return r.json();}).then(function(d){courses=d.courses||[];renderLearningCourses();}).catch(function(){ $('#cfgLearningCourses').innerHTML='<p class="pnote">课程清单暂未加载，请刷新页面；原练习规则仍可使用。</p>'; });
    if (demo) {
      $('#deviceSummary').dataset.page = 'board';
      state = C.load(); records = { daily: state.daily, progress: state.progress, gateState: state.gateState, app: C.appState() }; recordsLoaded = true;
      saved = D.editable(state); draft = D.clone(saved); ready = true;
      $('#demoNotice').hidden = false; $('#connectionStatus').textContent = '本机演示，未连接盒子';
      $('#connectionForm').hidden = true; renderFields(); refreshBank(); return;
    }
    var remembered;
    remembered = Auth && Auth.connection();
    var view = params.get('view') || sessionStorage.getItem('kb_parent_page') || 'board';
    if (view === 'setup' || view === 'board' || view === 'device') { document.body.dataset.page = view; $$('#pTabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.page === view); }); }
    var api = params.get('api'), supplied = params.get('t') || new URLSearchParams(location.hash.slice(1)).get('pair');
    $('#boxAddress').value = api || (supplied || params.get('remote') === '1' ? location.origin :
      remembered && remembered.base || (/^https?:$/.test(location.protocol) ? location.origin : ''));
    $('#boxToken').value = supplied || (remembered && remembered.base === $('#boxAddress').value ? remembered.token : '') || '';
    if (supplied) { params.delete('t'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params.toString() : '')); }
    if ($('#boxAddress').value) connect();
    setInterval(function () { if (!document.hidden) readAll(false); }, 5000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
