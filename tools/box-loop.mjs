// 真机闭环验收：真实等待一分钟，用 ADB 按键完成六道选择题，检查原任务恢复及下一轮。
// KB_TOKEN 通过环境变量提供，不写入口令文件。node tools/box-loop.mjs --cycles 2
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
};
const host = process.env.KB_HOST || '192.168.0.53';
const serial = arg('serial', host + ':5555');
const cycles = Number(arg('cycles', '2'));
const intervalMinutes = Number(arg('interval', '1'));
const observeReturnSeconds = Number(arg('observe-return', '0'));
if (!Number.isInteger(observeReturnSeconds) || observeReturnSeconds < 0 || observeReturnSeconds > 30) throw new Error('--observe-return 应为 0–30 秒');
const afterBootApp = arg('after-boot-app', '');
if (afterBootApp && !/^[a-zA-Z][a-zA-Z0-9_.]+$/.test(afterBootApp)) throw new Error('测试应用包名无效');
if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 30) throw new Error('--interval 应为 1–30 分钟');
if (!Number.isInteger(cycles) || cycles < 1 || cycles > 3) throw new Error('--cycles 应为 1–3');
const token = process.env.KB_TOKEN;
if (!token) throw new Error('请通过 KB_TOKEN 环境变量提供连接口令');
// 重启回归遇到真实未完成任务时，显式隔离测试副本，最后原样恢复该任务。
const isolatePending = process.argv.includes('--isolate-pending');
const adb = process.env.ADB || (process.platform === 'win32' &&
  fs.existsSync('D:/androidtool/android-sdk/platform-tools/adb.exe')
  ? 'D:/androidtool/android-sdk/platform-tools/adb.exe' : 'adb');
const out = path.join(root, 'docs/reports', 'box-loop-' + new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, { recursive: true });
const save = (name, value) => fs.writeFileSync(path.join(out, name),
  (typeof value === 'string' ? value : JSON.stringify(value, null, 2)).split(token).join('[REDACTED]'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function adbRun(args, binary = false) {
  return execFileSync(adb, ['-s', serial, ...args], { encoding: binary ? undefined : 'utf8',
    maxBuffer: 10 * 1024 * 1024, timeout: 12000, windowsHide: true });
}
async function key(...codes) { adbRun(['shell', 'input', 'keyevent', ...codes.map(String)]); await sleep(300); }
async function api(route, body) {
  const r = await fetch(`http://${host}:${process.env.KB_PORT || '8788'}${route}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(6000),
    headers: { 'X-KB-Token': token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) throw new Error('API ' + route + ' HTTP ' + r.status);
  return r.json();
}
function screen(name) { fs.writeFileSync(path.join(out, name), adbRun(['exec-out', 'screencap', '-p'], true)); }
function resumed() {
  return adbRun(['shell', 'dumpsys', 'activity', 'activities']).split('\n')
    .find(l => l.includes('mResumedActivity:'))?.match(/ u\d+ ([^ ]+)/)?.[1] || '';
}
const bank = {};
for (const name of fs.readdirSync(path.join(root, 'data')).filter(f => /^[a-z]{2}-g[1-6]-s[12]\.js$/.test(f))) {
  const context = { window: {}, KB_DATA: [] };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'data', name), 'utf8'), context);
  for (const chunk of context.KB_DATA) for (const q of chunk.questions || []) bank[q.id] = q;
}
let cfgBefore, tvBefore, prefsBefore, a11yBefore, modified = false, passed = false, cleanupPassed = false;
const ownService = c => ['com.kids.quizgate/com.kids.quizgate.WatchAccessibilityService',
  'com.kids.quizgate/.WatchAccessibilityService'].includes(c);
const evidence = [];
try {
  if (adbRun(['get-state']).trim() !== 'device') throw new Error('ADB 未授权');
  if (afterBootApp && !adbRun(['shell','pm','path',afterBootApp]).trim().startsWith('package:')) throw new Error('指定的测试应用尚未安装；未修改配置');
  cfgBefore = await api('/api/config');
  tvBefore = await api('/api/progress');
  a11yBefore = adbRun(['shell', 'settings', 'get', 'secure', 'enabled_accessibility_services']).trim();
  save('accessibility-before.txt', a11yBefore);
  if (tvBefore.gateState?.pending && !isolatePending)
    throw new Error('有未完成的真实任务，保留任务并停止测试；需要备份隔离测试时使用 --isolate-pending');
  save('config-before.json', cfgBefore); save('progress-before.json', tvBefore);
  prefsBefore = path.join(out, 'learning-prefs-before.xml');
  fs.writeFileSync(prefsBefore, adbRun(['exec-out', 'run-as', 'com.kids.quizgate', 'cat', 'shared_prefs/kb_tv.xml'], true));
  modified = true;
  if (tvBefore.gateState?.pending) {
    await api('/api/gate-close', {});
    await sleep(1500);
    if ((await api('/api/progress')).gateState?.pending) throw new Error('未能关闭已备份的任务副本');
    console.log('真实未完成任务已备份；本次测试结束后恢复原任务和学习记录。');
  }
  await api('/api/config', { ...cfgBefore, profile: { ...cfgBefore.profile, types: ['choice', 'multi'] },
    gate: { ...cfgBefore.gate, intervalMinutes, batchQuestions: 6, activeFrom: '00:00', activeTo: '00:00' } });
  await api('/api/progress', { ...tvBefore, gateState: { ...tvBefore.gateState,
    pending: null, accumulatedSec: 0, lastTickAt: (await api('/api/ping')).time } });
  await key(3);
  let originalTask = resumed();
  if (!originalTask || originalTask.startsWith('com.kids.quizgate/')) throw new Error('未能返回系统桌面');
  let originalPackage = originalTask.split('/')[0];
  const rebooting = process.argv.includes('--reboot');
  if (rebooting) {
    console.log('开始真实重启；不手动启动闸门，验证系统自启动。');
    const bootCountBefore = adbRun(['shell', 'settings', 'get', 'global', 'boot_count']).trim();
    try { adbRun(['reboot']); }
    catch (e) {
      if (e.code !== 'ETIMEDOUT' && !/closed|offline/.test(String(e.stderr || ''))) throw e;
      // 部分盒子在重启时不返回 ADB 命令确认；必须用新的 boot_count 验证真实重启。
    }
    await sleep(7000);
    let bootDiag;
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline) {
      try {
        adbRun(['connect', serial]);
        if (adbRun(['get-state']).trim() === 'device' &&
            adbRun(['shell', 'getprop', 'sys.boot_completed']).trim() === '1' &&
            adbRun(['shell', 'settings', 'get', 'global', 'boot_count']).trim() !== bootCountBefore) {
          const d = await api('/api/diag');
          if (d.service.running && d.boot.svcStartReason === '开机自动') { bootDiag = d; break; }
        }
      } catch { /* 等待系统和本应用按开机流程自行恢复 */ }
      await sleep(4000);
    }
    if (!bootDiag) throw new Error('重启后闸门没有自行恢复');
    save('boot-automatic.json', bootDiag);
    const atBoot = resumed();
    if (atBoot.startsWith(originalPackage + '/')) originalTask = atBoot;
    console.log('开机自动启动已确认：' + bootDiag.boot.svcStartAt);
  }
  screen('system-before.png');
  console.log('真实前台任务：' + originalTask);
  if (process.argv.includes('--force-first')) await api('/api/force', {});
  for (let cycle = 1; cycle <= cycles; cycle++) {
    const started = Date.now();
    let opened;
    while (Date.now() - started < Math.max(90000, intervalMinutes * 60000 + 45000)) {
      const d = await api('/api/diag');
      evidence.push({ at: Date.now(), cycle, service: d.service, gateState: d.tv?.gateState, watchdog: d.watchdog });
      save('timeline.json', evidence);
      if ((d.service.overlayShowing || d.service.activityAlive) && d.tv.gateState.pending) { opened = d; break; }
      if (evidence.length % 10 === 0) console.log(`第 ${cycle} 轮：累计 ${d.tv.gateState.accumulatedSec} 秒`);
      await sleep(2000);
    }
    if (!opened) throw new Error('计时到点后没有实际打开题页');
    const task = (await api('/api/progress')).gateState.pending;
    if (task.questionIds.length !== 6) throw new Error('本轮题数不是六题');
    screen(`cycle-${cycle}-question.png`);
    if (process.argv.includes('--escape-check') && cycle === 1) {
      await key(3);
      const returnDeadline = Date.now() + 8000;
      while (Date.now() < returnDeadline && !resumed().startsWith('com.kids.quizgate/')) await sleep(400);
      if (!resumed().startsWith('com.kids.quizgate/')) {
        save('home-skip-failed.json', await api('/api/diag'));
        screen('home-skip-failed.png');
        throw new Error('Home 键绕过了未完成题页');
      }
      save('home-cannot-skip.json', await api('/api/diag'));
      console.log('Home 键验证通过：未完成题页自动回到前台。');
      if (process.argv.includes('--home-menu-escape-check')) {
        adbRun(['shell','am','start','-n','com.kids.quizgate/.MainActivity']);await sleep(4500);
        if (!resumed().includes('com.kids.quizgate/.MainActivity')) throw new Error('未完成题目抢占了首页家长操作');
        await key(3);const menuDeadline=Date.now()+8000;
        while(Date.now()<menuDeadline&&!resumed().includes('com.kids.quizgate/.GateActivity'))await sleep(400);
        if(!resumed().includes('com.kids.quizgate/.GateActivity'))throw new Error('从首页按 Home 绕过了未完成题目');
        save('home-menu-cannot-skip.json',await api('/api/diag'));
        console.log('首页验证通过：能进入家长首页，但按 Home 仍恢复原题。');
      }
    }
    const answers = [];
    for (let i = 0; i < task.questionIds.length; i++) {
      const q = bank[task.questionIds[i]];
      if (!q || !['choice', 'multi'].includes(q.type)) throw new Error('真机题目与本地题库不匹配');
      const expected = String(Array.isArray(q.answer) ? q.answer.join('') : q.answer).match(/[A-Z]/g) || [];
      const target = expected.map(x => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.indexOf(x)).sort((a, b) => a - b);
      if (!target.length || target.some(x => x < 0 || x >= q.options.length)) throw new Error('无法解析实际题目答案');
      let focused = 0;
      for (const selected of target) {
        const delta = selected - focused;
        if (delta) await key(...Array(Math.abs(delta)).fill(delta > 0 ? 20 : 19));
        await key(23); focused = selected;
      }
      if (q.type === 'multi') {
        await key(...Array(q.options.length - focused).fill(20));
        await key(23);
      }
      const actual = (await api('/api/progress')).gateState.pending?.answers[q.id];
      if (actual?.right !== true) {
        save(`cycle-${cycle}-failed-answer.json`, { qid: q.id, expected, actual: actual || null });
        screen(`cycle-${cycle}-failed-answer.png`);
        throw new Error(`第 ${cycle} 轮第 ${i + 1} 题按键作答未判为正确`);
      }
      answers.push({ qid: q.id, actual });
      screen(`cycle-${cycle}-result-${i + 1}.png`);
      await key(23);
    }
    let done, after, returned = false;
    const closeDeadline = Date.now() + 8000;
    while (Date.now() < closeDeadline) {
      done = await api('/api/diag');
      after = resumed();
      returned = rebooting ? after.startsWith(originalPackage + '/') : after === originalTask;
      if (!done.tv.gateState.pending && !done.service.overlayShowing && !done.service.activityAlive && returned) break;
      await sleep(300);
    }
    if (done.tv.gateState.pending || done.service.overlayShowing || done.service.activityAlive || !returned) {
      save(`cycle-${cycle}-return-failed.json`, { done, after, originalTask, returned });
      screen(`cycle-${cycle}-return-failed.png`);
      throw new Error('完成后题页没有关闭或未回到原任务');
    }
    if (done.tv.gateState.accumulatedSec > 10) throw new Error('完成后未重新获得完整观看间隔');
    save(`cycle-${cycle}-completed.json`, { answers, done, originalTask, actualTask: after });
    screen(`cycle-${cycle}-returned.png`);
    const trigger = rebooting && cycle === 1 ? '开机自动出题' :
      process.argv.includes('--force-first') && cycle === 1 ? '手动触发' : '真实计时到点';
    console.log(`第 ${cycle} 轮通过：${trigger}、六题按键答对、题页关闭、返回原任务，计时 ${done.tv.gateState.accumulatedSec} 秒。`);
    if (cycle === cycles && observeReturnSeconds) {
      console.log('保留原任务 ' + observeReturnSeconds + ' 秒，供独立只读播放器观察；暂不清理测试副本。');
      await sleep(observeReturnSeconds * 1000);
      save('return-after-observation.json', { actualTask: resumed(), status: await api('/api/status') });
      screen('return-after-observation.png');
    }
    if (afterBootApp && cycle === 1 && cycle < cycles) {
      adbRun(['shell','monkey','-p',afterBootApp,'-c','android.intent.category.LAUNCHER','1']);
      const appDeadline = Date.now() + 20000;
      while (Date.now() < appDeadline && !resumed().startsWith(afterBootApp + '/')) await sleep(1000);
      originalTask = resumed();
      if (!originalTask.startsWith(afterBootApp + '/')) throw new Error('测试应用没有成为前台任务');
      originalPackage = afterBootApp; screen('external-app-before.png');
      console.log('下一轮在原生应用中真实计时：' + afterBootApp + '，间隔 ' + intervalMinutes + ' 分钟；不将应用首页当成实际播放验收。');
    }
  }
  passed = true;
} catch (e) {
  save('failure.txt', e.stack || e.message);
  console.error('闭环未通过：' + e.message);
  process.exitCode = 1;
} finally {
  if (modified) {
    try {
      // 正常进度接口按最大值合并，不能用来回滚测试记录。
      // debug 部署经 ADB 在停进程后原样恢复学习存储，包括共享练习记录。
      adbRun(['shell', 'am', 'force-stop', 'com.kids.quizgate']);
      const remote = '/data/local/tmp/quizgate-test-' + Date.now() + '.xml';
      adbRun(['push', prefsBefore, remote]);
      adbRun(['shell', 'run-as', 'com.kids.quizgate', 'cp', remote, 'shared_prefs/kb_tv.xml']);
      adbRun(['shell', 'run-as', 'com.kids.quizgate', 'rm', '-f', 'shared_prefs/kb_tv.xml.bak']);
      adbRun(['shell', 'rm', '-f', remote]);
      adbRun(['shell', 'am', 'start', '-n', 'com.kids.quizgate/.MainActivity']);
      await sleep(3000);
      await api('/api/progress', { gateState: { accumulatedSec: passed && !tvBefore.gateState.pending ? 0 : tvBefore.gateState.accumulatedSec,
        lastTickAt: (await api('/api/ping')).time } });
      const c = await api('/api/config');
      const p = await api('/api/progress');
      if (c.gate.intervalMinutes !== cfgBefore.gate.intervalMinutes ||
          !isDeepStrictEqual(p.daily, tvBefore.daily) ||
          !isDeepStrictEqual(p.progress, tvBefore.progress) ||
          !isDeepStrictEqual(p.gateState.pending, tvBefore.gateState.pending)) throw new Error('恢复校验失败');
      cleanupPassed = true;
      save('restored-config.json', c); save('restored-progress.json', p);
      // force-stop 会让系统暂时解绑辅助服务。只重绑测试前已启用的本项目服务，保留其他服务。
      if (a11yBefore.split(':').some(ownService) && !(await api('/api/diag')).service.a11yRunning) {
        const current = adbRun(['shell', 'settings', 'get', 'secure', 'enabled_accessibility_services']).trim();
        if (!/^[a-zA-Z0-9_./:]*$/.test(current)) throw new Error('辅助服务配置格式异常，需核对后恢复');
        // 该固件的 force-stop 还会从系统列表删除本项目服务，需补回已备份的条目。
        const currentEntries = current === 'null' ? [] : current.split(':').filter(Boolean);
        const withoutOwn = currentEntries.filter(c => !ownService(c)).join(':');
        const restoredServices = [...currentEntries.filter(c => !ownService(c)),
          ...a11yBefore.split(':').filter(ownService)].join(':');
        try {
          if (currentEntries.some(ownService)) {
            adbRun(['shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', withoutOwn || "''"]);
            await sleep(500);
          }
        } finally {
          adbRun(['shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', restoredServices]);
        }
        await sleep(2000);
        if (!(await api('/api/diag')).service.a11yRunning) throw new Error('测试后辅助服务尚未重新绑定');
      }
      await key(3);
      console.log('已恢复原间隔 ' + c.gate.intervalMinutes + ' 分钟及孩子原有学习记录。');
    } catch (e) {
      cleanupPassed = false;
      save('RESTORE-REQUIRED.txt', e.stack || e.message);
      console.error('需要继续恢复设置：' + e.message); process.exitCode = 1;
    }
  }
  save('result.json', { passed, cleanupPassed, cycles, reboot: process.argv.includes('--reboot'),
    intervalMinutes, afterBootApp, observeReturnSeconds,
    originalPendingPreserved: cleanupPassed && !!tvBefore?.gateState?.pending, report: out });
  console.log('证据目录：' + out);
}
