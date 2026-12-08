import { useState } from 'react';
import type { TaskDragState } from './components/TaskColumn';
import { TaskFilters } from './components/TaskFilters';
import { TaskColumn } from './components/TaskColumn';
import { useTaskBoard } from './hooks/useTaskBoard';
import { TASK_STATUSES } from './lib/tasks';
import type { TaskFilter, TaskStatus } from './lib/tasks';

const filters: { value: TaskFilter; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'active', label: '未完了' },
  { value: 'not_started', label: '未着手' },
  { value: 'in_progress', label: '進行中' },
  { value: 'on_hold', label: '保留' },
  { value: 'completed', label: '完了済み' },
];

export default function App() {
  const [drag, setDrag] = useState<TaskDragState | null>(null);
  const { rootTasks, countForFilter, addSubtask, filtering, reorder, move, tasks, error, writable, add, edit, changeStatus, toggle, remove, filter, setFilter, addingStatus, setAddingStatus, query, setQuery, visibleTasks, assigneeOptions, tagOptions, clearConditions } = useTaskBoard();
  const completedCount = rootTasks.filter(task => task.status === 'completed').length;
  const progress = rootTasks.length ? Math.round(completedCount / rootTasks.length * 100) : 0;

  function startAdding(status: TaskStatus): void {
    setAddingStatus(status);
  }

  return (
    <div className="app-shell">
      <header className="board-header">
        <div className="board-title"><h1>TaskBoard</h1><span className="total-count">{rootTasks.length}件のタスク</span></div>
        <div className="header-actions">
          <details className="filter-menu">
            <summary>絞り込み{filter !== 'all' && ' •'}</summary>
            <div className="filter-options" role="group" aria-label="タスクの表示切り替え">
              {filters.map(item => (
                <button type="button" key={item.value} onClick={() => setFilter(item.value)} aria-pressed={filter === item.value}>
                  {item.label}<span>{countForFilter(item.value)}</span>
                </button>
              ))}
            </div>
          </details>
          <button type="button" className="button-primary new-task" disabled={!writable}
            onClick={() => { setFilter('all'); startAdding('not_started'); }}>
            <span aria-hidden="true">＋</span> 新規タスク
          </button>
        </div>
      </header>
      <main>
        <h2 className="sr-only">ステータス別のタスクボード</h2>
        {error && <p className="error-message" role="alert">{error}</p>}
        <TaskFilters query={query} onChange={setQuery} assignees={assigneeOptions} tags={tagOptions} onClear={clearConditions} />
        <p className="search-result" role="status">親タスク{visibleTasks.length}件を表示 / 全{rootTasks.length}件</p>
        <p id="reorder-help" className="reorder-help">{filtering ? '絞り込み中は並べ替えできません。条件をクリアしてください。' : '⠿をドラッグして順序やステータスを変更できます。空の列にも移動できます。↑↓キーでは同じ列の順序を変更できます。ドラッグ中は画面の上下端で自動スクロールします。Escapeでドラッグを中止します。'}</p>
        <div className="task-board">
          {TASK_STATUSES.map(status => (
            <TaskColumn key={status} status={status} tasks={visibleTasks.filter(task => task.status === status)} filtering={filtering} allTasks={tasks} query={query} filter={filter} onAddSubtask={addSubtask}
              disabled={!writable} adding={addingStatus === status}
              onStartAdding={() => startAdding(status)} onCancelAdding={() => setAddingStatus(null)}
              drag={drag} setDrag={setDrag} onMove={move} onReorder={reorder} onAdd={add} onEdit={edit} onStatusChange={changeStatus} onToggle={toggle} onDelete={remove} />
          ))}
        </div>
      </main>
      <footer className="board-footer">
        <div className="progress-summary"><span>{completedCount} / {rootTasks.length} 件完了</span><progress max="100" value={progress} aria-label="タスクの完了率" /><span>{progress}%</span></div>
        <div className="storage-notice">
          <p>データはこの端末・ブラウザーに保存され、他の利用者とは共有されません。</p>
          <p>端末間の同期はありません。ブラウザーの保存データを削除すると、タスクも消えます。</p>
          <p>ローカル開発環境のタスクは、公開サイトへ自動では引き継がれません。</p>
        </div>
      </footer>
    </div>
  );
}
