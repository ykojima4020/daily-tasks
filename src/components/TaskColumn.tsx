import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { TaskForm } from './TaskForm';
import { TaskItem } from './TaskItem';
import { STATUS_LABELS } from '../lib/tasks';
import type { Task, TaskStatus, TaskDetails, ReorderPosition, TaskQuery, TaskFilter } from '../lib/tasks';

interface TaskColumnProps {
  allTasks: Task[];
  query: TaskQuery;
  filter: TaskFilter;
  onAddSubtask: (parentId: string, title: string, details?: TaskDetails) => boolean;
  onReorder: (id: string, targetId: string, position: ReorderPosition) => boolean;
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

export function TaskColumn({ allTasks, query, filter, onAddSubtask, onReorder, status, tasks, filtering, disabled, adding, onStartAdding, onCancelAdding, onAdd, onEdit, onStatusChange, onToggle, onDelete }: TaskColumnProps) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ id: string; targetId: string; position: ReorderPosition } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const reorderDisabled = disabled || filtering;

  function move(id: string, targetId: string, position: ReorderPosition): void {
    if (reorderDisabled || !onReorder(id, targetId, position)) return;
    const ids = tasks.map(task => task.id).filter(item => item !== id);
    ids.splice(ids.indexOf(targetId) + (position === 'after' ? 1 : 0), 0, id);
    setAnnouncement(`「${tasks.find(task => task.id === id)?.title}」を${ids.indexOf(id) + 1}番目に移動しました。`);
  }

  function destination(event: PointerEvent<HTMLButtonElement>): { targetId: string; position: ReorderPosition } | null {
    const card = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.task-list > [data-task-id]');
    if (!card?.dataset.taskId || !list.current?.contains(card) || card.querySelector('.task-form') || !tasks.some(task => task.id === card.dataset.taskId)) return null;
    const rect = card.getBoundingClientRect();
    return { targetId: card.dataset.taskId, position: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after' };
  }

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
      <p className="sr-only" aria-live="polite" aria-atomic="true" aria-label={`${STATUS_LABELS[status]}の並べ替え結果`}>{announcement}</p>
      <ul ref={list} className="task-list">
        {tasks.map((task, index) => <TaskItem
          reorderClass={drag && !reorderDisabled ? `${drag.id === task.id ? 'is-dragging' : ''} ${drag.targetId === task.id && drag.id !== task.id ? `drop-${drag.position}` : ''}` : ''}
          reorderHandle={<button type="button" className="drag-handle" disabled={reorderDisabled}
            aria-label={`「${task.title}」を並べ替え`} aria-describedby="reorder-help"
            onKeyDown={event => {
              if (event.key === 'Escape') { setDrag(null); return; }
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              const target = tasks[index + (event.key === 'ArrowUp' ? -1 : 1)];
              if (target) move(task.id, target.id, event.key === 'ArrowUp' ? 'before' : 'after');
            }}
            onPointerDown={event => {
              if (reorderDisabled || event.button !== 0 || !event.isPrimary) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              event.currentTarget.focus();
              setDrag({ id: task.id, targetId: task.id, position: 'before' });
            }}
            onPointerMove={event => {
              if (!drag) return;
              const target = destination(event);
              setDrag({ id: drag.id, ...(target ?? { targetId: '', position: 'before' }) });
            }}
            onPointerUp={event => {
              if (!drag) return;
              const target = destination(event);
              if (target) move(drag.id, target.targetId, target.position);
              setDrag(null);
            }}
            onPointerCancel={() => setDrag(null)} onLostPointerCapture={() => setDrag(null)}
          ><span aria-hidden="true">⠿</span></button>}
          key={task.id} task={task} subtasks={allTasks.filter(child => child.parentId === task.id)} query={query} filter={filter} filtering={filtering} onAddSubtask={onAddSubtask} disabled={disabled} onEdit={onEdit} onStatusChange={onStatusChange} onToggle={onToggle} onDelete={onDelete} />)}
      </ul>
      {!tasks.length && !adding && <p className="column-empty">{filtering ? '条件に一致するタスクはありません' : 'タスクはありません'}<br /><span>{filtering ? '検索・フィルターの条件を変更してください。' : '上のボタンから追加できます。'}</span></p>}
    </section>
  );
}
