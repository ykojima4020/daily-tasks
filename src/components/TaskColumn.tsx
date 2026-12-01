import { TaskForm } from './TaskForm';
import { TaskItem } from './TaskItem';
import { STATUS_LABELS } from '../lib/tasks';
import type { Task, TaskStatus, TaskDetails } from '../lib/tasks';

interface TaskColumnProps {
  status: TaskStatus;
  tasks: Task[];
  filtering: boolean;
  disabled: boolean;
  adding: boolean;
  onStartAdding: () => void;
  onCancelAdding: () => void;
  onAdd: (title: string, status: TaskStatus, details: TaskDetails) => boolean;
  onEdit: (id: string, title: string, details: TaskDetails) => boolean;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

export function TaskColumn({ status, tasks, filtering, disabled, adding, onStartAdding, onCancelAdding, onAdd, onEdit, onStatusChange, onToggle, onDelete }: TaskColumnProps) {
  function handleAdd(title: string, details: TaskDetails): boolean {
    const saved = onAdd(title, status, details);
    if (saved) onCancelAdding();
    return saved;
  }

  return (
    <section className="board-column" aria-labelledby={`column-${status}`}>
      <div className="column-heading">
        <h2 id={`column-${status}`}>{STATUS_LABELS[status]}</h2>
        <span className="column-count" aria-label={`${tasks.length}件`}>#{tasks.length}</span>
      </div>
      <button type="button" className="column-add" onClick={onStartAdding} disabled={disabled} aria-expanded={adding}>
        <span aria-hidden="true">＋</span> タスクを追加
      </button>
      {adding && <div className="add-card"><TaskForm onSubmit={handleAdd} onCancel={onCancelAdding} disabled={disabled} /></div>}
      <ul className="task-list">
        {tasks.map(task => <TaskItem key={task.id} task={task} disabled={disabled} onEdit={onEdit} onStatusChange={onStatusChange} onToggle={onToggle} onDelete={onDelete} />)}
      </ul>
      {!tasks.length && !adding && <p className="column-empty">{filtering ? '条件に一致するタスクはありません' : 'タスクはありません'}<br /><span>{filtering ? '検索・フィルターの条件を変更してください。' : '上のボタンから追加できます。'}</span></p>}
    </section>
  );
}
