import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const BankDomain = require('../../js/bank-domain.js');
export const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const error = (message, status = 400) => Object.assign(new Error(message), { status });
export function atomicJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  try { fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600 }); fs.renameSync(temp, file); }
  finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
export class BankStore {
  constructor(baseFile, folder, preservePending = () => {}, getProfile = null) {
    this.base = JSON.parse(fs.readFileSync(baseFile, 'utf8')); this.folder = folder; this.preservePending = preservePending; this.getProfile = getProfile;
  }
  read(name, fallback) {
    const file = path.join(this.folder, name);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
  }
  published() {
    const p = this.read('published.json', { schema: 1, baseHash: this.base.baseHash, baseVersion: this.base.baseVersion,
      revision: 0, questions: [], disabled: [], createdAt: 0, note: '内置基础题库' });
    return this.compatibleBase(p);
  }
  compatibleBase(p) {
    if (p.baseHash === this.base.baseHash) return p;
    if (!(this.base.compatibleBaseHashes || []).includes(p.baseHash)) {
      throw error('已发布题库与当前基础题库不一致，需要先核对版本。', 409);
    }
    return { ...p, baseHash: this.base.baseHash, baseVersion: this.base.baseVersion };
  }
  catalog() {
    const p = this.published(), merged = BankDomain.apply(this.base.questions, p);
    return { baseHash: this.base.baseHash, baseVersion: this.base.baseVersion, revision: p.revision,
      questions: Object.values(merged.BY_ID).sort((a, b) => a.id.localeCompare(b.id)), disabled: p.disabled, units: this.base.units };
  }
  drafts() { return this.read('drafts.json', []); }
  saveDraft(body) {
    const p = this.published();
    if (body.expectedRevision !== p.revision) throw error('题库已被更新，请重新读取后核对草稿。', 409);
    const catalog = this.catalog(), byId = Object.fromEntries(catalog.questions.map(q => [q.id, q]));
    const action = body.action || 'upsert';
    if (!['upsert', 'enable', 'disable'].includes(action)) throw error('未知的题库操作');
    const q = action === 'upsert' ? body.question : byId[body.questionId];
    if (!q) throw error('未找到题目');
    const check = BankDomain.audit(q, catalog.units, catalog.questions);
    if (action !== 'disable' && check.issues.some(i => i.severity === 'block')) throw error(check.issues.filter(i => i.severity === 'block').map(i => i.message).join('\n'));
    const drafts = this.drafts(), previous = body.draftId && drafts.find(d => d.id === body.draftId);
    if (body.draftId && !previous) throw error('草稿已变化，请刷新。', 409);
    if (drafts.length >= 200 && !previous) throw error('草稿超过 200 条，请先处理已有草稿');
    if (previous && previous.question.id !== q.id) throw error('修改草稿时不能变更题号');
    const draft = { id: previous?.id || crypto.randomUUID(), action, question: q,
      beforeHash: byId[q.id] ? digest(byId[q.id]) : null, disabledBefore: p.disabled.includes(q.id),
      source: body.source === 'deepseek' ? 'deepseek' : 'parent', ruleAudit: check,
      deepseekAudit: body.deepseekAudit || null, createdAt: previous?.createdAt || Date.now(), updatedAt: Date.now() };
    atomicJSON(path.join(this.folder, 'drafts.json'), [...drafts.filter(d => d.id !== draft.id), draft]);
    return draft;
  }
  deleteDraft(id) {
    const drafts = this.drafts();
    if (!drafts.some(d => d.id === id)) throw error('草稿不存在', 404);
    atomicJSON(path.join(this.folder, 'drafts.json'), drafts.filter(d => d.id !== id));
    return { ok: true };
  }
  commit(body) {
    const current = this.published();
    if (body.expectedRevision !== current.revision) throw error('发布版本已变化，请刷新后重新确认。', 409);
    if (body.parentApproved !== true) throw error('请先确认已核对发布内容');
    const drafts = this.drafts();
    if (!Array.isArray(body.draftIds) || !body.draftIds.length || body.draftIds.length > 100 ||
        new Set(body.draftIds).size !== body.draftIds.length) throw error('请选取 1–100 条草稿');
    const selected = body.draftIds.map(id => drafts.find(d => d.id === id));
    if (selected.some(d => !d) || new Set(selected.map(d => d.question.id)).size !== selected.length)
      throw error('草稿不存在，或同一题有多个冲突草稿');
    const byId = Object.fromEntries(this.catalog().questions.map(q => [q.id, q]));
    const updates = Object.fromEntries(current.questions.map(q => [q.id, q])), disabled = new Set(current.disabled);
    for (const d of selected) {
      const before = byId[d.question.id];
      if ((before ? digest(before) : null) !== d.beforeHash || disabled.has(d.question.id) !== d.disabledBefore)
        throw error('题目 ' + d.question.id + ' 已被修改，请重新对比并保存草稿。', 409);
      const check = BankDomain.audit(d.question, this.base.units);
      if (d.action !== 'disable' && check.issues.some(i => i.severity === 'block')) throw error('草稿未通过规则审核：' + d.question.id);
      if (d.action === 'upsert') updates[d.question.id] = d.question;
      else if (d.action === 'disable') disabled.add(d.question.id);
      else disabled.delete(d.question.id);
    }
    const next = { ...current, revision: current.revision + 1, questions: Object.values(updates).sort((a, b) => a.id.localeCompare(b.id)),
      disabled: [...disabled].sort(), createdAt: Date.now(), note: String(body.note || '家长确认发布').slice(0, 400) };
    if (!BankDomain.apply(this.base.questions, next).QUESTIONS.some(q => ['choice', 'multi', 'short'].includes(q.type)))
      throw error('发布后没有可供电视使用的题目，已取消');
    if (this.getProfile && !BankDomain.pool({ questions: Object.values(BankDomain.apply(this.base.questions, next).BY_ID), disabled: next.disabled }, this.getProfile()).length)
      throw error('发布后当前孩子的出题范围没有可用题目，已取消');
    this.preservePending(BankDomain.apply(this.base.questions, current));
    atomicJSON(path.join(this.folder, 'history', current.revision + '.json'), current);
    atomicJSON(path.join(this.folder, 'published.json'), next);
    atomicJSON(path.join(this.folder, 'drafts.json'), drafts.filter(d => !body.draftIds.includes(d.id)));
    return { ok: true, revision: next.revision, count: selected.length };
  }
  history() {
    const dir = path.join(this.folder, 'history');
    const entries = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /^\d+\.json$/.test(n)) : [];
    return [this.published(), ...entries.map(n => this.read('history/' + n, null))].filter(Boolean)
      .sort((a, b) => b.revision - a.revision).slice(0, 30).map(p => ({ revision: p.revision, createdAt: p.createdAt,
        note: p.note, updates: p.questions.length, disabled: p.disabled.length }));
  }
  rollback(body) {
    const current = this.published();
    if (body.parentApproved !== true || body.expectedRevision !== current.revision) throw error('请刷新并确认回退操作。', 409);
    if (!Number.isInteger(body.targetRevision) || body.targetRevision >= current.revision || body.targetRevision < 0) throw error('回退版本无效');
    const target = this.read('history/' + body.targetRevision + '.json', null);
    if (!target) throw error('历史版本不可用');
    Object.assign(target, this.compatibleBase(target));
    if (this.getProfile && !BankDomain.pool({ questions: Object.values(BankDomain.apply(this.base.questions, target).BY_ID), disabled: target.disabled }, this.getProfile()).length)
      throw error('回退后当前孩子的出题范围没有可用题目，已取消');
    this.preservePending(BankDomain.apply(this.base.questions, current));
    atomicJSON(path.join(this.folder, 'history', current.revision + '.json'), current);
    atomicJSON(path.join(this.folder, 'published.json'), { ...target, revision: current.revision + 1,
      createdAt: Date.now(), note: '家长确认回退到 r' + target.revision });
    return { ok: true, revision: current.revision + 1 };
  }
}
