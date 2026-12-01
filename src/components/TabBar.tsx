export type Tab = 'today' | 'focus' | 'notes' | 'social' | 'settings';

export const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'focus', label: 'Focus' },
  { id: 'notes', label: 'Notes' },
  { id: 'social', label: 'Social' },
  { id: 'settings', label: 'Settings' },
];

export function TabBar({ tab }: { tab: Tab }) {
  return (
    <nav class="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <a href={`#/${t.id}`} class={t.id === tab ? 'on' : ''} aria-current={t.id === tab ? 'page' : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}
