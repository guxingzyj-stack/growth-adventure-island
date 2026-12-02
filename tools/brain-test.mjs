// 原生前台驱动、暂停恢复、出题义务持久化；使用真实规则引擎与内存存储。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/tv-core.js');
const mem = {};
C.setStorage({ get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v; }, remove: k => { delete mem[k]; } });
const T0 = new Date('2026-11-04T20:00:00+08:00').getTime();
let now = T0;
let notified = 0;
let intervals = 0;
const state = C.defaults();
state.gate.activeFrom = state.gate.activeTo = '00:00';
state.gate.intervalMinutes = 1;
C.saveConfig(state);
const context = {
  window: {
    KBTVCore: C,
    KBAndroid: { isNative() { return true; }, notify(type) {
      if (type === 'trigger') {
        notified++;
        assert.equal(C.load().gateState.force, true, '必须先保存出题义务再通知原生');
      }
    } }
  },
  Date: class extends Date { static now() { return now; } },
  document: { readyState: 'complete', addEventListener() {} },
  setInterval() { intervals++; }
};
vm.runInNewContext(fs.readFileSync(new URL('../js/brain.js', import.meta.url), 'utf8'), context);
const brain = context.window.KBBrain;
assert.equal(intervals, 0, '安卓不依赖隐藏网页 setInterval');
for (let i = 0; i < 60; i++) { now += 1000; brain.tickNow(); }
assert.equal(notified, 1, '原生每秒驱动一分钟后出题');
assert.equal(C.load().gateState.force, true, '窗口尚未建好时出题义务仍保留');
now += 1000; brain.tickNow();
assert.equal(notified, 2, '窗口加载失败后仍会重新尝试');
let s = C.load();
s.gateState.force = false;
s.gateState.accumulatedSec = 0;
s.gateState.lastTickAt = now;
C.save(s);
brain.pause();
now += 600000; brain.tickNow();
assert.equal(C.load().gateState.accumulatedSec, 0, '暂停十分钟不能计为看片');
brain.resume();
now += 1000; brain.tickNow();
assert.equal(C.load().gateState.accumulatedSec, 1, '恢复后从当前时刻计时');
s = C.load();
s.gateState.accumulatedSec = 0;
s.gateState.lastTickAt = now;
C.tick(s, now + 400);
C.tick(s, now + 800);
C.tick(s, now + 1200);
assert.equal(s.gateState.accumulatedSec, 1, '额外 tick 不得吞掉小于一秒的余数');
s.gateState.pending = { questionIds: [], answers: {}, startedAt: now };
s.gateState.accumulatedSec = 47;
C.finishTask(s, now + 1000);
assert.equal(s.gateState.accumulatedSec, 0, '完成练习后重新获得完整观看间隔');
assert.equal(s.gateState.lastTickAt, now + 1000);
let browserIntervals = 0;
const browser = {
  ...context,
  window: { KBTVCore: C, KBAndroid: { isNative() { return false; }, notify() {} } },
  setInterval() { browserIntervals++; }
};
vm.runInNewContext(fs.readFileSync(new URL('../js/brain.js', import.meta.url), 'utf8'), browser);
assert.equal(browserIntervals, 1, '浏览器桥接空壳不能被误认成安卓，原型仍需页面计时');
console.log('原生计时与出题恢复回归：全部通过');
