import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BankStore, atomicJSON } from './lib/bank-store.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const core = require('../js/tv-core.js');
const domain = require('../js/bank-domain.js');
const base = JSON.parse(fs.readFileSync(new URL('../data/bank-base.json', import.meta.url), 'utf8'));
const questions = Object.fromEntries(base.questions.map(q => [q.id, q]));
const row = suffix => questions['sx-g1-s1-' + suffix];
const pick = item => Array.from(item.answer, c => item.options[c.charCodeAt(0) - 65]);
assert.deepEqual(pick(row('058').variant), ['8时']);
assert.deepEqual(pick(row('060').variant), ['8时']);
assert.deepEqual(pick(row('066')), ['2和5，2']);
assert.deepEqual(pick(row('066').variant), ['1和5，1']);
assert.deepEqual(pick(row('016').variant), ['小明在小红的左边', '小红在小明的右边']);
assert.equal(base.compatibleBaseHashes.includes('db25d3ac4d1902a008068bfb33dbb98a74a9c48d49186564e2a050f9195a5d3f'), true);
const memory = new Map();
globalThis.localStorage = { getItem: k => memory.get(k) || null, setItem: (k,v) => memory.set(k, String(v)) };
globalThis.window = { KB_DATA: [{questions:base.questions}], KB_SUBJECT_CODE: {}, KBQuestionBank:domain };
globalThis.document = {createElement: () => ({}), head: {appendChild(script) { script.onload(); }}};
function resume(snapshot, answers = {}, published = {questions:[]}) {
  memory.clear();
  const state = core.defaults();
  state.gateState.pending = {createdAt:123, questionIds:Object.keys(snapshot), questionSnapshot:snapshot, answers};
  core.save(state);
  let bank;
  core.loadBank(result => { bank=result; }, {all:true, published});
  const pending = core.load().gateState.pending;
  for (const id of pending.questionIds) assert.deepEqual(bank.BY_ID[id],pending.questionSnapshot[id]);
  return pending.questionSnapshot;
}
const original = row('066');
const previous = {...structuredClone(original), answer:'B'};
delete previous.replaces;
Object.assign(previous.variant,previous.variant.replaces);
delete previous.variant.replaces;
const variantId = original.id+'~study-v1';
const oldVariant = {...previous,...previous.variant,id:variantId,variantOf:original.id};
const snapshot = {[original.id]:previous,[variantId]:oldVariant};
const updated = resume(snapshot);
assert.deepEqual(pick(updated[original.id]), ['2和5，2']);
assert.deepEqual(pick(updated[variantId]), ['1和5，1']);
assert.deepEqual(resume(snapshot,{[original.id]:{result:'right'},[variantId]:{result:'wrong'}}),snapshot);
const patched = {...original,stem:'家长自编的不同问题'};
assert.deepEqual(resume(snapshot,{}, {questions:[patched]}),snapshot);
const onlyVariantChanged = structuredClone(row('058'));
Object.assign(onlyVariantChanged.variant,onlyVariantChanged.variant.replaces);
delete onlyVariantChanged.variant.replaces;
assert.deepEqual(pick(resume({[onlyVariantChanged.id]:onlyVariantChanged})[onlyVariantChanged.id].variant),['8时']);
const oldOrder = {...structuredClone(questions['yw-g4-s1-001']),options:['旧选项一','旧选项二','旧选项三','旧选项四'],answer:'A'};
const oldQueue = {...structuredClone(row('011')), ...row('011').replaces};
delete oldQueue.replaces;
assert.equal(resume({[oldQueue.id]:oldQueue})[oldQueue.id].stem, row('011').stem);
assert.deepEqual(resume({[oldOrder.id]:oldOrder})[oldOrder.id],oldOrder);
assert.ok(base.compatibleBaseHashes.includes('b7256158a1d82f2dd68d22dbb81d22cf05f98a580a96491ef5afe7a9fb271821'));
const bigNumber = questions['sx-g4-s1-002'];
const length = questions['sx-g2-s1-004'];
const corners = questions['sx-g1-s2-003'];
for (const [item, correct] of [[bigNumber, '8030'], [length, '18厘米'], [length.variant, '1米']]) {
  assert.ok(item.options.includes(correct));
  item.options.forEach((value, i) => assert.equal(core.judge(item, ['ABCD'[i]]), value === correct));
}
assert.deepEqual(corners.answer, ['4', '4']);
assert.deepEqual(corners.variant.answer, ['4', '3']);
assert.equal(corners.tip, '沿着图形的边数一圈，每到一个拐角就数一次。');
for (const current of [bigNumber, length, corners]) {
  const old = {...structuredClone(current), ...structuredClone(current.replaces)};
  delete old.replaces;
  const form = old.variant;
  if (form.replaces) {
    const {tip, ...attributes} = form.replaces;
    Object.assign(form, attributes);
    delete form.replaces;
  }
  const previous = {[old.id]:old};
  if (current.variant.replaces) {
    const variantId = old.id + '~study-v1';
    previous[variantId] = {...old,...form,id:variantId,variantOf:old.id};
  }
  const updated = resume(previous);
  assert.deepEqual(updated[current.id], current);
  if (current.variant.replaces) {
    const restored = updated[old.id + '~study-v1'];
    assert.equal(restored.stem, current.variant.stem);
    assert.equal(restored.tip, current.tip);
    assert.deepEqual(restored.answer, current.variant.answer);
    assert.deepEqual(restored.options, current.variant.options);
  }
  const answered = Object.fromEntries(Object.keys(previous).map(id => [id, {result:'wrong'}]));
  assert.deepEqual(resume(previous, answered), previous);
  assert.deepEqual(resume(previous, {}, {questions:[{...current, tip:'家长自编提示'}]}), previous);
}
// Use isolated on-disk revisions to exercise normal publish and rollback paths.
const oldBanks = [
  '3c5f24d7d8419c2258f4414f1bc2926d6924e02fa4d807d2815ca1cc18823612',
  '844d5d7bdb02d60628271c024a61ff2b373147d53c2ebf751d084a6adf57e02f'
];
assert.ok(base.compatibleBaseHashes.includes('20592470513dffd2d09b270580f05414704da84b087dbe2676e1654e1cb7ad8b'));
for (const baseHash of oldBanks) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-bank-rebase-'));
  try {
    const store = new BankStore(new URL('../data/bank-base.json', import.meta.url), dir);
    const custom = {...row('066'), tip:'家长保留的提示'};
    const old = {schema:1, baseHash, baseVersion:'v1.6', revision:4, questions:[custom], disabled:[row('003').id], createdAt:1, note:'家庭题库'};
    const previous = {...old, revision:3, disabled:[]};
    atomicJSON(path.join(dir, 'published.json'), old);
    atomicJSON(path.join(dir, 'history', '3.json'), previous);
    // These beforeHash values come from the actual old question records.
    const stale = {id:'stale', action:'disable', question:questions['yw-g1-s1-003'], disabledBefore:false,
      beforeHash:'6999beca60a32dd555a05cb4bdc85089f571e60652ce630aca2c8c6cbd2f9295'};
    const unchanged = {...stale, id:'unchanged', question:row('002'),
      beforeHash:'b906d04229b0511e1beaacb81f4f0233ad279cc52f8cece4f086ed59d63be5f5'};
    atomicJSON(path.join(dir, 'drafts.json'), [stale, unchanged]);
    assert.deepEqual(store.published(), {...old, baseHash:base.baseHash, baseVersion:base.baseVersion});
    assert.deepEqual(store.read('published.json'), old);
    assert.deepEqual(store.history().map(item => item.revision), [4, 3]);
    assert.throws(() => store.commit({expectedRevision:4, parentApproved:true, draftIds:['stale']}), {status:409});
    assert.deepEqual(store.drafts(), [stale, unchanged]);
    store.commit({expectedRevision:4, parentApproved:true, draftIds:['unchanged']});
    assert.deepEqual(store.published().disabled, [row('002').id,row('003').id]);
    store.rollback({expectedRevision:5, parentApproved:true, targetRevision:3});
    const restored = store.published();
    assert.deepEqual([restored.baseHash,restored.revision,restored.questions,restored.disabled], [base.baseHash,6,[custom],[]]);
    assert.deepEqual(store.drafts(), [stale]);
    assert.deepEqual(store.read('history/3.json'), previous);
    assert.throws(() => store.compatibleBase({...old, baseHash:'unknown'}), {status:409});
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
  }
}
console.log('原题、旧任务、家庭发布升级、历史回退与草稿冲突检查通过。');
