// 抓取盒子退到桌面后的系统证据，不修改计时、学习记录或系统权限。
// node tools/box-observe.mjs --serial 192.168.0.53:5555 --home --seconds 150
// 可选环境变量：ADB、KB_HOST、KB_PORT、KB_TOKEN（口令只进请求头）。
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opt = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
};
const host = process.env.KB_HOST || '192.168.0.53';
const serial = opt('serial', host + ':5555');
const seconds = Number(opt('seconds', '150'));
if (!Number.isFinite(seconds) || seconds < 5 || seconds > 600) {
  throw new Error('--seconds 应为 5–600 秒');
}
const adb = process.env.ADB || (process.platform === 'win32' &&
  fs.existsSync('D:/androidtool/android-sdk/platform-tools/adb.exe')
  ? 'D:/androidtool/android-sdk/platform-tools/adb.exe' : 'adb');
const token = process.env.KB_TOKEN || '';
const redact = value => token ? String(value).split(token).join('[REDACTED]') : String(value);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const pkg = 'com.kids.quizgate';
const out = path.join(root, 'docs/reports', 'box-observe-' + new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(out, { recursive: true });
const save = (name, value) => fs.writeFileSync(path.join(out, name),
  redact(typeof value === 'string' ? value : JSON.stringify(value, null, 2)));
async function run(args, target = true) {
  const r = await exec(adb, [...(target ? ['-s', serial] : []), ...args],
    { timeout: 12000, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  return r.stdout.trim();
}
async function diag() {
  try {
    const r = await fetch(`http://${host}:${process.env.KB_PORT || '8788'}/api/diag`, {
      headers: token ? { 'X-KB-Token': token } : {}, signal: AbortSignal.timeout(1500)
    });
    if (!r.ok) return { connected: false, status: r.status };
    return { connected: true, data: await r.json() };
  } catch (e) { return { connected: false, error: e.cause?.code || e.message }; }
}
async function snapshot(name) {
  const jobs = [
    ['package', ['shell', 'dumpsys', 'package', pkg]],
    ['services', ['shell', 'dumpsys', 'activity', 'services', pkg]],
    ['alarms', ['shell', 'dumpsys', 'alarm']],
    ['activity', ['shell', 'dumpsys', 'activity', 'activities']]
  ];
  const results = await Promise.allSettled(jobs.map(async ([label, args]) => {
    save(name + '-' + label + '.txt', await run(args));
  }));
  results.forEach((r, i) => {
    if (r.status === 'rejected') save(name + '-' + jobs[i][0] + '-error.txt', r.reason.message);
  });
  save(name + '-diag.json', await diag());
}

let log;
let stopped = false;
process.once('SIGINT', () => { stopped = true; });
try {
  if (serial.includes(':')) await run(['connect', serial], false);
  if (await run(['get-state']) !== 'device') throw new Error('ADB 尚未完成设备授权');
  save('identity.txt', await run(['shell', 'getprop', 'ro.build.fingerprint']));
  const logFile = fs.createWriteStream(path.join(out, 'system-log.txt'));
  log = spawn(adb, ['-s', serial, 'logcat', '-b', 'all', '-v', 'threadtime', '-T', '1'],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  log.stdout.on('data', b => logFile.write(redact(b)));
  log.stderr.on('data', b => logFile.write(redact(b)));
  log.on('error', e => save('log-error.txt', e.message));
  log.on('close', () => logFile.end());
  await snapshot('before');
  if (process.argv.includes('--home')) {
    await run(['shell', 'input', 'keyevent', '3']);
    console.log('已发送系统 Home，开始观察后台进程和闹钟。');
  } else console.log('开始只读观察；保留盒子当前画面。');
  const start = Date.now();
  const events = [];
  while (!stopped && Date.now() - start < seconds * 1000) {
    const event = { at: new Date().toISOString(), elapsedSec: Math.round((Date.now() - start) / 1000) };
    const results = await Promise.allSettled([
      run(['shell', 'pidof', pkg]), diag(),
      run(['shell', 'dumpsys', 'activity', 'activities'])
    ]);
    event.pid = results[0].status === 'fulfilled' ? results[0].value : '';
    event.diag = results[1].status === 'fulfilled' ? results[1].value : { connected: false };
    event.resumed = results[2].status === 'fulfilled' ?
      results[2].value.split('\n').filter(l => /mResumedActivity|mFocusedActivity|topResumedActivity/.test(l)) : [];
    events.push(event);
    save('timeline.json', events);
    if (events.length === 1 || event.pid !== events.at(-2).pid) {
      console.log(`${event.elapsedSec}s PID=${event.pid || '不存在'} HTTP=${event.diag.connected}`);
      if (!event.pid) await snapshot('process-lost-' + event.elapsedSec);
    }
    await delay(2000);
  }
  await snapshot('after');
  const appState = await run(['shell', 'dumpsys', 'package', pkg]);
  const userFlags = appState.split('\n').filter(l => /User \d+:/.test(l));
  save('result.json', { userFlags, events: events.length,
    note: '网络中断、进程消失和 stopped 标志分别记录；本脚本不据缺少 Java 异常推断强制停止。' });
  console.log('观察结束，证据目录：' + out);
} catch (e) {
  save('error.txt', e.message);
  console.error('未完成观察：' + redact(e.message));
  process.exitCode = 1;
} finally {
  if (log && log.exitCode === null) log.kill();
}
