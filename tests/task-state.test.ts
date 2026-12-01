import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { useTaskBoard } from '../src/hooks/useTaskBoard';
import { parseTasks, STORAGE_KEY } from '../src/lib/tasks';

test('同一描画内の連続追加は直前の保存成功タスクを失わない', () => {
  const { result } = renderHook(() => useTaskBoard());
  act(() => {
    result.current.add('最初');
    result.current.add('次');
  });
  expect(result.current.tasks.map(task => task.title)).toEqual(['次', '最初']);
  expect(parseTasks(localStorage.getItem(STORAGE_KEY)!).map(task => task.title)).toEqual(['次', '最初']);
});

test('連続操作の途中で保存失敗しても直前の成功を維持し、失敗分は後続保存に含めない', () => {
  const { result } = renderHook(() => useTaskBoard());
  const setItem = Storage.prototype.setItem;
  const save = vi.spyOn(Storage.prototype, 'setItem');
  save.mockImplementationOnce(function (this: Storage, key: string, value: string) { setItem.call(this, key, value); });
  save.mockImplementationOnce(() => { throw new DOMException('容量不足', 'QuotaExceededError'); });
  save.mockImplementation(function (this: Storage, key: string, value: string) { setItem.call(this, key, value); });
  act(() => {
    expect(result.current.add('最初の成功')).toBe(true);
    expect(result.current.add('失敗した追加')).toBe(false);
    expect(result.current.add('最後の成功')).toBe(true);
  });
  expect(result.current.tasks.map(task => task.title)).toEqual(['最後の成功', '最初の成功']);
  expect(parseTasks(localStorage.getItem(STORAGE_KEY)!).map(task => task.title)).toEqual(['最後の成功', '最初の成功']);
});
