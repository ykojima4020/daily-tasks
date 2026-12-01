import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { DEFAULT_DETAILS, isPriority, MAX_TITLE_LENGTH, normalizeDetails, PRIORITY_LABELS } from '../lib/tasks';
import type { TaskDetails } from '../lib/tasks';

interface TaskFormProps {
  onSubmit: (title: string, details: TaskDetails) => boolean;
  initialTitle?: string;
  initialDetails?: TaskDetails;
  purpose?: 'add' | 'edit';
  autoFocusField?: 'title' | 'assignee';
  onCancel?: () => void;
  disabled?: boolean;
}

export function TaskForm({ onSubmit, initialTitle = '', initialDetails = DEFAULT_DETAILS, purpose = 'add', autoFocusField = 'title', onCancel, disabled = false }: TaskFormProps) {
  const [title, setTitle] = useState<string>(initialTitle);
  const [details, setDetails] = useState<TaskDetails>({ description: initialDetails.description ?? '', assignee: initialDetails.assignee, priority: initialDetails.priority, dueDate: initialDetails.dueDate });
  const [error, setError] = useState<string>('');
  const id = useId();
  const editing = purpose === 'edit';

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!title.trim()) return;
    try {
      const normalized = normalizeDetails(details);
      setError('');
      const saved = onSubmit(title.trim(), normalized);
      if (saved && !editing) {
        setTitle('');
        setDetails({ ...DEFAULT_DETAILS });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '入力内容を確認してください。');
    }
  }

  return (
    <form onSubmit={handleSubmit} className="task-form">
      <label htmlFor={id}>{editing ? 'タスク名を編集' : '新しいタスク名'}</label>
      <input id={id} value={title} onChange={event => setTitle(event.target.value)} maxLength={MAX_TITLE_LENGTH}
        placeholder="やることを入力してください" autoFocus={onCancel !== undefined && autoFocusField === 'title'} disabled={disabled} required autoComplete="off" />
      <label htmlFor={`${id}-description`}>説明（任意）</label>
      <textarea id={`${id}-description`} value={details.description ?? ''} maxLength={2000} rows={3} disabled={disabled}
        onChange={event => setDetails({ ...details, description: event.target.value })} />
      <label htmlFor={`${id}-assignee`}>担当者</label>
      <input id={`${id}-assignee`} value={details.assignee} autoFocus={autoFocusField === 'assignee'} maxLength={100} placeholder="未設定"
        onChange={event => setDetails({ ...details, assignee: event.target.value })} disabled={disabled} />
      <label htmlFor={`${id}-priority`}>優先度</label>
      <select id={`${id}-priority`} value={details.priority} disabled={disabled} onChange={event => {
        if (isPriority(event.target.value)) setDetails({ ...details, priority: event.target.value });
      }}>
        {(['high', 'medium', 'low'] as const).map(priority => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}
      </select>
      <label htmlFor={`${id}-due`}>期限（任意）</label>
      <input id={`${id}-due`} type="date" min="0001-01-01" max="9999-12-31" value={details.dueDate}
        onChange={event => setDetails({ ...details, dueDate: event.target.value })} disabled={disabled} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        {onCancel && <button type="button" className="button-secondary" onClick={onCancel}>キャンセル</button>}
        <button type="submit" className="button-primary" disabled={disabled || !title.trim()}>{editing ? '保存' : '＋ 追加'}</button>
      </div>
    </form>
  );
}
