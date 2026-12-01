import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import App from '../src/App';
import { useTaskBoard } from '../src/hooks/useTaskBoard';
import type { Task } from '../src/lib/tasks';
import { createTask, parseTasks, serializeTasks, STORAGE_KEY } from '../src/lib/tasks';

function seed(): Task[] {
  const tasks = [createTask('先頭'), createTask('別列', 'on_hold'), createTask('中央'), createTask('末尾')];
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  return tasks;
}

test('上下移動を保存し、全フィールドと他列の順序を保持する', () => {
  const tasks = seed();
  const { result } = renderHook(() => useTaskBoard());
  act(() => { expect(result.current.reorder(tasks[0].id, tasks[3].id, 'after')).toBe(true); });
  expect(result.current.tasks).toEqual([tasks[1], tasks[2], tasks[3], tasks[0]]);
  expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(result.current.tasks);
  act(() => { result.current.reorder(tasks[0].id, tasks[2].id, 'before'); });
  expect(result.current.tasks).toEqual([tasks[1], tasks[0], tasks[2], tasks[3]]);
});

test('別列・不明ID・同じ位置・絞り込み中の移動は保存しない', () => {
  const tasks = seed();
  const { result } = renderHook(() => useTaskBoard());
  const save = vi.spyOn(Storage.prototype, 'setItem');
  act(() => {
    result.current.reorder(tasks[0].id, tasks[1].id, 'after');
    result.current.reorder('unknown', tasks[0].id, 'before');
    result.current.reorder(tasks[0].id, tasks[0].id, 'after');
    result.current.setQuery({ search: '', assignees: [], priorities: [], tags: ['仕事'] });
  });
  act(() => { expect(result.current.reorder(tasks[0].id, tasks[3].id, 'after')).toBe(false); });
  expect(save).not.toHaveBeenCalled();
  expect(result.current.tasks).toEqual(tasks);
});

test('保存失敗時は順序と保存データを維持する', () => {
  const tasks = seed();
  const raw = localStorage.getItem(STORAGE_KEY);
  const { result } = renderHook(() => useTaskBoard());
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  act(() => { expect(result.current.reorder(tasks[0].id, tasks[3].id, 'after')).toBe(false); });
  expect(result.current.tasks).toEqual(tasks);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  expect(result.current.error).toContain('保存できません');
});

test('ハンドルの上下キーで並べ替え、フォーカスと再読み込み後の順序を保持する', async () => {
  seed();
  const user = userEvent.setup();
  const view = render(<App />);
  const handle = screen.getByRole('button', { name: '「先頭」を並べ替え' });
  handle.focus();
  await user.keyboard('{ArrowDown}');
  expect(handle).toHaveFocus();
  expect(screen.getByLabelText('未着手の並べ替え結果')).toHaveTextContent('2番目');
  view.unmount();
  render(<App />);
  expect(screen.getAllByRole('button', { name: /を並べ替え$/ }).map(el => el.getAttribute('aria-label'))).toEqual(['「中央」を並べ替え', '「先頭」を並べ替え', '「末尾」を並べ替え', '「別列」を並べ替え']);
  await user.type(screen.getByRole('searchbox'), '先頭');
  expect(screen.getByRole('button', { name: '「先頭」を並べ替え' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: '検索語をクリア' }));
  expect(screen.getByRole('button', { name: '「先頭」を並べ替え' })).toBeEnabled();
});

test('ポインタの移動先を表示し、ドロップ時だけ保存、Escapeで中止する', async () => {
  const tasks = seed();
  const user = userEvent.setup();
  render(<App />);
  const handle = screen.getByRole('button', { name: '「先頭」を並べ替え' });
  const target = screen.getByText('末尾').closest<HTMLElement>('[data-task-id]')!;
  Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn(), configurable: true });
  const hit = vi.fn(() => target);
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { value: hit, configurable: true });
  try {
    await user.pointer([{ keys: '[MouseLeft>]', target: handle }, { target: handle, coords: { clientY: 20 } }]);
    expect(target).toHaveClass('drop-after');
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(tasks);
    await user.keyboard('{Escape}');
    await user.pointer({ keys: '[/MouseLeft]', target: handle });
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(tasks);
    await user.pointer([{ keys: '[MouseLeft>]', target: handle }, { target: handle, coords: { clientY: 30 } }, { keys: '[/MouseLeft]', target: handle }]);
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual([tasks[1], tasks[2], tasks[3], tasks[0]]);
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});
