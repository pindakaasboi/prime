import { useEffect, useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import type { Toast as T } from '../lib/data';

/** Short "+25 XP" / "Level 4" message at the top. */
export function Toast() {
  const [toast] = useStored<T | null>('toast', null);
  const [visible, setVisible] = useState<T | null>(null);

  useEffect(() => {
    if (!toast || Date.now() - toast.id > 3000) return;
    setVisible(toast);
    const t = setTimeout(() => setVisible(null), 2600);
    return () => clearTimeout(t);
  }, [toast?.id]);

  if (!visible) return null;
  return (
    <div class="toast" role="status" key={visible.id}>
      <p class="toast-text">{visible.text}</p>
      {visible.sub && <p class="toast-sub">{visible.sub}</p>}
    </div>
  );
}
