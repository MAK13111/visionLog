import { useEffect, useState } from 'react';
import { API, request } from './api';

const statusLabels = {
  active: 'Shared with ARobiX',
  closed: 'Access closed',
  unshared: 'Live access has not been shared',
};

function StaffViewer({ path, status, refresh }) {
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!viewing || status !== 'active') return;
    const controller = new AbortController();
    const timer = setInterval(() => refresh(controller.signal), 3000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [path, refresh, status, viewing]);

  return (
    <>
      {status === 'active' && (
        <button className="secondary" onClick={() => { setError(''); setViewing(!viewing); }}>
          {viewing ? 'Stop viewing' : 'View live camera'}
        </button>
      )}
      {viewing && status === 'active' && <img className="reference-photo live-camera" src={API + path + '/camera/view'} alt="Live camera feed" onError={() => {
        setViewing(false);
        setError('The live camera could not be viewed. Check access and try again.');
        refresh();
      }} />}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

function CustomerSharing({ status, path, refresh }) {
  const [ticket, setTicket] = useState(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');

  async function test(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setTicket(null);
    setConsent(false);
    setPending('test');
    try {
      const result = await request(path + '/camera/test', { method: 'POST', body: fields });
      setTicket(result.ticket);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending('');
    }
  }

  async function changeAccess(action) {
    setError('');
    setPending(action);
    try {
      await request(path + '/camera/' + action, {
        method: 'POST', body: action === 'share' ? { ticket, consent } : {},
      });
      setTicket(null);
      setConsent(false);
      await refresh();
    } catch (error) {
      setError(error.message);
    } finally {
      setPending('');
    }
  }

  if (status === 'active') {
    return <>
      <p>Closing access stops live viewing and preserves your project history.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="secondary" disabled={Boolean(pending)} onClick={() => changeAccess('close')}>
        {pending ? 'Closing…' : 'Close camera access'}
      </button>
    </>;
  }

  return (
    <>
      <p className="form-hint">Ask ARobiX to approve the camera endpoint and confirm it is reachable from the portal. Share a camera only if you have permission to do so.</p>
      <form onSubmit={test} onChange={() => { setTicket(null); setConsent(false); setError(''); }}>
        <fieldset disabled={Boolean(pending)} className="camera-fields">
          <label>RTSP or RTSPS address<input name="address" type="url" required placeholder="rtsps://camera.example:322/live" maxLength={2048} /></label>
          <label>Camera username<input name="username" autoComplete="off" required maxLength={200} /></label>
          <label>Camera password<input name="password" type="password" autoComplete="off" required maxLength={400} /></label>
        </fieldset>
        <button className="secondary" disabled={Boolean(pending)}>{pending === 'test' ? 'Testing…' : 'Test connection'}</button>
      </form>
      {ticket && <div className="camera-consent">
        <p className="feedback" data-kind="success" role="status">Connection verified. Share it within five minutes or run the test again.</p>
        <label className="checkbox"><input type="checkbox" checked={consent} disabled={Boolean(pending)} onChange={event => setConsent(event.target.checked)} />I have permission to share this camera and authorize ARobiX to view it for this project.</label>
        <button className="primary" disabled={!consent || Boolean(pending)} onClick={() => changeAccess('share')}>
          {pending === 'share' ? 'Sharing…' : 'Share camera'}
        </button>
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

export default function CameraAccess({ project, path, staff, refresh }) {
  const status = project.camera?.status || 'unshared';
  return (
    <section className="detail-section" aria-labelledby="camera-heading">
      <h3 id="camera-heading">Live camera access</h3>
      <p className="current-stage">{statusLabels[status]}</p>
      {staff ? <StaffViewer key={status} path={path} status={status} refresh={refresh} /> :
        <CustomerSharing key={status} status={status} path={path} refresh={refresh} />}
    </section>
  );
}
