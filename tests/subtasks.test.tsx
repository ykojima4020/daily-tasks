import { act, renderHook, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import App from '../src/App';
import { useTaskBoard } from '../src/hooks/useTaskBoard';
import { addSubtask, changeTaskStatus, editTask, createTask, deleteTask, parseTasks, serializeTasks, STORAGE_KEY } from '../src/lib/tasks';

test('子は独立した属性を持ち、孫・存在しない親を拒否する', () => {
  const parent = createTask('親', 'completed', { assignee: '親担当', priority: 'high', dueDate: '2026-12-31' });
  const tasks = addSubtask([parent], parent.id, '子');
  expect(tasks[1]).toMatchObject({ parentId: parent.id, status: 'not_started', assignee: '', priority: 'medium', dueDate: '' });
  expect(() => addSubtask(tasks, tasks[1].id, '孫')).toThrow();
  expect(() => addSubtask(tasks, 'missing', '孤児')).toThrow();
  expect(deleteTask(tasks, tasks[1].id)).toEqual([parent]);
  expect(deleteTask(tasks, parent.id)).toEqual([]);
  expect(parseTasks(serializeTasks(tasks))).toEqual(tasks);
});

test('v1〜v5の親への移行とv6の不正な参照を検証する', () => {
  const parent = createTask('親');
  for (const version of [1, 2, 3, 4, 5]) {
    expect(parseTasks(JSON.stringify({ version, tasks: [{ ...parent, completed: false }] }))[0].parentId).toBeNull();
  }
  for (const parentId of ['missing', parent.id, 123, undefined]) {
    expect(() => parseTasks(JSON.stringify({ version: 6, tasks: [{ ...parent, parentId }] }))).toThrow();
  }
  const child = { ...createTask('子'), parentId: parent.id };
  const grandchild = { ...createTask('孫'), parentId: child.id };
  expect(() => parseTasks(serializeTasks([parent, child, grandchild]))).toThrow();
});

test('連続操作・保存失敗・親子の状態と検索条件を独立して扱う', () => {
  const { result } = renderHook(() => useTaskBoard());
  act(() => { result.current.add('親'); });
  const parent = result.current.tasks[0];
  act(() => {
    result.current.addSubtask(parent.id, '子');
    result.current.addSubtask(parent.id, '別の子');
  });
  const child = result.current.tasks[1];
  act(() => { result.current.changeStatus(child.id, 'completed'); });
  expect(result.current.tasks[0].status).toBe('not_started');
  act(() => {
    result.current.setFilter('completed');
    result.current.setQuery({ search: '子', assignees: [], priorities: [] });
  });
  expect(result.current.visibleTasks.map(task => task.id)).toEqual([parent.id]);
  act(() => { result.current.setQuery({ search: '親', assignees: [], priorities: [] }); });
  expect(result.current.visibleTasks).toEqual([]);
  const saved = localStorage.getItem(STORAGE_KEY);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('容量不足'); });
  act(() => { expect(result.current.addSubtask(parent.id, '失敗')).toBe(false); });
  expect(localStorage.getItem(STORAGE_KEY)).toBe(saved);
  expect(result.current.tasks).toHaveLength(3);
});

test('カード内で追加・編集・完了・検索・削除し、親単位で集計する', async () => {
  const user = userEvent.setup();
  const parent = createTask('親');
  localStorage.setItem(STORAGE_KEY, serializeTasks([parent]));
  render(<App />);
  await user.click(screen.getByRole('button', { name: '「親」にサブタスクを追加' }));
  await user.type(screen.getByLabelText('新しいタスク名'), '子');
  await user.click(screen.getByRole('button', { name: '＋ 追加' }));
  expect(screen.getByText('サブタスク 0 / 1 件完了')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '「子」を完了にする' }));
  expect(screen.getByRole('checkbox', { name: '「親」を完了にする' })).not.toBeChecked();
  expect(screen.getByText('0 / 1 件完了', { exact: true })).toBeInTheDocument();
  await user.click(screen.getByLabelText('「子」の操作'));
  await user.click(screen.getByRole('button', { name: '「子」を編集' }));
  await user.clear(screen.getByLabelText('タスク名を編集'));
  await user.type(screen.getByLabelText('タスク名を編集'), '子変更');
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(screen.getByLabelText('「子変更」の操作')).toHaveFocus();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  await user.click(screen.getByLabelText('「親」の操作'));
  await user.click(screen.getByRole('button', { name: '「親」を削除' }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('1件'));
  expect(screen.getByText('親', { exact: true })).toBeInTheDocument();
  confirm.mockReturnValue(true);
  await user.click(screen.getByRole('button', { name: '「親」を削除' }));
  expect(within(screen.getByRole('main')).queryByText('子変更', { exact: true })).not.toBeInTheDocument();
  expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual([]);
});

test('子の属性のAND条件とフィルター件数は同一タスクで判定する', () => {
  const parent = createTask('親', 'not_started', { assignee: '親担当', priority: 'high', dueDate: '' });
  const tasks = addSubtask([parent], parent.id, '子', { assignee: '子担当', priority: 'low', dueDate: '', tags: ['子タグ'] });
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  const { result } = renderHook(() => useTaskBoard());
  act(() => { result.current.setQuery({ search: '子', assignees: ['子担当'], priorities: ['low'], tags: ['子タグ'] }); });
  expect(result.current.visibleTasks).toEqual([parent]);
  expect(result.current.countForFilter('not_started')).toBe(1);
  expect(result.current.countForFilter('completed')).toBe(0);
  act(() => { result.current.setQuery({ search: '子', assignees: ['親担当'], priorities: ['high'] }); });
  expect(result.current.visibleTasks).toEqual([]);
});

test('保存に失敗した子のフォームは入力を保持し、再試行後にフォーカスを戻す', async () => {
  const parent = createTask('親');
  localStorage.setItem(STORAGE_KEY, serializeTasks([parent]));
  const user = userEvent.setup();
  render(<App />);
  const addButton = screen.getByRole('button', { name: '「親」にサブタスクを追加' });
  await user.click(addButton);
  await user.type(screen.getByLabelText('新しいタスク名'), '保存する子');
  const save = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('容量不足'); });
  await user.click(screen.getByRole('button', { name: '＋ 追加' }));
  expect(screen.getByLabelText('新しいタスク名')).toHaveValue('保存する子');
  expect(screen.getByRole('alert')).toBeInTheDocument();
  save.mockRestore();
  await user.click(screen.getByRole('button', { name: '＋ 追加' }));
  expect(addButton).toHaveFocus();
  await user.click(addButton);
  await user.click(screen.getByRole('button', { name: 'キャンセル' }));
  expect(addButton).toHaveFocus();
});

test('子だけの一致で自動展開し、再読み込みと親の並べ替え後も属性と順序を保持する', async () => {
  const parent = createTask('親');
  const other = createTask('別の親');
  const tasks = addSubtask(addSubtask([parent, other], parent.id, '検索対象'), parent.id, '文脈の子');
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  const { result, unmount } = renderHook(() => useTaskBoard());
  act(() => { expect(result.current.reorder(parent.id, other.id, 'after')).toBe(true); });
  expect(result.current.rootTasks.map(task => task.id)).toEqual([other.id, parent.id]);
  expect(result.current.tasks.filter(task => task.parentId === parent.id)).toEqual(tasks.slice(2));
  act(() => { expect(result.current.reorder(tasks[2].id, tasks[3].id, 'after')).toBe(false); });
  unmount();
  render(<App />);
  const user = userEvent.setup();
  expect(screen.getByRole('checkbox', { name: '「検索対象」を完了にする', hidden: true })).not.toBeVisible();
  await user.type(screen.getByRole('searchbox'), '検索対象');
  expect(screen.getByText('条件に一致')).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: '「検索対象」を完了にする' })).toBeVisible();
  expect(screen.getByRole('checkbox', { name: '「文脈の子」を完了にする' })).toBeVisible();
  expect(screen.getByRole('button', { name: '「親」を並べ替え' })).toBeDisabled();
});

test('不正な親子データは読み込み後の変更と上書きを停止する', () => {
  const raw = JSON.stringify({ version: 6, tasks: [{ ...createTask('孤児'), parentId: 'missing' }] });
  localStorage.setItem(STORAGE_KEY, raw);
  const { result } = renderHook(() => useTaskBoard());
  expect(result.current.writable).toBe(false);
  act(() => { expect(result.current.add('変更禁止')).toBe(false); });
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
});


test('親の編集・完了・再開は子の属性と状態を変更しない', () => {
  const parent = createTask('親');
  const tasks = addSubtask([parent], parent.id, '子', { assignee: '子担当', priority: 'low', dueDate: '2026-12-20', description: '子の説明', tags: ['子タグ'] });
  const edited = editTask(tasks, parent.id, '親変更', { assignee: '親担当', priority: 'high', dueDate: '' });
  expect(edited[1]).toEqual(tasks[1]);
  const completed = changeTaskStatus(edited, parent.id, 'completed');
  expect(completed[1]).toEqual(tasks[1]);
  expect(changeTaskStatus(completed, parent.id, 'not_started')[1]).toEqual(tasks[1]);
});

test('親子の一括削除の保存失敗では両方を保持する', () => {
  const parent = createTask('親');
  const tasks = addSubtask([parent], parent.id, '子');
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  const { result } = renderHook(() => useTaskBoard());
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('容量不足'); });
  act(() => { expect(result.current.remove(parent.id)).toBe(false); });
  expect(result.current.tasks).toEqual(tasks);
  expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(tasks);
});
