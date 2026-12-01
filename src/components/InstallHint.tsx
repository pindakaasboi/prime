import { useStored } from '../lib/storage';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone =
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function InstallHint() {
  const [dismissed, setDismissed] = useStored('installHintDismissed', false);
  if (!isIOS || standalone || dismissed) return null;
  return (
    <section class="section hint">
      <p>
        <strong>Install Prime.</strong> Tap the Share button, then <em>Add to Home Screen</em>. Reminders only work
        from the installed app.
      </p>
      <button type="button" class="link" onClick={() => setDismissed(true)}>
        Dismiss
      </button>
    </section>
  );
}
