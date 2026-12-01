import { render } from 'preact';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { App } from './app';
import { read } from './lib/storage';
import type { RawItem } from './lib/school';
import { applyTheme, watchSystemTheme, type ThemeSetting } from './lib/theme';

const theme = () => read<ThemeSetting>('theme', 'system');
applyTheme(theme());
watchSystemTheme(theme);

render(<App />, document.getElementById('app')!);
(window as { hideSplash?: () => void }).hideSplash?.();

// Sign-in + sync load after the first paint.
// The Magister extension waits for __primeImport, so it only exists once sync is running.
import('./lib/cloud').then((c) => {
  c.start();
  (window as { __primeImport?: unknown }).__primeImport = (items: RawItem[]) =>
    import('./lib/school').then((s) => s.importSchool(items)).catch((err) => ({ error: String(err?.message ?? err) }));
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js');
}
