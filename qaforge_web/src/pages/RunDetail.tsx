import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Download, ChevronDown, ChevronUp, CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react';
import { runsApi, TestRun, TestRunResult } from '../api/client';
import { StatusBadge, TypeBadge } from '../components/StatusBadge';
import { format, formatDistanceToNow } from 'date-fns';

const ResultRow: React.FC<{ result: TestRunResult; runId: string }> = ({ result, runId }) => {
  const [expanded, setExpanded] = useState(result.status === 'failed' || result.status === 'error');

  const StatusIcon = result.status === 'passed'
    ? CheckCircle
    : result.status === 'failed' || result.status === 'error'
    ? XCircle
    : result.status === 'running'
    ? Clock
    : AlertTriangle;

  const iconColor = result.status === 'passed' ? 'var(--color-success)'
    : result.status === 'failed' || result.status === 'error' ? 'var(--color-danger)'
    : result.status === 'running' ? 'var(--color-info)' : 'var(--color-text-muted)';

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', cursor: 'pointer' }}
        onClick={() => setExpanded(!expanded)}
      >
        <StatusIcon size={18} style={{ color: iconColor, flexShrink: 0 }} />
        <span style={{ flex: 1, fontWeight: 500, fontSize: '0.9rem' }}>{result.test_case_title}</span>
        <TypeBadge type={result.test_case_type} />
        <StatusBadge status={result.status} />
        {result.duration_ms !== null && (
          <span className="text-muted text-sm">{(result.duration_ms / 1000).toFixed(1)}s</span>
        )}
        {result.artifact_paths.length > 0 && (
          <span className="chip">{result.artifact_paths.length} artifact{result.artifact_paths.length !== 1 ? 's' : ''}</span>
        )}
        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </div>

      {expanded && (
        <div style={{ borderTop: '1px solid var(--color-border)', padding: '16px' }}>
          {/* Error message */}
          {result.error_message && (
            <div className="alert alert-error mb-4">
              <strong>Error:</strong> {result.error_message}
            </div>
          )}

          {/* Artifacts */}
          {result.artifact_paths.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="form-label mb-2">Artifacts</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {result.artifact_paths.map(path => (
                  <a
                    key={path}
                    href={`/api/artifacts/${runId}/${path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    onClick={e => e.stopPropagation()}
                  >
                    <Download size={12} />
                    {path}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Logs */}
          {result.logs && (
            <div>
              <div className="form-label mb-2">Output Log</div>
              <div className="code-block" style={{ maxHeight: 320, overflowY: 'auto' }}>
                {result.logs}
              </div>
            </div>
          )}

          {/* Self-heal suggestions (Phase 3) */}
          {result.self_heal_suggestions && result.self_heal_suggestions.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="form-label mb-2">🔧 Self-Heal Suggestions</div>
              {result.self_heal_suggestions.map((s: any, i) => (
                <div key={i} className="alert alert-warning mb-2">
                  <code>{JSON.stringify(s)}</code>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const RunDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [run, setRun] = useState<TestRun | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchRun = useCallback(async () => {
    if (!id) return;
    try {
      const data = await runsApi.get(id);
      setRun(data);
      setLoading(false);
    } catch {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchRun(); }, [fetchRun]);

  // Auto-poll while running or pending
  useEffect(() => {
    if (!run || (run.status !== 'running' && run.status !== 'pending')) return;
    const timer = setInterval(fetchRun, 2000);
    return () => clearInterval(timer);
  }, [run?.status, fetchRun]);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 400 }}>
      <div className="spinner spinner-lg" />
    </div>
  );

  if (!run) return <div className="alert alert-error">Run not found.</div>;

  const passRate = run.total_count > 0 ? Math.round((run.pass_count / run.total_count) * 100) : 0;
  const duration = run.started_at && run.finished_at
    ? Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000)
    : null;

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button className="btn btn-secondary btn-icon" onClick={() => navigate('/runs')}>
          <ArrowLeft size={16} />
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h1 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
              Run <code style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem' }}>{run.id.split('-')[0]}…</code>
            </h1>
            <StatusBadge status={run.status} />
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="chip">
              🌐 {run.environment_detail?.name} — {run.environment_detail?.base_api_url}
            </span>
            <span className="chip">👤 {run.triggered_by}</span>
            {run.started_at && (
              <span className="text-muted text-sm">
                Started {format(new Date(run.started_at), 'MMM d, HH:mm:ss')}
              </span>
            )}
            {duration !== null && (
              <span className="text-muted text-sm">Duration: {duration}s</span>
            )}
          </div>
        </div>
        <button className="btn btn-secondary" onClick={fetchRun}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Live indicator */}
      {(run.status === 'running' || run.status === 'pending') && (
        <div className="alert alert-info mb-6 animate-pulse">
          <div className="spinner" style={{ width: 16, height: 16 }} />
          <span>
            {run.status === 'pending' ? 'Run is queued, waiting for worker…' : 'Tests are running…'}
          </span>
          <span className="text-sm" style={{ marginLeft: 'auto' }}>Auto-refreshing every 2s</span>
        </div>
      )}

      {/* Summary cards */}
      <div className="stats-row mb-6">
        <div className="stat-card">
          <span className="stat-value" style={{ color: 'var(--color-success)' }}>{run.pass_count}</span>
          <span className="stat-label">Passed</span>
        </div>
        <div className="stat-card">
          <span className="stat-value" style={{ color: 'var(--color-danger)' }}>{run.fail_count}</span>
          <span className="stat-label">Failed</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{run.total_count}</span>
          <span className="stat-label">Total</span>
        </div>
        <div className="stat-card">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="stat-value" style={{
              color: passRate === 100 ? 'var(--color-success)' : passRate >= 50 ? 'var(--color-warning)' : 'var(--color-danger)'
            }}>
              {passRate}%
            </span>
            <span className="stat-label">Pass Rate</span>
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{
                  width: `${passRate}%`,
                  background: passRate === 100 ? 'var(--color-success)' : passRate >= 50 ? 'var(--color-warning)' : 'var(--color-danger)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="form-label mb-2">Test Results</div>
        {(run.results || []).length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">⏳</div>
            <div className="empty-state-title">Waiting for results…</div>
          </div>
        ) : (
          (run.results || []).map(result => (
            <ResultRow key={result.id} result={result} runId={run.id} />
          ))
        )}
      </div>
    </div>
  );
};
