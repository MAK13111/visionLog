import { useState } from 'react';
import { request } from './api';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function StageUpdate({ project, path, stages, onChange }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setSaved(false);
    setError('');
    setPending(true);
    try {
      const updated = await request(path + '/stage', {
        method: 'PATCH', body: { ...fields, previousStage: project.stage },
      });
      form.reset();
      onChange(updated);
      setSaved(true);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} onChange={() => setSaved(false)} className="stage-form">
      <label>Delivery stage
        <select name="stage" key={project.stage} defaultValue={project.stage} disabled={pending}>
          {stages.map(stage => <option key={stage}>{stage}</option>)}
        </select>
      </label>
      <label>Progress note
        <textarea name="note" rows={3} maxLength={4000} aria-describedby="stage-guidance" disabled={pending} />
      </label>
      <p className="form-hint" id="stage-guidance">The customer can read this note. Use it to record feasibility, camera adjustments, demonstration scope, or agreed deliverables.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p className="feedback" data-kind="success" role="status">Progress update saved.</p>}
      <button className="primary" disabled={pending}>{pending ? 'Saving…' : 'Save progress update'}</button>
    </form>
  );
}

export default function ProjectProgress({ project, path, stages, staff, onChange }) {
  return (
    <section className="detail-section" aria-labelledby="progress-heading">
      <h3 id="progress-heading">Project progress</h3>
      <ol className="stage-list" aria-label="Delivery stages">
        {stages.map(stage => <li key={stage} aria-current={stage === project.stage ? 'step' : undefined}>{stage}</li>)}
      </ol>
      {staff && stages.length > 0 && <StageUpdate project={project} path={path} stages={stages} onChange={onChange} />}
      <h3>Project history</h3>
      {!project.history?.length ? <p>No updates have been recorded.</p> :
        <ol className="history">
          {[...project.history].reverse().map((entry, index) => (
            <li key={entry.at + '-' + index}>
              <strong>{entry.event}</strong>
              <time dateTime={entry.at}>{dateTime.format(new Date(entry.at))}</time>
              {entry.note && <p>{entry.note}</p>}
            </li>
          ))}
        </ol>}
    </section>
  );
}
