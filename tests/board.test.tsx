import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import App from '../src/App';
import { createTask, serializeTasks, STORAGE_KEY } from '../src/lib/tasks';

function seed(): void {
  const tasks = [
    { ...createTask('資料確認', 'not_started', { assignee: '田中', priority: 'high', dueDate: '2026-12-01' }), description: '顧客への報告' },
    { ...createTask('買い物', 'in_progress', { assignee: '佐藤', priority: 'low', dueDate: '' }), description: '食材を購入' },
    { ...createTask('返信待ち', 'on_hold'), description: '顧客の返答' },
    { ...createTask('読書', 'completed'), description: '' },
  ];
  localStorage.setItem(STORAGE_KEY, serializeTasks(tasks));
}

function column(name: string): HTMLElement { return screen.getByRole('region', { name }); }

test('タグが破損したv5は保存を停止し、元データを上書きしない', () => {
  const raw = JSON.stringify({ version: 5, tasks: [{ ...createTask('保護対象'), tags: [1] }] });
  localStorage.setItem(STORAGE_KEY, raw);
  const save = vi.spyOn(Storage.prototype, 'setItem');
  render(<App />);
  expect(screen.getByRole('alert')).toHaveTextContent('元のデータを保護');
  expect(screen.getByRole('button', { name: /新規タスク/ })).toBeDisabled();
  expect(save).not.toHaveBeenCalled();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
});

test('複数タグの追加・検索との併用・編集解除・再読み込み', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  await user.click(screen.getByRole('button', { name: /新規タスク/ }));
  await user.type(screen.getByLabelText('新しいタスク名'), 'タグ付き資料');
  await user.type(screen.getByLabelText('タグ名（任意）'), '仕事');
  await user.click(screen.getByRole('button', { name: 'タグを追加' }));
  await user.type(screen.getByLabelText('タグ名（任意）'), '重要');
  await user.click(screen.getByRole('button', { name: '＋ 追加' }));
  expect(within(screen.getByRole('list', { name: '「タグ付き資料」のタグ' })).getByText('重要')).toBeInTheDocument();
  const before = localStorage.getItem(STORAGE_KEY);
  await user.click(screen.getByRole('checkbox', { name: 'タグ：仕事' }));
  await user.type(screen.getByRole('searchbox'), '不存在');
  expect(screen.getByRole('status')).toHaveTextContent('0件を表示');
  await user.click(screen.getByRole('button', { name: '検索語をクリア' }));
  expect(screen.getByRole('checkbox', { name: 'タグ：仕事' })).toBeChecked();
  expect(screen.getByText('タグ付き資料')).toBeInTheDocument();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  await user.click(screen.getByLabelText('「タグ付き資料」の操作'));
  await user.click(screen.getByRole('button', { name: '「タグ付き資料」を編集' }));
  await user.click(screen.getByRole('button', { name: 'タグ「仕事」を取り外す' }));
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(screen.queryByText('タグ付き資料')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '条件をクリア' }));
  view.unmount();
  render(<App />);
  const tags = screen.getByRole('list', { name: '「タグ付き資料」のタグ' });
  expect(within(tags).queryByText('仕事')).not.toBeInTheDocument();
  expect(within(tags).getByText('重要')).toBeInTheDocument();
});

test('タグの変更はキャンセルと保存失敗で元データを維持する', async () => {
  const task = createTask('保持', 'on_hold', { assignee: '', priority: 'medium', dueDate: '', tags: ['元タグ'] });
  localStorage.setItem(STORAGE_KEY, serializeTasks([task]));
  const user = userEvent.setup();
  render(<App />);
  const before = localStorage.getItem(STORAGE_KEY);
  await user.click(screen.getByRole('button', { name: '「保持」の担当者を編集' }));
  await user.click(screen.getByRole('button', { name: 'タグ「元タグ」を取り外す' }));
  await user.click(screen.getByRole('button', { name: 'キャンセル' }));
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  await user.click(screen.getByRole('button', { name: '「保持」の担当者を編集' }));
  await user.type(screen.getByLabelText('タグ名（任意）'), '未保存');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(screen.getByRole('alert')).toHaveTextContent('保存できません');
  expect(screen.getByLabelText('タグ名（任意）')).toHaveValue('未保存');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
});

test('検索語だけをクリアし、他の条件・保存データ・進捗を保持して検索欄へ戻る', async () => {
  seed();
  const before = localStorage.getItem(STORAGE_KEY);
  const user = userEvent.setup();
  render(<App />);
  const search = screen.getByRole('searchbox', { name: 'タイトル・説明を検索' });
  expect(screen.queryByRole('button', { name: '検索語をクリア' })).not.toBeInTheDocument();
  await user.click(screen.getByText('絞り込み', { selector: 'summary' }));
  await user.click(screen.getByRole('button', { name: '未着手 1' }));
  await user.click(screen.getByRole('checkbox', { name: '担当者：田中' }));
  await user.click(screen.getByRole('checkbox', { name: '優先度：高' }));
  await user.type(search, '不存在');
  expect(screen.getByRole('status')).toHaveTextContent('0件を表示 / 全4件');
  await user.click(screen.getByRole('button', { name: '検索語をクリア' }));
  expect(search).toHaveValue('');
  expect(search).toHaveFocus();
  expect(screen.getByRole('button', { name: '未着手 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('checkbox', { name: '担当者：田中' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: '優先度：高' })).toBeChecked();
  expect(screen.getByRole('status')).toHaveTextContent('1件を表示 / 全4件');
  expect(screen.getByText('資料確認')).toBeInTheDocument();
  expect(screen.queryByText('買い物')).not.toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '25');
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  expect(screen.queryByRole('button', { name: '検索語をクリア' })).not.toBeInTheDocument();
});

test('空白だけの検索語もクリアでき、全件表示を維持する', async () => {
  seed();
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByRole('searchbox'), '　 ');
  expect(screen.getByRole('status')).toHaveTextContent('4件を表示 / 全4件');
  await user.click(screen.getByRole('button', { name: '検索語をクリア' }));
  expect(screen.getByRole('searchbox')).toHaveValue('');
  expect(screen.getByRole('status')).toHaveTextContent('4件を表示 / 全4件');
});

test('タイトル・説明検索と担当者・優先度の複数選択を組み合わせ、4列を維持する', async () => {
  seed();
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByRole('searchbox', { name: 'タイトル・説明を検索' }), '顧客');
  expect(within(column('進行中')).queryByText('買い物')).not.toBeInTheDocument();
  expect(within(column('未着手')).getByText('資料確認')).toBeInTheDocument();
  expect(within(column('保留')).getByText('返信待ち')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '担当者：田中' }));
  expect(screen.queryByText('返信待ち')).not.toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '担当者：未設定' }));
  expect(screen.getByText('返信待ち')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '優先度：高' }));
  expect(screen.queryByText('返信待ち')).not.toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '優先度：中' }));
  expect(screen.getByText('返信待ち')).toBeInTheDocument();
  for (const name of ['未着手', '進行中', '保留', '完了']) expect(column(name)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '条件をクリア' }));
  expect(screen.getByText('買い物')).toBeInTheDocument();
  await user.type(screen.getByRole('searchbox'), '資料');
  expect(screen.getByText('資料確認')).toBeInTheDocument();
  expect(screen.queryByText('買い物')).not.toBeInTheDocument();
});

test('追加した全項目が再マウント後も復元され、担当者を直接編集できる', async () => {
  const user = userEvent.setup();
  const view = render(<StrictMode><App /></StrictMode>);
  await user.click(screen.getByRole('button', { name: '新規タスク' }));
  await user.type(screen.getByLabelText('新しいタスク名'), '新規タスクの確認');
  await user.type(screen.getByLabelText('説明（任意）'), '検索できる説明');
  await user.type(screen.getByLabelText('担当者'), '山田');
  await user.selectOptions(screen.getByLabelText('優先度'), 'high');
  await user.type(screen.getByLabelText('期限（任意）'), '2026-12-01');
  await user.click(screen.getByRole('button', { name: '＋ 追加' }));
  view.unmount();
  render(<StrictMode><App /></StrictMode>);
  expect(screen.getByText('新規タスクの確認')).toBeInTheDocument();
  expect(screen.getByText('検索できる説明')).toBeInTheDocument();
  expect(screen.getByText('優先度：高')).toBeInTheDocument();
  expect(screen.getByText('2026/12/01')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '「新規タスクの確認」の担当者を編集' }));
  expect(screen.getByLabelText('担当者')).toHaveFocus();
  await user.clear(screen.getByLabelText('担当者'));
  await user.type(screen.getByLabelText('担当者'), '佐藤');
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(localStorage.getItem(STORAGE_KEY)).toContain('佐藤');
  expect(screen.getByText(/担当：佐藤/)).toBeInTheDocument();
});

test('初期表示で書き込まず、破損データを保護する', () => {
  localStorage.setItem(STORAGE_KEY, '{broken');
  const spy = vi.spyOn(Storage.prototype, 'setItem');
  render(<StrictMode><App /></StrictMode>);
  expect(screen.getByRole('alert')).toHaveTextContent('読み込めません');
  expect(screen.getByRole('button', { name: '新規タスク' })).toBeDisabled();
  expect(spy).not.toHaveBeenCalled();
  expect(localStorage.getItem(STORAGE_KEY)).toBe('{broken');
});

test('保存失敗時は追加フォームの入力を保持する', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: '新規タスク' }));
  await user.type(screen.getByLabelText('新しいタスク名'), '保持されるタスク');
  await user.type(screen.getByLabelText('説明（任意）'), '失敗しても残る');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('容量不足', 'QuotaExceededError'); });
  await user.click(screen.getByRole('button', { name: '＋ 追加' }));
  expect(screen.getByRole('alert')).toHaveTextContent('保存できません');
  expect(screen.getByLabelText('新しいタスク名')).toHaveValue('保持されるタスク');
  expect(screen.getByLabelText('説明（任意）')).toHaveValue('失敗しても残る');
});

test('該当なしの案内とキャンセル時の保持', async () => {
  seed();
  const user = userEvent.setup();
  render(<App />);
  const before = localStorage.getItem(STORAGE_KEY);
  await user.type(screen.getByRole('searchbox'), '見つからないキーワード');
  expect(screen.getAllByText('条件に一致するタスクはありません')).toHaveLength(4);
  await user.click(screen.getByRole('button', { name: '条件をクリア' }));
  await user.click(screen.getByRole('button', { name: '「資料確認」の担当者を編集' }));
  await user.clear(screen.getByLabelText('説明（任意）'));
  await user.type(screen.getByLabelText('説明（任意）'), '保存しない説明');
  await user.click(screen.getByRole('button', { name: 'キャンセル' }));
  expect(screen.getByText('顧客への報告')).toBeInTheDocument();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
});

test('StrictModeの正常な初期読み込みでも保存データを上書きしない', () => {
  seed();
  const before = localStorage.getItem(STORAGE_KEY);
  const spy = vi.spyOn(Storage.prototype, 'setItem');
  render(<StrictMode><App /></StrictMode>);
  expect(screen.getByText('資料確認')).toBeInTheDocument();
  expect(spy).not.toHaveBeenCalled();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
});

test('担当者の編集をキャンセルすると編集元ボタンへフォーカスが戻る', async () => {
  seed();
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: '「資料確認」の担当者を編集' }));
  await user.click(screen.getByRole('button', { name: 'キャンセル' }));
  expect(screen.getByRole('button', { name: '「資料確認」の担当者を編集' })).toHaveFocus();
});

test('担当者の編集を保存すると編集元ボタンへフォーカスが戻る', async () => {
  seed();
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: '「資料確認」の担当者を編集' }));
  await user.clear(screen.getByLabelText('担当者'));
  await user.type(screen.getByLabelText('担当者'), '山田');
  await user.click(screen.getByRole('button', { name: '保存' }));
  expect(screen.getByRole('button', { name: '「資料確認」の担当者を編集' })).toHaveFocus();
});

test('完了済みチェックは未着手に戻る操作として読み上げられる', () => {
  seed();
  render(<App />);
  expect(screen.getByRole('checkbox', { name: '「読書」を未着手に戻す' })).toBeChecked();
});

test('操作メニューからの編集をキャンセルすると操作ボタンへフォーカスが戻る', async () => {
  seed();
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByLabelText('「資料確認」の操作'));
  await user.click(screen.getByRole('button', { name: '「資料確認」を編集' }));
  await user.click(screen.getByRole('button', { name: 'キャンセル' }));
  expect(screen.getByLabelText('「資料確認」の操作')).toHaveFocus();
});
