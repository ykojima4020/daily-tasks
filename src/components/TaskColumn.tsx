import { useEffect, useRef, useState } from 'react';
import type { Dispatch, PointerEvent, SetStateAction } from 'react';
import { TaskForm } from './TaskForm';
import { TaskItem } from './TaskItem';
import { isTaskStatus, STATUS_LABELS } from '../lib/tasks';
import type { Task, TaskStatus, TaskDetails, ReorderPosition, TaskDropTarget, TaskQuery, TaskFilter } from '../lib/tasks';

export interface TaskDragState {
  id: string;
  sourceStatus: TaskStatus;
  target: TaskDropTarget | null;
}

function findDestination(list: HTMLUListElement | null, x: number, y: number): TaskDropTarget | null {
  const hit = document.elementFromPoint(x, y);
  const column = hit?.closest<HTMLElement>('[data-task-status]');
  const board = list?.closest('.task-board');
  const status = column?.dataset.taskStatus;
  if (!column || !board?.contains(column) || !isTaskStatus(status) || hit?.closest('.task-form')) return null;
  const card = hit?.closest<HTMLElement>('.task-list > [data-task-id]');
  if (card?.querySelector('.task-form')) return null;
  if (!card?.dataset.taskId) return { status, targetId: null, position: 'after' };
  const rect = card.getBoundingClientRect();
  return { status, targetId: card.dataset.taskId, position: y < rect.top + rect.height / 2 ? 'before' : 'after' };
}

interface TaskColumnProps {
  drag: TaskDragState | null;
  setDrag: Dispatch<SetStateAction<TaskDragState | null>>;
  onMove: (id: string, status: TaskStatus, targetId: string | null, position: ReorderPosition) => boolean;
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

export function TaskColumn({ allTasks, query, filter, onAddSubtask, drag, setDrag, onMove, onReorder, status, tasks, filtering, disabled, adding, onStartAdding, onCancelAdding, onAdd, onEdit, onStatusChange, onToggle, onDelete }: TaskColumnProps) {
  const list = useRef<HTMLUListElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [announcement, setAnnouncement] = useState('');
  const reorderDisabled = disabled || filtering;
  const draggingId = drag?.sourceStatus === status ? drag.id : undefined;

  useEffect(() => {
    if (!draggingId) return;
    if (reorderDisabled) { setDrag(null); return; }
    let frame: number;
    let previousTime: number | undefined;
    function scroll(time: number): void {
      const { x, y } = pointer.current;
      const rect = list.current?.closest('.task-board')?.getBoundingClientRect();
      // ポインタを止めたままでも画面外のカードまで移動できるようにする。
      if (rect && x >= rect.left && x <= rect.right && y >= 0 && y <= window.innerHeight) {
        const edge = 64;
        const speed = y < edge ? -(edge - y) / edge : y > window.innerHeight - edge ? (y - window.innerHeight + edge) / edge : 0;
        if (speed) {
          const elapsed = previousTime === undefined ? 16 : Math.min(time - previousTime, 32);
          window.scrollBy({ top: speed * elapsed * 0.6, behavior: 'instant' });
          const target = findDestination(list.current, x, y);
          setDrag(current => {
            if (!current) return current;
            return current.target?.status === target?.status && current.target?.targetId === target?.targetId && current.target?.position === target?.position ? current : { ...current, target };
          });
        }
      }
      previousTime = time;
      frame = requestAnimationFrame(scroll);
    }
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [draggingId, reorderDisabled, setDrag]);

  function move(id: string, targetId: string, position: ReorderPosition): void {
    if (reorderDisabled || !onReorder(id, targetId, position)) return;
    const ids = tasks.map(task => task.id).filter(item => item !== id);
    ids.splice(ids.indexOf(targetId) + (position === 'after' ? 1 : 0), 0, id);
    setAnnouncement(`「${tasks.find(task => task.id === id)?.title}」を${ids.indexOf(id) + 1}番目に移動しました。`);
  }

  function destination(event: PointerEvent<HTMLButtonElement>): TaskDropTarget | null {
    return findDestination(list.current, event.clientX, event.clientY);
  }

  function handleAdd(title: string, details: TaskDetails): boolean {
    const saved = onAdd(title, status, details);
    if (saved) onCancelAdding();
    return saved;
  }

  return (
    <section data-task-status={status} className={`board-column ${drag?.target?.status === status && !reorderDisabled ? 'is-drop-target' : ''}`} aria-labelledby={`column-${status}`}>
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
          reorderClass={drag && !reorderDisabled ? `${drag.id === task.id ? 'is-dragging' : ''} ${drag.target?.targetId === task.id && drag.id !== task.id ? `drop-${drag.target.position}` : ''}` : ''}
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
              if (drag || reorderDisabled || event.button !== 0 || !event.isPrimary) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              event.currentTarget.focus();
              pointer.current = { x: event.clientX, y: event.clientY };
              setDrag({ id: task.id, sourceStatus: status, target: { status, targetId: task.id, position: 'before' } });
            }}
            onPointerMove={event => {
              if (!drag || drag.id !== task.id || !event.isPrimary) return;
              pointer.current = { x: event.clientX, y: event.clientY };
              const target = destination(event);
              setDrag({ ...drag, target });
            }}
            onPointerUp={event => {
              if (!drag || drag.id !== task.id || !event.isPrimary) return;
              const target = destination(event);
              if (target && !reorderDisabled) {
                const board = list.current?.closest('.task-board');
                if (onMove(drag.id, target.status, target.targetId, target.position)) {
                  setAnnouncement(`「${task.title}」を「${STATUS_LABELS[target.status]}」に移動しました。`);
                  // 列移動で元のハンドルが消えるため、移動先へフォーカスを戻す。
                  requestAnimationFrame(() => {
                    const card = [...(board?.querySelectorAll<HTMLElement>('[data-task-id]') ?? [])].find(item => item.dataset.taskId === task.id);
                    card?.querySelector<HTMLButtonElement>('.drag-handle')?.focus({ preventScroll: true });
                  });
                }
              }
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
