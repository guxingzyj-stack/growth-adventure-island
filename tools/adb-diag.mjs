// tools/adb-diag.mjs —— 真机诊断脚本（一次性跑完开机问题的所有检查）
//
// 前提：电视/盒子已经打开「开发者选项 → ADB 调试」，并且已经用
//       adb connect <ip>:<port> 连上。
//
// 用法：
//   node tools/adb-diag.mjs                 // 用默认 192.168.0.53:5555
//   node tools/adb-diag.mjs 192.168.0.53:37123
//
// 它只做「读」的动作：不改设置、不删数据、不装东西。
// 输出的是这台设备上开机自动启动到底卡在哪一步的证据。
//
// ⚠️ 注意：ESM 里 # 不是注释语法（只有第一行的 #! hashbang 才行），
//    所以这个文件里的注释一律用 //。

import { execFileSync } from 'node:child_process';

const target = process.argv[2] || '192.168.0.53:5555';
const PKG = 'com.kids.quizgate';

function adb(args, { timeout = 20000 } = {}) {
  try {
    return execFileSync('adb', args, {
      encoding: 'utf8',
      timeout,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
    });
  } catch (e) {
    return '[执行失败] ' + (e.message || '').split('\n')[0];
  }
}

function section(title) {
  console.log('\n========== ' + title + ' ==========');
}

console.log('目标设备：' + target);

section('0. 连接状态');
console.log(adb(['devices', '-l']));

section('1. 系统版本（决定通知权限那一套要不要）');
console.log('Android 版本: ' + adb(['shell', 'getprop', 'ro.build.version.release']).trim());
console.log('SDK 版本    : ' + adb(['shell', 'getprop', 'ro.build.version.sdk']).trim());
console.log('设备型号    : ' + adb(['shell', 'getprop', 'ro.product.model']).trim());
console.log('厂商        : ' + adb(['shell', 'getprop', 'ro.product.manufacturer']).trim());
console.log('定制 ROM    : ' + adb(['shell', 'getprop', 'ro.build.display.id']).trim());

section('2. 我们的应用：装了吗 / 哪些权限拿到了');
console.log(adb(['shell', 'pm', 'list', 'packages', PKG]));
console.log('--- 通知权限 POST_NOTIFICATIONS ---');
console.log(adb(['shell', 'dumpsys', 'package', PKG]).split('\n')
  .filter(l => /POST_NOTIFICATIONS|USE_FULL_SCREEN_INTENT|SYSTEM_ALERT_WINDOW|RECEIVE_BOOT/.test(l))
  .slice(0, 40).join('\n'));

section('3. 特殊权限 / AppOps 实况');
console.log('SYSTEM_ALERT_WINDOW: ' + adb(['shell', 'appops', 'get', PKG, 'SYSTEM_ALERT_WINDOW']).trim());
console.log('POST_NOTIFICATION   : ' + adb(['shell', 'appops', 'get', PKG, 'POST_NOTIFICATION']).trim());
console.log('--- 自启动/后台相关 AppOps ---');
console.log(adb(['shell', 'appops', 'get', PKG]).split('\n')
  .filter(l => /START_FOREGROUND|RUN_IN_BACKGROUND|RUN_ANY_IN_BACKGROUND|SYSTEM_ALERT|WAKE_LOCK/.test(l))
  .join('\n'));

section('4. 系统有没有给「开机自启」开后门');
console.log('--- doze 白名单里有没有我们 ---');
console.log(adb(['shell', 'dumpsys', 'deviceidle', 'whitelist']).split('\n')
  .filter(l => l.includes(PKG)).join('\n') || '（不在白名单里）');
console.log('boot_count: ' + adb(['shell', 'getprop', 'sys.boot_count']).trim());

section('5. 我们的应用日志（开机那几秒发生了什么）');
const logs = adb(['logcat', '-d', '-v', 'time', '-s', 'KBBootReceiver:V', 'KBGateService:V', 'KBMain:V', 'KBBridge:V', '*:S'], { timeout: 30000 });
console.log(logs.slice(-8000) || '（没有任何日志 → 开机广播根本没送到我们这儿）');

section('6. 全系统里有没有我们相关的东西（放宽 tag 再搜一次）');
console.log(adb(['logcat', '-d', '-v', 'time'], { timeout: 30000 })
  .split('\n')
  .filter(l => /quizgate|KBBoot|KBGate|BOOT_COMPLETED/.test(l))
  .slice(-120).join('\n') || '（一条都没有）');

console.log('\n—— 诊断结束 ——');
console.log('看第 5/6 节的日志里有没有「开机：闸门已自动启动」：');
console.log('  · 有 → 广播到了、服务起来了 → 问题在「弹不出来」（去查第 2、3 节的权限）');
console.log('  · 只有「闸门没启用」 → 家长还没在页面上启动过闸门（或点过停止）');
console.log('  · 一条都没有 → 系统根本没把开机广播发给我们（自启动管理被拦）');

// ---------------------------------------------------------------
// --reboot 模式：清空日志 → 重启盒子 → 等它回来 → 打印开机全过程
//
// 这是最直接的证据：开机那 30 秒里，我们的接收器到底有没有被叫醒。
// 用法：node tools/adb-diag.mjs <ip:port> --reboot
// ---------------------------------------------------------------
if (process.argv.includes('--reboot')) {
  console.log('\n\n########## 重启全程录日志 ##########');
  console.log('adb logcat -c …');
  adb(['logcat', '-c'], { timeout: 10000 });

  console.log('正在重启盒子…');
  adb(['shell', 'reboot'], { timeout: 10000 });

  console.log('等它重新上线（最多 3 分钟）…');
  adb(['wait-for-device'], { timeout: 200000 });
  for (let i = 0; i < 60; i++) {
    const done = adb(['shell', 'getprop', 'sys.boot_completed'], { timeout: 8000 }).trim();
    if (done === '1') { console.log('系统起来了，用了约 ' + i + ' 秒'); break; }
    await new Promise(r => setTimeout(r, 3000));
  }
  /* 等我们的应用被拉起来（如果系统肯拉的话） */
  console.log('再等 30 秒，看开机广播有没有送到我们这儿…');
  await new Promise(r => setTimeout(r, 30000));

  console.log('\n----- 开机日志（我们的 tag）-----');
  console.log(adb(['logcat', '-d', '-v', 'time', '-s',
    'KBBootReceiver:V', 'KBGateService:V', 'KBMain:V', 'KBBridge:V', 'AndroidRuntime:E', '*:S'],
    { timeout: 30000 }).slice(-12000) || '（一条都没有）');

  console.log('\n----- 开机广播相关（全系统搜）-----');
  console.log(adb(['logcat', '-d', '-v', 'time'], { timeout: 30000 })
    .split('\n')
    .filter(l => /quizgate|KBBoot|KBGate|BOOT_COMPLETED|ActivityManager.*quizgate/.test(l))
    .slice(-150).join('\n') || '（一条都没有）');

  console.log('\n----- 结论 -----');
  console.log('有「开机：闸门已自动启动」→ 广播通了，查权限与弹层；');
  console.log('有「闸门没启用」→ 家长没启用过；');
  console.log('一条都没有 → 系统没把开机广播发给我们（自启动被拦）。');
}

