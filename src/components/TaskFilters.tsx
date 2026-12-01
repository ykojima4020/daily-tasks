import { useRef } from 'react';
import { PRIORITY_LABELS } from '../lib/tasks';
import type { TaskPriority, TaskQuery } from '../lib/tasks';

interface TaskFiltersProps {
  query: TaskQuery;
  assignees: string[];
  tags: string[];
  onChange: (query: TaskQuery) => void;
  onClear: () => void;
}

function toggleSelection<T extends string>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export function TaskFilters({ query, assignees, tags, onChange, onClear }: TaskFiltersProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  return (
    <section className="board-controls" aria-label="検索とフィルター">
      <div className="search-control">
        <label htmlFor="task-search">タイトル・説明を検索</label>
        <div className="search-input-row">
          <input ref={searchRef} id="task-search" type="search" value={query.search} placeholder="キーワードを入力"
            onChange={event => onChange({ ...query, search: event.target.value })} />
          {query.search.length > 0 && (
            <button type="button" className="button-secondary" onClick={() => {
              onChange({ ...query, search: '' });
              searchRef.current?.focus();
            }}>検索語をクリア</button>
          )}
        </div>
      </div>
      <fieldset className="filter-fieldset"><legend>担当者（複数選択可）</legend>
        <div className="filter-choices">{assignees.map(assignee => (
          <label key={assignee}>
            <input type="checkbox" aria-label={`担当者：${assignee || '未設定'}`} checked={query.assignees.includes(assignee)}
              onChange={() => onChange({ ...query, assignees: toggleSelection(query.assignees, assignee) })} />
            {assignee || '未設定'}
          </label>
        ))}</div>
      </fieldset>
      <fieldset className="filter-fieldset"><legend>優先度（複数選択可）</legend>
        <div className="filter-choices">{(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map(priority => (
          <label key={priority}>
            <input type="checkbox" aria-label={`優先度：${PRIORITY_LABELS[priority]}`} checked={query.priorities.includes(priority)}
              onChange={() => onChange({ ...query, priorities: toggleSelection(query.priorities, priority) })} />
            {PRIORITY_LABELS[priority]}
          </label>
        ))}</div>
      </fieldset>
      <fieldset className="filter-fieldset"><legend>タグ（複数選択可・いずれかに一致）</legend>
        <div className="filter-choices">{tags.map(tag => (
          <label key={tag}>
            <input type="checkbox" aria-label={`タグ：${tag}`} checked={query.tags?.includes(tag) ?? false}
              onChange={() => onChange({ ...query, tags: toggleSelection(query.tags ?? [], tag) })} />
            {tag}
          </label>
        ))}{!tags.length && <span>タグはまだありません</span>}</div>
      </fieldset>
      <button type="button" className="button-secondary" onClick={onClear}>条件をクリア</button>
    </section>
  );
}
