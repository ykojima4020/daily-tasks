import assert from 'node:assert/strict';
import { test } from 'vitest';
import { changeTaskStatus, matchesTaskFilter, createTask, deleteTask, editTask, parseTasks, serializeTasks, toggleTask } from '../src/lib/tasks.ts';

test('追加したタスクは一意のIDとUTC日時を持ち、未着手になる', () => {
  const task = createTask('  買い物  ');
  assert.equal(task.title, '買い物');
  assert.equal(task.status, 'not_started');
  assert.notEqual(task.id, createTask('買い物').id);
  assert.equal(new Date(task.createdAt).toISOString(), task.createdAt);
});

test('編集・完了・未完了・削除は対象だけに反映され、元配列を変更しない', () => {
  const first = createTask('買い物');
  const second = createTask('読書');
  const tasks = [first, second];
  const edited = editTask(tasks, first.id, '  食材を買う ');
  assert.equal(edited[0].title, '食材を買う');
  assert.equal(edited[1], second);
  assert.equal(first.title, '買い物');
  const completed = toggleTask(edited, first.id);
  assert.equal(completed[0].status, 'completed');
  assert.equal(toggleTask(completed, first.id)[0].status, 'not_started');
  assert.deepEqual(deleteTask(completed, first.id), [second]);
});

test('空白と長すぎるタスク名を拒否する', () => {
  for (const title of ['', '   ', 'a'.repeat(201)]) {
    assert.throws(() => createTask(title));
    assert.throws(() => editTask([], 'id', title));
  }
});

test('保存形式を往復でき、完了状態と日本語を保持する', () => {
  const tasks = toggleTask([createTask('メールを送る')], 'missing');
  tasks[0].status = 'completed';
  assert.deepEqual(parseTasks(serializeTasks(tasks)), tasks);
  assert.deepEqual(parseTasks(serializeTasks([])), []);
});

test('破損・未知バージョン・不正な型・重複IDを拒否する', () => {
  const task = createTask('買い物');
  const invalidData: unknown[] = [null, [], {}, { version: 7, tasks: [] },
    { version: 2, tasks: [null] }, { version: 2, tasks: [{ ...task, status: 'invalid' }] },
    { version: 2, tasks: [{ ...task, createdAt: 'invalid' }] },
    { version: 2, tasks: [{ ...task, title: '  ' }] }, { version: 2, tasks: [task, task] }];
  assert.throws(() => parseTasks('{broken'));
  invalidData.forEach(data => assert.throws(() => parseTasks(JSON.stringify(data))));
});


test('すべてのステータス間で変更でき、他タスクと元データを保持する', () => {
  const first = createTask('買い物');
  const second = createTask('読書');
  const tasks = [first, second];
  for (const from of ['not_started', 'in_progress', 'on_hold', 'completed'] as const) {
    for (const to of ['not_started', 'in_progress', 'on_hold', 'completed'] as const) {
      const source = changeTaskStatus(tasks, first.id, from);
      const changed = changeTaskStatus(source, first.id, to);
      assert.equal(changed[0].status, to);
      assert.equal(changed[0].id, first.id);
      assert.equal(changed[0].createdAt, first.createdAt);
      assert.equal(source[0].status, from);
      assert.equal(changed[1], second);
      assert.deepEqual(parseTasks(serializeTasks(changed)), changed);
    }
  }
  const working = changeTaskStatus(tasks, first.id, 'in_progress');
  assert.equal(toggleTask(working, first.id)[0].status, 'completed');
  assert.deepEqual(changeTaskStatus(tasks, 'missing', 'completed'), tasks);
});

test('v1の未完了・完了を移行し、ID・名前・日時を維持する', () => {
  const task = createTask('旧タスク');
  const fields = { id: task.id, title: task.title, createdAt: task.createdAt, updatedAt: task.updatedAt };
  const legacy = [{ ...fields, completed: false }, { ...fields, id: 'second', completed: true }];
  const raw = JSON.stringify({ version: 1, tasks: legacy });
  const migrated = parseTasks(raw);
  assert.deepEqual(migrated, [
    { ...fields, status: 'not_started', assignee: '', priority: 'medium', dueDate: '', description: '', tags: [], parentId: null },
    { ...fields, id: 'second', status: 'completed', assignee: '', priority: 'medium', dueDate: '', description: '', tags: [], parentId: null },
  ]);
  assert.equal(JSON.parse(serializeTasks(migrated)).version, 6);
  assert.deepEqual(parseTasks(serializeTasks(migrated)), migrated);
  assert.equal(JSON.stringify({ version: 1, tasks: legacy }), raw);
});

test('バージョンに合わない形式や不正なステータスを拒否する', () => {
  const task = createTask('タスク');
  for (const version of [1, 2]) {
    for (const status of [null, true, 'unknown', undefined]) {
      assert.throws(() => parseTasks(JSON.stringify({ version, tasks: [{ ...task, status }] })));
    }
  }
  for (const completed of ['false', null, undefined]) {
    assert.throws(() => parseTasks(JSON.stringify({ version: 1, tasks: [{ ...task, completed }] })));
  }
});

test('未完了は未着手・進行中・保留を含み、各ステータスを絞り込める', () => {
  const tasks = ['not_started', 'in_progress', 'on_hold', 'completed'].map((status, index) => ({
    ...createTask(String(index)), status,
  }));
  // テスト用データも本番と同じ検証を通す。
  const validated = parseTasks(JSON.stringify({ version: 2, tasks }));
  assert.equal(validated.filter(task => matchesTaskFilter(task, 'all')).length, 4);
  assert.equal(validated.filter(task => matchesTaskFilter(task, 'active')).length, 3);
  for (const status of ['not_started', 'in_progress', 'on_hold', 'completed'] as const) {
    assert.deepEqual(validated.filter(task => matchesTaskFilter(task, status)).map(task => task.status), [status]);
  }
});


test('各列への追加時に指定したステータスを保存できる', () => {
  for (const status of ['not_started', 'in_progress', 'on_hold', 'completed'] as const) {
    const task = createTask('列から追加', status);
    assert.equal(task.status, status);
    assert.deepEqual(parseTasks(serializeTasks([task])), [task]);
  }
});


test('保留から完了チェックを切り替えられる', () => {
  const task = createTask('返答待ち', 'on_hold');
  const completed = toggleTask([task], task.id);
  assert.equal(completed[0].status, 'completed');
  assert.equal(toggleTask(completed, task.id)[0].status, 'not_started');
  assert.equal(task.status, 'on_hold');
});
