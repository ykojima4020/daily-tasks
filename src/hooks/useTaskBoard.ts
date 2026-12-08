import { useRef, useState } from 'react';
import { moveTask, addSubtask, matchesTaskFamily, reorderTasks, changeTaskStatus, createTask, deleteTask, editTask, parseTasks, serializeTasks, STORAGE_KEY, toggleTask } from '../lib/tasks';
import type { Task, TaskStatus, TaskDetails, TaskFilter, TaskQuery, ReorderPosition } from '../lib/tasks';

interface InitialState { tasks: Task[]; error: string; writable: boolean }

function loadTasks(): InitialState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return { tasks: raw === null ? [] : parseTasks(raw), error: '', writable: true };
  } catch {
    return { tasks: [], error: '保存データを読み込めませんでした。元のデータを保護するため、変更を停止しています。ブラウザーの保存設定やデータを確認して再読み込みしてください。', writable: false };
  }
}

export function useTaskBoard() {
  const [query, setQuery] = useState<TaskQuery>({ search: '', assignees: [], priorities: [], tags: [] });
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [addingStatus, setAddingStatus] = useState<TaskStatus | null>(null);
  const [initial] = useState<InitialState>(loadTasks);
  const [tasks, setTasks] = useState<Task[]>(initial.tasks);
  // 描画を挟まない連続操作でも、直前に保存できたタスクを基準にする。
  const savedTasks = useRef<Task[]>(initial.tasks);
  const [error, setError] = useState<string>(initial.error);

  function commit(action: (currentTasks: Task[]) => Task[]): boolean {
    if (!initial.writable) return false;
    try {
      const nextTasks = action(savedTasks.current);
      if (nextTasks === savedTasks.current) return false;
      localStorage.setItem(STORAGE_KEY, serializeTasks(nextTasks));
      savedTasks.current = nextTasks;
      setTasks(nextTasks);
      setError('');
      return true;
    } catch {
      setError('保存できませんでした。変更は反映されていません。ブラウザーの保存容量や設定を確認し、もう一度お試しください。');
      return false;
    }
  }

  const filtering = filter !== 'all' || Boolean(query.search.trim() || query.assignees.length || query.priorities.length || query.tags?.length);
  const rootTasks = tasks.filter(task => task.parentId === null);
  const visibleTasks = rootTasks.filter(task => matchesTaskFamily(tasks, task, filter, query));
  const countForFilter = (value: TaskFilter): number => rootTasks.filter(task => matchesTaskFamily(tasks, task, value, query)).length;
  const assigneeOptions = [...new Set(['', ...tasks.map(task => task.assignee), ...query.assignees])].sort((a, b) => a.localeCompare(b, 'ja'));
  const tagOptions = [...new Set([...tasks.flatMap(task => task.tags), ...(query.tags ?? [])])].sort((a, b) => a.localeCompare(b, 'ja'));
  function clearConditions(): void {
    setQuery({ search: '', assignees: [], priorities: [], tags: [] });
    setFilter('all');
  }

  return {
    filtering, rootTasks, countForFilter,
    addSubtask: (parentId: string, title: string, details?: TaskDetails): boolean => commit(currentTasks => addSubtask(currentTasks, parentId, title, details)),
    move: (id: string, status: TaskStatus, targetId: string | null = null, position: ReorderPosition = 'after'): boolean => !filtering && commit(currentTasks => moveTask(currentTasks, id, status, targetId, position)),
    reorder: (id: string, targetId: string, position: ReorderPosition): boolean => !filtering && commit(currentTasks => reorderTasks(currentTasks, id, targetId, position)),
    query, setQuery, visibleTasks, assigneeOptions, tagOptions, clearConditions,
    tasks, error, filter, setFilter, addingStatus, setAddingStatus, writable: initial.writable,
    add: (title: string, status: TaskStatus = 'not_started', details?: TaskDetails): boolean => commit(currentTasks => [createTask(title, status, details), ...currentTasks]),
    edit: (id: string, title: string, details?: TaskDetails): boolean => commit(currentTasks => editTask(currentTasks, id, title, details)),
    changeStatus: (id: string, status: TaskStatus): boolean => commit(currentTasks => changeTaskStatus(currentTasks, id, status)),
    toggle: (id: string): boolean => commit(currentTasks => toggleTask(currentTasks, id)),
    remove: (id: string): boolean => commit(currentTasks => deleteTask(currentTasks, id)),
  };
}
