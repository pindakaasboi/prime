import { useStored } from '../lib/storage';

export function MagisterSettings() {
  const [syncedAt] = useStored<number | null>('schoolSyncedAt', null);
  const [items] = useStored<unknown[]>('school', []);

  return (
    <section class="section">
      <h2>Magister</h2>
      {syncedAt || items.length ? (
        <p class="muted">
          {syncedAt
            ? `Last synced ${new Date(syncedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
            : 'Synced from another device.'}{' '}
          Open Magister on your computer and click the Prime extension to update.
        </p>
      ) : (
        <>
          <p class="muted">
            Get your tests and homework into Prime with the "Prime for Magister" extension for Edge or Chrome on your
            computer.
          </p>
          <ol class="plain small">
            <li>
              Go to <strong>edge://extensions</strong> and turn on <em>Developer mode</em>.
            </li>
            <li>
              Click <em>Load unpacked</em> and pick the <strong>extension</strong> folder of the Prime project.
            </li>
            <li>Open Magister, log in, click the Prime icon, then <em>Sync to Prime</em>.</li>
          </ol>
        </>
      )}
    </section>
  );
}
