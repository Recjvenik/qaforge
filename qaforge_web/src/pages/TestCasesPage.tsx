import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, Zap, X, ChevronRight, Search, Filter } from 'lucide-react';
import { testCasesApi, generationApi, projectsApi, TestCase, Project, GenerationJob } from '../api/client';
import { StatusBadge, TypeBadge, PriorityBadge } from '../components/StatusBadge';
import { formatDistanceToNow } from 'date-fns';

const GenerateModal: React.FC<{
  projects: Project[];
  onClose: () => void;
  onSuccess: (job: GenerationJob) => void;
}> = ({ projects, onClose, onSuccess }) => {
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [issueKey, setIssueKey] = useState('');
  const [codeFilePath, setCodeFilePath] = useState('');
  const [codeContext, setCodeContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !issueKey.trim()) return;
    setLoading(true);
    setError('');
    try {
      const job = await generationApi.fromJira(
        projectId,
        issueKey.trim(),
        codeFilePath.trim() || undefined,
        codeContext.trim() || undefined
      );
      onSuccess(job);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Generation failed. Check Jira configuration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="modal-header">
          <h2 className="modal-title">
            <Zap size={20} style={{ display: 'inline', marginRight: 8, color: 'var(--color-primary)' }} />
            Generate from Jira
          </h2>
          <button className="btn btn-secondary btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        <p className="text-muted text-sm mb-6">
          Claude will analyze the Jira ticket, optional codebase code files, and custom context to generate draft test cases.
        </p>

        {error && <div className="alert alert-error mb-4">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Project <span className="required">*</span></label>
            <select
              className="form-select"
              value={projectId}
              onChange={e => setProjectId(e.target.value)}
              required
            >
              <option value="">Select project…</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Jira Issue Key <span className="required">*</span></label>
            <input
              className="form-input"
              value={issueKey}
              onChange={e => setIssueKey(e.target.value.toUpperCase())}
              placeholder="e.g. CMS-482"
              required
              style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.05em' }}
            />
            <span className="form-hint">The ticket key from your Jira project (e.g. PROJECT-123)</span>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Codebase File Path <span className="text-muted">(Optional)</span></label>
            <input
              className="form-input"
              value={codeFilePath}
              onChange={e => setCodeFilePath(e.target.value)}
              placeholder="e.g. qaforge_web/src/pages/NewRunPage.tsx or absolute path"
              style={{ fontFamily: 'var(--font-mono)' }}
            />
            <span className="form-hint">Path to the feature's source code file for code-aware test logic.</span>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Manual Code Context / Constraints <span className="text-muted">(Optional)</span></label>
            <textarea
              className="form-input"
              rows={4}
              value={codeContext}
              onChange={e => setCodeContext(e.target.value)}
              placeholder="Paste a code snippet, validation criteria, or custom constraints to guide the positive/negative test generation..."
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
            />
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading || !projectId || !issueKey.trim()}>
              {loading ? <><div className="spinner" style={{ width: 16, height: 16 }} /> Generating…</> : <><Zap size={16} /> Generate</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const TestCasesPage: React.FC = () => {
  const navigate = useNavigate();
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [pendingJob, setPendingJob] = useState<GenerationJob | null>(null);

  // Filters
  const [filterProject, setFilterProject] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [casesRes, projectsRes] = await Promise.all([
        testCasesApi.list({
          project: filterProject || undefined,
          status: filterStatus || undefined,
          type: filterType || undefined,
        }),
        projectsApi.list(),
      ]);
      setTestCases(casesRes.results);
      setProjects(projectsRes.results);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [filterProject, filterStatus, filterType]);

  // Poll pending job
  useEffect(() => {
    if (!pendingJob || pendingJob.status === 'done' || pendingJob.status === 'failed') return;
    const timer = setInterval(async () => {
      try {
        const job = await generationApi.getJob(pendingJob.id);
        setPendingJob(job);
        if (job.status === 'done') {
          fetchData();
        }
      } catch { /* ignore */ }
    }, 2000);
    return () => clearInterval(timer);
  }, [pendingJob]);

  const filtered = testCases.filter(tc =>
    !search || tc.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Test Cases</h1>
          <p className="page-subtitle">Review, edit, and approve AI-generated test cases</p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-secondary" onClick={fetchData}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setShowGenerateModal(true)}>
            <Zap size={16} />
            Generate from Jira
          </button>
        </div>
      </div>

      {/* Job status banner */}
      {pendingJob && (
        <div className={`alert alert-${pendingJob.status === 'failed' ? 'error' : pendingJob.status === 'done' ? 'success' : 'info'} mb-6`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {(pendingJob.status === 'pending' || pendingJob.status === 'running') && (
              <div className="spinner" style={{ width: 16, height: 16 }} />
            )}
            <span>
              {pendingJob.status === 'done'
                ? `✅ Generated ${pendingJob.generated_case_count} test cases from ${pendingJob.source_ref}`
                : pendingJob.status === 'failed'
                ? `❌ Generation failed: ${pendingJob.error}`
                : `⚡ Generating test cases from ${pendingJob.source_ref}…`}
            </span>
          </div>
          {pendingJob.status !== 'pending' && pendingJob.status !== 'running' && (
            <button
              style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
              onClick={() => setPendingJob(null)}
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="stats-row">
        {[
          { label: 'Total', value: testCases.length, color: 'var(--color-text-primary)' },
          { label: 'Draft', value: testCases.filter(t => t.status === 'draft').length, color: '#94a3b8' },
          { label: 'Approved', value: testCases.filter(t => t.status === 'approved').length, color: 'var(--color-success)' },
          { label: 'Archived', value: testCases.filter(t => t.status === 'archived').length, color: '#6b7280' },
        ].map(stat => (
          <div key={stat.label} className="stat-card">
            <span className="stat-value" style={{ color: stat.color }}>{stat.value}</span>
            <span className="stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
            <input
              className="form-input"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search test cases…"
              style={{ paddingLeft: 36 }}
            />
          </div>
          <select className="form-select" value={filterProject} onChange={e => setFilterProject(e.target.value)} style={{ width: 160 }}>
            <option value="">All Projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className="form-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ width: 140 }}>
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="approved">Approved</option>
            <option value="archived">Archived</option>
          </select>
          <select className="form-select" value={filterType} onChange={e => setFilterType(e.target.value)} style={{ width: 130 }}>
            <option value="">All Types</option>
            <option value="api">API</option>
            <option value="ui">UI</option>
            <option value="e2e">E2E</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Type</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Source</th>
              <th>Version</th>
              <th>Updated</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 48 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <div className="empty-state-icon">🧪</div>
                    <div className="empty-state-title">No test cases yet</div>
                    <p>Generate test cases from a Jira ticket to get started</p>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map(tc => (
                <tr key={tc.id} className="table-row-link" onClick={() => navigate(`/test-cases/${tc.id}`)}>
                  <td>
                    <span style={{ fontWeight: 500 }}>{tc.title}</span>
                  </td>
                  <td><TypeBadge type={tc.type} /></td>
                  <td><PriorityBadge priority={tc.priority} /></td>
                  <td><StatusBadge status={tc.status} /></td>
                  <td>
                    <span className="chip">
                      {tc.source_display}
                    </span>
                  </td>
                  <td className="text-muted">v{tc.version}</td>
                  <td className="text-muted text-sm">
                    {formatDistanceToNow(new Date(tc.updated_at), { addSuffix: true })}
                  </td>
                  <td>
                    <ChevronRight size={16} style={{ color: 'var(--color-text-muted)' }} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showGenerateModal && (
        <GenerateModal
          projects={projects}
          onClose={() => setShowGenerateModal(false)}
          onSuccess={(job) => {
            setShowGenerateModal(false);
            setPendingJob(job);
          }}
        />
      )}
    </div>
  );
};
