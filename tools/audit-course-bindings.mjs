// Read-only catalog audit. An address match is not evidence of playback or teaching content.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../js/tv-core.js');
const root = new URL('../', import.meta.url);
const read = path => JSON.parse(fs.readFileSync(new URL(path, root), 'utf8'));
const registry = read('data/curricula/index.json');
const index = read('data/curricula/primary-index.json');
const catalog = read('data/official-catalog.json');
const curated = new Map(read('data/courses.json').courses.map(c => [c.id, c]));
const questionBank = new Map(read('data/course-bank.json').questions.map(q => [q.id, q]));
const collated = new Map();

function identity(row) {
  const id = ['official', row.bookId, row.activityId, row.chapterId].join(':');
  assert.match(id, /^official:(?:[a-f0-9-]{36}:){2}[a-f0-9-]{36}$/i);
  assert.equal(row.officialCourseId ?? row.id, id, row.title);
  const url = new URL(row.webResource.url);
  assert.equal(url.origin + url.pathname, 'https://basic.smartedu.cn/syncClassroom/classActivity', row.title);
  for (const [key, field] of [['teachingmaterialId','bookId'], ['activityId','activityId'], ['chapterId','chapterId']]) {
    assert.deepEqual(url.searchParams.getAll(key), [row[field]], row.title + ': ' + key);
  }
  assert.equal(row.webResource.title, row.title);
  return id;
}

const catalogIds = new Set(catalog.books.map(book => book.id));
for (const book of index.books) {
  assert.ok(catalogIds.has(book.bookId), book.title);
  const { courses } = read(book.courseFile);
  assert.equal(courses.length, book.sourceLessons, book.title);
  for (const row of courses) {
    for (const field of ['bookId', 'grade', 'profileGrades', 'semester', 'subject', 'publisher', 'edition']) {
      assert.deepEqual(row[field], book[field], row.title + ': ' + field);
    }
    const id = identity(row);
    assert.ok(!collated.has(id), 'duplicate lesson ' + id);
    collated.set(id, row);
  }
}

const books = [];
for (const semester of registry.ready) {
  const alignment = read('data/curricula/' + semester.alignment);
  assert.equal(alignment.bookId, semester.bookId);
  assert.equal(alignment.lessons.length, semester.alignedLessons);
  let questions = 0, objectives = 0;
  for (const lesson of alignment.lessons) {
    const course = curated.get(lesson.courseId);
    assert.ok(course, lesson.courseId);
    const current = collated.get(identity(course));
    assert.ok(current, course.title);
    assert.equal(current.title, course.title);
    for (const field of ['bookId', 'grade', 'semester', 'subject']) assert.equal(course[field], semester[field], course.title);
    assert.deepEqual(course.questionIds, lesson.activeQuestionIds, course.title);
    for (const questionId of lesson.activeQuestionIds) {
      const q = questionBank.get(questionId);
      assert.ok(q?.variant, questionId);
      for (const field of ['grade', 'semester', 'subject']) assert.equal(q[field], course[field], questionId);
      questions++;
    }
    for (const goal of lesson.goals) {
      const ids = lesson.activeQuestionIds.filter(id => course.questionCapabilities[id]?.main?.includes(goal.id));
      const families = new Set(ids.map(id => core.familyKey(questionBank.get(id))));
      assert.ok(families.size >= 2, course.title + ': ' + goal.id);
      objectives++;
    }
  }
  books.push({ title: semester.title, checkedLessons: alignment.lessons.length, expectedLessons: semester.expectedLessons, questions, objectives });
}
console.log(JSON.stringify({ listedBooks: index.books.length, linkedVideoAndGoalRecords: collated.size, books, evidence: 'local-identities-and-practice-scope-only' }, null, 2));
