export type ThemeSetting = 'system' | 'dark' | 'light';

const light = matchMedia('(prefers-color-scheme: light)');

export function applyTheme(setting: ThemeSetting) {
  const theme = setting === 'system' ? (light.matches ? 'light' : 'dark') : setting;
  document.documentElement.dataset.theme = theme;
  const bg = theme === 'light' ? '#F2EFEA' : '#0E0E0E';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
}

export function watchSystemTheme(get: () => ThemeSetting) {
  light.addEventListener('change', () => {
    if (get() === 'system') applyTheme('system');
  });
}
