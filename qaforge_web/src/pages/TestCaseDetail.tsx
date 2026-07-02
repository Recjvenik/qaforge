import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, CheckCircle, Archive, Save, Clock, History,
  Code2, Eye, ChevronDown, ChevronUp, AlertTriangle
} from 'lucide-react';
import { testCasesApi, TestCase, TestCaseVersion } from '../api/client';
import { StatusBadge, TypeBadge, PriorityBadge } from '../components/StatusBadge';
import { StepEditor } from '../components/StepEditor';
import { formatDistanceToNow, format } from 'date-fns';

export const TestCaseDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tc, setTc] = useState<TestCase | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<TestCase>>({});
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'steps' | 'api' | 'data' | 'history'>('steps');
  const [showVersionId, setShowVersionId] = useState<string | null>(null);

  const fetchTc = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await testCasesApi.get(id);
      setTc(data);
      setDraft(data);
    } catch {
      setError('Failed to load test case.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTc(); }, [id]);

  const handleSave = async () => {
    if (!tc || !id) return;
    setSaving(true);
    try {
      const updated = await testCasesApi.update(id, {
        title: draft.title,
        type: draft.type,
        priority: draft.priority,
        preconditions: draft.preconditions,
        required_test_data: draft.required_test_data,
        steps: draft.steps,
        api_assertions: draft.api_assertions,
      });
      setTc(updated);
      setDraft(updated);
      setEditing(false);
    } catch {
      setError('Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!id) return;
    setApproving(true);
    try {
      const updated = await testCasesApi.approve(id);
      setTc(updated);
    } catch {
      setError('Failed to approve test case.');
    } finally {
      setApproving(false);
    }
  };

  const handleArchive = async () => {
    if (!id || !window.confirm('Archive this test case?')) return;
    await testCasesApi.archive(id);
    navigate('/test-cases');
  };

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 400 }}>
      <div className="spinner spinner-lg" />
    </div>
  );

  if (!tc) return <div className="alert alert-error">{error || 'Not found'}</div>;

  const canEdit = tc.status !== 'archived';
  const canApprove = tc.status === 'draft';

  return (
    <div>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button className="btn btn-secondary btn-icon" onClick={() => navigate('/test-cases')}>
          <ArrowLeft size={16} />
        </button>
        <div style={{ flex: 1 }}>
          {editing ? (
            <input
              className="form-input"
              value={draft.title || ''}
              onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
              style={{ fontSize: '1.2rem', fontWeight: 600, background: 'transparent', border: '1px solid var(--color-border-focus)' }}
            />
          ) : (
            <h1 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{tc.title}</h1>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
            <StatusBadge status={tc.status} />
            <TypeBadge type={tc.type} />
            <PriorityBadge priority={tc.priority} />
            <span className="chip">v{tc.version}</span>
            <span className="chip">{tc.source_display}</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {!editing && canEdit && (
            <button className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Code2 size={16} /> Edit
            </button>
          )}
          {editing && (
            <>
              <button className="btn btn-secondary" onClick={() => { setEditing(false); setDraft(tc); }}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? <div className="spinner" style={{ width: 16, height: 16 }} /> : <Save size={16} />}
                Save
              </button>
            </>
          )}
          {!editing && canApprove && (
            <button className="btn btn-success" onClick={handleApprove} disabled={approving}>
              {approving ? <div className="spinner" style={{ width: 16, height: 16 }} /> : <CheckCircle size={16} />}
              Approve
            </button>
          )}
          {!editing && tc.status !== 'archived' && (
            <button className="btn btn-secondary" onClick={handleArchive}>
              <Archive size={16} />
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error mb-4">{error}</div>}
      {tc.status === 'draft' && (
        <div className="alert alert-warning mb-6">
          <AlertTriangle size={16} />
          <span>This test case is in <strong>draft</strong> — review the steps and click Approve to make it runnable.</span>
        </div>
      )}

      {/* Metadata row */}
      <div className="grid-2 mb-6">
        <div className="card">
          <div className="form-label mb-2">Preconditions</div>
          {editing ? (
            <textarea
              className="form-textarea"
              value={(draft.preconditions || []).join('\n')}
              onChange={e => setDraft(d => ({ ...d, preconditions: e.target.value.split('\n').filter(Boolean) }))}
              placeholder="One precondition per line"
              style={{ minHeight: 80 }}
            />
          ) : (
            <ul style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingLeft: 0, listStyle: 'none' }}>
              {(tc.preconditions || []).length === 0
                ? <li className="text-muted text-sm">None</li>
                : (tc.preconditions || []).map((p, i) => (
                  <li key={i} style={{ display: 'flex', gap: 8, fontSize: '0.875rem' }}>
                    <span style={{ color: 'var(--color-primary)' }}>•</span> {p}
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="form-label mb-2">Type & Priority</div>
          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <select className="form-select" value={draft.type} onChange={e => setDraft(d => ({ ...d, type: e.target.value as any }))}>
                <option value="api">API</option>
                <option value="ui">UI</option>
                <option value="e2e">E2E</option>
              </select>
              <select className="form-select" value={draft.priority} onChange={e => setDraft(d => ({ ...d, priority: e.target.value as any }))}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="text-muted text-sm">Type:</span><TypeBadge type={tc.type} />
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="text-muted text-sm">Priority:</span><PriorityBadge priority={tc.priority} />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
                Last updated {formatDistanceToNow(new Date(tc.updated_at), { addSuffix: true })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        {(['steps', 'api', 'data', 'history'] as const).map(tab => (
          <button
            key={tab}
            className={`tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'steps' ? 'Steps' : tab === 'api' ? 'API Assertions' : tab === 'data' ? 'Test Data' : 'History'}
          </button>
        ))}
      </div>

      {/* Steps tab */}
      {activeTab === 'steps' && (
        <StepEditor
          steps={editing ? (draft.steps || []) : (tc.steps || [])}
          onChange={steps => setDraft(d => ({ ...d, steps }))}
          readOnly={!editing}
        />
      )}

      {/* API Assertions tab */}
      {activeTab === 'api' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(tc.api_assertions || []).length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔗</div>
              <div className="empty-state-title">No API assertions</div>
            </div>
          ) : (
            (tc.api_assertions || []).map((a, i) => (
              <div key={i} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <span className="step-action-badge">{a.method}</span>
                <code style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>{a.endpoint}</code>
                <span className={`badge ${a.expected_status < 300 ? 'badge-passed' : a.expected_status < 400 ? 'badge-warning' : 'badge-failed'}`}>
                  {a.expected_status}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Test Data tab */}
      {activeTab === 'data' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(tc.required_test_data || []).length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🗝️</div>
              <div className="empty-state-title">No test data required</div>
            </div>
          ) : (
            (tc.required_test_data || []).map((field, i) => (
              <div key={i} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--color-primary)' }}>
                  {'{' + field.key + '}'}
                </code>
                <span className="chip">{field.type}</span>
                {field.secret && <span className="badge badge-high">SECRET</span>}
                {field.description && <span className="text-muted text-sm">{field.description}</span>}
                {field.options && <span className="text-muted text-sm">Options: {field.options.join(', ')}</span>}
              </div>
            ))
          )}
        </div>
      )}

      {/* History tab */}
      {activeTab === 'history' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(tc.versions || []).length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📜</div>
              <div className="empty-state-title">No version history yet</div>
              <p className="text-muted text-sm">Version history is created when you save edits</p>
            </div>
          ) : (
            (tc.versions || []).map(v => (
              <div key={v.id} className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="chip">v{v.version}</span>
                  <span style={{ flex: 1, fontSize: '0.875rem' }}>{v.title}</span>
                  <span className="text-muted text-sm">
                    {format(new Date(v.saved_at), 'MMM d, yyyy HH:mm')}
                  </span>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowVersionId(showVersionId === v.id ? null : v.id)}
                  >
                    {showVersionId === v.id ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    {showVersionId === v.id ? 'Hide' : 'View'}
                  </button>
                </div>
                {showVersionId === v.id && (
                  <div className="code-block" style={{ marginTop: 12 }}>
                    {JSON.stringify({ steps: v.steps, api_assertions: v.api_assertions }, null, 2)}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
