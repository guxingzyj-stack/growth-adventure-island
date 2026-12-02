import assert from 'node:assert/strict';
import fs from 'node:fs';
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
console.log('原题与变式、旧发布版本、未答题快照、已作答快照、家庭修订和旧选项顺序通过。');
