import { useCallback, useEffect, useState } from 'react';
import { API, request } from './api';
import CameraAccess from './CameraAccess';
import ProjectProgress from './ProjectProgress';

export default function ProjectDetail({ id, staff, stages, onChange, onClose }) {
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');

  const path = '/projects/' + id;
  const update = useCallback(next => {
    setProject(next);
    onChange(next);
  }, [onChange]);

  const refresh = useCallback(async (signal) => {
    setError('');
    try {
      const result = await request(path, { signal });
      if (!signal?.aborted) update(result);
    } catch (error) {
      if (!signal?.aborted) setError(error.message);
    }
  }, [path, update]);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  return (
    <section className="panel project-detail" aria-labelledby="detail-heading">
      <div className="section-heading">
        <h2 id="detail-heading">Project details</h2>
        <div className="portal-toolbar-actions">
          <button className="secondary" onClick={() => refresh()}>Refresh</button>
          <button className="secondary" onClick={onClose}>Close details</button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!project && !error && <p className="feedback" role="status">Loading project…</p>}
      {project && <>
        {staff && <p className="form-hint">Customer {project.customerName}</p>}
        <p className="project-description">{project.description}</p>
        <h3>Reference photo</h3>
        <img className="reference-photo" src={API + path + '/photo'} alt="View from the intended camera" />
        <CameraAccess project={project} path={path} staff={staff} refresh={refresh} />
        <ProjectProgress project={project} path={path} stages={stages} staff={staff} onChange={update} />
      </>}
    </section>
  );
}
