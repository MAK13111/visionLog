import { useEffect, useState } from 'react';
import AccountAccess from './AccountAccess';
import AdminAccess, { AdminHeader } from './AdminAccess';
import Brand from './Brand';
import LandingPage from './LandingPage';
import PortalSidebar from './PortalSidebar';
import ProjectPortal from './ProjectPortal';
import { request } from './api';
import { ThemeToggle, useTheme } from './Theme';
import './layout.css';
import './App.css';

const routes = {
  home: '#home',
  login: '#sign-in',
  register: '#create-account',
  projects: '#projects',
  new: '#new-project',
};

function getPage() {
  return Object.keys(routes).find(page => routes[page] === window.location.hash) ?? 'home';
}

function App() {
  const admin = /^\/admin\/?$/i.test(window.location.pathname);
  const [identity, setIdentity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(getPage);
  const { theme, toggleTheme } = useTheme();
  const themeControl = <ThemeToggle theme={theme} onToggle={toggleTheme} />;

  useEffect(() => {
    const onHashChange = () => setPage(getPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request('/auth/session', { signal: controller.signal })
      .then(setIdentity)
      .catch(error => {
        if (error.name !== 'AbortError' && error.status !== 401) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  function navigate(next) {
    window.location.hash = routes[next];
    setPage(next);
  }

  function returnHome() {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setPage('home');
  }

  function signIn(account) {
    returnHome();
    setIdentity(account);
    setError('');
  }

  async function logout() {
    setError('');
    try {
      await request('/auth/logout', { method: 'POST' });
      returnHome();
      setIdentity(null);
    } catch (error) {
      setError(error.message);
    }
  }

  const authorized = identity?.role === (admin ? 'staff' : 'customer');
  if (authorized && admin) {
    return (
      <div className="admin-shell">
        <AdminHeader themeControl={themeControl} onSignOut={logout} />
        {error && <p className="page-status error" role="alert">{error}</p>}
        <ProjectPortal identity={identity} view="projects" />
      </div>
    );
  }

  if (authorized) {
    const view = ['new', 'projects'].includes(page) ? page : 'home';
    return (
      <>
        {error && <p className="page-status error" role="alert">{error}</p>}
        <div className="workspace-layout">
          <PortalSidebar identity={identity} view={view} onNavigate={navigate} onSignOut={logout} themeControl={themeControl} />
          {view === 'home' ? <LandingPage signedIn /> :
            <ProjectPortal identity={identity} view={view} onNavigate={navigate} />}
        </div>
      </>
    );
  }

  if (admin) {
    if (loading) return <p className="page-status" role="status">Loading admin…</p>;
    return <AdminAccess onSignIn={signIn} themeControl={themeControl} />;
  }

  if (page === 'home') return <LandingPage themeControl={themeControl} />;
  if (loading) return <p className="page-status" role="status">Loading portal…</p>;
  const mode = page === 'register' ? 'register' : 'login';

  return (
    <>
      {error && <p className="page-status error" role="alert">{error}</p>}
      <header className="account-back">
        <Brand href="#home" />
        <nav aria-label="ARobiX navigation">
          <a href="#home">← Back to home</a>
          {themeControl}
        </nav>
      </header>
      <AccountAccess key={mode} initialMode={mode} onSignIn={signIn} />
    </>
  );
}

export default App;
