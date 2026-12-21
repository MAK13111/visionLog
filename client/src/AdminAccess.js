import { useState } from 'react';
import { request } from './api';
import Brand from './Brand';

export function AdminHeader({ themeControl, onSignOut }) {
  return (
    <header className="admin-header">
      <Brand />
      <div className="admin-header-actions">
        {themeControl}
        {onSignOut && <button type="button" className="secondary" onClick={onSignOut}>Sign out</button>}
      </div>
    </header>
  );
}

export default function AdminAccess({ onSignIn, themeControl }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const { password } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      onSignIn(await request('/auth/staff', { method: 'POST', body: { password } }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-shell">
      <AdminHeader themeControl={themeControl} />
      <main className="admin-access">
        <section className="access-panel" aria-labelledby="admin-title">
          <h1 id="admin-title">Admin login</h1>
          <form onSubmit={submit}>
            <label>Admin password
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
          </form>
        </section>
      </main>
    </div>
  );
}
