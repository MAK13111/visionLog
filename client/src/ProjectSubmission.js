import { useRef, useState } from 'react';
import { request } from './api';

function dataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The selected image could not be read.'));
    reader.readAsDataURL(file);
  });
}

export default function ProjectSubmission({ onCreated, onClose }) {
  const submissionId = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const photo = data.get('photo');
    if (!photo.size || photo.size > 5 * 1024 * 1024) {
      setError('Choose one camera reference image of up to 5 MB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      submissionId.current ??= crypto.randomUUID();
      const result = await request('/projects', {
        method: 'POST',
        body: { submissionId: submissionId.current, description: data.get('description'), photo: await dataUrl(photo) },
      });
      submissionId.current = null;
      form.reset();
      onCreated(result.id);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="submit-heading">
      <h2 id="submit-heading">New project request</h2>
      <form onSubmit={submit}>
        <label>What do you want to monitor, count, or flag?
          <textarea name="description" rows={4} maxLength={4000} required disabled={busy} />
        </label>
        <label>Camera reference photo
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} aria-describedby="photo-guidance" />
        </label>
        <p className="form-hint" id="photo-guidance">Upload one JPEG, PNG, or WebP from the intended camera view. Maximum 5 MB.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="portal-toolbar-actions">
          <button className="primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button>
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>Close form</button>
        </div>
      </form>
    </section>
  );
}
