import { useState } from 'react';
import Brand from './Brand';

export default function PortalSidebar({ identity, view, onNavigate, onSignOut, themeControl }) {
  const [expanded, setExpanded] = useState(false);
  const username = identity.username;
  const initial = Array.from(username.trim())[0]?.toLocaleUpperCase() || '?';

  return (
    <aside className="workspace-sidebar">
      <div className="sidebar-header">
        <Brand />
        <button
          type="button"
          className="secondary sidebar-toggle"
          aria-expanded={expanded}
          aria-controls="workspace-menu"
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? 'Close menu' : 'Menu'}
        </button>
      </div>
      <div id="workspace-menu" className="sidebar-content" data-expanded={expanded}>
        <nav aria-label="Workspace">
          <button type="button" aria-current={view === 'home' ? 'page' : undefined} onClick={() => onNavigate('home')}>
            Home
          </button>
          <button type="button" aria-current={view !== 'home' ? 'page' : undefined} onClick={() => onNavigate('projects')}>
            Workspace
          </button>
        </nav>
      </div>
      <div className="sidebar-account">
        <div className="sidebar-account-actions">
          {themeControl}
          <button type="button" className="secondary" onClick={onSignOut}>Sign out</button>
        </div>
        <div className="sidebar-profile">
          <span className="profile-avatar" aria-hidden="true">{initial}</span>
          <span className="profile-username">{username}</span>
        </div>
      </div>
    </aside>
  );
}
