import React, { useState } from 'react';
import { Step } from '../api/client';
import { Plus, Trash2, ChevronUp, ChevronDown, GripVertical } from 'lucide-react';

const ACTION_TYPES = ['navigate', 'fill', 'click', 'assert', 'login', 'wait', 'api_call'];
const ASSERT_TYPES = ['visible_text', 'present', 'not_present', 'url_contains'];

interface StepEditorProps {
  steps: Step[];
  onChange: (steps: Step[]) => void;
  readOnly?: boolean;
}

export const StepEditor: React.FC<StepEditorProps> = ({ steps, onChange, readOnly = false }) => {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const toggleExpanded = (i: number) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
  };

  const addStep = () => {
    onChange([...steps, { action: 'navigate', target: '/' }]);
    setExpanded(prev => new Set([...prev, steps.length]));
  };

  const removeStep = (i: number) => {
    onChange(steps.filter((_, idx) => idx !== i));
  };

  const moveStep = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const updateStep = (i: number, patch: Partial<Step>) => {
    const next = [...steps];
    next[i] = { ...next[i], ...patch };
    onChange(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {steps.map((step, i) => (
        <div key={i} className="step-card" style={{ flexDirection: 'column', gap: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="step-number">{i + 1}</span>
            <span className="step-action-badge">{step.action}</span>
            <span style={{ flex: 1, fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginLeft: 4 }}>
              {step.action === 'login'
                ? `username: ${step.params?.username || '{admin_username}'}, password: ${step.params?.password || '{admin_password}'}`
                : step.target || step.endpoint || (step.action === 'wait' ? `${step.ms}ms` : '')}
            </span>
            {!readOnly && (
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="btn btn-sm btn-secondary btn-icon" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                  <ChevronUp size={12} />
                </button>
                <button className="btn btn-sm btn-secondary btn-icon" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1}>
                  <ChevronDown size={12} />
                </button>
                <button className="btn btn-sm btn-secondary btn-icon" onClick={() => toggleExpanded(i)}>
                  {expanded.has(i) ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
                <button className="btn btn-sm btn-danger btn-icon" onClick={() => removeStep(i)}>
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>

          {expanded.has(i) && !readOnly && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="grid-2">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Action</label>
                  <select
                    className="form-select"
                    value={step.action}
                    onChange={e => updateStep(i, { action: e.target.value })}
                  >
                    {ACTION_TYPES.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>

                {(step.action === 'navigate' || step.action === 'click' || step.action === 'fill' || step.action === 'assert') && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Target (CSS selector or URL)</label>
                    <input
                      className="form-input"
                      value={step.target || ''}
                      onChange={e => updateStep(i, { target: e.target.value })}
                      placeholder="e.g. #submit-btn or /dashboard"
                    />
                  </div>
                )}
              </div>

              {step.action === 'fill' && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Value (use {'{var}'} for test data)</label>
                  <input
                    className="form-input"
                    value={step.value || ''}
                    onChange={e => updateStep(i, { value: e.target.value })}
                    placeholder="e.g. {username} or static value"
                  />
                </div>
              )}

              {step.action === 'assert' && (
                <div className="grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Assert Type</label>
                    <select
                      className="form-select"
                      value={step.type || 'visible_text'}
                      onChange={e => updateStep(i, { type: e.target.value })}
                    >
                      {ASSERT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Expected value</label>
                    <input
                      className="form-input"
                      value={step.value || ''}
                      onChange={e => updateStep(i, { value: e.target.value })}
                      placeholder="Expected text / URL pattern"
                    />
                  </div>
                </div>
              )}

              {step.action === 'api_call' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="grid-2">
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Method</label>
                      <select
                        className="form-select"
                        value={step.method || 'GET'}
                        onChange={e => updateStep(i, { method: e.target.value })}
                      >
                        {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(m => <option key={m}>{m}</option>)}
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Endpoint</label>
                      <input
                        className="form-input"
                        value={step.endpoint || ''}
                        onChange={e => updateStep(i, { endpoint: e.target.value })}
                        placeholder="/api/resource/"
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Expected Status</label>
                    <input
                      className="form-input"
                      type="number"
                      value={step.expected_status || 200}
                      onChange={e => updateStep(i, { expected_status: parseInt(e.target.value) })}
                    />
                  </div>
                </div>
              )}

              {step.action === 'login' && (
                <div className="grid-2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Username Parameter</label>
                    <input
                      className="form-input"
                      value={step.params?.username || ''}
                      onChange={e => updateStep(i, { params: { ...step.params, username: e.target.value } })}
                      placeholder="e.g. {admin_username}"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Password Parameter</label>
                    <input
                      className="form-input"
                      value={step.params?.password || ''}
                      onChange={e => updateStep(i, { params: { ...step.params, password: e.target.value } })}
                      placeholder="e.g. {admin_password}"
                    />
                  </div>
                </div>
              )}

              {step.action === 'wait' && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Wait (ms)</label>
                  <input
                    className="form-input"
                    type="number"
                    value={step.ms || 1000}
                    onChange={e => updateStep(i, { ms: parseInt(e.target.value) })}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      {!readOnly && (
        <button className="btn btn-secondary" onClick={addStep} style={{ alignSelf: 'flex-start' }}>
          <Plus size={16} />
          Add Step
        </button>
      )}

      {steps.length === 0 && (
        <div className="empty-state" style={{ padding: '24px' }}>
          <div className="empty-state-title" style={{ fontSize: '0.9rem' }}>No steps yet</div>
          <p className="text-muted text-sm">Add steps to define the test flow</p>
        </div>
      )}
    </div>
  );
};
