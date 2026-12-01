export function TagBadge({ name }: { name: string }) {
  // 同じ名前には再読み込み後も同じパレットを割り当てる。
  const color = Array.from(name).reduce((hash, char) => (hash * 31 + char.codePointAt(0)!) >>> 0, 0) % 5;
  return <span className={`tag-badge tag-color-${color}`}>{name}</span>;
}
