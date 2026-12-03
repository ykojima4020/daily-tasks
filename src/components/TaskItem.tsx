import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { isTaskStatus, PRIORITY_LABELS, STATUS_LABELS, TASK_STATUSES } from '../lib/tasks';
import type { Task, TaskStatus, TaskDetails } from '../lib/tasks';
import { TagBadge } from './TagBadge';
import { TaskForm } from './TaskForm';

interface TaskItemProps {
  task: Task;
  reorderHandle?: ReactNode;
  reorderClass?: string;
  disabled: boolean;
  onEdit: (id: string, title: string, details: TaskDetails) => boolean;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

export function TaskItem({ reorderHandle, reorderClass = '', task, disabled, onEdit, onStatusChange, onToggle, onDelete }: TaskItemProps) {
  const [editing, setEditing] = useState<'title' | 'assignee' | null>(null);
  const returnFocus = useRef<'title' | 'assignee' | null>(null);
  const assigneeButton = useRef<HTMLButtonElement>(null);
  const menuSummary = useRef<HTMLElement>(null);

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
    if (window.confirm(`「${task.title}」を削除しますか？`)) {
      onDelete(task.id);
    }
  }

  return (
    <li data-task-id={task.id} className={`task-item ${reorderClass} ${task.status === 'completed' ? 'is-completed' : ''}`}>
      {editing ? (
        <TaskForm autoFocusField={editing} purpose="edit" initialTitle={task.title} initialDetails={task} onCancel={() => setEditing(null)} onSubmit={handleEdit} disabled={disabled} />
      ) : (
        <>
          {reorderHandle}
          <label className="task-label">
            <input type="checkbox" aria-label={`「${task.title}」を${task.status === 'completed' ? '未着手に戻す' : '完了にする'}`} checked={task.status === 'completed'} onChange={() => onToggle(task.id)} disabled={disabled} />
            <span className="task-title">{task.title}</span>
          </label>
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
        </>
      )}
    </li>
  );
}
