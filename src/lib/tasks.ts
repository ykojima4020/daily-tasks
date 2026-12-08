export const TASK_STATUSES = ['not_started', 'in_progress', 'on_hold', 'completed'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];
export type TaskFilter = 'all' | 'active' | TaskStatus;
export const STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: '未着手',
  in_progress: '進行中',
  on_hold: '保留',
  completed: '完了',
};

export function isTaskStatus(value: unknown): value is TaskStatus {
  return value === 'not_started' || value === 'in_progress' || value === 'on_hold' || value === 'completed';
}

export const PRIORITY_LABELS = { high: '高', medium: '中', low: '低' } as const;
export type TaskPriority = keyof typeof PRIORITY_LABELS;
export interface TaskDetails {
  tags?: string[];
  description?: string;
  assignee: string;
  priority: TaskPriority;
  dueDate: string;
}
export const DEFAULT_DETAILS: Readonly<TaskDetails> = { assignee: '', priority: 'medium', dueDate: '', description: '', tags: [] };

export function isPriority(value: unknown): value is TaskPriority {
  return value === 'high' || value === 'medium' || value === 'low';
}

export function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((tag: unknown) => typeof tag === 'string' && tag.trim().length > 0)) {
    throw new Error('タグには空白以外の名前を入力してください。');
  }
  return [...new Set((value as string[]).map(tag => tag.trim()))];
}

export function normalizeDetails(value: unknown): TaskDetails & { description: string; tags: string[] } {
  if (typeof value !== 'object' || value === null) throw new Error('タスクの詳細が正しくありません。');
  const details = value as Record<string, unknown>;
  if (typeof details.assignee !== 'string' || details.assignee.trim().length > 100) {
    throw new Error('担当者は100文字以内で入力してください。');
  }
  if (!isPriority(details.priority)) throw new Error('優先度を選択してください。');
  if (typeof details.dueDate !== 'string' || (details.dueDate !== '' && (
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(details.dueDate)
    || details.dueDate.startsWith('0000')
    || !Number.isFinite(Date.parse(details.dueDate))
    || new Date(details.dueDate).toISOString().slice(0, 10) !== details.dueDate
  ))) throw new Error('期限は有効な日付で入力してください。');
  const description = details.description ?? '';
  if (typeof description !== 'string' || description.length > 2000) throw new Error('説明は2,000文字以内で入力してください。');
  return { description, tags: normalizeTags(details.tags === undefined ? [] : details.tags), assignee: details.assignee.trim(), priority: details.priority, dueDate: details.dueDate };
}

export interface Task extends TaskDetails {
  tags: string[];
  description: string;
  id: string;
  parentId: string | null;
  title: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

// 旧データを同じキーから読み込み、次の正常な保存時にv6形式へ移行する。
export const STORAGE_KEY = 'daily-tasks:v1';
export const MAX_TITLE_LENGTH = 200;

export function normalizeTitle(title: string): string {
  const normalized = title.trim();
  if (!normalized || normalized.length > MAX_TITLE_LENGTH) {
    throw new Error(`タスク名を1〜${MAX_TITLE_LENGTH}文字で入力してください。`);
  }
  return normalized;
}

export function createTask(title: string, status: TaskStatus = 'not_started', details: TaskDetails = DEFAULT_DETAILS): Task {
  const timestamp = new Date().toISOString();
  return { ...normalizeDetails(details), id: crypto.randomUUID(), parentId: null, title: normalizeTitle(title), status, createdAt: timestamp, updatedAt: timestamp };
}

export function editTask(tasks: Task[], id: string, title: string, details?: TaskDetails): Task[] {
  const normalized = normalizeTitle(title);
  const normalizedDetails = details === undefined ? undefined : normalizeDetails(details);
  return tasks.map(task => task.id === id ? { ...task, ...normalizedDetails, title: normalized, updatedAt: new Date().toISOString() } : task);
}

export function changeTaskStatus(tasks: Task[], id: string, status: TaskStatus): Task[] {
  if (!isTaskStatus(status)) throw new Error('ステータスが正しくありません。');
  return tasks.map(task => task.id === id && task.status !== status
    ? { ...task, status, updatedAt: new Date().toISOString() }
    : task);
}

export function toggleTask(tasks: Task[], id: string): Task[] {
  const task = tasks.find(item => item.id === id);
  return task ? changeTaskStatus(tasks, id, task.status === 'completed' ? 'not_started' : 'completed') : tasks;
}

export function matchesTaskFilter(task: Task, filter: TaskFilter): boolean {
  return filter === 'all' || (filter === 'active' ? task.status !== 'completed' : task.status === filter);
}

export function deleteTask(tasks: Task[], id: string): Task[] {
  return tasks.filter(task => task.id !== id && task.parentId !== id);
}

function hasTaskFields(value: unknown): value is Pick<Task, 'id' | 'title' | 'createdAt' | 'updatedAt'> {
  if (typeof value !== 'object' || value === null) return false;
  const task = value as Record<string, unknown>;
  return typeof task.id === 'string' && task.id.length > 0
    && typeof task.title === 'string' && task.title.trim().length > 0 && task.title.length <= MAX_TITLE_LENGTH
    && typeof task.createdAt === 'string' && Number.isFinite(Date.parse(task.createdAt))
    && typeof task.updatedAt === 'string' && Number.isFinite(Date.parse(task.updatedAt));
}

function parseTask(value: unknown, version: 1 | 2 | 3 | 4 | 5 | 6): Task {
  if (hasTaskFields(value)) {
    let status: TaskStatus | undefined;
    if (version === 1 && 'completed' in value && typeof value.completed === 'boolean') {
      status = value.completed ? 'completed' : 'not_started';
    } else if (version !== 1 && 'status' in value && isTaskStatus(value.status)) {
      status = value.status;
    }
    if (version >= 4 && (!('description' in value) || typeof value.description !== 'string')) {
      throw new Error('保存データの説明が正しくありません。');
    }
    if (version >= 5 && !('tags' in value)) throw new Error('保存データのタグが正しくありません。');
    if (version >= 5 && 'tags' in value) normalizeTags(value.tags);
    if (version === 6 && (!('parentId' in value) || (value.parentId !== null && (typeof value.parentId !== 'string' || !value.parentId)))) {
      throw new Error('保存データの親タスクが正しくありません。');
    }
    if (status !== undefined) {
      return { ...normalizeDetails(version >= 3 ? { ...value, description: version >= 4 && 'description' in value ? value.description : '', tags: version >= 5 && 'tags' in value ? value.tags : [] } : DEFAULT_DETAILS), id: value.id, parentId: version === 6 && 'parentId' in value ? value.parentId as string | null : null, title: value.title, status, createdAt: value.createdAt, updatedAt: value.updatedAt };
    }
  }
  throw new Error('保存データの形式が正しくありません。');
}

export function parseTasks(raw: string): Task[] {
  const data: unknown = JSON.parse(raw);
  if (typeof data !== 'object' || data === null || !('version' in data)
    || (data.version !== 1 && data.version !== 2 && data.version !== 3 && data.version !== 4 && data.version !== 5 && data.version !== 6)
    || !('tasks' in data) || !Array.isArray(data.tasks)) {
    throw new Error('保存データの形式が正しくありません。');
  }
  const version = data.version;
  const tasks = data.tasks.map((task: unknown) => parseTask(task, version));
  if (new Set(tasks.map(task => task.id)).size !== tasks.length) {
    throw new Error('保存データに重複するIDがあります。');
  }
  for (const task of tasks) {
    if (task.parentId !== null && (task.parentId === task.id || !tasks.some(parent => parent.id === task.parentId && parent.parentId === null))) {
      throw new Error('保存データの親子関係が正しくありません。');
    }
  }
  return tasks;
}

export function serializeTasks(tasks: Task[]): string {
  return JSON.stringify({ version: 6, tasks });
}


export interface TaskQuery {
  tags?: string[];
  search: string;
  assignees: string[];
  priorities: TaskPriority[];
}

export function matchesTaskQuery(task: Task, query: TaskQuery): boolean {
  const normalize = (text: string): string => text.normalize('NFKC').toLocaleLowerCase('ja');
  const search = normalize(query.search.trim());
  return (!search || normalize(task.title).includes(search) || normalize(task.description).includes(search))
    && (!query.assignees.length || query.assignees.includes(task.assignee))
    && (!query.priorities.length || query.priorities.includes(task.priority))
    && (!query.tags?.length || query.tags.some(tag => task.tags.includes(tag)));
}

export type ReorderPosition = 'before' | 'after';

export interface TaskDropTarget {
  status: TaskStatus;
  targetId: string | null;
  position: ReorderPosition;
}

// ステータスと配列順を同時に変更し、保存処理へ一度で渡す。
export function moveTask(tasks: Task[], id: string, status: TaskStatus, targetId: string | null = null, position: ReorderPosition = 'after'): Task[] {
  const source = tasks.find(task => task.id === id);
  if (!source || source.parentId !== null || !isTaskStatus(status) || id === targetId) return tasks;
  const target = targetId === null ? undefined : tasks.find(task => task.id === targetId);
  if (targetId !== null && (!target || target.parentId !== null || target.status !== status)) return tasks;
  const next = tasks.filter(task => task.id !== id);
  const moved = source.status === status ? source : { ...source, status, updatedAt: new Date().toISOString() };
  const lastInColumn = next.reduce((last, task, index) => task.parentId === null && task.status === status ? index : last, -1);
  const index = target ? next.findIndex(task => task.id === targetId) + (position === 'after' ? 1 : 0)
    : lastInColumn < 0 ? next.length : lastInColumn + 1;
  next.splice(index, 0, moved);
  return next.every((task, i) => task === tasks[i]) ? tasks : next;
}

// 配列順が表示順と保存順。タスク本体と他列の相対順は変更しない。
export function reorderTasks(tasks: Task[], id: string, targetId: string, position: ReorderPosition): Task[] {
  const source = tasks.find(task => task.id === id);
  const target = tasks.find(task => task.id === targetId);
  if (!source || !target || id === targetId || source.status !== target.status || source.parentId !== null || target.parentId !== null) return tasks;
  const next = tasks.filter(task => task.id !== id);
  const index = next.findIndex(task => task.id === targetId);
  next.splice(index + (position === 'after' ? 1 : 0), 0, source);
  return next.every((task, i) => task === tasks[i]) ? tasks : next;
}

export function addSubtask(tasks: Task[], parentId: string, title: string, details: TaskDetails = DEFAULT_DETAILS): Task[] {
  if (!tasks.some(task => task.id === parentId && task.parentId === null)) {
    throw new Error('サブタスクは親タスクにのみ追加できます。');
  }
  return [...tasks, { ...createTask(title, 'not_started', details), parentId }];
}

export function matchesTaskFamily(tasks: Task[], parent: Task, filter: TaskFilter, query: TaskQuery): boolean {
  return tasks.some(task => (task.id === parent.id || task.parentId === parent.id)
    && matchesTaskFilter(task, filter) && matchesTaskQuery(task, query));
}
