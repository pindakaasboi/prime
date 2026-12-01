import { render } from 'preact';
import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { App } from './app';
import { read } from './lib/storage';
import { applyTheme, watchSystemTheme, type ThemeSetting } from './lib/theme';

const theme = () => read<ThemeSetting>('theme', 'system');
applyTheme(theme());
watchSystemTheme(theme);

render(<App />, document.getElementById('app')!);
(window as { hideSplash?: () => void }).hideSplash?.();

// Sign-in + sync load after the first paint.
import('./lib/cloud').then((c) => c.start());

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js');
}
