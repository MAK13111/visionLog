import { useState } from 'react';
import { request } from './api';

const titles = {
  login: 'Log in',
  register: 'Create account',
  initial: 'Set up a password',
};

export default function AccountAccess({ onSignIn, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function changeMode(value) {
    setMode(value);
    setChallenge(null);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      if (challenge) {
        onSignIn(await request('/auth/verify', {
          method: 'POST', body: { ...fields, challengeId: challenge.id },
        }));
      } else if (mode === 'register' || mode === 'initial') {
        const result = await request('/auth/code', { method: 'POST', body: { ...fields, mode } });
        if (result.role === 'customer') onSignIn(result);
        else setChallenge({ id: result.challengeId, email: fields.email });
      } else {
        onSignIn(await request('/auth/' + mode, { method: 'POST', body: fields }));
      }
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const isNewPassword = mode === 'register' || mode === 'initial';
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
        <h1 id="account-title">{challenge ? 'Verify your email' : titles[mode]}</h1>
        {challenge && (
          <p>Enter the six-digit code sent to <strong>{challenge.email}</strong>. The code is valid for 10 minutes.</p>
        )}
        <form className="account-form" data-mode={challenge ? 'verify' : mode} key={challenge ? 'verify' : mode} onSubmit={submit}>
          {challenge && <label>Verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} /></label>}
          {!challenge && isNewPassword && <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>}
          {!challenge && mode === 'register' && <label>Mobile number<input name="mobile" type="tel" autoComplete="tel" required maxLength={25} /></label>}
          {!challenge && (mode === 'login' || mode === 'register') && <label>Username<input name="username" autoComplete="username" required maxLength={40} /></label>}
          {((!challenge && mode !== 'initial') || (challenge && mode === 'initial')) && (
            <label>Password
              <input name="password" type="password" autoComplete={isNewPassword ? 'new-password' : 'current-password'} minLength={isNewPassword ? 8 : undefined} required />
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : challenge ? (mode === 'initial' ? 'Verify and set password' : 'Verify email') :
              mode === 'register' ? 'Create account' : mode === 'initial' ? 'Send verification code' : titles[mode]}
          </button>
        </form>
        <nav className="access-links" aria-label="Account options">
          {challenge ? <button disabled={busy} onClick={() => changeMode(mode)}>Request a new code</button> : (
            <>
              {mode !== 'initial' && <button disabled={busy} onClick={() => changeMode('initial')}>Set up a password for an existing profile</button>}
            </>
          )}
        </nav>
      </section>
      <figure className="access-preview">
        <img src={(process.env.PUBLIC_URL || '') + '/demo/entry-gate.jpg'} alt="Illustrative CCTV view of people entering a monitored gate" />
        <figcaption>Illustrative CCTV analytics</figcaption>
      </figure>
    </main>
  );
}
