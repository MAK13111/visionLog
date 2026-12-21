import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from './api';
import ProjectSubmission from './ProjectSubmission';
import ProjectDetail from './ProjectDetail';
import './ProjectPortal.css';

const projectDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export default function ProjectPortal({ identity, view, onNavigate }) {
  const [projects, setProjects] = useState([]);
  const [stages, setStages] = useState([]);
  const [next, setNext] = useState(null);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const staff = identity.role === 'staff';
  const creating = !staff && view === 'new';
  const submissionPanel = useRef(null);
  const addButton = useRef(null);
  const projectTrigger = useRef(null);
  const searchField = useRef(null);

  const load = useCallback(async ({ signal, cursor } = {}) => {
    setLoading(true);
    setError('');
    try {
      const result = await request('/projects' + (cursor ? '?before=' + encodeURIComponent(cursor) : ''), { signal });
      setProjects(previous => cursor ? [...previous, ...result.projects] : result.projects);
      setNext(result.next);
      setStages(result.stages);
    } catch (error) {
      if (!signal?.aborted) setError(error.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load({ signal: controller.signal });
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (creating) submissionPanel.current?.querySelector('textarea')?.focus();
  }, [creating]);

  function closeCreation() {
    onNavigate('projects');
    addButton.current?.focus();
  }

  function openProject(id, trigger) {
    projectTrigger.current = trigger;
    setSelected(id);
    setNotice('');
    if (creating) onNavigate('projects');
  }

  function closeDetails() {
    setSelected(null);
    const trigger = projectTrigger.current;
    if (trigger?.isConnected) trigger.focus();
    else searchField.current?.focus();
  }

  function clearFilters() {
    setSearch('');
    setStageFilter('');
    searchField.current?.focus();
  }

  function onCreated(id) {
    setSearch('');
    setStageFilter('');
    projectTrigger.current = addButton.current;
    setNotice('Project submitted.');
    setSelected(id);
    closeCreation();
    load();
  }

  const onProjectChange = useCallback(project => {
    setProjects(previous => previous.map(item => item._id === project._id ? project : item));
  }, []);

  const query = search.trim().toLowerCase();
  const visibleProjects = projects.filter(project =>
    (!stageFilter || project.stage === stageFilter)
    && (!query || project.description.toLowerCase().includes(query)
      || (staff && project.customerName?.toLowerCase().includes(query)))
  );

  return (
    <main className="portal">
      <header className="portal-toolbar">
        <h1>{staff ? 'Project review' : 'Workspace'}</h1>
        <div className="portal-toolbar-actions">
          <button className="secondary" disabled={loading} onClick={() => load()}>Refresh projects</button>
          {!staff && <button ref={addButton} className="primary" aria-expanded={creating} aria-controls="workspace-new-project"
            onClick={() => creating ? closeCreation() : onNavigate('new')}>Add project</button>}
        </div>
      </header>
      <div className="portal-body">
        {notice && <p className="portal-notice" role="status">{notice}</p>}
        <div className={creating || selected ? 'portal-grid with-details' : 'portal-grid'}>
          <section className="panel requests-panel" aria-labelledby="projects-heading">
            <div className="requests-toolbar">
              <h2 id="projects-heading">{staff ? 'Project requests' : 'Manage projects'}</h2>
              <div className="project-filters">
                <input ref={searchField} type="search" aria-label="Search projects" placeholder="Search projects"
                  value={search} onChange={event => setSearch(event.target.value)} />
                <select aria-label="Filter by stage" value={stageFilter} onChange={event => setStageFilter(event.target.value)}>
                  <option value="">All stages</option>
                  {stages.map(stage => <option key={stage}>{stage}</option>)}
                </select>
              </div>
            </div>
            {error && <p className="request-message error" role="alert">{error}</p>}
            {loading && !projects.length && <p className="request-message feedback" role="status">Loading requests…</p>}
            {!loading && !error && !visibleProjects.length && (
              <div className="request-message">
                <div role="status">{projects.length ? 'No matching projects among the loaded requests.' : 'No project requests yet.'}</div>
                {projects.length > 0 && <button className="secondary" onClick={clearFilters}>Clear filters</button>}
              </div>
            )}
            {visibleProjects.length > 0 && (
              <>
                <div className="request-columns" aria-hidden="true"><span>Project</span><span>Stage</span><span>Updated</span></div>
                <ul className="request-list" aria-label="Project requests">
                  {visibleProjects.map(project => (
                    <li key={project._id}>
                      <button type="button" aria-pressed={selected === project._id} onClick={event => openProject(project._id, event.currentTarget)}>
                        <span className="request-name">
                          <strong>{project.description}</strong>
                          {staff && <small>{project.customerName}</small>}
                        </span>
                        <span className="request-stage" data-stage={project.stage}>{project.stage}</span>
                        <span className="request-date">
                          <span className="visually-hidden">Updated </span>
                          {project.updatedAt ? <time dateTime={project.updatedAt}>{projectDate.format(new Date(project.updatedAt))}</time> : '—'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {next && <div className="request-message"><button className="secondary" disabled={loading} onClick={() => load({ cursor: next })}>Load more</button></div>}
          </section>
          {!staff && (
            <div id="workspace-new-project" className="workspace-new-project" ref={submissionPanel} hidden={!creating}>
              <ProjectSubmission onCreated={onCreated} onClose={closeCreation} />
            </div>
          )}
          {!creating && selected && <ProjectDetail key={selected} id={selected} staff={staff} stages={stages}
            onChange={onProjectChange} onClose={closeDetails} />}
        </div>
      </div>
    </main>
  );
}
