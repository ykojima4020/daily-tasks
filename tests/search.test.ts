import { expect, test } from 'vitest';
import { matchesTaskQuery, createTask, editTask, parseTasks, serializeTasks } from '../src/lib/tasks';

test('説明を追加・編集・保存できる', () => {
  const task = createTask('資料', 'on_hold', { assignee: '田中', priority: 'high', dueDate: '', description: '報告内容' });
  expect(task.description).toBe('報告内容');
  expect(parseTasks(serializeTasks([task]))).toEqual([task]);
  const edited = editTask([task], task.id, task.title, { ...task, description: '修正内容' });
  expect(edited[0].description).toBe('修正内容');
  expect(task.description).toBe('報告内容');
});

test('v3データは既存の詳細を保持して説明を空文字に補完する', () => {
  const legacy = { id: 'old', title: '既存', status: 'on_hold', assignee: '佐藤', priority: 'low', dueDate: '2026-12-01', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z' };
  expect(parseTasks(JSON.stringify({ version: 3, tasks: [legacy] }))).toEqual([{ ...legacy, description: '', tags: [], parentId: null }]);
});

test('v4の説明は型と長さを検証し、未知のバージョンは拒否する', () => {
  const task = createTask('既存');
  for (const description of [null, 1, undefined, 'a'.repeat(2001)]) {
    expect(() => parseTasks(JSON.stringify({ version: 4, tasks: [{ ...task, description }] }))).toThrow();
  }
  expect(() => createTask('長すぎる説明', 'not_started', { assignee: '', priority: 'medium', dueDate: '', description: 'a'.repeat(2001) })).toThrow();
  expect(() => parseTasks(JSON.stringify({ version: 7, tasks: [] }))).toThrow();
});


test('検索は英字大小・全角半角・空白を正規化し、タイトルか説明に一致する', () => {
  const task = createTask('ＡＰＩ資料', 'on_hold', { assignee: '', priority: 'medium', dueDate: '', description: '顧客へ送信' });
  const query = { search: ' api ', assignees: [], priorities: [] };
  expect(matchesTaskQuery(task, query)).toBe(true);
  expect(matchesTaskQuery(task, { ...query, search: '顧客' })).toBe(true);
  expect(matchesTaskQuery(task, { ...query, search: '  ' })).toBe(true);
  expect(matchesTaskQuery(task, { ...query, search: '不存在' })).toBe(false);
});
