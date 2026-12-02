import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

let rendered;
let act;
const task = {idx: 0, flow: {id: 'test-run', stage: 'studyQuiz', study: true}};
const requests = [];
const screen = {
  hidden: false,
  classList: {toggle() {}, remove() {}},
  querySelector() { return null; },
  querySelectorAll() { return []; },
};
const sandbox = {
  KBAndroid: {
    learningSnapshot: () => JSON.stringify({task, study: {scopeTitle: '二年级数学'}}),
    learningAction(request) {
      requests.push(request);
      if (request.action === 'studyAnswer') {
        return JSON.stringify({partial: true, task: {...task, answers: {'test-1': {right: true}}}});
      }
      if (requests.filter(item => item.action === 'studyNext').length === 1) {
        return JSON.stringify({partial: true, task: {...task, idx: 1}});
      }
      return JSON.stringify({task: null, study: {lastReport: {taskId: 'test-run', completed: true}}});
    },
  },
  KBStudyUI: {
    render(_root, snapshot, _environment, callback) {
      rendered = snapshot;
      act = callback;
      return true;
    },
  },
  document: {getElementById: () => screen, addEventListener() {}},
  setInterval: () => 1,
  clearInterval() {},
};
sandbox.window = sandbox;
vm.runInNewContext(fs.readFileSync(new URL('../js/learning-ui.js', import.meta.url), 'utf8'), sandbox);
sandbox.KBLearning.start({childId: 'fixture', childName: '测试'});

act('studyAnswer', {questionId: 'test-1', picked: 'A'});
assert.equal(requests[0].taskOnly, true);
assert.equal(requests[0].taskId, 'test-run');
assert.equal(rendered.task.answers['test-1'].right, true);
assert.equal(rendered.study.scopeTitle, '二年级数学');

act('studyNext');
assert.equal(requests[1].taskOnly, true);
assert.equal(rendered.task.idx, 1);
assert.equal(rendered.study.scopeTitle, '二年级数学');

act('studyNext');
assert.equal(requests[2].taskOnly, true);
assert.equal(rendered.task, null);
assert.equal(rendered.study.lastReport.completed, true);
console.log('答题、下一题及整轮结算通过。题间可以使用任务快照，最后一题仍能显示完整报告。');
