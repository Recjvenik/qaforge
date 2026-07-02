import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit2, Trash2, Globe, Key, Server, ChevronDown, ChevronUp } from 'lucide-react';
import { projectsApi, environmentsApi, credentialSetsApi, Project, Environment, CredentialSet } from '../api/client';

const CreateProjectModal: React.FC<{
  onClose: () => void;
  onSuccess: (p: Project) => void;
}> = ({ onClose, onSuccess }) => {
  const [form, setForm] = useState({ name: '', description: '', jira_project_key: '', repo_url: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      const p = await projectsApi.create(form);
      onSuccess(p);
    } catch {
      setError('Failed to create project.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">New Project</h2>
          <button className="btn btn-secondary btn-icon" onClick={onClose}>✕</button>
        </div>
        {error && <div className="alert alert-error mb-4">{error}</div>}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Project Name <span className="required">*</span></label>
            <input className="form-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="My Django + React App" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Description</label>
            <textarea className="form-textarea" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} style={{ minHeight: 60 }} />
          </div>
          <div className="grid-2">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Jira Project Key</label>
              <input className="form-input" value={form.jira_project_key} onChange={e => setForm(f => ({ ...f, jira_project_key: e.target.value.toUpperCase() }))} placeholder="CMS" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Repo URL</label>
              <input className="form-input" type="url" value={form.repo_url} onChange={e => setForm(f => ({ ...f, repo_url: e.target.value }))} placeholder="https://github.com/org/repo" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <div className="spinner" style={{ width: 16, height: 16 }} /> : <Plus size={16} />}
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const AddEnvironmentModal: React.FC<{
  projectId: string;
  onClose: () => void;
  onSuccess: (e: Environment) => void;
}> = ({ projectId, onClose, onSuccess }) => {
  const [form, setForm] = useState({ name: 'local', base_api_url: 'http://localhost:8000', base_app_url: 'http://localhost:3000' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const env = await environmentsApi.create({ ...form, project: projectId });
      onSuccess(env);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Add Environment</h2>
          <button className="btn btn-secondary btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Environment Name <span className="required">*</span></label>
            <select className="form-select" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}>
              <option value="local">local</option>
              <option value="staging">staging</option>
              <option value="ci">ci</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">API Base URL <span className="required">*</span></label>
            <input className="form-input" value={form.base_api_url} onChange={e => setForm(f => ({ ...f, base_api_url: e.target.value }))} required placeholder="http://localhost:8000" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">App Base URL <span className="required">*</span></label>
            <input className="form-input" value={form.base_app_url} onChange={e => setForm(f => ({ ...f, base_app_url: e.target.value }))} required placeholder="http://localhost:3000" />
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <div className="spinner" style={{ width: 16, height: 16 }} /> : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const EditEnvironmentModal: React.FC<{
  environment: Environment;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ environment, onClose, onSuccess }) => {
  const [form, setForm] = useState({
    name: environment.name,
    base_api_url: environment.base_api_url,
    base_app_url: environment.base_app_url,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await environmentsApi.update(environment.id, form);
      onSuccess();
    } catch {
      setError('Failed to update environment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Edit Environment</h2>
          <button className="btn btn-secondary btn-icon" onClick={onClose}>✕</button>
        </div>
        {error && <div className="alert alert-error mb-4">{error}</div>}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Environment Name <span className="required">*</span></label>
            <select className="form-select" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}>
              <option value="local">local</option>
              <option value="staging">staging</option>
              <option value="ci">ci</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">API Base URL <span className="required">*</span></label>
            <input className="form-input" value={form.base_api_url} onChange={e => setForm(f => ({ ...f, base_api_url: e.target.value }))} required placeholder="https://api.example.com" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">App Base URL <span className="required">*</span></label>
            <input className="form-input" value={form.base_app_url} onChange={e => setForm(f => ({ ...f, base_app_url: e.target.value }))} required placeholder="https://app.example.com" />
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <div className="spinner" style={{ width: 16, height: 16 }} /> : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const ProjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showAddEnv, setShowAddEnv] = useState<string | null>(null);
  const [showEditEnv, setShowEditEnv] = useState<Environment | null>(null);
  const [expandedProject, setExpandedProject] = useState<string | null>(null);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await projectsApi.list();
      setProjects(res.results);
      if (res.results.length > 0 && !expandedProject) setExpandedProject(res.results[0].id);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteEnv = async (envId: string) => {
    if (!window.confirm('Are you sure you want to delete this environment?')) return;
    try {
      await environmentsApi.delete(envId);
      fetchProjects();
    } catch {
      alert('Failed to delete environment.');
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">Manage your Django + React app projects</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> New Project
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 80 }}><div className="spinner spinner-lg" style={{ margin: '0 auto' }} /></div>
      ) : projects.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 80 }}>
          <div className="empty-state-icon">🚀</div>
          <div className="empty-state-title">No projects yet</div>
          <p className="text-muted">Create a project to start generating and running test cases</p>
          <button className="btn btn-primary mt-4" onClick={() => setShowCreate(true)}>
            <Plus size={16} /> Create your first project
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {projects.map(project => (
            <div key={project.id} className="card">
              <div
                style={{ display: 'flex', alignItems: 'flex-start', gap: 16, cursor: 'pointer' }}
                onClick={() => setExpandedProject(expandedProject === project.id ? null : project.id)}
              >
                <div
                  style={{
                    width: 44, height: 44,
                    background: 'linear-gradient(135deg, var(--color-primary), #a78bfa)',
                    borderRadius: 12,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 20, flexShrink: 0,
                  }}
                >
                  ⚡
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <h3 style={{ fontWeight: 700, fontSize: '1rem' }}>{project.name}</h3>
                    {project.jira_project_key && (
                      <span className="chip" style={{ fontFamily: 'var(--font-mono)' }}>{project.jira_project_key}</span>
                    )}
                  </div>
                  {project.description && (
                    <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem', marginTop: 4 }}>{project.description}</p>
                  )}
                  <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                    <span className="text-muted text-sm">
                      <Globe size={12} style={{ display: 'inline', marginRight: 4 }} />
                      {project.environments.length} environment{project.environments.length !== 1 ? 's' : ''}
                    </span>
                    <span className="text-muted text-sm">
                      <Key size={12} style={{ display: 'inline', marginRight: 4 }} />
                      {project.credential_sets.length} credential set{project.credential_sets.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={e => { e.stopPropagation(); navigate(`/test-cases?project=${project.id}`); }}
                  >
                    Test Cases
                  </button>
                  {expandedProject === project.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </div>
              </div>

              {expandedProject === project.id && (
                <div style={{ marginTop: 20, borderTop: '1px solid var(--color-border)', paddingTop: 20 }}>
                  <div className="grid-2">
                    {/* Environments */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <span className="form-label">Environments</span>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setShowAddEnv(project.id)}
                        >
                          <Plus size={12} /> Add
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {project.environments.map(env => (
                          <div key={env.id} style={{ background: 'var(--color-bg-base)', borderRadius: 8, padding: '10px 12px', border: '1px solid var(--color-border)' }}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <Server size={14} style={{ color: 'var(--color-primary)' }} />
                                <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{env.name}</span>
                              </div>
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button
                                  className="btn btn-sm btn-secondary btn-icon"
                                  onClick={(e) => { e.stopPropagation(); setShowEditEnv(env); }}
                                  style={{ padding: 2, height: 24, width: 24 }}
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  className="btn btn-sm btn-secondary btn-icon text-danger"
                                  onClick={(e) => { e.stopPropagation(); handleDeleteEnv(env.id); }}
                                  style={{ padding: 2, height: 24, width: 24 }}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
                              API: {env.base_api_url}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                              App: {env.base_app_url}
                            </div>
                          </div>
                        ))}
                        {project.environments.length === 0 && (
                          <p className="text-muted text-sm">No environments yet. Add one to start running tests.</p>
                        )}
                      </div>
                    </div>

                    {/* Credential sets */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <span className="form-label">Credential Sets</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {project.credential_sets.map(cs => (
                          <div key={cs.id} style={{ background: 'var(--color-bg-base)', borderRadius: 8, padding: '10px 12px', border: '1px solid var(--color-border)' }}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <Key size={14} style={{ color: 'var(--color-warning)' }} />
                              <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{cs.name}</span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
                              Keys: {cs.credential_keys.join(', ') || 'none'}
                            </div>
                          </div>
                        ))}
                        {project.credential_sets.length === 0 && (
                          <p className="text-muted text-sm">No saved credential sets. You can save one when creating a run.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <CreateProjectModal
          onClose={() => setShowCreate(false)}
          onSuccess={p => { setShowCreate(false); fetchProjects(); setExpandedProject(p.id); }}
        />
      )}

      {showAddEnv && (
        <AddEnvironmentModal
          projectId={showAddEnv}
          onClose={() => setShowAddEnv(null)}
          onSuccess={() => { setShowAddEnv(null); fetchProjects(); }}
        />
      )}

      {showEditEnv && (
        <EditEnvironmentModal
          environment={showEditEnv}
          onClose={() => setShowEditEnv(null)}
          onSuccess={() => { setShowEditEnv(null); fetchProjects(); }}
        />
      )}
    </div>
  );
};
