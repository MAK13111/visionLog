import { useState } from 'react';
import { request } from './api';

const titles = {
  login: 'Log in',
  register: 'Create account',
  reset: 'Reset username and password',
};

export default function AccountAccess({ onSignIn, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function changeMode(value) {
    setMode(value);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      onSignIn(await request('/auth/' + mode, { method: 'POST', body: fields }));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const isNewPassword = mode === 'register' || mode === 'reset';
  return (
    <main className="access">
      <section className="access-panel" aria-labelledby="account-title">
        <div className="account-tabs" role="group" aria-label="Customer account">
          <button type="button" aria-pressed={mode === 'register'} disabled={busy} onClick={() => changeMode('register')}>
            <strong>Sign in</strong><span>Create account</span>
          </button>
          <button type="button" aria-pressed={mode === 'login'} disabled={busy} onClick={() => changeMode('login')}>
            <strong>Log in</strong><span>Existing account</span>
          </button>
        </div>
        <h1 id="account-title">{titles[mode]}</h1>
        <form className="account-form" data-mode={mode} key={mode} onSubmit={submit}>
          {isNewPassword && <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>}
          {mode === 'register' && <label>Mobile number<input name="mobile" type="tel" autoComplete="tel" required maxLength={25} /></label>}
          <label>{mode === 'reset' ? 'New username' : 'Username'}<input name="username" autoComplete="username" required maxLength={40} /></label>
          <label>{mode === 'reset' ? 'New password' : 'Password'}
            <input name="password" type="password" autoComplete={isNewPassword ? 'new-password' : 'current-password'} minLength={isNewPassword ? 8 : undefined} required />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : titles[mode]}
          </button>
        </form>
        {mode !== 'reset' && (
          <nav className="access-links" aria-label="Account options">
            <button type="button" disabled={busy} onClick={() => changeMode('reset')}>Reset username and password</button>
          </nav>
        )}
      </section>
      <figure className="access-preview">
        <img src={(process.env.PUBLIC_URL || '') + '/demo/entry-gate.jpg'} alt="Illustrative CCTV view of people entering a monitored gate" />
        <figcaption>Illustrative CCTV analytics</figcaption>
      </figure>
    </main>
  );
}
