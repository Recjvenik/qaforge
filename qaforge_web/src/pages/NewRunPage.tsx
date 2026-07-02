import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Save, Plus, X } from 'lucide-react';
import {
  testCasesApi, projectsApi, environmentsApi, credentialSetsApi, runsApi,
  TestCase, Project, Environment, CredentialSet, RequiredTestData
} from '../api/client';
import { StatusBadge, TypeBadge, PriorityBadge } from '../components/StatusBadge';
import { DynamicDataForm, mergeRequiredTestData } from '../components/DynamicDataForm';

export const NewRunPage: React.FC = () => {
  const navigate = useNavigate();

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [credentialSets, setCredentialSets] = useState<CredentialSet[]>([]);

  const [selectedCases, setSelectedCases] = useState<Set<string>>(new Set());
  const [selectedEnv, setSelectedEnv] = useState('');
  const [selectedCredSet, setSelectedCredSet] = useState('');
  const [inlineCredentials, setInlineCredentials] = useState<Record<string, string>>({});

  const [credMode, setCredMode] = useState<'set' | 'inline'>('inline');
  const [saveAsCredSet, setSaveAsCredSet] = useState(false);
  const [credSetName, setCredSetName] = useState('');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Computed merged required_test_data
  const selectedCaseObjects = testCases.filter(tc => selectedCases.has(tc.id));
  const mergedFields: RequiredTestData[] = mergeRequiredTestData(
    selectedCaseObjects.map(tc => tc.required_test_data || [])
  );

  useEffect(() => {
    projectsApi.list().then(r => setProjects(r.results));
  }, []);

  useEffect(() => {
    if (!selectedProject) { setTestCases([]); setEnvironments([]); setCredentialSets([]); return; }
    setLoading(true);
    Promise.all([
      testCasesApi.list({ project: selectedProject, status: 'approved' }),
      environmentsApi.list(selectedProject),
      credentialSetsApi.list(selectedProject),
    ]).then(([cases, envs, creds]) => {
      setTestCases(cases.results);
      setEnvironments(envs.results);
      setCredentialSets(creds.results);
      if (envs.results.length > 0) setSelectedEnv(envs.results[0].id);
    }).finally(() => setLoading(false));
  }, [selectedProject]);

  const toggleCase = (id: string) => {
    setSelectedCases(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !selectedEnv || selectedCases.size === 0) {
      setError('Select a project, environment, and at least one test case.');
      return;
    }
    setSubmitting(true);
    setError('');

    try {
      // Optionally save as credential set first
      if (saveAsCredSet && credSetName && Object.keys(inlineCredentials).length > 0) {
        await credentialSetsApi.create({
          project: selectedProject,
          name: credSetName,
          credentials: inlineCredentials,
          allowed_environment_ids: [selectedEnv],
        });
      }

      const run = await runsApi.create({
        project: selectedProject,
        environment: selectedEnv,
        credential_set: credMode === 'set' ? selectedCredSet || undefined : undefined,
        test_case_ids: Array.from(selectedCases),
        inline_credentials: credMode === 'inline' ? inlineCredentials : undefined,
        triggered_by: 'manual',
      });

      await runsApi.execute(run.id);
      navigate(`/runs/${run.id}`);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to create run.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button className="btn btn-secondary btn-icon" onClick={() => navigate('/runs')}>
            <ArrowLeft size={16} />
          </button>
          <div>
            <h1 className="page-title">New Test Run</h1>
            <p className="page-subtitle">Select test cases, configure credentials, and execute</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error mb-6">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

          {/* Step 1: Project */}
          <div className="card">
            <div className="form-label mb-4" style={{ fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>
              1. Select Project & Environment
            </div>
            <div className="grid-2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Project <span className="required">*</span></label>
                <select
                  className="form-select"
                  value={selectedProject}
                  onChange={e => { setSelectedProject(e.target.value); setSelectedCases(new Set()); }}
                  required
                >
                  <option value="">Choose project…</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Environment <span className="required">*</span></label>
                <select
                  className="form-select"
                  value={selectedEnv}
                  onChange={e => setSelectedEnv(e.target.value)}
                  required
                  disabled={!selectedProject}
                >
                  <option value="">Choose environment…</option>
                  {environments.map(e => (
                    <option key={e.id} value={e.id}>{e.name} ({e.base_api_url})</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Step 2: Test cases */}
          {selectedProject && (
            <div className="card">
              <div className="form-label mb-4" style={{ fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>
                2. Select Test Cases
                {selectedCases.size > 0 && (
                  <span className="badge badge-approved" style={{ marginLeft: 12 }}>{selectedCases.size} selected</span>
                )}
              </div>

              {loading ? (
                <div style={{ textAlign: 'center', padding: 32 }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
              ) : testCases.length === 0 ? (
                <div className="alert alert-info">No approved test cases in this project. Approve some test cases first.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 400, overflowY: 'auto' }}>
                  <label className="checkbox-row" style={{ padding: '8px 12px', borderColor: 'var(--color-border)' }}>
                    <input
                      type="checkbox"
                      checked={selectedCases.size === testCases.length}
                      onChange={() => {
                        if (selectedCases.size === testCases.length) setSelectedCases(new Set());
                        else setSelectedCases(new Set(testCases.map(t => t.id)));
                      }}
                    />
                    <span className="text-muted text-sm font-bold">Select All ({testCases.length})</span>
                  </label>
                  <div className="divider" style={{ margin: '4px 0' }} />
                  {testCases.map(tc => (
                    <label
                      key={tc.id}
                      className={`checkbox-row ${selectedCases.has(tc.id) ? 'selected' : ''}`}
                      onClick={() => toggleCase(tc.id)}
                    >
                      <input
                        type="checkbox"
                        checked={selectedCases.has(tc.id)}
                        onChange={() => toggleCase(tc.id)}
                      />
                      <span style={{ flex: 1, fontSize: '0.875rem', fontWeight: 500 }}>{tc.title}</span>
                      <TypeBadge type={tc.type} />
                      <PriorityBadge priority={tc.priority} />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Step 3: Credentials */}
          {selectedCases.size > 0 && (
            <div className="card">
              <div className="form-label mb-4" style={{ fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>
                3. Test Data & Credentials
              </div>

              {/* Mode toggle */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${credMode === 'inline' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setCredMode('inline')}
                >
                  Enter Inline
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${credMode === 'set' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setCredMode('set')}
                  disabled={credentialSets.length === 0}
                >
                  Use Saved Set
                  {credentialSets.length === 0 && ' (none saved)'}
                </button>
              </div>

              {credMode === 'inline' ? (
                <>
                  <DynamicDataForm
                    fields={mergedFields}
                    values={inlineCredentials}
                    onChange={setInlineCredentials}
                  />
                  {mergedFields.length > 0 && (
                    <div className="divider" />
                  )}
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.875rem' }}>
                    <input
                      type="checkbox"
                      checked={saveAsCredSet}
                      onChange={e => setSaveAsCredSet(e.target.checked)}
                    />
                    Save as credential set for future runs
                  </label>
                  {saveAsCredSet && (
                    <div className="form-group" style={{ marginTop: 12, marginBottom: 0 }}>
                      <label className="form-label">Credential Set Name</label>
                      <input
                        className="form-input"
                        value={credSetName}
                        onChange={e => setCredSetName(e.target.value)}
                        placeholder="e.g. Staging Editor Account"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Credential Set</label>
                  <select
                    className="form-select"
                    value={selectedCredSet}
                    onChange={e => setSelectedCredSet(e.target.value)}
                  >
                    <option value="">Select saved set…</option>
                    {credentialSets.map(cs => (
                      <option key={cs.id} value={cs.id}>
                        {cs.name} (keys: {cs.credential_keys.join(', ')})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Submit */}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/runs')}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting || selectedCases.size === 0 || !selectedEnv || !selectedProject}
            >
              {submitting
                ? <><div className="spinner" style={{ width: 18, height: 18 }} /> Creating run…</>
                : <><Play size={18} /> Run {selectedCases.size} test{selectedCases.size !== 1 ? 's' : ''}</>
              }
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
