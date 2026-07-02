import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, RefreshCw, ChevronRight, Play } from 'lucide-react';
import { runsApi, projectsApi, TestRun, Project } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { formatDistanceToNow, format } from 'date-fns';

export const RunsPage: React.FC = () => {
  const navigate = useNavigate();
  const [runs, setRuns] = useState<TestRun[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterProject, setFilterProject] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [runsRes, projectsRes] = await Promise.all([
        runsApi.list({ project: filterProject || undefined, status: filterStatus || undefined }),
        projectsApi.list(),
      ]);
      setRuns(runsRes.results);
      setProjects(projectsRes.results);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [filterProject, filterStatus]);

  const getPassRate = (run: TestRun) => {
    if (run.total_count === 0) return null;
    return Math.round((run.pass_count / run.total_count) * 100);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Test Runs</h1>
          <p className="page-subtitle">Monitor execution history and results</p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-secondary" onClick={fetchData}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button className="btn btn-primary" onClick={() => navigate('/runs/new')}>
            <Play size={16} />
            New Run
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-row">
        {[
          { label: 'Total Runs', value: runs.length, color: 'var(--color-text-primary)' },
          { label: 'Running', value: runs.filter(r => r.status === 'running').length, color: 'var(--color-info)' },
          { label: 'Passed', value: runs.filter(r => r.status === 'passed').length, color: 'var(--color-success)' },
          { label: 'Failed', value: runs.filter(r => r.status === 'failed').length, color: 'var(--color-danger)' },
        ].map(stat => (
          <div key={stat.label} className="stat-card">
            <span className="stat-value" style={{ color: stat.color }}>{stat.value}</span>
            <span className="stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <select className="form-select" value={filterProject} onChange={e => setFilterProject(e.target.value)} style={{ width: 180 }}>
            <option value="">All Projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className="form-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ width: 160 }}>
            <option value="">All Statuses</option>
            {['pending', 'running', 'passed', 'failed', 'error'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Run ID</th>
              <th>Environment</th>
              <th>Status</th>
              <th>Pass Rate</th>
              <th>Cases</th>
              <th>Triggered By</th>
              <th>Started</th>
              <th>Duration</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 48 }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
            ) : runs.length === 0 ? (
              <tr>
                <td colSpan={9}>
                  <div className="empty-state">
                    <div className="empty-state-icon">▶️</div>
                    <div className="empty-state-title">No runs yet</div>
                    <p>Create a new run to start testing</p>
                  </div>
                </td>
              </tr>
            ) : (
              runs.map(run => {
                const passRate = getPassRate(run);
                const duration = run.started_at && run.finished_at
                  ? Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000)
                  : null;

                return (
                  <tr key={run.id} className="table-row-link" onClick={() => navigate(`/runs/${run.id}`)}>
                    <td>
                      <code style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
                        {run.id.split('-')[0]}…
                      </code>
                    </td>
                    <td>
                      <span className="chip">{run.environment_name}</span>
                    </td>
                    <td><StatusBadge status={run.status} /></td>
                    <td>
                      {passRate !== null ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div className="progress-bar" style={{ width: 80 }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${passRate}%`,
                                background: passRate === 100 ? 'var(--color-success)' : passRate >= 50 ? 'var(--color-warning)' : 'var(--color-danger)',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{passRate}%</span>
                        </div>
                      ) : '—'}
                    </td>
                    <td>
                      <span style={{ fontSize: '0.85rem' }}>
                        <span style={{ color: 'var(--color-success)' }}>{run.pass_count}</span>
                        <span className="text-muted"> / </span>
                        <span style={{ color: 'var(--color-danger)' }}>{run.fail_count}</span>
                        <span className="text-muted"> / {run.total_count}</span>
                      </span>
                    </td>
                    <td className="text-muted text-sm">{run.triggered_by}</td>
                    <td className="text-muted text-sm">
                      {run.started_at
                        ? formatDistanceToNow(new Date(run.started_at), { addSuffix: true })
                        : '—'}
                    </td>
                    <td className="text-muted text-sm">
                      {duration !== null ? `${duration}s` : '—'}
                    </td>
                    <td>
                      <ChevronRight size={16} style={{ color: 'var(--color-text-muted)' }} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
