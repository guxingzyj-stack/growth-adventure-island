// Usage: node tools/box-perf-study-plan-poll-test.mjs [path/to/learning-ui.js]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sourcePath = process.argv[2] || 'js/learning-ui.js';
const source = fs.readFileSync(sourcePath, 'utf8');
const childId = 'preparation-test-child';

function preparing() {
  return {
    plan: [],
    preparation: [{courseId: 'test-lesson', status: {state: 'preparing'}}],
    preparing: true,
    preparationError: ''
  };
}

function failed() {
  return {
    plan: [],
    preparation: [{courseId: 'test-lesson', status: {state: 'error'}}],
    preparing: false,
    preparationError: '网络暂不可用'
  };
}

function ready() {
  return {
    plan: [{courseId: 'test-lesson', title: '分类练习', mode: 'practice'}],
    preparation: [{courseId: 'test-lesson', status: {state: 'ready'}}],
    preparing: false,
    preparationError: ''
  };
}

function setup(initialStudy = preparing(), onFirstSnapshot = null) {
  let now = 1760000000000;
  let study = initialStudy;
  let version = 1;
  let snapshots = 0;
  let versionChecks = 0;
  let poll = null;
  const renders = [];
  const errors = [];
  const root = {
    hidden: false,
    classList: {toggle() {}, remove() {}},
    querySelector(selector) {
      if (selector !== '.learning-message') return null;
      return {set textContent(message) { errors.push(message); }};
    },
    querySelectorAll() { return []; }
  };
  const window = {
    KBAndroid: {
      learningSnapshot(requestedChild) {
        assert.equal(requestedChild, childId);
        snapshots++;
        const response = JSON.stringify({
          task: {flow: {id: 'preparation-test-task', stage: 'studyPlan', study: true}},
          study
        });
        if (snapshots === 1 && onFirstSnapshot) onFirstSnapshot({update});
        return response;
      },
      learningPreparationVersion() {
        versionChecks++;
        return String(version);
      }
    },
    KBTVCore: {},
    KBStudyUI: {
      render(container, snapshot) {
        assert.equal(container, root);
        renders.push(JSON.parse(JSON.stringify(snapshot.study)));
        return true;
      }
    }
  };
  const context = {
    window,
    document: {
      addEventListener() {},
      getElementById(id) {
        assert.equal(id, 'learningScreen');
        return root;
      }
    },
    Date: class extends Date {
      static now() { return now; }
    },
    setInterval(fn, delay) {
      assert.equal(delay, 2000, 'the UI checks for preparation changes every two seconds');
      poll = fn;
      return 1;
    },
    clearInterval() { poll = null; }
  };

  function update(nextStudy, versionChanged = true) {
    study = nextStudy;
    if (versionChanged) version++;
  }

  vm.runInNewContext(source, context, {filename: sourcePath});
  window.KBLearning.start({childId, childName: '测试孩子'});

  return {
    update,
    advance(ms) {
      assert.equal(ms % 2000, 0);
      for (let elapsed = 0; elapsed < ms; elapsed += 2000) {
        now += 2000;
        assert.ok(poll, 'the waiting page should still have a timer');
        poll();
      }
      assert.deepEqual(errors, [], 'the learning UI logged a polling error');
    },
    get snapshots() { return snapshots; },
    get versionChecks() { return versionChecks; },
    renders
  };
}

{
  const page = setup();
  assert.equal(page.snapshots, 1, 'rendering the waiting page reads one full snapshot');
  page.advance(14000);
  assert.equal(page.snapshots, 1, 'unchanged preparation must not recompute the full plan');
  assert.ok(page.versionChecks >= 7, 'the waiting page still checks the cheap preparation version');
  assert.deepEqual(page.renders, [preparing()]);

  page.update(failed());
  page.advance(2000);
  assert.equal(page.snapshots, 2, 'a new asynchronous preparation error triggers one full refresh');
  assert.deepEqual(page.renders.at(-1), failed());

  page.advance(12000);
  assert.equal(page.snapshots, 2, 'an unchanged preparation error must not recompute the full plan');
  assert.equal(page.renders.length, 2);

  page.update(ready());
  page.advance(2000);
  assert.equal(page.snapshots, 3, 'successful recovery triggers one full refresh');
  assert.deepEqual(page.renders.at(-1), ready());

  page.advance(4000);
  assert.equal(page.snapshots, 3, 'no more background refreshes while the plan is available');
}

{
  const page = setup();
  page.update(ready(), false);
  page.advance(58000);
  assert.equal(page.snapshots, 1, 'the fallback must not recompute before the 60-second deadline');
  page.advance(2000);
  assert.equal(page.snapshots, 2, 'the 60-second fallback recovers even if the token did not change');
  assert.deepEqual(page.renders.at(-1), ready());
}

{
  const page = setup(preparing(), ({update}) => update(ready()));
  assert.deepEqual(page.renders.at(-1), preparing());
  page.advance(2000);
  assert.equal(page.snapshots, 2, 'capture the token before reading the snapshot so a concurrent completion is not missed');
  assert.deepEqual(page.renders.at(-1), ready());
}

console.log('Passed study-plan polling checks: stable waiting and error, recovery, 60-second fallback, and concurrent completion.');
