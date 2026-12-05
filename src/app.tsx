import { useEffect, useState } from 'preact/hooks';
import { Mark } from './components/Mark';
import { Toast } from './components/Toast';
import { Welcome } from './components/Welcome';
import { TabBar, TABS, type Tab } from './components/TabBar';
import { Today } from './screens/Today';
import { Focus } from './screens/Focus';
import { Notes } from './screens/Notes';
import { Social } from './screens/Social';
import { Settings } from './screens/Settings';
import { Me } from './screens/Me';
import { Pushups } from './screens/Pushups';

type Route = { tab: Tab | 'me' | 'pushups'; id: string | null };

function routeFromHash(): Route {
  const [t, id] = location.hash.replace(/^#\/?/, '').split('/');
  const tab = t === 'me' || t === 'pushups' ? t : TABS.some((x) => x.id === t) ? (t as Tab) : 'today';
  return { tab, id: id || null };
}

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);

  useEffect(() => {
    const onHash = () => {
      setRoute(routeFromHash());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const date = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const { tab, id } = route;

  return (
    <div class="app">
      <header class="top">
        <a href="#/today" class="brand">
          <span class="brand-mark">
            <Mark size={22} />
          </span>
          Prime
        </a>
        <span class="muted small">{date}</span>
      </header>
      <main>
        {tab === 'today' && <Today />}
        {tab === 'focus' && <Focus />}
        {tab === 'notes' && <Notes key={id ?? 'list'} id={id} />}
        {tab === 'social' && <Social key={id ?? 'overview'} id={id} />}
        {tab === 'settings' && <Settings />}
        {tab === 'me' && <Me />}
        {tab === 'pushups' && <Pushups />}
      </main>
      <Welcome />
      <Toast />
      <TabBar tab={tab === 'me' || tab === 'pushups' ? 'today' : tab} />
    </div>
  );
}
