import { expect, test } from 'vitest';
import { createTask, editTask, matchesTaskQuery, parseTasks, serializeTasks } from '../src/lib/tasks';

test('複数タグを整形・重複排除して保存し、編集で解除できる', () => {
  const task = createTask('資料', 'on_hold', { assignee: '田中', priority: 'high', dueDate: '', tags: [' 仕事 ', '重要', '仕事'] });
  expect(task.tags).toEqual(['仕事', '重要']);
  expect(parseTasks(serializeTasks([task]))).toEqual([task]);
  const other = createTask('別件');
  const edited = editTask([task, other], task.id, task.title, { ...task, tags: [] });
  expect(edited[0]).toEqual({ ...task, tags: [], updatedAt: edited[0].updatedAt });
  expect(edited[1]).toBe(other);
  expect(task.tags).toEqual(['仕事', '重要']);
  expect(editTask([task], task.id, '名前だけ')[0].tags).toEqual(task.tags);
});

test('v1〜v4はID・日時と既存詳細を保ったまま空タグを補完する', () => {
  const task = createTask('旧データ');
  const legacy = { ...task, tags: undefined };
  for (const version of [1, 2, 3, 4]) {
    expect(parseTasks(JSON.stringify({ version, tasks: [{ ...legacy, completed: false }] }))).toEqual([task]);
  }
});

test('v5の欠落・不正なタグを拒否する', () => {
  const task = createTask('データ');
  for (const tags of [undefined, null, '仕事', [1], [''], ['  ']]) {
    expect(() => parseTasks(JSON.stringify({ version: 5, tasks: [{ ...task, tags }] }))).toThrow();
  }
});

test('v4の全詳細と日時を維持して移行し、v5でも説明を検証する', () => {
  const task = createTask('既存の資料', 'on_hold', { assignee: '佐藤', priority: 'low', dueDate: '2028-02-29', description: '既存の説明' });
  const legacy = { ...task, tags: undefined };
  const migrated = parseTasks(JSON.stringify({ version: 4, tasks: [legacy] }));
  expect(migrated).toEqual([task]);
  expect(parseTasks(serializeTasks(migrated))).toEqual([task]);
  for (const description of [undefined, null, 1, 'a'.repeat(2001)]) {
    expect(() => parseTasks(JSON.stringify({ version: 5, tasks: [{ ...task, description }] }))).toThrow();
  }
});

test('タグ内ORと検索・担当者・優先度のANDで絞り込む', () => {
  const task = createTask('API資料', 'not_started', { assignee: '田中', priority: 'high', dueDate: '', tags: ['仕事', '重要'] });
  const query = { search: 'api', assignees: ['田中'], priorities: ['high'] as const, tags: ['趣味', '仕事'] };
  expect(matchesTaskQuery(task, { ...query, priorities: [...query.priorities] })).toBe(true);
  for (const overrides of [{ tags: ['趣味'] }, { search: 'なし' }, { assignees: ['佐藤'] }, { priorities: ['low'] as ['low'] }]) {
    expect(matchesTaskQuery(task, { ...query, priorities: [...query.priorities], ...overrides })).toBe(false);
  }
});
