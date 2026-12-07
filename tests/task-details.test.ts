import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createTask, editTask, parseTasks, serializeTasks, toggleTask } from '../src/lib/tasks.ts';

const details = { assignee: '  田中  ', priority: 'high', dueDate: '2026-12-01' } as const;

test('担当者・優先度・期限を指定して追加・保存できる', () => {
  const task = createTask('資料作成', 'on_hold', details);
  assert.equal(task.assignee, '田中');
  assert.equal(task.priority, 'high');
  assert.equal(task.dueDate, '2026-12-01');
  assert.deepEqual(parseTasks(serializeTasks([task])), [task]);
});

test('省略時は担当者なし・優先度中・期限なし', () => {
  const task = createTask('タスク');
  assert.equal(task.assignee, '');
  assert.equal(task.priority, 'medium');
  assert.equal(task.dueDate, '');
});

test('詳細の編集・解除とタイトルのみ編集での保持', () => {
  const task = createTask('資料作成', 'in_progress', details);
  const other = createTask('読書');
  const edited = editTask([task, other], task.id, '資料確認', { assignee: '佐藤', priority: 'low', dueDate: '2028-02-29' });
  assert.equal(edited[0].assignee, '佐藤');
  assert.equal(edited[0].priority, 'low');
  assert.equal(edited[0].dueDate, '2028-02-29');
  assert.equal(edited[0].status, task.status);
  assert.equal(edited[0].createdAt, task.createdAt);
  assert.equal(edited[1], other);
  assert.equal(task.assignee, '田中');
  assert.equal(editTask(edited, task.id, '再確認')[0].dueDate, '2028-02-29');
  const cleared = editTask(edited, task.id, '完了待ち', { assignee: '', priority: 'medium', dueDate: '', description: '' });
  assert.equal(cleared[0].assignee, '');
  assert.equal(cleared[0].dueDate, '');
  assert.equal(toggleTask(edited, task.id)[0].priority, 'low');
});

test('旧v1/v2データを詳細の初期値で読み込み、IDと日時を保持', () => {
  const fields = { id: 'legacy', title: '既存', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-02T00:00:00.000Z' };
  for (const version of [1, 2]) {
    const raw = JSON.stringify({ version, tasks: [{ ...fields, completed: true, status: 'completed' }] });
    assert.deepEqual(parseTasks(raw), [{ ...fields, status: 'completed', assignee: '', priority: 'medium', dueDate: '', description: '', tags: [], parentId: null }]);
  }
});

test('不正な日付・優先度・担当者を拒否する', () => {
  for (const dueDate of ['2026-02-29', '2026-04-31', '2026-13-01', '12/01/2026', '0000-01-01']) {
    assert.throws(() => createTask('タスク', 'not_started', { ...details, dueDate }));
  }
  assert.throws(() => createTask('タスク', 'not_started', { ...details, assignee: 'a'.repeat(101) }));
  const task = createTask('タスク');
  for (const invalid of [{ priority: 'urgent' }, { assignee: null }, { dueDate: '2026-02-30' }, { dueDate: null }]) {
    assert.throws(() => parseTasks(JSON.stringify({ version: 3, tasks: [{ ...task, ...invalid }] })));
  }
  assert.throws(() => parseTasks(JSON.stringify({ version: 3, tasks: [{ id: 'missing' }] })));
});

test('担当者だけを変更・解除して保存し直しても他の項目を維持する', () => {
  const task = createTask('資料確認', 'on_hold', { assignee: '', priority: 'high', dueDate: '2026-12-01' });
  const changed = editTask([task], task.id, task.title, { ...task, assignee: '山田' });
  const [restored] = parseTasks(serializeTasks(changed));
  assert.equal(restored.assignee, '山田');
  for (const field of ['id', 'title', 'status', 'createdAt', 'priority', 'dueDate'] as const) {
    assert.equal(restored[field], task[field]);
  }
  const cleared = editTask([restored], task.id, task.title, { ...restored, assignee: '' });
  assert.equal(parseTasks(serializeTasks(cleared))[0].assignee, '');
  assert.equal(task.assignee, '');
});
