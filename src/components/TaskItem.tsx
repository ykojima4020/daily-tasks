import type { ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { matchesTaskFilter, matchesTaskQuery, isTaskStatus, PRIORITY_LABELS, STATUS_LABELS, TASK_STATUSES } from '../lib/tasks';
import type { Task, TaskStatus, TaskDetails, TaskQuery, TaskFilter } from '../lib/tasks';
import { TagBadge } from './TagBadge';
import { TaskForm } from './TaskForm';

interface TaskItemProps {
  matched?: boolean;
  subtasks?: Task[];
  query?: TaskQuery;
  filter?: TaskFilter;
  filtering?: boolean;
  onAddSubtask?: (parentId: string, title: string, details?: TaskDetails) => boolean;
  task: Task;
  reorderHandle?: ReactNode;
  reorderClass?: string;
  disabled: boolean;
  onEdit: (id: string, title: string, details: TaskDetails) => boolean;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

export function TaskItem({ matched = false, subtasks = [], query, filter = 'all', filtering = false, onAddSubtask, reorderHandle, reorderClass = '', task, disabled, onEdit, onStatusChange, onToggle, onDelete }: TaskItemProps) {
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  const restoreAddFocus = useRef(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const subtaskListId = useId();
  const childMatches = (child: Task): boolean => filtering && query !== undefined && matchesTaskFilter(child, filter) && matchesTaskQuery(child, query);
  const autoExpand = subtasks.some(childMatches);
  const showChildren = expanded || autoExpand || adding;
  const [editing, setEditing] = useState<'title' | 'assignee' | null>(null);
  const returnFocus = useRef<'title' | 'assignee' | null>(null);
  const assigneeButton = useRef<HTMLButtonElement>(null);
  const menuSummary = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!adding && restoreAddFocus.current) {
      addButton.current?.focus();
      restoreAddFocus.current = false;
    }
  }, [adding]);

  function finishAdding(): void {
    restoreAddFocus.current = true;
    setAdding(false);
  }

  useEffect(() => {
    if (editing !== null || returnFocus.current === null) return;
    const target = returnFocus.current === 'assignee' ? assigneeButton.current : menuSummary.current;
    target?.focus();
    returnFocus.current = null;
  }, [editing]);

  function startEditing(field: 'title' | 'assignee'): void {
    returnFocus.current = field;
    setEditing(field);
  }

  function handleEdit(title: string, details: TaskDetails): boolean {
    const saved = onEdit(task.id, title, details);
    if (saved) setEditing(null);
    return saved;
  }

  function handleDelete(): void {
    if (window.confirm(`「${task.title}」を削除しますか？${subtasks.length ? `サブタスク${subtasks.length}件も一緒に削除されます。` : ''}`)) {
      onDelete(task.id);
    }
  }

  return (
    <li data-task-id={task.id} className={`task-item ${reorderClass} ${matched ? 'subtask-match' : ''} ${task.status === 'completed' ? 'is-completed' : ''}`}>
      {editing ? (
        <TaskForm autoFocusField={editing} purpose="edit" initialTitle={task.title} initialDetails={task} onCancel={() => setEditing(null)} onSubmit={handleEdit} disabled={disabled} />
      ) : (
        <>
          {matched && <p className="subtask-match-label">条件に一致</p>}
          {reorderHandle}
          <label className="task-label">
            <input type="checkbox" aria-label={`「${task.title}」を${task.status === 'completed' ? '未着手に戻す' : '完了にする'}`} checked={task.status === 'completed'} onChange={() => onToggle(task.id)} disabled={disabled} />
            <span className="task-title">{task.title}</span>
          </label>
          {task.parentId !== null && <p className="subtask-status">ステータス：{STATUS_LABELS[task.status]}</p>}
          {task.description && <p className="task-description">{task.description}</p>}
          {task.tags.length > 0 && <ul className="tag-list" aria-label={`「${task.title}」のタグ`}>
            {task.tags.map(tag => <li key={tag}><TagBadge name={tag} /></li>)}
          </ul>}
          <p className="task-date">{new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric' }).format(new Date(task.createdAt))}に追加</p>
          <div className="task-metadata">
            <button ref={assigneeButton} type="button" className="assignee-edit" disabled={disabled}
              aria-label={`「${task.title}」の担当者を編集`} title="担当者を編集"
              onClick={() => startEditing('assignee')}>担当：{task.assignee || '未設定'} <span aria-hidden="true">✎</span></button>
            <span className={`priority-badge priority-${task.priority}`}>優先度：{PRIORITY_LABELS[task.priority]}</span>
            <span>期限：{task.dueDate ? <time dateTime={task.dueDate}>{task.dueDate.replaceAll('-', '/')}</time> : '未設定'}</span>
          </div>
          <details className="task-menu">
            <summary ref={menuSummary} aria-label={`「${task.title}」の操作`}>···</summary>
            <div className="task-actions">
            <select className={`status-select status-${task.status}`} value={task.status} disabled={disabled}
              aria-label={`「${task.title}」のステータス`}
              onChange={event => {
                const status = event.target.value;
                if (isTaskStatus(status)) onStatusChange(task.id, status);
              }}>
              {TASK_STATUSES.map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
            </select>
            <button type="button" onClick={() => startEditing('title')} disabled={disabled} aria-label={`「${task.title}」を編集`}>編集</button>
            <button type="button" className="delete-button" onClick={handleDelete} disabled={disabled} aria-label={`「${task.title}」を削除`}>削除</button>
            </div>
          </details>
          {task.parentId === null && onAddSubtask && <div className="subtask-section">
            {subtasks.length > 0 && <button type="button" className="button-secondary subtask-expand"
              aria-expanded={showChildren} aria-controls={subtaskListId}
              disabled={autoExpand || adding} onClick={() => setExpanded(!expanded)}>
              サブタスク {subtasks.filter(child => child.status === 'completed').length} / {subtasks.length} 件完了
              <span aria-hidden="true">{showChildren ? ' ▴' : ' ▾'}</span>
            </button>}
            <button ref={addButton} type="button" className="button-secondary" disabled={disabled || adding}
              aria-label={`「${task.title}」にサブタスクを追加`} aria-expanded={adding}
              onClick={() => { setAdding(true); setExpanded(true); }}>＋ サブタスクを追加</button>
            <div id={subtaskListId} hidden={!showChildren}>
              {adding && <div className="subtask-add"><TaskForm disabled={disabled}
                onCancel={finishAdding}
                onSubmit={(title, details) => {
                  const saved = onAddSubtask(task.id, title, details);
                  if (saved) finishAdding();
                  return saved;
                }} /></div>}
              <ul className="subtask-list" aria-label={`「${task.title}」のサブタスク`}>
                {subtasks.map(child => <TaskItem key={child.id} task={child} matched={childMatches(child)}
                  disabled={disabled} onEdit={onEdit} onStatusChange={onStatusChange} onToggle={onToggle} onDelete={onDelete} />)}
              </ul>
            </div>
          </div>}
        </>
      )}
    </li>
  );
}
