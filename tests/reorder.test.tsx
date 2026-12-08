import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import App from '../src/App';
import { useTaskBoard } from '../src/hooks/useTaskBoard';
import type { Task } from '../src/lib/tasks';
import { addSubtask, createTask, parseTasks, serializeTasks, STORAGE_KEY } from '../src/lib/tasks';

beforeEach(() => { vi.spyOn(window, 'scrollBy').mockImplementation(() => {}); });

function seed(): Task[] {
  const tasks = [createTask('先頭', 'not_started', { assignee: '田中', priority: 'high', dueDate: '2026-12-10', tags: ['仕事'], description: '移動後も保持' }), createTask('別列', 'on_hold'), createTask('中央'), createTask('末尾')];
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  return tasks;
}

test('列をまたぐ移動でステータスと位置を一度に保存し、詳細を維持する', () => {
  const tasks = seed();
  const { result } = renderHook(() => useTaskBoard());
  const save = vi.spyOn(Storage.prototype, 'setItem');
  const timestamp = '2026-12-04T00:00:00.000Z';
  vi.spyOn(Date.prototype, 'toISOString').mockReturnValueOnce(timestamp);
  act(() => { expect(result.current.move(tasks[0].id, 'on_hold', tasks[1].id, 'before')).toBe(true); });
  expect(save).toHaveBeenCalledTimes(1);
  expect(result.current.tasks[0]).toEqual({ ...tasks[0], status: 'on_hold', updatedAt: timestamp });
  expect(result.current.tasks.map(task => task.id)).toEqual(tasks.map(task => task.id));
  expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(result.current.tasks);
  act(() => { expect(result.current.move(tasks[0].id, 'completed')).toBe(true); });
  expect(result.current.tasks.at(-1)?.status).toBe('completed');
});

test('列の空白へのドロップはその列の末尾へ移動し、不正な移動先と絞り込み中は保存しない', () => {
  const tasks = seed();
  const { result } = renderHook(() => useTaskBoard());
  act(() => { result.current.move(tasks[0].id, 'on_hold'); });
  expect(result.current.tasks.filter(task => task.status === 'on_hold').map(task => task.id)).toEqual([tasks[1].id, tasks[0].id]);
  const save = vi.spyOn(Storage.prototype, 'setItem');
  act(() => {
    expect(result.current.move('unknown', 'completed')).toBe(false);
    expect(result.current.move(tasks[0].id, 'completed', tasks[2].id, 'before')).toBe(false);
    expect(result.current.move(tasks[0].id, 'completed', 'unknown', 'before')).toBe(false);
    result.current.setFilter('active');
  });
  act(() => { expect(result.current.move(tasks[0].id, 'completed')).toBe(false); });
  expect(save).not.toHaveBeenCalled();
});

test('列移動の保存失敗はステータス・順序・保存データを維持する', () => {
  const tasks = seed();
  const raw = localStorage.getItem(STORAGE_KEY);
  const { result } = renderHook(() => useTaskBoard());
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  act(() => { expect(result.current.move(tasks[0].id, 'completed')).toBe(false); });
  expect(result.current.tasks).toEqual(tasks);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  expect(result.current.error).toContain('保存できません');
});

test.each(['card', 'empty'] as const)('別列へドロップして移動・再読み込みできる（%s）', async destination => {
  const tasks = seed();
  const user = userEvent.setup();
  const view = render(<App />);
  const handle = screen.getByRole('button', { name: '「先頭」を並べ替え' });
  const target = destination === 'card'
    ? screen.getByText('別列').closest<HTMLElement>('[data-task-id]')!
    : screen.getByRole('region', { name: '完了' });
  Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn(), configurable: true });
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { value: () => target, configurable: true });
  try {
    await user.pointer([{ keys: '[MouseLeft>]', target: handle }, { target: handle, coords: { clientY: 30 } }]);
    if (destination === 'card') expect(target).toHaveClass('drop-after');
    else expect(target).toHaveClass('is-drop-target');
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(tasks);
    await user.pointer({ keys: '[/MouseLeft]', target: handle });
    const status = destination === 'card' ? 'on_hold' : 'completed';
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toContainEqual({ ...tasks[0], status, updatedAt: expect.any(String) });
    view.unmount();
    render(<App />);
    expect(screen.getByText('先頭').closest('section')).toHaveAttribute('data-task-status', status);
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});

test.each(['Escape', 'pointerCancel', 'outside', 'editing', 'saveFailure'] as const)('列移動を確定できない場合は元データを維持する（%s）', async reason => {
  const tasks = seed();
  const raw = localStorage.getItem(STORAGE_KEY);
  const user = userEvent.setup();
  render(<App />);
  const handle = screen.getByRole('button', { name: '「先頭」を並べ替え' });
  let target: HTMLElement = screen.getByRole('region', { name: '完了' });
  if (reason === 'outside') target = document.body;
  if (reason === 'editing') {
    await user.click(screen.getByLabelText('「別列」の操作'));
    await user.click(screen.getByRole('button', { name: '「別列」を編集' }));
    target = screen.getByRole('button', { name: '保存' });
  }
  Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn(), configurable: true });
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { value: () => target, configurable: true });
  if (reason === 'saveFailure') vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  try {
    await user.pointer([{ keys: '[MouseLeft>]', target: handle }, { target: handle, coords: { clientY: 30 } }]);
    if (reason === 'Escape') await user.keyboard('{Escape}');
    if (reason === 'pointerCancel') fireEvent.pointerCancel(handle);
    await user.pointer({ keys: '[/MouseLeft]', target: handle });
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(screen.getByText('先頭').closest('section')).toHaveAttribute('data-task-status', tasks[0].status);
    expect(document.querySelector('.is-drop-target')).toBeNull();
    if (reason === 'saveFailure') expect(screen.getByRole('alert')).toHaveTextContent('保存できません');
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});

test('ドラッグ中は画面端でスクロールし、移動先を更新してキャンセル時に停止する', async () => {
  const tasks = seed();
  const user = userEvent.setup();
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
  const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
  render(<App />);
  const handle = screen.getByRole('button', { name: '「先頭」を並べ替え' });
  const target = screen.getByText('末尾').closest<HTMLElement>('[data-task-id]')!;
  Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn(), configurable: true });
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { value: () => target, configurable: true });
  try {
    await user.pointer({ keys: '[MouseLeft>]', target: handle, coords: { clientX: 0, clientY: window.innerHeight - 5 } });
    act(() => {
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(callback => callback(16));
    });
    expect(scroll).toHaveBeenCalled();
    expect(target).toHaveClass('drop-after');
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(tasks);
    fireEvent.keyDown(handle, { key: 'Escape' });
    expect(frames.size).toBe(0);
    await user.pointer({ keys: '[/MouseLeft]', target: handle });
    expect(parseTasks(localStorage.getItem(STORAGE_KEY)!)).toEqual(tasks);
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});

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


test('親の列移動は子の属性と順序を保持し、子を移動元・挿入先に指定できない', () => {
  const parent = createTask('親');
  const other = createTask('別の親', 'on_hold');
  const tasks = addSubtask(addSubtask([parent, other], parent.id, '子1'), parent.id, '子2');
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  const { result } = renderHook(() => useTaskBoard());
  act(() => { expect(result.current.move(parent.id, 'on_hold', other.id, 'after')).toBe(true); });
  expect(result.current.rootTasks.map(task => task.id)).toEqual([other.id, parent.id]);
  expect(result.current.tasks.filter(task => task.parentId === parent.id)).toEqual(tasks.slice(2));
  const saved = localStorage.getItem(STORAGE_KEY);
  act(() => {
    expect(result.current.move(tasks[2].id, 'completed')).toBe(false);
    expect(result.current.move(other.id, 'not_started', tasks[3].id)).toBe(false);
  });
  expect(localStorage.getItem(STORAGE_KEY)).toBe(saved);
});

test('別列の子カード上へのドロップはその親を挿入先にする', async () => {
  const source = createTask('移動元');
  const parent = createTask('移動先の親', 'on_hold');
  const tasks = addSubtask([source, parent], parent.id, '移動先の子');
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
  render(<App />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'サブタスク 0 / 1 件完了' }));
  const handle = screen.getByRole('button', { name: '「移動元」を並べ替え' });
  const child = screen.getByText('移動先の子').closest<HTMLElement>('[data-task-id]')!;
  const parentCard = screen.getByText('移動先の親').closest<HTMLElement>('[data-task-id]')!;
  Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn(), configurable: true });
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { value: () => child, configurable: true });
  try {
    await user.pointer([{ keys: '[MouseLeft>]', target: handle }, { target: handle, coords: { clientY: 30 } }]);
    expect(parentCard).toHaveClass('drop-after');
    await user.pointer({ keys: '[/MouseLeft]', target: handle });
    const saved = parseTasks(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.filter(task => task.parentId === null).map(task => task.id)).toEqual([parent.id, source.id]);
    expect(saved.find(task => task.id === source.id)?.status).toBe('on_hold');
    expect(saved.find(task => task.id === tasks[2].id)).toEqual(tasks[2]);
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});
