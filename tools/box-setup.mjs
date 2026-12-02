// 已授权 ADB 的创维盒子部署：只把本应用加入后台/自启动名单，保留所有原有条目。
// 默认只检查；应用配置：node tools/box-setup.mjs --apply --boot-service
// 恢复本次修改：node tools/box-setup.mjs --restore <本工具生成的备份.json>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
};
const serial = arg('serial', '192.168.0.53:5555');
const adb = process.env.ADB || (process.platform === 'win32' &&
  fs.existsSync('D:/androidtool/android-sdk/platform-tools/adb.exe')
  ? 'D:/androidtool/android-sdk/platform-tools/adb.exe' : 'adb');
const pkg = 'com.kids.quizgate';
const component = pkg + '/' + pkg + '.WatchAccessibilityService';
const keys = ['com.skyworthdigital.backgroundwhitelist', 'com.skyworthdigital.startupwhitelist'];
const secureKeys = ['enabled_accessibility_services', 'accessibility_enabled'];
function run(...args) {
  return execFileSync(adb, ['-s', serial, ...args],
    { encoding: 'utf8', timeout: 12000, windowsHide: true }).trim();
}
function get(key) { return run('shell', 'settings', 'get', 'system', key); }
function getSecure(key) { return run('shell', 'settings', 'get', 'secure', key); }
function checkSecure(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_./:]*$/.test(value)) throw new Error('辅助服务配置格式异常，未写入');
}
function putSecure(key, value) {
  if (!secureKeys.includes(key)) throw new Error('不支持的辅助服务配置键');
  checkSecure(value);
  for (let attempt = 0; attempt < 2; attempt++) {
    if (value === 'null') run('shell', 'settings', 'delete', 'secure', key);
    else run('shell', 'settings', 'put', 'secure', key, value || "''");
    // 重新启动刚被停止的应用后，系统可能先清理旧服务再接受新绑定。
    for (let i = 0; i < 8; i++) {
      if (getSecure(key) === value) return;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
    const actual = getSecure(key);
    if (key === 'enabled_accessibility_services' && actual !== 'null' &&
        actual.split(':').filter(Boolean).some(c => !value.split(':').includes(c))) break;
  }
  throw new Error('辅助服务配置写回校验失败：' + key);
}
function checkValue(value) {
  if (!/^[a-zA-Z0-9_.,]*$/.test(value)) throw new Error('系统名单格式异常，未写入');
}
function put(key, value) {
  if (!keys.includes(key)) throw new Error('不支持的配置键');
  checkValue(value);
  if (value === 'null') run('shell', 'settings', 'delete', 'system', key);
  else run('shell', 'settings', 'put', 'system', key, value || "''");
  if (get(key) !== value) throw new Error('配置写回校验失败：' + key);
}

try {
  if (run('get-state') !== 'device') throw new Error('ADB 设备尚未授权');
  const fingerprint = run('shell', 'getprop', 'ro.build.fingerprint');
  const restore = arg('restore', '');
  if (restore && process.argv.includes('--apply')) throw new Error('--restore 与 --apply 不能一起使用');
  if (restore) {
    const backup = JSON.parse(fs.readFileSync(restore, 'utf8'));
    if (backup.serial !== serial || backup.fingerprint !== fingerprint || backup.pkg !== pkg ||
        !Array.isArray(backup.changes) || backup.changes.length !== keys.length ||
        new Set(backup.changes.map(c => c.key)).size !== keys.length) throw new Error('备份与设备不匹配');
    // 全部预检成功后再恢复，避免覆盖其他工具后来加入的名单。
    for (const c of backup.changes) {
      if (!keys.includes(c.key)) throw new Error('备份包含未知配置键');
      checkValue(c.before); checkValue(c.after);
      if (get(c.key) !== c.after) throw new Error('系统名单已被其他操作更改，保留现状：' + c.key);
    }
    if (backup.bootService) for (const key of secureKeys) {
      const c = backup.bootService[key];
      if (!c) throw new Error('辅助服务备份缺少配置键');
      checkSecure(c.before); checkSecure(c.after);
      if (getSecure(key) !== c.after) throw new Error('辅助服务配置已被其他操作更改，保留现状：' + key);
    }
    for (const c of backup.changes) put(c.key, c.before);
    if (backup.bootService) for (const key of secureKeys) putSecure(key, backup.bootService[key].before);
    console.log('已恢复备份中的后台和自启动名单。');
  } else {
    if (!/skyworth/i.test(fingerprint)) throw new Error('此部署适配仅适用于已确认的创维系统');
    const changes = keys.map(key => {
      const before = get(key);
      if (before === 'null') throw new Error('该系统没有对应的厂商名单，未修改：' + key);
      checkValue(before);
      const entries = before.split(',').filter(Boolean);
      const missing = [pkg, pkg + '.policybridge'].filter(p => !entries.includes(p));
      const after = missing.length ? [...entries, ...missing].join(',') : before;
      return { key, before, after };
    });
    const serviceBefore = getSecure('enabled_accessibility_services');
    checkSecure(serviceBefore);
    const entries = serviceBefore === 'null' ? [] : serviceBefore.split(':').filter(Boolean);
    const serviceEnabled = entries.some(c => c === component || c === pkg + '/.WatchAccessibilityService');
    const bootService = process.argv.includes('--boot-service') ? {
      enabled_accessibility_services: { before: serviceBefore,
        after: serviceEnabled ? serviceBefore : [...entries, component].join(':') },
      accessibility_enabled: { before: getSecure('accessibility_enabled'), after: '1' }
    } : undefined;
    if (bootService) for (const key of secureKeys) checkSecure(bootService[key].before);
    if (process.argv.includes('--apply')) {
      const folder = path.join(root, 'docs/reports');
      fs.mkdirSync(folder, { recursive: true });
      const file = path.join(folder, 'box-policy-backup-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
      fs.writeFileSync(file, JSON.stringify({ serial, fingerprint, pkg, changes, bootService }, null, 2));
      for (const c of changes) if (c.before !== c.after) put(c.key, c.after);
      // 同签名兼容组件只维护主应用的两个固定名单条目。
      run('shell', 'cmd', 'appops', 'set', pkg + '.policybridge', 'WRITE_SETTINGS', 'allow');
      if (bootService) for (const key of secureKeys)
        if (bootService[key].before !== bootService[key].after) putSecure(key, bootService[key].after);
      console.log('后台和自启动许可已校验。备份：' + file);
    } else console.log('只读检查：加 --apply 才会写入。');
    console.log('开机辅助服务：' + (serviceEnabled || (bootService && process.argv.includes('--apply')) ? '已启用' : '未启用'));
    for (const c of changes) console.log(c.key + ': ' +
      (get(c.key).split(',').includes(pkg) ? '已允许' : '尚未允许'));
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
