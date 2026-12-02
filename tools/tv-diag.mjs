// 本机侧的「连电视」工具。
//
// 这台盒子没有 USB 口、也开不了网络 ADB，所以唯一的通道就是电视自己开的
// 局域网 HTTP 服务（默认 8788）。这个脚本就是从这边连过去把情况看清楚。
//
// 用法：
//   node tools/tv-diag.mjs                          读诊断报告（人话版）
//   node tools/tv-diag.mjs --json                   读诊断报告（原始 JSON）
//   node tools/tv-diag.mjs --ping                   只探一下通道通不通
//   node tools/tv-diag.mjs --test fs                实测「全屏通知」这一条路
//   node tools/tv-diag.mjs --test-all               四条路挨个实测
//   node tools/tv-diag.mjs --service start          远程启动闸门服务
//   node tools/tv-diag.mjs --active 00:00-23:59    把生效时段改成全天
//   node tools/tv-diag.mjs --interval 25           把「每多少分钟弹一次题」改成 25
//   node tools/tv-diag.mjs --fix-subjects          修「科目名被写坏成 ??」的存档
//   node tools/tv-diag.mjs --packages              列出全部已装包（含系统内置的）
//   node tools/tv-diag.mjs --packages 卫士         只看名字里带「卫士」的包
//   node tools/tv-diag.mjs --activities <包名>     列某个包里的内部页面（找设置入口）
//   node tools/tv-diag.mjs --activities all        全机扫描，只挑出像家长控制的页面
//   node tools/tv-diag.mjs --activities <包名> --kw 家长   只看标题里带「家长」的页面
//   node tools/tv-diag.mjs --launch <包名> [--class 全名]  试启动某个页面
//   node tools/tv-diag.mjs --screen 画面.jpg           把电视当前的屏幕画面抓下来
//   node tools/tv-diag.mjs --close-gate               远程关掉弹层
//   node tools/tv-diag.mjs --key down                 仅控制答题页（up/down/left/right/enter，需口令）
//   node tools/tv-diag.mjs --screen-ask               远程发起截屏授权框
//   node tools/tv-diag.mjs --mode overlay          弹层方式：悬浮窗 / fs / activity
//   node tools/tv-diag.mjs --watchapp <包名>        设成放行后送回哪个看片 App
//   node tools/tv-diag.mjs --bootquiz true         开机后先出一批题
//
// 口令：
//   --token xxxxxxxx   或环境变量 KB_TOKEN=xxxxxxxx
//   电视上「更多设置 → 连接与诊断 → 免口令诊断」打开后，口令可以不给。

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function arg(name, def = null) {
  const i = process.argv.indexOf('--' + name);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) {
    return process.argv[i + 1];
  }
  return def;
}
function flag(name) {
  return process.argv.includes('--' + name);
}

const HOST = arg('host', process.env.KB_HOST || '192.168.0.53');
const PORT = arg('port', process.env.KB_PORT || '8788');
const TOKEN = arg('token', process.env.KB_TOKEN || readTokenFile());
const BASE = `http://${HOST}:${PORT}`;

function readTokenFile() {
  // 把口令记在本地文件里，就不用每次敲一遍了
  try {
    const p = join(ROOT, 'tools', '.kb-token');
    return readFileSync(p, 'utf8').trim();
  } catch {
    return '';
  }
}

async function api(path, method = 'GET', body = null) {
  const url = new URL(BASE + path);
  const opt = { method, headers: {}, signal: AbortSignal.timeout(6000) };
  if (TOKEN) opt.headers['X-KB-Token'] = TOKEN;
  if (body) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  const res = await fetch(url, opt);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { ok: false, error: '返回的不是 JSON：' + text.slice(0, 200) };
  }
  if (!res.ok && data.error) {
    console.log(`【${res.status}】${data.error}`);
    if (data.hint) console.log('提示：' + data.hint);
  }
  return { status: res.status, data };
}

/* ---------------- 人话版报告 ---------------- */

function yn(v) {
  return v ? '是' : '否';
}

function report(d) {
  const dev = d.device || {};
  const svc = d.service || {};
  const pr = d.prefs || {};
  const bt = d.boot || {};
  const pm = d.perms || {};
  const ac = d.active || {};
  const cfg = d.config || {};
  const gate = cfg.gate || {};

  const L = [];
  L.push('════ 这台电视 ════');
  L.push(`  品牌型号：${dev.brand || ''} ${dev.manufacturer || ''} ${dev.model || ''}`);
  L.push(`  安卓版本：${dev.android || '?'}（API ${dev.sdk ?? '?'}）`);
  L.push(`  系统指纹：${(dev.fingerprint || '').slice(0, 60)}`);
  L.push(`  应用版本：${(d.app || {}).versionName || '?'}`);

  L.push('════ 闸门服务 ════');
  L.push(`  正在运行：${yn(svc.running)}`);
  L.push(`  上次失败原因：${svc.lastError || '（没有报错）'}`);
  L.push(`  答题页开着：${yn(svc.activityAlive)}   悬浮窗开着：${yn(svc.overlayShowing)}   屏保开着：${yn(svc.dreamRunning)}`);
  L.push(`  弹层收到过几个按键：${svc.overlayKeyCount ?? 0}${svc.overlayLastKey ? `（最后是 ${svc.overlayLastKey}）` : ''}`);
  if (svc.overlayKeyCount === 0 && svc.overlayShowing) {
    L.push('    ⚠ 弹层开着但一个按键都没收到 → 遥控器进不到弹层里（焦点问题）');
  }
  L.push(`  上次弹题留痕：${svc.lastGateNote || '（没有记录）'}`);
  if (svc.gateIdleSec >= 0) {
    L.push(`  距离上次作答进展：${svc.gateIdleSec} 秒（未完成练习保留，不自动放行）`);
  }
  L.push(`  局域网通道：${yn(svc.httpRunning)}（端口 ${svc.httpPort || 0}）`);

  L.push('════ 开关 ════');
  L.push(`  闸门已启用：${yn(pr.enabled)}   开机先做题：${yn(pr.bootQuiz)}`);
  L.push(`  弹层方式：${pr.gateMode}　上次真通的路：${pr.lastGatePath || '（还没试出来）'}`);
  L.push(`  免口令诊断：${yn(pr.diagOpen)}`);
  L.push(`  看片 App：${pr.watchAppLabel || pr.watchApp || '（还没选）'}`);

  L.push('════ 开机自启 ════');
  L.push(`  最近一次收到开机广播：${bt.bootTryAt || '（从来没有）'}`);
  L.push(`  那次的结果：${bt.bootResult || '（没有记录）'}`);
  L.push(`  闸门最近启动：${bt.svcStartAt || '（没有记录）'}（${bt.svcStartReason || '?'}）`);

  L.push('════ 权限 ════');
  L.push(`  悬浮窗：${yn(pm.overlay)}   通知：${yn(pm.notification)}`);
  if (pm.batteryIgnored === false) {
    L.push('  电池优化：未豁免；这项状态不能单独证明后台中断原因');
  } else {
    L.push(`  电池优化：${pm.batteryIgnored === true ? '已在白名单里' : '（这台系统没这一项）'}`);
  }
  L.push(`  已授予 ${(pm.granted || []).length} / ${(pm.requested || []).length} 项`);

  L.push('════ 规则 ════');
  L.push(`  生效时段：${ac.from}–${ac.to}　现在 ${ac.now}　在时段内：${yn(ac.inWindow)}`);
  L.push(`  ${ac.note || ''}`);
  L.push(`  每 ${gate.intervalMinutes} 分钟弹一次，一次 ${gate.batchQuestions} 道题`);
  L.push(`  目标正确率：${((cfg.adaptive || {}).targetAccuracy ?? 0) * 100}%`);
  const subs = (cfg.profile || {}).subjects || [];
  L.push(`  科目：${subs.join('、') || '（没有）'}`);
  if (cfg.configRepaired) {
    L.push(`    ⚠ 存档里的科目名原来是 ${JSON.stringify(cfg.subjectsRaw || [])}（写坏了），已自动修好`);
  }

  const gs = (d.tv || {}).gateState || {};
  L.push(`  已累计看电视：${Math.round((gs.accumulatedSec || 0) / 60)} 分钟`);
  L.push('');
  return L.join('\n');
}

/* ---------------- 命令 ---------------- */

async function main() {
  const cmd = process.argv[2] || '';

  if (flag('ping')) {
    const r = await api('/api/ping');
    console.log(JSON.stringify(r.data, null, 2));
    return;
  }

  if (flag('test-all')) {
    /* 屏保默认跳过：真机上它把 App 进程搞死过。
       真的要试就加 --with-danger。 */
    const paths = ['overlay', 'fs', 'activity'];
    if (flag('with-danger')) paths.push('dream');
    for (const p of paths) {
      const body = p === 'dream' ? { path: p, force: true } : { path: p };
      const r = await api('/api/gate-test', 'POST', body);
      console.log(`── ${p} ── ${r.data.ok ? '通了' : '不通'}：${r.data.note || r.data.error || ''}`);
      await sleep(800);
    }
    return;
  }

  if (flag('test')) {
    const p = arg('test');
    /* 屏保那条真机上会把 App 进程搞死，所以要显式说「我知道风险」 */
    const body = p === 'dream' ? { path: p, force: true } : { path: p };
    const r = await api('/api/gate-test', 'POST', body);
    console.log(`── ${p} ── ${r.data.ok ? '通了' : '不通'}`);
    console.log(r.data.note || r.data.error || JSON.stringify(r.data));
    return;
  }

  if (flag('service')) {
    const a = arg('service');
    const r = await api('/api/service', 'POST', { action: a });
    console.log(JSON.stringify(r.data, null, 2));
    return;
  }

  if (flag('active')) {
    const spec = arg('active', '00:00-23:59');
    const [from, to] = spec.split('-');
    /* ⚠️ /api/config 是**整份覆盖**（安卓那边把 gate 整个替换掉，
       缺字段会被默认值补上），所以必须先读当前的配置再改，
       不然家长设的间隔、题数会被冲回默认值。 */
    const cur = await api('/api/config');
    if (!cur.data || !cur.data.gate) {
      console.log('读不到当前配置，先手工确认');
      return;
    }
    const body = {
      profile: cur.data.profile,
      gate: { ...cur.data.gate, activeFrom: from, activeTo: to },
      adaptive: cur.data.adaptive,
      clock: cur.data.clock,
      signal: cur.data.signal,
    };
    const r = await api('/api/config', 'POST', body);
    console.log('生效时段已改成 ' + spec, JSON.stringify(r.data));
    return;
  }

  if (flag('fix-subjects')) {
    /* 修「科目名写坏」的存档。
       真实故障：某次写配置时客户端没按 UTF-8 发（PowerShell 默认 ASCII），
       中文全变成问号 → 科目认不出来 → 题库一道都加载不到 →
       到点弹层「打开又立刻消失」，而服务、看门狗、崩溃记录全都显示正常。
       这里把科目和题型按认识的名单修回来（其它设置一律不动）。 */
    const cur = await api('/api/config');
    if (!cur.data || !cur.data.profile) {
      console.log('读不到当前配置，先手工确认');
      return;
    }
    const p = cur.data.profile;
    const good = ['语文', '数学', '英语'];
    const before = JSON.stringify(p.subjects);
    const subs = (p.subjects || []).filter((s) => good.includes(s));
    if (!subs.length) subs.push(...good);
    const types = (p.types || []).filter((t) =>
      ['choice', 'multi', 'short', 'fill'].includes(t)
    );
    if (!types.length) types.push('choice', 'multi', 'short');
    const body = {
      profile: { ...p, subjects: subs, types },
      gate: cur.data.gate,
      adaptive: cur.data.adaptive,
      clock: cur.data.clock,
      signal: cur.data.signal,
    };
    const r = await api('/api/config', 'POST', body);
    console.log(`科目：${before} → ${JSON.stringify(subs)}`);
    console.log('题型：' + JSON.stringify(types));
    console.log('写回结果：' + JSON.stringify(r.data));
    return;
  }

  if (flag('packages')) {
    /* 全部已装包（含系统内置、不在桌面里的）。
       用来确认这台电视有没有「电视卫士」这类家长控制功能。 */
    const r = await api('/api/packages');
    const list = (r.data && r.data.packages) || [];
    process.stdout.write(`共 ${list.length} 个包\n`);
    const kw = arg('kw', '');
    const hit = kw
      ? list.filter((a) => a.label.includes(kw) || a.pkg.includes(kw))
      : list;
    hit.forEach((a) => process.stdout.write(`  ${a.label}  |  ${a.pkg}\n`));
    return;
  }

  if (flag('activities')) {
    /* 列出某个包里的内部页面（Activity）：
       用来定位「后台管理 / 自启动 / 省电优化 / 家长控制」到底在哪个设置页里。
       传 all 就是全机扫描，只挑出可疑的那些。 */
    const pkg = arg('activities');
    const r = await api('/api/pkg-activities?pkg=' + encodeURIComponent(pkg));
    const list = (r.data && r.data.activities) || [];
    const kw = arg('kw', '');
    const hit = kw ? list.filter((a) => a.label.includes(kw) || a.class.includes(kw)) : list;
    process.stdout.write(`${pkg}：共 ${list.length} 个页面（扫了 ${(r.data && r.data.scanned) || 0} 个包）\n`);
    hit.forEach((a) => process.stdout.write(`  [${a.pkg || pkg}] ${a.label}  |  ${a.class}${a.exported ? '  （可被外部拉起）' : ''}\n`));
    return;
  }

  if (flag('launch')) {
    /* 试启动某个页面：验证系统里的家长控制页我们能不能自己拉起来。 */
    const pkg = arg('launch');
    const cls = arg('class', '');
    const r = await api('/api/try-launch?pkg=' + encodeURIComponent(pkg) +
      (cls ? '&class=' + encodeURIComponent(cls) : ''));
    console.log(JSON.stringify(r.data));
    return;
  }

  if (flag('key')) {
    const key = arg('key');
    if (!['up', 'down', 'left', 'right', 'enter'].includes(key)) throw new Error('不支持的答题按键');
    const r = await api('/api/quiz-key', 'POST', { key });
    console.log(JSON.stringify(r.data));
    return;
  }

  if (flag('screen')) {
    /* 把电视当前的屏幕画面抓下来存成图片。
       这台电视没有 USB、没有 ADB，「电视上现在是什么画面」以前全靠家长口头描述——
       有了这个，电脑直接拿图看，不用再问。 */
    const out = arg('screen', 'screen.jpg');
    const url = new URL(BASE + '/api/screen.jpg');
    if (TOKEN) url.searchParams.set('t', TOKEN);
    const res = await fetch(url);
    if (!res.ok) {
      console.log('没拿到画面：' + (await res.text()).slice(0, 300));
      return;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(out, buf);
    console.log(`画面已存到 ${out}（${buf.length} 字节）`);
    return;
  }

  if (flag('close-gate')) {
    /* 远程关掉弹层：悬浮窗层级最高，弹着的时候底下那一屏根本看不见。 */
    const r = await api('/api/gate-close', 'POST', {});
    console.log(JSON.stringify(r.data));
    return;
  }

  if (flag('screen-ask')) {
    /* 远程把系统的截取授权框弹到电视上，家长点一下「同意」就行。 */
    const r = await api('/api/screen-ask', 'POST', {});
    console.log(JSON.stringify(r.data));
    return;
  }

  if (flag('mode')) {
    const m = arg('mode');
    const r = await api('/api/prefs', 'POST', { gateMode: m });
    console.log('弹层方式已改成 ' + m, JSON.stringify(r.data));
    return;
  }

  if (flag('interval')) {
    /* 改「每多少分钟弹一次题」。
       同样要注意 /api/config 是整份覆盖：先读回来再改一个字段，
       不然家长设的时段、题数、难度会被默认值冲掉。 */
    const mins = parseInt(arg('interval', '25'), 10);
    if (!Number.isFinite(mins) || mins < 1) {
      console.log('分钟数要是不对的正整数');
      return;
    }
    const cur = await api('/api/config');
    if (!cur.data || !cur.data.gate) {
      console.log('读不到当前配置，先手工确认');
      return;
    }
    const body = {
      profile: cur.data.profile,
      gate: { ...cur.data.gate, intervalMinutes: mins },
      adaptive: cur.data.adaptive,
      clock: cur.data.clock,
      signal: cur.data.signal,
    };
    const r = await api('/api/config', 'POST', body);
    console.log(`弹题间隔已改成 ${mins} 分钟`, JSON.stringify(r.data));
    return;
  }

  if (flag('watchapp')) {
    const p = arg('watchapp');
    const r = await api('/api/prefs', 'POST', { watchApp: p });
    console.log('看片 App 已设为 ' + p, JSON.stringify(r.data));
    return;
  }

  if (flag('bootquiz')) {
    const on = arg('bootquiz', 'true') === 'true';
    const r = await api('/api/prefs', 'POST', { bootQuiz: on });
    console.log('开机先做题 = ' + on, JSON.stringify(r.data));
    return;
  }

  const r = await api('/api/diag');
  if (flag('json')) {
    console.log(JSON.stringify(r.data, null, 2));
  } else {
    console.log(report(r.data));
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

main().catch((e) => {
  console.log('连不上：' + (e.message || e));
  console.log(`（检查 ${BASE} 通不通：电视上要打开这个应用，端口 ${PORT} 才会开）`);
});
