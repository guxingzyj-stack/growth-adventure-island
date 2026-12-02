// Compare the hand-maintained ledger to curriculum data without rewriting evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8');
const json = path => JSON.parse(read(path));
const ledger = read('docs/二年级数学逐课验收台账.md');
const courses = new Map(json('data/courses.json').courses.map(course => [course.id, course]));
const semesters = json('data/curricula/index.json').ready.filter(
  item => item.grade === 2 && item.subject === '数学');
const lessons = new Map(semesters.flatMap(semester => {
  const alignment = json('data/curricula/' + semester.alignment);
  return alignment.lessons.map(lesson => [lesson.courseId, lesson]);
}));
const directory = json('data/curricula/pep-math-g2-s2-2026.json');
const gaps = new Map(directory.modules.flatMap(module => module.lessons
  .filter(lesson => lesson.status === 'resource-pending')
  .map(lesson => [lesson.id, { lesson, module }])));
const foundLessons = new Set();
const foundGoals = new Set();
const foundEvidence = new Set();
const foundGaps = new Set();

function mark(seen, key) {
  assert.ok(!seen.has(key), '重复记录：' + key);
  seen.add(key);
}

const cellsOf = line => line.slice(1, -1).split(/(?<!\\)\|/).map(cell => cell.trim());
const codesOf = cell => [...cell.matchAll(/`([^`]+)`/g)].map(match => match[1]);

let heading = '', lesson, course, table = '';
for (const line of ledger.split(/\r?\n/)) {
  if (line.startsWith('#')) {
    heading = line;
    table = '';
    lesson = course = undefined;
    continue;
  }
  if (line.startsWith('课时 ')) {
    const [id] = codesOf(line);
    lesson = lessons.get(id);
    course = courses.get(id);
    assert.ok(lesson && course, '未登记的配套课时：' + id);
    mark(foundLessons, id);
    const volume = course.semester === 1 ? '上册' : '下册';
    assert.equal(heading, '### ' + volume + ' ' + String(lesson.order).padStart(2, '0') + '　' + course.title, id);
    assert.ok(line.includes('(' + course.webResource.url + ')'), '官网地址不一致：' + id);
    continue;
  }
  if (!line.startsWith('|')) { table = ''; continue; }
  if (line.startsWith('| 教学目标 |')) { table = 'questions'; continue; }
  if (line.startsWith('| 目标码 |')) { table = 'evidence'; continue; }
  if (line.startsWith('| 序号 |')) { table = 'gaps'; continue; }
  if (line.startsWith('|---') || !table) continue;

  const cells = cellsOf(line);
  if (table === 'gaps') {
    assert.equal(cells.length, 5);
    const [id] = codesOf(cells[3]);
    const gap = gaps.get(id);
    assert.ok(gap, '未知待补课时：' + id);
    assert.deepEqual(cells.slice(0, 3), [String(gap.lesson.order), gap.module.title, gap.lesson.title], id);
    assert.ok(cells[4], '待补课目缺少进度说明：' + id);
    mark(foundGaps, id);
    continue;
  }

  assert.ok(lesson, '目标行缺少课时：' + line);
  const [goalId] = codesOf(cells[0]);
  const goal = lesson.goals.find(item => item.id === goalId);
  const key = course.id + '/' + goalId;
  assert.ok(goal, '未知目标：' + key);
  if (table === 'evidence') {
    assert.equal(cells.length, 4, key);
    assert.ok(cells.slice(1).every(Boolean), '片段、时间码或配题复核状态为空：' + key);
    mark(foundEvidence, key);
    continue;
  }

  assert.equal(cells.length, 3, key);
  assert.equal(cells[0], '`' + goal.id + '` ' + goal.text, key);
  for (const [index, form] of ['main', 'variant'].entries()) {
    const expected = lesson.activeQuestionIds.filter(id => course.questionCapabilities[id][form].includes(goalId))
      .map(id => form === 'variant' ? id + '~study-v1' : id);
    assert.deepEqual(codesOf(cells[index + 1]).sort(), expected.sort(), '题号不一致：' + key + ' ' + form);
  }
  mark(foundGoals, key);
}

const expectedGoals = [...lessons.values()].flatMap(lesson => lesson.goals.map(goal => lesson.courseId + '/' + goal.id));
assert.deepEqual(foundLessons, new Set(lessons.keys()));
assert.deepEqual(foundGoals, new Set(expectedGoals));
assert.deepEqual(foundEvidence, foundGoals);
assert.deepEqual(foundGaps, new Set(gaps.keys()));
console.log(`台账核对通过：${foundLessons.size} 课、${foundGoals.size} 个目标、${foundGaps.size} 个待补课目。`);
