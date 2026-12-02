// 真实重启并测量「桌面已可用 → 开机题实际显示」延迟；不主动启动闸门。
// KB_TOKEN=连接口令 node tools/box-boot.mjs [--max-delay 20]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const token = process.env.KB_TOKEN;
if (!token) throw new Error('请通过 KB_TOKEN 提供连接口令');
const host = process.env.KB_HOST || '192.168.0.53';
const serial = process.env.KB_SERIAL || host + ':5555';
const adb = process.env.ADB || 'D:/androidtool/android-sdk/platform-tools/adb.exe';
const arg = process.argv.indexOf('--max-delay');
const maxDelay = arg >= 0 ? Number(process.argv[arg + 1]) : 20;
if (!Number.isFinite(maxDelay) || maxDelay < 0) throw new Error('无效的最大延迟');
const out = path.join(root, 'docs/reports', 'box-boot-' + new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, { recursive: true });
const save = (name, value) => fs.writeFileSync(path.join(out, name),
  (typeof value === 'string' ? value : JSON.stringify(value, null, 2)).split(token).join('[REDACTED]'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function run(args, binary = false) {
  return execFileSync(adb, ['-s', serial, ...args], { encoding: binary ? undefined : 'utf8',
    timeout: 12000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
}
async function diag() {
  const r = await fetch(`http://${host}:8788/api/diag`, {
    headers: { 'X-KB-Token': token }, signal: AbortSignal.timeout(3000)
  });
  if (!r.ok) throw new Error('诊断接口 HTTP ' + r.status);
  return r.json();
}
const timeline = [];
let result;
try {
  const before = await diag();
  const bootCountBefore = run(['shell', 'settings', 'get', 'global', 'boot_count']).trim();
  save('before.json', { bootCountBefore, diag: before });
  console.log('真实重启开始；只读取状态，不手动启动应用。');
  const requestedAt = Date.now();
  try { run(['reboot']); }
  catch (e) { if (e.code !== 'ETIMEDOUT' && !/closed|offline/.test(String(e.stderr))) throw e; }
  await sleep(5000);
  let opened, bootCountAfter;
  const deadline = requestedAt + 180000;
  while (Date.now() < deadline) {
    try {
      run(['connect', serial]);
      if (run(['get-state']).trim() !== 'device') throw new Error('离线');
      bootCountAfter = run(['shell', 'settings', 'get', 'global', 'boot_count']).trim();
      const d = await diag();
      timeline.push({ at: Date.now(), bootCountAfter, service: d.service, boot: d.boot });
      save('timeline.json', timeline);
      if (bootCountAfter !== bootCountBefore && d.service.running &&
          d.boot.svcStartReason === '开机自动' && d.service.activityAlive &&
          run(['shell', 'dumpsys', 'activity', 'activities']).includes('mResumedActivity:') &&
          /mResumedActivity:.*com\.kids\.quizgate\/\.GateActivity/.test(run(['shell', 'dumpsys', 'activity', 'activities']))) {
        opened = d;
        break;
      }
    } catch { /* 开机中；绝不 am start 或调用强制出题接口。 */ }
    await sleep(2000);
  }
  const log = run(['logcat', '-b', 'all', '-d', '-v', 'threadtime']);
  save('system-log.txt', log);
  save('relevant-log.txt', log.split('\n').filter(l => /KBBootReceiver|KBWatchService|KBBoxPolicy|LOCKED_BOOT_COMPLETED|BOX_BOOT_READY|Displayed.*(quizgate|launcher)|Start proc.*quizgate/.test(l)).join('\n'));
  if (!opened) throw new Error('真实重启后三分钟内未自行显示题页');
  save('automatic.json', opened);
  fs.writeFileSync(path.join(out, 'automatic-screen.png'), run(['exec-out', 'screencap', '-p'], true));
  const previousTask = before.tv?.gateState?.pending;
  const resumedTask = opened.tv?.gateState?.pending;
  if (previousTask && (!resumedTask || previousTask.createdAt !== resumedTask.createdAt ||
      previousTask.idx !== resumedTask.idx || !isDeepStrictEqual(previousTask.questionIds, resumedTask.questionIds) ||
      !isDeepStrictEqual(previousTask.answers, resumedTask.answers)))
    throw new Error('重启未原样恢复未完成任务');
  const lines = log.split('\n');
  const desktopLine = lines.find(l => /Displayed .*launcher.*\//i.test(l));
  const quizLine = lines.find(l => /Displayed com\.kids\.quizgate\/\.GateActivity/.test(l));
  function timestamp(line) {
    const match = line?.match(/^\d+-\d+ (\d+):(\d+):(\d+)\.(\d+)/);
    return match ? (Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000 + Number(match[4]) : NaN;
  }
  if (!desktopLine || !quizLine) throw new Error('缺少桌面/题页实际显示日志，不能据此判定启动时延');
  let delayMs = timestamp(quizLine) - timestamp(desktopLine);
  if (delayMs > 12 * 3600000) delayMs -= 24 * 3600000;
  if (delayMs < -12 * 3600000) delayMs += 24 * 3600000;
  result = { passed: delayMs <= maxDelay * 1000, bootCountBefore, bootCountAfter,
    desktopLine: desktopLine.trim(), quizLine: quizLine.trim(), desktopToQuizMs: delayMs,
    maxDelaySec: maxDelay, noManualLaunch: true, originalPendingPreserved: !!previousTask, report: out };
  console.log(`桌面 → 题页：${(delayMs / 1000).toFixed(3)} 秒（要求 ≤ ${maxDelay} 秒）`);
  if (!result.passed) throw new Error('自启动时延超标');
} catch (e) {
  result = { ...result, passed: false, error: e.message, report: out };
  save('failure.txt', e.stack || e.message);
  console.error('开机验收未通过：' + e.message);
  process.exitCode = 1;
} finally {
  save('result.json', result);
  console.log('证据目录：' + out);
}
