import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Icon } from './components/Icon';
import { useStore } from './data/store';
import Today from './pages/Today';
import RepReview from './pages/RepReview';
import ZoneGame from './pages/ZoneGame';
import BlockingMap from './pages/BlockingMap';
import Times from './pages/Times';
import SessionNotes from './pages/SessionNotes';
import CatcherPage from './pages/CatcherPage';
import ModelPlan from './pages/ModelPlan';

const NAV = [
  { to: '/today', label: 'Today', icon: 'home' },
  { to: '/review', label: 'Rep Review', icon: 'review' },
  { to: '/times', label: 'Times', icon: 'clock' },
  { to: '/zone', label: 'Zone Game', icon: 'zone' },
  { to: '/blocking', label: 'Blocking Map', icon: 'block' },
  { to: '/notes', label: 'Session Notes', icon: 'notes' },
  { to: '/catcher', label: 'Catcher Page', icon: 'person' },
  { to: '/model', label: 'Strike/Ball Model', icon: 'model' },
];

export default function App() {
  const { loaded, online, unsaved, error } = useStore();
  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <div className="brand-mark"><Icon name="target" /></div>
          <div><b>BATTERY LAB</b><small>ALEX CANTWELL</small></div>
        </div>
        <nav className="nav" aria-label="Sections">
          <div className="eyebrow">Catcher tools</div>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to}><Icon name={n.icon} />{n.label}</NavLink>
          ))}
        </nav>
        <div className="rail-foot">
          <div className="eyebrow">Shared page</div>
          Everyone with the link sees the same page and can add, change or delete anything on it.
        </div>
      </aside>
      <main>
        {!online && <div className="status-line" role="alert">{loaded
          ? `Can't reach the server. ${unsaved ? "Your latest changes aren't saved yet; keep this page open and they'll go through once you're back online." : 'Trying again…'}`
          : "Can't load the page's data. Check your connection; trying again…"}</div>}
        {error && <div className="status-line" role="alert">{error}</div>}
        <Routes>
          <Route path="/today" element={<Today />} />
          <Route path="/review" element={<RepReview />} />
          <Route path="/times" element={<Times />} />
          <Route path="/zone" element={<ZoneGame />} />
          <Route path="/blocking" element={<BlockingMap />} />
          <Route path="/notes" element={<SessionNotes />} />
          <Route path="/catcher" element={<CatcherPage />} />
          <Route path="/model" element={<ModelPlan />} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </main>
    </div>
  );
}
